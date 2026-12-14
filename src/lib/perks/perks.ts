import type { Craft, Gk2Data, Quantity } from '#lib/data/gk2';

export interface PerkDef {
	/** Game perk id, e.g. 'perk_blacksmith' or 'zperk_tailor'. */
	id: string;
	/** Display name from `data.names`, falling back to the id. */
	name: string;
	/** Display names of the recipes this perk changes: de-duplicated, in game order. */
	affects: string[];
	/** Read by WorkerPar somewhere, so a zombie's level for it can matter (Zombies tab). */
	worker: boolean;
}

const PARAM_CALL = /(?:PPar|WorkerPar)\("([^"]+)"\)/g;
const WORKER_CALL = /WorkerPar\("([^"]+)"\)/g;

/** Perk ids used by PPar/WorkerPar in a quantity; [] for numbers, null and plain formulas. */
export function formulaParams(q: Quantity | null): string[] {
	if (q === null || typeof q === 'number') return [];
	return [...new Set(Array.from(q.formula.matchAll(PARAM_CALL), (m) => m[1]))];
}

const isConveyor = (craft: Craft) => craft.flags.includes('conveyor');

/** Quantities the calculator reads: guaranteed output count/min, and input counts. */
function readQuantities(craft: Craft): (Quantity | null)[] {
	const outputs = craft.outputs.filter((o) => o.chance === null).flatMap((o) => [o.count, o.min]);
	return [...outputs, ...craft.inputs.map((i) => i.count)];
}

/** Names shown before the "+N more" button, and how many it hides. Up to 4 show in full. */
export function previewAffects(affects: string[]): { shown: string[]; hidden: number } {
	if (affects.length <= 4) return { shown: affects, hidden: 0 };
	return { shown: affects.slice(0, 3), hidden: affects.length - 3 };
}

/**
 * Perks that change the calculator's results, sorted by name. Dev crafts are left out; conveyor
 * crafts come after the normal ones in each list, as in the recipe dropdowns.
 */
export function listPerks(data: Gk2Data): PerkDef[] {
	const affects = new Map<string, Set<string>>();
	const worker = new Set<string>();
	const crafts = data.crafts.filter((c) => !c.likelyDev);
	for (const craft of [
		...crafts.filter((c) => !isConveyor(c)),
		...crafts.filter((c) => isConveyor(c))
	]) {
		const recipe = craft.name ?? data.names[craft.id] ?? craft.id;
		const quantities = readQuantities(craft);
		for (const q of quantities) {
			if (q === null || typeof q === 'number') continue;
			for (const m of q.formula.matchAll(WORKER_CALL)) worker.add(m[1]);
		}
		for (const perk of new Set(quantities.flatMap(formulaParams))) {
			let recipes = affects.get(perk);
			if (!recipes) {
				recipes = new Set();
				affects.set(perk, recipes);
			}
			recipes.add(recipe);
		}
	}
	return Array.from(affects, ([id, recipes]) => ({
		id,
		name: data.names[id] ?? id,
		affects: [...recipes],
		worker: worker.has(id)
	})).sort((a, b) => a.name.localeCompare(b.name));
}

import { gk2Data } from '#lib/data/gk2';
import { isValidLevel, type PerkLevels } from '#lib/perks/levels';
import { listPerks } from '#lib/perks/perks';

/** localStorage key for the saved zombies. */
export const STORAGE_KEY = 'gk2calc.zombies';

const FORMAT_VERSION = 1;

/**
 * A zombie: a stable id (station assignments point at it), its name, where it is (free text,
 * a note for the player), its gear and its perk levels.
 */
export interface Zombie {
	id: string;
	name: string;
	location: string;
	armor: boolean;
	bow: boolean;
	levels: PerkLevels;
}

/** Gear a zombie can be ticked as having. */
export type Gear = 'armor' | 'bow';

export type ZombiesProblem =
	| { kind: 'unreadable' }
	/** A saved zombie with no usable id or name, or a name already taken: dropped. */
	| { kind: 'droppedZombie' }
	/** A saved level that wasn't usable, or for a perk no longer listed: set to 0 or dropped. */
	| { kind: 'badLevel'; zombie: string }
	| { kind: 'storageBlocked' };

/** Why a name can't be used, or null when it can. */
export type NameProblem = 'empty' | 'taken';

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Checks a name against the other zombies (any case). */
export function nameProblem(name: string, others: Zombie[]): NameProblem | null {
	if (name.trim() === '') return 'empty';
	if (others.some((z) => sameName(z.name, name))) return 'taken';
	return null;
}

/** "Zombie N" with the lowest N not already used as a name. */
export function nextName(zombies: Zombie[]): string {
	for (let n = 1; ; n++) {
		const name = `Zombie ${n}`;
		if (!zombies.some((z) => sameName(z.name, name))) return name;
	}
}

/** "zN" with N one more than the highest in use, so an id is never reused while saved. */
export function nextId(zombies: Zombie[]): string {
	const used = zombies.map((z) => Number(/^z(\d+)$/.exec(z.id)?.[1] ?? 0));
	return `z${Math.max(0, ...used) + 1}`;
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

const zeroLevels = (perkIds: string[]): PerkLevels =>
	Object.fromEntries(perkIds.map((id) => [id, 0]));

/** Saved text to clean zombies (in saved order) plus the problems found. */
export function parseZombies(
	raw: string | null,
	perkIds: string[]
): { zombies: Zombie[]; problems: ZombiesProblem[] } {
	if (raw === null) return { zombies: [], problems: [] };
	let saved: unknown;
	try {
		saved = JSON.parse(raw);
	} catch {
		return { zombies: [], problems: [{ kind: 'unreadable' }] };
	}
	if (!isPlainObject(saved) || saved.version !== FORMAT_VERSION || !Array.isArray(saved.zombies)) {
		return { zombies: [], problems: [{ kind: 'unreadable' }] };
	}

	const zombies: Zombie[] = [];
	const problems: ZombiesProblem[] = [];
	for (const entry of saved.zombies) {
		const ok =
			isPlainObject(entry) &&
			typeof entry.id === 'string' &&
			entry.id !== '' &&
			typeof entry.name === 'string' &&
			nameProblem(entry.name, zombies) === null &&
			!zombies.some((z) => z.id === entry.id) &&
			isPlainObject(entry.levels);
		if (!ok) {
			if (!problems.some((p) => p.kind === 'droppedZombie'))
				problems.push({ kind: 'droppedZombie' });
			continue;
		}
		const name = (entry.name as string).trim();
		const levels = zeroLevels(perkIds);
		let bad = false;
		for (const [perk, value] of Object.entries(entry.levels as Record<string, unknown>)) {
			if (Object.hasOwn(levels, perk) && isValidLevel(value)) levels[perk] = value;
			else bad = true;
		}
		if (bad) problems.push({ kind: 'badLevel', zombie: name });
		// Location and gear are optional in saves (older ones have none): blank and unticked.
		zombies.push({
			id: entry.id as string,
			name,
			location: typeof entry.location === 'string' ? entry.location : '',
			armor: entry.armor === true,
			bow: entry.bow === true,
			levels
		});
	}
	return { zombies, problems };
}

export function serializeZombies(zombies: Zombie[]): string {
	return JSON.stringify({ version: FORMAT_VERSION, zombies });
}

/**
 * Your zombies, each with its own perk levels for the perks a worker reads. Saved to browser
 * storage on every change. Nothing touches storage until `load()` (prerendered page).
 */
export class ZombieStore {
	readonly #perkIds: string[];
	readonly #getStorage: () => Storage;

	zombies: Zombie[] = $state([]);
	problems: ZombiesProblem[] = $state([]);

	get warnings(): string[] {
		const has = (kind: ZombiesProblem['kind']) => this.problems.some((p) => p.kind === kind);
		const messages: string[] = [];
		if (has('unreadable')) messages.push("Saved zombies couldn't be read, so the list is empty.");
		if (has('droppedZombie')) {
			messages.push(
				'Some saved zombies had no usable name, or a name already taken, and were dropped.'
			);
		}
		const bad = this.problems.flatMap((p) => (p.kind === 'badLevel' ? [p.zombie] : []));
		if (bad.length > 0) {
			messages.push(
				`Some saved zombie levels couldn't be used and were set to 0 or dropped: ${bad.join(', ')}.`
			);
		}
		if (has('storageBlocked')) {
			messages.push("Your browser is blocking storage, so zombies won't be kept after a reload.");
		}
		return messages;
	}

	constructor(perkIds: string[], getStorage: () => Storage = () => localStorage) {
		this.#perkIds = perkIds;
		this.#getStorage = getStorage;
	}

	load(): void {
		let raw: string | null;
		try {
			raw = this.#getStorage().getItem(STORAGE_KEY);
		} catch {
			this.#blocked();
			return;
		}
		const { zombies, problems } = parseZombies(raw, this.#perkIds);
		this.zombies = zombies;
		this.problems = problems;
		if (problems.length > 0) this.#save();
	}

	get(id: string): Zombie | undefined {
		return this.zombies.find((z) => z.id === id);
	}

	/** Adds "Zombie N" with no location, no gear and every level at 0, at the end, and returns it. */
	add(): Zombie {
		const zombie = {
			id: nextId(this.zombies),
			name: nextName(this.zombies),
			location: '',
			armor: false,
			bow: false,
			levels: zeroLevels(this.#perkIds)
		};
		this.zombies = [...this.zombies, zombie];
		this.#save();
		return zombie;
	}

	/** Renames a zombie (trimmed). Returns why it can't, leaving the name as it was. */
	rename(id: string, name: string): NameProblem | null {
		const zombie = this.get(id);
		if (!zombie) return null;
		const problem = nameProblem(
			name,
			this.zombies.filter((z) => z.id !== id)
		);
		if (problem) return problem;
		if (zombie.name !== name.trim()) {
			zombie.name = name.trim();
			this.#save();
		}
		return null;
	}

	/** Sets one perk level. Ignores unknown zombies, unlisted perks and invalid levels. */
	setLevel(id: string, perk: string, level: number): void {
		const zombie = this.get(id);
		if (!zombie || !this.#perkIds.includes(perk) || !isValidLevel(level)) return;
		zombie.levels[perk] = level;
		this.#save();
	}

	/** Sets the location note, kept as typed. Ignores unknown zombies. */
	setLocation(id: string, location: string): void {
		const zombie = this.get(id);
		if (!zombie || zombie.location === location) return;
		zombie.location = location;
		this.#save();
	}

	/** Ticks or unticks a piece of gear. Ignores unknown zombies. */
	setGear(id: string, gear: Gear, on: boolean): void {
		const zombie = this.get(id);
		if (!zombie || zombie[gear] === on) return;
		zombie[gear] = on;
		this.#save();
	}

	remove(id: string): void {
		if (!this.get(id)) return;
		this.zombies = this.zombies.filter((z) => z.id !== id);
		this.#save();
	}

	dismissWarnings(): void {
		this.problems = [];
	}

	#save(): void {
		try {
			this.#getStorage().setItem(STORAGE_KEY, serializeZombies(this.zombies));
		} catch {
			this.#blocked();
		}
	}

	#blocked(): void {
		if (this.problems.some((p) => p.kind === 'storageBlocked')) return;
		this.problems = [...this.problems, { kind: 'storageBlocked' }];
	}
}

/** The perks a zombie can use: those a worker reads (17 in this data). */
export const workerPerks = listPerks(gk2Data).filter((p) => p.worker);

/** The app's zombies. */
export const zombieStore = new ZombieStore(workerPerks.map((p) => p.id));

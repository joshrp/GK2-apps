import { gameModel } from '#lib/calc/gameModel';

/** localStorage key for which zombie works which station. */
export const STORAGE_KEY = 'gk2calc.stationWorkers';

const FORMAT_VERSION = 1;

/** Station id → id of the zombie working it. */
export type Workers = Record<string, string>;

export type WorkersProblem =
	| { kind: 'unreadable' }
	/** A saved choice for a station that isn't a conveyor or zombie station: dropped. */
	| { kind: 'unknownStation' }
	| { kind: 'storageBlocked' };

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Saved text to clean choices plus the problems found. Zombie ids aren't checked here (the
 * zombies load separately); a choice naming a zombie that's gone counts as no zombie.
 */
export function parseWorkers(
	raw: string | null,
	stationIds: string[]
): { workers: Workers; problems: WorkersProblem[] } {
	if (raw === null) return { workers: {}, problems: [] };
	let saved: unknown;
	try {
		saved = JSON.parse(raw);
	} catch {
		return { workers: {}, problems: [{ kind: 'unreadable' }] };
	}
	if (!isPlainObject(saved) || saved.version !== FORMAT_VERSION || !isPlainObject(saved.workers)) {
		return { workers: {}, problems: [{ kind: 'unreadable' }] };
	}
	const workers: Workers = {};
	const problems: WorkersProblem[] = [];
	for (const [station, zombie] of Object.entries(saved.workers)) {
		if (!stationIds.includes(station)) {
			if (!problems.some((p) => p.kind === 'unknownStation')) {
				problems.push({ kind: 'unknownStation' });
			}
		} else if (typeof zombie !== 'string' || zombie === '') {
			if (!problems.some((p) => p.kind === 'unreadable')) problems.push({ kind: 'unreadable' });
		} else {
			workers[station] = zombie;
		}
	}
	return { workers, problems };
}

export function serializeWorkers(workers: Workers): string {
	return JSON.stringify({ version: FORMAT_VERSION, workers });
}

/**
 * Which zombie works each conveyor or zombie station ("Worked by" on the Stations tab). Saved to
 * browser storage on every change. Nothing touches storage until `load()` (prerendered page).
 */
export class StationWorkerStore {
	readonly #stationIds: string[];
	readonly #getStorage: () => Storage;

	workers: Workers = $state({});
	problems: WorkersProblem[] = $state([]);

	get warnings(): string[] {
		const has = (kind: WorkersProblem['kind']) => this.problems.some((p) => p.kind === kind);
		const messages: string[] = [];
		if (has('unreadable')) {
			messages.push('Some saved "Worked by" choices couldn\'t be read and were dropped.');
		}
		if (has('unknownStation')) {
			messages.push(
				'Some saved "Worked by" choices were for stations no longer listed and were dropped.'
			);
		}
		if (has('storageBlocked')) {
			messages.push(
				'Your browser is blocking storage, so "Worked by" choices won\'t be kept after a reload.'
			);
		}
		return messages;
	}

	/** `stationIds`: the conveyor and zombie stations, the only ones a zombie can work. */
	constructor(stationIds: string[], getStorage: () => Storage = () => localStorage) {
		this.#stationIds = stationIds;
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
		const { workers, problems } = parseWorkers(raw, this.#stationIds);
		this.workers = workers;
		this.problems = problems;
		if (problems.length > 0) this.#save();
	}

	/** Id of the zombie working a station, or null. */
	get(station: string): string | null {
		return this.workers[station] ?? null;
	}

	/** Sets who works a station; null for no zombie. Ignores stations a zombie can't work. */
	set(station: string, zombie: string | null): void {
		if (!this.#stationIds.includes(station) || this.get(station) === zombie) return;
		if (zombie === null) {
			const { [station]: _, ...rest } = this.workers;
			this.workers = rest;
		} else {
			this.workers = { ...this.workers, [station]: zombie };
		}
		this.#save();
	}

	/** Takes a removed zombie off every station it worked. */
	clearZombie(zombie: string): void {
		const kept = Object.entries(this.workers).filter(([, z]) => z !== zombie);
		if (kept.length === Object.keys(this.workers).length) return;
		this.workers = Object.fromEntries(kept);
		this.#save();
	}

	dismissWarnings(): void {
		this.problems = [];
	}

	#save(): void {
		try {
			this.#getStorage().setItem(STORAGE_KEY, serializeWorkers(this.workers));
		} catch {
			this.#blocked();
		}
	}

	#blocked(): void {
		if (this.problems.some((p) => p.kind === 'storageBlocked')) return;
		this.problems = [...this.problems, { kind: 'storageBlocked' }];
	}
}

/** The app's "Worked by" choices, over the conveyor and zombie stations. */
export const stationWorkers = new StationWorkerStore(
	gameModel.stations.filter((s) => s.zombieRun).map((s) => s.id)
);

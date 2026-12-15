import { describe, expect, it } from 'vitest';
import {
	nameProblem,
	nextId,
	nextName,
	parseZombies,
	STORAGE_KEY,
	serializeZombies,
	workerPerks,
	type Zombie,
	ZombieStore
} from './zombies.svelte';

/** In-memory Storage with only the methods the store uses. */
function memoryStorage(
	initial: Record<string, string> = {}
): Storage & { data: Map<string, string> } {
	const data = new Map(Object.entries(initial));
	return {
		data,
		getItem: (key: string) => data.get(key) ?? null,
		setItem: (key: string, value: string) => {
			data.set(key, value);
		},
		removeItem: (key: string) => {
			data.delete(key);
		}
	} as unknown as Storage & { data: Map<string, string> };
}

const PERKS = ['perk_blacksmith', 'zperk_tailor'];
const zombie = (id: string, name: string, levels = {}, gear = {}): Zombie => ({
	id,
	name,
	location: '',
	armor: false,
	bow: false,
	...gear,
	levels: { perk_blacksmith: 0, zperk_tailor: 0, ...levels }
});

describe('names and ids', () => {
	it('needs a name that no other zombie has, in any case', () => {
		const others = [zombie('z1', 'Grumbles')];
		expect(nameProblem('Bones', others)).toBeNull();
		expect(nameProblem('  ', others)).toBe('empty');
		expect(nameProblem(' grumbles ', others)).toBe('taken');
	});

	it('suggests the lowest unused "Zombie N"', () => {
		expect(nextName([])).toBe('Zombie 1');
		expect(nextName([zombie('z1', 'zombie 1'), zombie('z2', 'Zombie 3')])).toBe('Zombie 2');
	});

	it('never reuses an id in use', () => {
		expect(nextId([])).toBe('z1');
		expect(nextId([zombie('z4', 'A'), zombie('z2', 'B')])).toBe('z5');
	});
});

describe('parseZombies', () => {
	it('is empty with nothing saved', () => {
		expect(parseZombies(null, PERKS)).toEqual({ zombies: [], problems: [] });
	});

	it('keeps good zombies in order, with every listed perk at 0 unless saved', () => {
		const raw = serializeZombies([
			zombie('z2', 'Bones', { zperk_tailor: 2 }, { armor: true, location: ' Mill, north ' }),
			zombie('z1', 'Grumbles', { perk_blacksmith: 3 }, { bow: true })
		]);
		expect(parseZombies(raw, PERKS)).toEqual({
			zombies: [
				zombie('z2', 'Bones', { zperk_tailor: 2 }, { armor: true, location: ' Mill, north ' }),
				zombie('z1', 'Grumbles', { perk_blacksmith: 3 }, { bow: true })
			],
			problems: []
		});
	});

	it('blanks a location and unticks gear that is missing (older saves) or the wrong type', () => {
		const raw = JSON.stringify({
			version: 1,
			zombies: [
				{ id: 'z1', name: 'Grumbles', levels: {} },
				{ id: 'z2', name: 'Bones', location: 3, armor: 'yes', bow: 1, levels: {} }
			]
		});
		expect(parseZombies(raw, PERKS)).toEqual({
			zombies: [zombie('z1', 'Grumbles'), zombie('z2', 'Bones')],
			problems: []
		});
	});

	it('drops zombies with no usable id or name, or a name or id already taken', () => {
		const raw = JSON.stringify({
			version: 1,
			zombies: [
				{ id: 'z1', name: 'Grumbles', levels: {} },
				{ id: 'z2', name: 'GRUMBLES', levels: {} },
				{ id: 'z1', name: 'Other', levels: {} },
				{ id: 'z3', name: ' ', levels: {} },
				{ id: 4, name: 'Bones', levels: {} },
				'junk'
			]
		});
		expect(parseZombies(raw, PERKS)).toEqual({
			zombies: [zombie('z1', 'Grumbles')],
			problems: [{ kind: 'droppedZombie' }]
		});
	});

	it('sets bad levels to 0, drops unlisted perks, and names the zombie', () => {
		const raw = JSON.stringify({
			version: 1,
			zombies: [
				{
					id: 'z1',
					name: 'Grumbles',
					levels: { perk_blacksmith: -1, perk_gone: 2, zperk_tailor: 1 }
				}
			]
		});
		expect(parseZombies(raw, PERKS)).toEqual({
			zombies: [zombie('z1', 'Grumbles', { zperk_tailor: 1 })],
			problems: [{ kind: 'badLevel', zombie: 'Grumbles' }]
		});
	});

	it.each(['not json', '[]', 'null', '{"version":2,"zombies":[]}', '{"version":1,"zombies":{}}'])(
		'reports %s as unreadable',
		(raw) => {
			expect(parseZombies(raw, PERKS)).toEqual({ zombies: [], problems: [{ kind: 'unreadable' }] });
		}
	);
});

describe('ZombieStore', () => {
	it('adds, renames, sets levels and removes, saving each time', () => {
		const storage = memoryStorage();
		const store = new ZombieStore(PERKS, () => storage);
		store.load();
		const a = store.add();
		const b = store.add();
		expect([a.name, b.name]).toEqual(['Zombie 1', 'Zombie 2']);
		expect(store.rename(a.id, ' Grumbles ')).toBeNull();
		store.setLevel(a.id, 'perk_blacksmith', 2);
		store.setLevel(a.id, 'perk_blacksmith', -1);
		store.setLevel(a.id, 'perk_gone', 4);
		store.setGear(a.id, 'armor', true);
		store.setGear(a.id, 'bow', true);
		store.setGear(a.id, 'bow', false);
		store.setLocation(a.id, 'Mill');

		const next = new ZombieStore(PERKS, () => storage);
		next.load();
		expect(next.zombies).toEqual([
			zombie(a.id, 'Grumbles', { perk_blacksmith: 2 }, { armor: true, location: 'Mill' }),
			zombie(b.id, 'Zombie 2')
		]);

		next.remove(a.id);
		expect(next.zombies.map((z) => z.name)).toEqual(['Zombie 2']);
		expect(storage.data.get(STORAGE_KEY)).toBe(serializeZombies([zombie(b.id, 'Zombie 2')]));
	});

	it('refuses an empty or taken name and keeps the old one', () => {
		const store = new ZombieStore(PERKS, () => memoryStorage());
		store.load();
		const a = store.add();
		store.add();
		expect(store.rename(a.id, '')).toBe('empty');
		expect(store.rename(a.id, 'zombie 2')).toBe('taken');
		expect(store.get(a.id)?.name).toBe('Zombie 1');
		expect(store.rename(a.id, 'ZOMBIE 1')).toBeNull();
		expect(store.get(a.id)?.name).toBe('ZOMBIE 1');
	});

	it('cleans up unusable saved data and warns until dismissed', () => {
		const storage = memoryStorage({
			[STORAGE_KEY]: JSON.stringify({
				version: 1,
				zombies: [
					{ id: 'z1', name: 'Grumbles', levels: { perk_blacksmith: 'x' } },
					{ id: 'z2', name: '', levels: {} }
				]
			})
		});
		const store = new ZombieStore(PERKS, () => storage);
		store.load();
		expect(store.warnings).toEqual([
			'Some saved zombies had no usable name, or a name already taken, and were dropped.',
			"Some saved zombie levels couldn't be used and were set to 0 or dropped: Grumbles."
		]);
		expect(storage.data.get(STORAGE_KEY)).toBe(serializeZombies([zombie('z1', 'Grumbles')]));
		store.dismissWarnings();
		expect(store.warnings).toEqual([]);
	});

	it('warns once when storage is blocked, and keeps zombies in memory', () => {
		const store = new ZombieStore(PERKS, () => {
			throw new DOMException('blocked', 'SecurityError');
		});
		store.load();
		store.add();
		store.add();
		expect(store.zombies).toHaveLength(2);
		expect(store.warnings).toEqual([
			"Your browser is blocking storage, so zombies won't be kept after a reload."
		]);
	});
});

describe('workerPerks', () => {
	it('is the 17 perks a worker reads', () => {
		expect(workerPerks).toHaveLength(17);
		expect(workerPerks.map((p) => p.id)).not.toContain('perk_fireman');
	});
});

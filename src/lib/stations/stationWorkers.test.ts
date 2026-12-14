import { describe, expect, it } from 'vitest';
import {
	parseWorkers,
	STORAGE_KEY,
	StationWorkerStore,
	serializeWorkers,
	stationWorkers
} from './stationWorkers.svelte';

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

const STATIONS = ['smithy_1', 'smithy_2', 'quarry'];

describe('parseWorkers', () => {
	it('is empty with nothing saved', () => {
		expect(parseWorkers(null, STATIONS)).toEqual({ workers: {}, problems: [] });
	});

	it('keeps choices for listed stations and drops the rest', () => {
		const raw = JSON.stringify({
			version: 1,
			workers: { smithy_1: 'z1', anvil: 'z2', quarry: 'z2', smithy_2: 7 }
		});
		expect(parseWorkers(raw, STATIONS)).toEqual({
			workers: { smithy_1: 'z1', quarry: 'z2' },
			problems: [{ kind: 'unknownStation' }, { kind: 'unreadable' }]
		});
	});

	it.each(['not json', '[]', 'null', '{"version":2,"workers":{}}', '{"version":1,"workers":[]}'])(
		'reports %s as unreadable',
		(raw) => {
			expect(parseWorkers(raw, STATIONS)).toEqual({
				workers: {},
				problems: [{ kind: 'unreadable' }]
			});
		}
	);
});

describe('StationWorkerStore', () => {
	it('sets and clears choices, saving each time, and reads them back', () => {
		const storage = memoryStorage();
		const store = new StationWorkerStore(STATIONS, () => storage);
		store.load();
		store.set('smithy_1', 'z1');
		store.set('quarry', 'z2');
		store.set('anvil', 'z1');
		store.set('quarry', null);

		const next = new StationWorkerStore(STATIONS, () => storage);
		next.load();
		expect(next.workers).toEqual({ smithy_1: 'z1' });
		expect(next.get('smithy_1')).toBe('z1');
		expect(next.get('quarry')).toBeNull();
	});

	it('takes a removed zombie off every station it worked', () => {
		const storage = memoryStorage({
			[STORAGE_KEY]: serializeWorkers({ smithy_1: 'z1', smithy_2: 'z2', quarry: 'z1' })
		});
		const store = new StationWorkerStore(STATIONS, () => storage);
		store.load();
		store.clearZombie('z1');
		expect(store.workers).toEqual({ smithy_2: 'z2' });
		expect(storage.data.get(STORAGE_KEY)).toBe(serializeWorkers({ smithy_2: 'z2' }));
	});

	it('cleans up unusable saved data and warns until dismissed', () => {
		const storage = memoryStorage({
			[STORAGE_KEY]: JSON.stringify({ version: 1, workers: { gone: 'z1', smithy_1: 'z2' } })
		});
		const store = new StationWorkerStore(STATIONS, () => storage);
		store.load();
		expect(store.warnings).toEqual([
			'Some saved "Worked by" choices were for stations no longer listed and were dropped.'
		]);
		expect(storage.data.get(STORAGE_KEY)).toBe(serializeWorkers({ smithy_1: 'z2' }));
		store.dismissWarnings();
		expect(store.warnings).toEqual([]);
	});

	it('warns once when storage is blocked, and keeps choices in memory', () => {
		const store = new StationWorkerStore(STATIONS, () => {
			throw new DOMException('blocked', 'SecurityError');
		});
		store.load();
		store.set('smithy_1', 'z1');
		store.set('smithy_2', 'z1');
		expect(store.workers).toEqual({ smithy_1: 'z1', smithy_2: 'z1' });
		expect(store.warnings).toEqual([
			'Your browser is blocking storage, so "Worked by" choices won\'t be kept after a reload.'
		]);
	});
});

describe('stationWorkers (game data)', () => {
	it('ignores a station no zombie works, such as Furnace II', () => {
		stationWorkers.set('furnace_2', 'z1');
		expect(stationWorkers.get('furnace_2')).toBeNull();
	});
});

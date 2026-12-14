import { describe, expect, it } from 'vitest';
import { gk2Data } from '#lib/data/gk2';
import { action, buildable, craft, data, item, output } from './fixtures';
import { buildModel, isUsableCraft, isZombieCraft } from './model';
import { KNOWN_RECIPE_INPUTS, STATION_FIXES } from './stationFixes';

describe('isUsableCraft', () => {
	it('excludes dev crafts and crafts with no guaranteed output', () => {
		expect(isUsableCraft(craft('plank'))).toBe(true);
		expect(isUsableCraft(craft('clay_zombie_craft'))).toBe(true);
		expect(isUsableCraft(craft('plank', { likelyDev: true }))).toBe(false);
		expect(isUsableCraft(craft('plank', { outputs: [] }))).toBe(false);
		expect(isUsableCraft(craft('plank', { outputs: [output('plank', { chance: 0.5 })] }))).toBe(
			false
		);
	});

	it('includes conveyor crafts, even with "zombie" in the id', () => {
		expect(isUsableCraft(craft('conv_brick', { flags: ['conveyor'] }))).toBe(true);
		expect(isUsableCraft(craft('conv_zombie_power', { flags: ['conveyor'] }))).toBe(true);
		expect(isUsableCraft(craft('conv_brick', { flags: ['conveyor'], likelyDev: true }))).toBe(
			false
		);
	});
});

describe('isZombieCraft', () => {
	it('marks crafts at zombie stations, but not conveyor crafts', () => {
		expect(isZombieCraft(craft('clay_zombie_craft'))).toBe(true);
		expect(isZombieCraft(craft('conv_zombie_power', { flags: ['conveyor'] }))).toBe(false);
		expect(isZombieCraft(craft('plank'))).toBe(false);
	});
});

describe('buildModel (fixtures)', () => {
	it('indexes guaranteed outputs only, using min for a range', () => {
		const m = buildModel(
			data({
				crafts: [
					craft('plank', {
						outputs: [
							output('plank', { count: null, min: 2, max: 4 }),
							output('chips', { chance: 0.5 })
						]
					})
				]
			})
		);
		expect(m.producers.get('plank')).toEqual([{ recipeId: 'plank', yield: 2 }]);
		expect(m.producers.has('chips')).toBe(false);
	});

	it('lists conveyor recipes after the normal ones, keeping game order within each', () => {
		const m = buildModel(
			data({
				crafts: [
					craft('conv_ingot_a', { flags: ['conveyor'], outputs: [output('ingot')] }),
					craft('ingot_a', { outputs: [output('ingot')] }),
					craft('conv_ingot_b', { flags: ['conveyor'], outputs: [output('ingot')] }),
					craft('ingot_b', { outputs: [output('ingot')] })
				]
			})
		);
		expect(m.producers.get('ingot')?.map((p) => p.recipeId)).toEqual([
			'ingot_a',
			'ingot_b',
			'conv_ingot_a',
			'conv_ingot_b'
		]);
	});

	it('lists every guaranteed output of a craft as a producer', () => {
		const m = buildModel(
			data({ crafts: [craft('burn', { outputs: [output('ash', { count: 5 }), output('salt')] })] })
		);
		expect(m.producers.get('ash')?.[0].recipeId).toBe('burn');
		expect(m.producers.get('salt')?.[0].recipeId).toBe('burn');
	});

	it('fills an empty station list from the fixes, but never overrides the export', () => {
		const m = buildModel(
			data({
				crafts: [
					craft('prayer_purity'),
					craft('book', { stations: ['writing_desk_1'] }),
					craft('sinful_idol')
				]
			})
		);
		expect(m.recipes.get('prayer_purity')?.stations).toEqual(['writing_desk_1']);
		expect(m.recipes.get('book')?.stations).toEqual(['writing_desk_1']);
		expect(m.recipes.get('sinful_idol')?.stations).toEqual([]);
	});

	it("merges X and X_place, preferring X's name and X_place's Place cost", () => {
		const m = buildModel(
			data({
				buildables: [
					buildable('anvil', 'Anvil', [action('anvil_p', 'Place', [['ingot', 4]])]),
					buildable('anvil_place', 'Anvil (place)', [
						action('anvil_place_p', 'Place', [['ingot', 2]])
					]),
					buildable('desk', null, [action('desk_r', 'Remove')]),
					buildable('desk_place', 'Desk', [action('desk_place_p', 'Place', [['plank', 3]])])
				]
			})
		);
		expect([...m.buildings.keys()]).toEqual(['anvil', 'desk']);
		expect(m.buildings.get('anvil')).toMatchObject({
			name: 'Anvil',
			cost: [{ id: 'ingot', count: 2 }]
		});
		expect(m.buildings.get('desk')).toMatchObject({
			name: 'Desk',
			cost: [{ id: 'plank', count: 3 }]
		});
	});

	it('lists stations used by recipes, with their cost status', () => {
		const m = buildModel(
			data({
				crafts: [
					craft('a', { stations: ['anvil'] }),
					craft('b', { stations: ['kitchen_table', 'locked_door'] })
				],
				buildables: [
					buildable('anvil_place', 'Anvil', [action('anvil_place_p', 'Place', [['x', 1]])])
				],
				names: { kitchen_table: 'Kitchen Table', locked_door: 'Locked door' }
			})
		);
		const byId = Object.fromEntries(m.stations.map((s) => [s.id, s]));
		expect(byId.anvil.cost).toEqual({ kind: 'build', buildingId: 'anvil' });
		expect(byId.anvil.icon).toBe('icon_anvil_place');
		expect(byId.kitchen_table.cost).toEqual({ kind: 'comesWithGame' });
		expect(byId.locked_door.cost).toEqual({ kind: 'unknown' });
		expect(byId.firewood_shed_1.storageOnly).toBe(true);
		expect(m.stations.map((s) => s.name)).toEqual(
			[...m.stations.map((s) => s.name)].sort((a, b) => a.localeCompare(b))
		);
	});

	describe('resolve', () => {
		const m = buildModel(
			data({
				items: [
					item('story:1', 'Story'),
					item('story:2', 'Story'),
					item('skin_a:1', 'Skin'),
					item('skin_b:2', 'Skin'),
					item('roach', 'Roach'),
					item('gudgeon', 'Gudgeon'),
					item('cabbage:1', 'Cabbage'),
					item('ore', 'Ore'),
					item('ingot', 'Ingot')
				],
				itemGroups: [
					{ id: 'gr_stories', members: ['story:1', 'story:2'], usedInRecipes: true },
					{ id: 'gr_skin', members: ['skin_a:1', 'skin_b:2'], usedInRecipes: true },
					{ id: 'gr_fish', members: ['roach', 'gudgeon'], usedInRecipes: true }
				],
				crafts: [
					craft('write_story', {
						outputs: [output('story', { refKind: 'anyQuality', star: true })]
					}),
					craft('ingot')
				]
			})
		);

		it('expands an item with a recipe', () => {
			expect(m.resolve({ id: 'ingot', refKind: 'item' })).toMatchObject({
				kind: 'item',
				name: 'Ingot',
				producers: [{ recipeId: 'ingot' }],
				tierNotGuaranteed: false
			});
		});

		it('makes an item without a recipe a Required item', () => {
			expect(m.resolve({ id: 'ore', refKind: 'item' })).toMatchObject({
				kind: 'item',
				producers: []
			});
		});

		it('expands any tier through the ★ craft', () => {
			const any = { kind: 'item', id: 'story', name: 'Story (any tier)', tierNotGuaranteed: false };
			expect(m.resolve({ id: 'story', refKind: 'anyQuality' })).toMatchObject(any);
			expect(m.resolve({ id: 'gr_stories', refKind: 'itemGroup' })).toMatchObject(any);
		});

		it('expands a specific tier through the ★ craft, marked tier not guaranteed', () => {
			expect(m.resolve({ id: 'story:1', refKind: 'item' })).toMatchObject({
				id: 'story:1',
				name: 'Story ★1',
				producers: [{ recipeId: 'write_story' }],
				tierNotGuaranteed: true
			});
		});

		it('leaves a tier with no ★ craft as a Required item', () => {
			expect(m.resolve({ id: 'cabbage:1', refKind: 'item' })).toMatchObject({
				name: 'Cabbage ★1',
				producers: [],
				tierNotGuaranteed: false
			});
		});

		it('makes other groups one "any of" line', () => {
			expect(m.resolve({ id: 'gr_skin', refKind: 'itemGroup' })).toEqual({
				kind: 'anyOf',
				id: 'gr_skin',
				name: 'Skin (any)'
			});
			expect(m.resolve({ id: 'gr_fish', refKind: 'itemGroup' })).toMatchObject({
				name: 'Roach or Gudgeon'
			});
		});

		it('offers made items and ★ tiers as targets, not raw items', () => {
			expect(m.targets.filter((t) => t.kind === 'item').map((t) => t.id)).toEqual([
				'ingot',
				'story:1',
				'story:2'
			]);
		});
	});

	it('hides dev, unnamed and <sprite> targets', () => {
		const m = buildModel(
			data({
				items: [
					item('a', 'Plank'),
					item('b', 'Test', { likelyDev: true }),
					item('c', null),
					item('d', 'Toxic <sprite name="x"> Potion')
				],
				crafts: ['a', 'b', 'c', 'd'].map((id) => craft(id))
			})
		);
		expect(Object.fromEntries(m.targets.map((t) => [t.id, t.hidden]))).toEqual({
			a: false,
			b: true,
			c: true,
			d: true
		});
	});
});

describe('buildModel (game data)', () => {
	const m = buildModel(gk2Data);
	const stations = Object.fromEntries(m.stations.map((s) => [s.id, s]));

	it('has the Reinforced Beam recipe from the spec check', () => {
		expect(m.recipes.get('reinforced_beam')).toMatchObject({
			inputs: [
				{ id: 'oiled_beam', count: 1 },
				{ id: 'detail_1_iron', count: 1 }
			],
			stations: ['iron_anvil', 'steel_anvil']
		});
	});

	it('has no dev recipes', () => {
		for (const c of gk2Data.crafts.filter((c) => c.likelyDev)) {
			expect(m.recipes.has(c.id)).toBe(false);
		}
	});

	it('has the six zombie-station recipes, marked zombie, and no others marked', () => {
		const zombie = [...m.recipes.values()].filter((r) => r.zombie).map((r) => r.id);
		expect(zombie.sort()).toEqual(
			[
				'carrier_stone_zombie_craft',
				'carrier_marble_zombie_craft',
				'sawmill_wood_zombie_craft',
				'mine_zombie_craft',
				'clay_zombie_craft',
				'sand_zombie_craft'
			].sort()
		);
		const run = [...m.recipes.values()].filter((r) => r.zombieRun);
		expect(run.length).toBe(69 + 6);
		expect(m.recipes.get('ingot_iron')?.zombieRun).toBe(false);
		expect(m.recipes.get('conv_ingot_iron')?.zombieRun).toBe(true);
		expect(m.recipes.get('mine_zombie_craft')).toMatchObject({
			inputs: [],
			outputs: [
				{ id: 'iron_ore', count: 1 },
				{ id: 'coal', count: 2 }
			],
			stations: ['mine_ore_coal_crafter']
		});
	});

	const conveyor = (recipeId: string) =>
		gk2Data.crafts.find((c) => c.id === recipeId)?.flags.includes('conveyor');

	it('has every conveyor craft as a recipe, at its conveyor stations', () => {
		const crafts = gk2Data.crafts.filter((c) => c.flags.includes('conveyor'));
		expect(crafts.length).toBe(69);
		for (const c of crafts) expect(m.recipes.get(c.id)?.stations).toEqual(c.stations);
		expect(m.recipes.get('conv_brick')).toMatchObject({
			inputs: [
				{ id: 'clay', count: 2 },
				{ id: 'coal', count: 1 }
			],
			outputs: [{ id: 'brick', count: 2 }],
			stations: ['conveyor_furnace_t1', 'conveyor_furnace_t2']
		});
	});

	it('gives conveyor-only items a recipe, Zombie Power and Zombie Mechanism included', () => {
		for (const id of ['tableware', 'clay_molds', 'zombie_power', 'zombie_mechanism']) {
			const need = m.resolve({ id, refKind: 'item' });
			expect(need.kind === 'item' && need.producers.length, id).toBe(1);
		}
		expect(m.targets.find((t) => t.id === 'box_vegetables')?.hidden).toBe(false);
	});

	it('puts the normal recipe first where an item also has a conveyor one', () => {
		const need = m.resolve({ id: 'ingot_iron', refKind: 'item' });
		const ids = need.kind === 'item' ? need.producers.map((p) => p.recipeId) : [];
		expect(ids).toContain('conv_ingot_iron');
		expect(conveyor(ids[0])).toBe(false);
		for (const [id, list] of m.producers) {
			if (list.some((p) => !conveyor(p.recipeId))) {
				expect(conveyor(list[0].recipeId), id).toBe(false);
			}
		}
	});

	it('lists one Supply: Vegetables recipe per vegetable and tier', () => {
		expect(m.producers.get('box_vegetables')?.length).toBe(11);
	});

	it('gives zombie-gathered items only their zombie recipe', () => {
		for (const id of ['iron_ore', 'clay', 'sand', '1h_stone', '1h_marble']) {
			const need = m.resolve({ id, refKind: 'item' });
			const recipes = need.kind === 'item' ? need.producers.map((p) => p.recipeId) : [];
			expect(recipes.length, id).toBe(1);
			expect(m.recipes.get(recipes[0])?.zombie, id).toBe(true);
		}
	});

	it('applies every station fix to a craft with no station in the export', () => {
		for (const [craftId, stationId] of Object.entries(STATION_FIXES)) {
			expect(gk2Data.crafts.find((c) => c.id === craftId)?.stations).toEqual([]);
			expect(m.recipes.get(craftId)?.stations).toEqual([stationId]);
			expect(stations[stationId]?.cost.kind).toBe('build');
		}
	});

	it('uses the known ingredients for Paint and Lacquer, at Laboratory I', () => {
		expect(m.recipes.get('quest_paint')).toEqual({
			id: 'quest_paint',
			name: 'Paint',
			inputs: [{ id: 'water', refKind: 'item', count: 2 }],
			outputs: [{ id: 'quest_paint', count: 1 }],
			stations: ['alchemy_mix'],
			zombie: false,
			zombieRun: false
		});
		expect(m.recipes.get('lacquer')).toEqual({
			id: 'lacquer',
			name: 'Lacquer',
			inputs: [{ id: 'flower_night', refKind: 'item', count: 1 }],
			outputs: [{ id: 'lacquer', count: 1 }],
			stations: ['alchemy_mix'],
			zombie: false,
			zombieRun: false
		});
		for (const [craftId, inputs] of Object.entries(KNOWN_RECIPE_INPUTS)) {
			for (const [itemId] of inputs) {
				expect(
					gk2Data.items.some((i) => i.id === itemId),
					`${craftId}: ${itemId}`
				).toBe(true);
			}
		}
	});

	it('leaves exactly the agreed 10 crafts with station unknown', () => {
		const unknown = [...m.recipes.values()].filter((r) => r.stations.length === 0).map((r) => r.id);
		expect(unknown.sort()).toEqual(
			[
				'sinful_idol',
				'scary_idol',
				'liquid_harden',
				'alkali',
				'organ_improver_red',
				'organ_improver_white',
				'quality_items_gold',
				'resurrection_liquid',
				'quality_food_gold',
				'miracle_growing_elixir'
			].sort()
		);
	});

	it('lists the starting stations, with their cost status', () => {
		for (const id of ['sawhorse', 'woodworking_workbench_1', 'wooden_anvil']) {
			expect(stations[id]?.cost.kind).toBe('build');
		}
		for (const id of ['kitchen_table', 'kitchen_oven', 'compost_pile_1']) {
			expect(stations[id]?.cost.kind).toBe('comesWithGame');
		}
		for (const id of ['firewood_shed_1', 'firewood_shed_kitchen_1']) {
			expect(stations[id]?.storageOnly).toBe(true);
		}
		for (const id of ['base_locked_door_tower']) {
			expect(stations[id]?.cost.kind).toBe('unknown');
		}
	});

	it('gives station locations from the build menus, A–Z, without dev copies', () => {
		const at = (id: string) => stations[id]?.locations;
		expect(at('circular_saw')).toEqual(['Yard']);
		expect(at('autopsy_table_1')).toEqual(['Morgue']);
		expect(at('millstone')).toEqual(['Home']);
		expect(at('formulation_bench')).toEqual(['Alchemy Lab', 'Writing Room']);
		expect(at('firewood_shed_kitchen_1')).toEqual(['Alchemy Lab', 'Home', 'Vineyard Basement']);
	});

	it('uses the known locations where no build menu offers a station, else none', () => {
		const at = (id: string) => stations[id]?.locations;
		for (const id of ['kitchen_table', 'kitchen_table_t2', 'kitchen_oven', 'kitchen_oven_t2']) {
			expect(at(id)).toEqual(['Home']);
		}
		expect(at('compost_pile_1')).toEqual(['Garden']);
		expect(at('compost_pile_2')).toEqual(['Garden']);
		expect(at('base_locked_door_tower')).toEqual([]);
		// Rusty Armor's conveyor workbench and the zombie quarries aren't buildings in the export.
		const unknown = m.stations.filter((s) => s.locations.length === 0).map((s) => s.id);
		expect(unknown.sort()).toEqual([
			'base_locked_door_tower',
			'conveyor_woodworkbench',
			'marble_zombie_source_1',
			'marble_zombie_source_2',
			'stone_zombie_source_1',
			'stone_zombie_source_2'
		]);
		expect(stations.conveyor_woodworkbench?.cost.kind).toBe('unknown');
	});

	it('marks the 9 conveyor and 8 zombie stations as zombie-run, and no others', () => {
		const run = m.stations.filter((s) => s.zombieRun).map((s) => s.id);
		expect(run.sort()).toEqual(
			[
				'conveyor_assemblybench_t1',
				'conveyor_assemblybench_t2',
				'conveyor_assemblybench_t3',
				'conveyor_furnace_t1',
				'conveyor_furnace_t2',
				'conveyor_kitchen_t1',
				'conveyor_kitchen_t2',
				'conveyor_bioreactor',
				'conveyor_woodworkbench',
				'stone_zombie_source_1',
				'stone_zombie_source_2',
				'marble_zombie_source_1',
				'marble_zombie_source_2',
				'sawmill_wood_crafter',
				'mine_ore_coal_crafter',
				'clay_zombie_crafter',
				'sand_zombie_crafter'
			].sort()
		);
	});

	it('gives every station a name', () => {
		for (const s of m.stations) expect(s.name).not.toBe(s.id);
	});

	it('lists the zombie stations with their costs (quarries unknown)', () => {
		for (const id of [
			'stone_zombie_source_1',
			'stone_zombie_source_2',
			'marble_zombie_source_1',
			'marble_zombie_source_2'
		]) {
			expect(stations[id]?.cost.kind, id).toBe('unknown');
			expect(stations[id]?.locations, id).toEqual([]);
		}
		for (const id of [
			'sawmill_wood_crafter',
			'mine_ore_coal_crafter',
			'clay_zombie_crafter',
			'sand_zombie_crafter'
		]) {
			expect(stations[id]?.cost.kind, id).toBe('build');
			expect(stations[id]?.locations.length, id).toBe(1);
		}
	});

	const costOf = (id: string) =>
		Object.fromEntries((m.buildings.get(id)?.cost ?? []).map((l) => [l.id, l.count]));

	it('finds icons for items, families, groups and stations', () => {
		expect(m.iconOf('ingot_iron')).toBeTruthy();
		expect(m.iconOf('story')).toBeTruthy();
		expect(m.iconOf('gr_skin')).toBeTruthy();
		expect(m.iconOf('wooden_anvil')).toBe(m.stations.find((s) => s.id === 'wooden_anvil')?.icon);
		expect(m.iconOf('no_such_thing')).toBeNull();
	});

	it('uses X_place costs, confirmed in the game', () => {
		expect(costOf('wooden_anvil')).toEqual({ wood1: 1, '1h_stone': 1 });
		expect(costOf('furnace_2')).toMatchObject({ brick: 12 });
		expect(costOf('newspaper_press')).toMatchObject({ oiled_beam: 3 });
	});

	it('uses the known costs for stations the export has no Place cost for', () => {
		expect(costOf('kitchen_table_t2')).toEqual({
			detail_1_iron: 4,
			wooden_plank: 8,
			wooden_beam: 2
		});
		expect(costOf('kitchen_oven_t2')).toEqual({
			stone_plate_1: 16,
			stone_plate_2: 4,
			detail_1_iron: 4
		});
		expect(costOf('compost_pile_2')).toEqual({ wood1: 12, nails_bronze: 8, details_1_bronze: 2 });
		expect(costOf('crematorium_1')).toEqual({ brick: 6, details_1_bronze: 6 });
		expect(costOf('crematorium_2')).toEqual({ brick: 12, detail_2_iron: 8 });
		expect(costOf('millstone')).toEqual({ flitch: 2, stone_plate_1: 2 });
		for (const id of [
			'kitchen_table_t2',
			'kitchen_oven_t2',
			'compost_pile_2',
			'crematorium_1',
			'millstone'
		]) {
			expect(stations[id]?.cost.kind).toBe('build');
			expect(m.buildings.get(id)?.name).not.toBe(id);
		}
	});

	it("matches the Millstone's cost to its Script action in the export", () => {
		const script = gk2Data.buildables
			.find((b) => b.id === 'millstone')
			?.actions.find((a) => a.mode === 'Script');
		expect(Object.fromEntries((script?.cost ?? []).map((l) => [l.id, l.count]))).toEqual(
			costOf('millstone')
		);
	});

	it("uses the Digger Stands' Script cost from the export", () => {
		for (const id of ['clay_zombie_crafter', 'sand_zombie_crafter']) {
			const script = gk2Data.buildables
				.find((b) => b.id === id)
				?.actions.find((a) => a.mode === 'Script');
			expect(Object.fromEntries((script?.cost ?? []).map((l) => [l.id, l.count]))).toEqual(
				costOf(id)
			);
			expect(costOf(id)).toEqual({ wooden_plank: 2, nails_iron: 4 });
		}
	});

	it('offers belts, the Supply Station and Supply Pallet II, from ConveyorPlace or Upgrade', () => {
		expect(costOf('conveyor_cell')).toEqual({ bronze_gear: 1, fabric_flax: 1 });
		expect(costOf('conveyor_splitter')).toEqual({ bronze_gear: 3, fabric_flax: 1 });
		expect(costOf('conveyor_cell_underground')).toEqual({ bronze_gear: 4, fabric_flax: 2 });
		expect(costOf('conveyor_cell_station')).toEqual({
			bronze_gear: 4,
			detail_1_iron: 6,
			wooden_beam: 2
		});
		expect(costOf('conveyor_storage_upgrade')).toEqual({
			wooden_plank: 6,
			wooden_beam: 4,
			nails_iron: 12
		});
		const names = m.targets.filter((t) => t.kind === 'building' && !t.hidden).map((t) => t.name);
		for (const name of [
			'Conveyor Belt',
			'Conveyor Splitter',
			'Underground Conveyor',
			'Supply Station',
			'Supply Pallet II'
		]) {
			expect(names, name).toContain(name);
		}
		// The empty ConveyorPlace duplicate isn't offered: one Conveyor Chest I.
		expect(m.buildings.has('conveyor_chest')).toBe(false);
		expect(names.filter((n) => n === 'Conveyor Chest I')).toHaveLength(1);
	});

	it('keeps conveyor infrastructure off the Stations tab', () => {
		for (const id of ['conveyor_cell', 'conveyor_chest_t1', 'conveyor_storage_t1']) {
			expect(stations[id], id).toBeUndefined();
		}
	});

	it('shows zombie and conveyor buildings in the picker', () => {
		const hidden = (id: string) =>
			m.targets.find((t) => t.kind === 'building' && t.id === id)?.hidden;
		for (const id of [
			'sawmill_wood_crafter',
			'mine_ore_coal_crafter',
			'clay_zombie_crafter',
			'zombie_carousel',
			'conveyor_kitchen_millstone',
			'conveyor_assemblybench_t1',
			'conveyor_bioreactor',
			'conveyor_chest_t1'
		]) {
			expect(hidden(id), id).toBe(false);
		}
		expect(hidden('millstone')).toBe(false);
		expect(hidden('furnace_2')).toBe(false);
	});

	it('pins the counts for this data', () => {
		expect({
			recipes: m.recipes.size,
			stations: m.stations.length,
			items: m.targets.filter((t) => t.kind === 'item').length,
			buildings: m.targets.filter((t) => t.kind === 'building').length
		}).toEqual({ recipes: 431, stations: 59, items: 402, buildings: 180 });
	});
});

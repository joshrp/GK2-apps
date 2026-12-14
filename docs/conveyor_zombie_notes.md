# Conveyors and zombies — decisions

Agreed 2026-12-14, on the `conveyors` branch. This replaces the "Conveyors and zombies are left
out" scope in [calculator_notes.md](calculator_notes.md) and settles the "Review when zombies,
workers or conveyors are added" items in [perk_settings_notes.md](perk_settings_notes.md). Where
they differ, this file wins.

## What the data has

- **69 conveyor crafts** (`conveyor` flag, none `likelyDev`) at 9 crafting stations: Assembly
  bench I/II/III, Smithy I/II, Kitchen I/II, Bioreactor, and `conveyor_woodworkbench` (Rusty Armor
  only).
  - About 15 are a second way to make an item that already has a recipe (Iron Ingot, Brick,
    Glass, Lens, Iron Kit I, Wooden Kit I, Building Kit I, Furniture Kit I, Fabric, Stone Kit).
  - About 30 make items only conveyors make: Tableware, Clay Molds, Iron Kit II, Engineering Kit,
    Crate, Marble Kit, Wooden Kit II, Zombie Power, Zombie Mechanism and the "Supply: …" boxes.
  - Supply: Vegetables, Supply: Wine and Supply: Preserves I/II have 3–6 crafts each (one per
    vegetable or tier).
  - No conveyor craft uses fuel (`fire`); the Smithy crafts take Coal as an ordinary input.
  - Five read a worker perk: Fabric, Supply: Fabric, Supply: Clothes I/II
    (`WorkerPar("zperk_tailor")`) and Supply: Flour Sack (`WorkerPar("zperk_miller")`).
- **Conveyor infrastructure:** belts, splitter, underground conveyor, Supply Station, Conveyor
  Chest I/II, Supply Pallet I/II, Porter Station, Factory Lantern, and the station add-ons
  (Assembly bench: Auto-hammer, Spinning wheel, Drill press, Sewing machine, Lathe; Smithy:
  Hammer, Bellows, Press, Grindstone; Kitchen: Millstone, Sealing Machine, Stove). No craft names
  an add-on, so the data doesn't say which crafts need one.
- **Zombie crafts:** six make a raw resource with no inputs: Stone, Marble (two stations each),
  Log + 2 Stick, Iron Ore + 2 Coal (+ a chance Gem), Clay, Sand. None reads a perk. Also Zombie
  Carousel Repairing (no output) and `corpse_zombie_transition` (auto, no output).
- **Zombie buildings:** Zombie Supplier Station (two), Zombie Carousel, Zombie Supply Porter,
  Clay Digger Stand, Sand Digger Stand, plus the buildings unlocked by the 12 "Zombie …" techs
  (e.g. Lumberjack stand).
- **Worker perks:** `WorkerPar` is used for 21 perks across ordinary crafts too (Blacksmith,
  Cook, Carpenter, …). The data doesn't say which crafts a zombie can be put on.

## Decisions

1. **Conveyor recipes are always offered; owned stations decide.** No "Use conveyor recipes"
   setting. The default recipe stays as it is (the chosen one, else the first at a station you
   own or are building, else the first), except that the last fallback prefers a non-conveyor
   recipe, so nothing changes until a conveyor station is ticked or built.
2. **Zombies are part of this work.** Zombie crafts and stations are added alongside the
   conveyor ones (Zombie Power and Zombie Mechanism included). Details still to agree; see Open.
3. **Zombie levels are needed.** `WorkerPar` will read a zombie's level where a zombie does the
   craft. How this works in the UI needs its own plan before it's built; see Open.
4. **"Supply: …" items are shown** in the target picker like any other crafted item.
5. **Crafts with several versions** (e.g. Supply: Vegetables) use the existing recipe dropdown,
   with the choice saved per item.
6. **Stations tab and picker** show the conveyor crafting stations and the infrastructure: belts,
   chests and add-ons.
7. **Footer:** "Conveyors and Zombies are not included at this time" is removed once the first
   usable version of this work is in. The Perks footnote ("Only your character's perk levels are
   used…") is updated when zombie levels are added.

## Open (to agree before the step that needs it)

- **Zombie levels UX** (decision 3): where levels are entered (per zombie, per station, or one
  zombie level per perk), and how a step knows whether you or a zombie does it. Needs a plan.
- **Zombie source crafts in the plan:** with no inputs, a step like "Stone at Stone quarry" would
  have nothing under it. Whether they're offered by the same owned-station rule as conveyors.
- **Infrastructure as targets or stations:** belts, chests and pallets aren't crafting stations.
  Whether they're picker targets only (with build costs), or also listed on the Stations tab.
- **Add-ons:** whether they're shown as plain buildings, or linked to the crafts that need them
  (the data has no link; it would be a hand-kept list like the station fixes).
- **Zombie buildings in the picker:** currently hidden (shown with Show hidden). Presumably shown
  now, like the conveyor ones.

## Build plan

Each step ends with tests, all three checks passing, and a stop to check in.

1. Branch `conveyors` from `main`, and these notes. *(this step)*
2. Model: let conveyor crafts and zombie crafts through `isUsableCraft` and the hidden rule in
   `src/lib/calc/model.ts`, and through `src/lib/perks/perks.ts`. Tests: a conveyor-only item has
   a recipe, Iron Ingot gains a second producer, Coal is an ordinary input.
3. Default recipe: non-conveyor first when no conveyor station is owned or being built; check the
   recipe labels tell look-alikes apart (the two conveyor Wooden Kit I recipes).
4. Stations tab: conveyor and zombie stations with build costs and locations; "Build this".
5. Infrastructure: belts, chests and add-ons, per the Open item above.
6. Perks: conveyor crafts in the Tailor and Miller Affects lists.
7. Zombie levels: plan first (Open), then build; update the Perks footnote.
8. UI pass in the browser; remove the footer once the first version is usable.

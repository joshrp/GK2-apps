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

### Stations (agreed 2026-12-14, step 4)

8. **Conveyor recipes are listed after the normal ones** for each item (game order within
   each), so the dropdown shows the normal recipe first and it is the default when no station
   decides. In the game order the conveyor recipe came first for 13 items (Iron Ingot, Brick,
   Glass, …).
9. **Zombie recipes are used only when one of their stations is ticked** on the Stations tab.
   Until then Stone, Marble, Log, Stick, Iron Ore, Coal, Clay and Sand stay Required items
   (gather / buy). Once ticked, the item is a step at that station with nothing under it, and
   the zombie recipe joins the dropdown.
10. **Zombie quarries** (Zombie Stone Quarry ×2, Zombie Marble Quarry ×2) aren't buildings in the
    export: location and build cost Unknown, like Locked door. Each pair shows as two rows with
    the same name.
11. **Digger Stands** (Clay, Sand) use their Script cost, 2 Wooden Plank + 4 Iron Nails, as their
    build cost (kept in `KNOWN_STATION_COSTS`, like the home Millstone).
12. **Zombie buildings are shown** in the target picker, like conveyor ones.
13. **Rusty Armor's station** (`conveyor_woodworkbench`, "Assembly bench") isn't a building in
    the export: location and build cost Unknown.

### Infrastructure (agreed 2026-12-14, step 5)

14. **Build cost from other actions.** A building's cost is its Place cost; where it has none,
    a ConveyorPlace or Upgrade cost that isn't empty. This adds Conveyor Belt, Conveyor
    Splitter, Underground Conveyor, Supply Station (ConveyorPlace) and Supply Pallet II
    (Upgrade, the upgrade cost only) to the picker. `conveyor_chest`, an empty ConveyorPlace
    copy of Conveyor Chest I, is left out.
15. **Picker only.** Belts, chests, pallets, lanterns and add-ons are picker targets with build
    costs. They aren't listed on the Stations tab, which stays "where a craft is done".
16. **Add-ons are to be linked to the crafts that need them by hand** (the data has no link),
    from a list supplied from the game. Not built yet; see Open.

### Perks (step 6)

17. **Conveyor crafts are in the Affects lists**, after the normal ones, as in the recipe
    dropdowns: Miller is "Flour, Supply: Flour Sack"; Tailor is "Flax Thread, Fabric, Supply:
    Fabric, Supply: Clothes I, Supply: Clothes II" (the two Fabric crafts listed once). Still
    the same 19 perks. Zombie crafts read no perk.

### Zombie levels (agreed 2026-12-14, step 7 plan)

What the data has: `WorkerPar("x")` is the level of whoever does the craft; `PPar("x")` is always
the character. Of the 19 perks on the Perks tab, Fireman and Cremator are read only by `PPar`.
The export names 58 zombie traits (Novice Blacksmith, Master Blacksmith, Logger, …), but recipe
amounts read only three of them (Tailor, Miller, Magpie's Eye); every other `WorkerPar` reads
the character's perk ids (`perk_blacksmith`, …). How a trait becomes a level isn't in the data,
so zombie levels are entered by hand.

18. **Each zombie has its own levels**, and is known by its name.
19. **Who does a craft is decided by the station:** conveyor stations (Assembly bench I–III,
    Smithy I/II, Kitchen I/II, Bioreactor) and zombie stations are zombie-run; every other
    station is you. Nothing else to set.
20. **One zombie per station,** chosen on the Stations tab: a "Worked by" dropdown of your
    zombies' names on each zombie-run station you have ticked.
21. **A new Zombies tab** after Perks: one row per zombie with its name, a level box per perk,
    "Add zombie" and remove (×). Saved in browser storage.
22. **No zombie assigned:** a zombie-run step uses level 0, and shows an amber "No zombie" flag
    under the station, like "Not built".

Details (proposed and agreed 2026-12-14):
- Zombies tab columns: the perks a zombie can use, i.e. the Perks tab's perks read by
  `WorkerPar` (17: all but Fireman and Cremator). Same level rules as the Perks tab (whole
  number, 0 or more, red border when invalid).
- Names: required, unique (any case). Renaming keeps station assignments; removing a zombie
  clears them, with the same inline confirm as Reset on the Perks tab.
- `PPar` always reads your levels, even on a zombie-run step; `WorkerPar` reads the zombie's.
- A recipe at several stations (Smithy I or Smithy II) uses the zombie of the first of them you
  have ticked.
- The "No zombie" flag shows only where the step's amounts read a `WorkerPar` perk (so not on
  the zombie quarries, whose crafts read none). A zombie-run step names its zombie next to the
  station, e.g. "Smithy I · Grumbles".
- Perks tab footnote becomes: "Your levels apply to crafts you do. Crafts at conveyor and
  zombie stations use the levels of the zombie working there (Zombies tab)."
- Storage keys: `gk2calc.zombies` (names and levels) and `gk2calc.stationWorkers` (station →
  zombie), each with the usual cleanup warning.

Build order for step 7, each with tests, the three checks and a check-in:
- 7a. Formula and planner: `WorkerPar` reads a separate set of worker levels; zombie-run steps
  use the assigned zombie's levels, or 0 with the "No zombie" flag. No UI yet. *(done)*
- 7b. Zombies store and Zombies tab. *(done)* Each zombie also has a hidden id (`z1`, `z2`, …),
  so a rename keeps its stations. New zombies are named "Zombie 1", "Zombie 2", … with the name
  selected for typing over. Remove asks inline ("Remove Grumbles?"); Esc cancels.
- 7c. "Worked by" on the Stations tab. *(done)* Stations carry `zombieRun` (a conveyor or
  zombie recipe runs there: 9 conveyor and 8 zombie stations). The dropdown ("No zombie" plus
  your zombies) shows only on those stations once ticked; with no zombies yet the cell says
  "Add zombies on the Zombies tab". Saved by zombie id; a choice naming a removed zombie counts
  as none. The planner gets the choices by zombie name.
- 7d. Steps: zombie name by the station and the "No zombie" flag; Perks footnote; recipe
  dropdown labels use the zombie's levels. *(done)* The zombie's name follows the station it
  works ("Assembly bench I · Grumbles"). "No zombie" sits where "Not built" does (under the
  stations; under the item on phones) and isn't shown alongside "Not built", as a station you
  don't have can't be given a zombie. Each recipe option carries the levels its `WorkerPar`
  reads, so Supply: Fabric reads "16 Flax → 3" with a Tailor 2 zombie.

## Open (to agree before the step that needs it)

- **Add-on links** (decision 16): which crafts need which add-on, from the game, and how a step
  shows it (e.g. under the station, and whether a missing add-on is flagged like "Not built").

## Build plan

Each step ends with tests, all three checks passing, and a stop to check in.

Steps 1–6, 7a–7c are done and merged into `main` (2026-12-14); 7d is done on `conveyors`;
step 8 is done on `conveyors`:
- The footer "Conveyors and Zombies are not included at this time" is removed.
- Phones: the five tabs don't fit, so the tab bar scrolls sideways on its own (no scrollbar);
  choosing a tab scrolls it fully into view. Before, the whole page scrolled sideways.
- Steps: "· Grumbles" stays on one line with its station.
- Perks tab heading is "Your perk levels".
- Seen and left as they are (agreed 2026-12-14): the phone Stations tab's "Worked by"
  dropdown has no label; Rusty Armor's "Assembly bench" (`conveyor_woodworkbench`) reads like
  a fourth Assembly bench, as that's its name in the data. Not yet raised: below about 900 px
  wide, the long conveyor recipe labels ("… · Assembly bench I or Assembly bench II or
  Assembly bench III") widen the Steps table so it scrolls sideways.

1. Branch `conveyors` from `main`, and these notes.
2. Model: let conveyor crafts and zombie crafts through `isUsableCraft` and the hidden rule in
   `src/lib/calc/model.ts`, and through `src/lib/perks/perks.ts`. Tests: a conveyor-only item has
   a recipe, Iron Ingot gains a second producer, Coal is an ordinary input.
3. Default recipe: non-conveyor first when no conveyor station is owned or being built; check the
   recipe labels tell look-alikes apart (the two conveyor Wooden Kit I recipes).
4. Stations tab: conveyor and zombie stations with build costs and locations; "Build this".
5. Infrastructure: belts, chests and add-ons, per the Open item above.
6. Perks: conveyor crafts in the Tailor and Miller Affects lists.
7. Zombie levels: planned (decisions 18–22), built as 7a–7d.
8. UI pass in the browser; remove the footer once the first version is usable.

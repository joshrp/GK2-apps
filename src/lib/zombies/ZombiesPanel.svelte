<script lang="ts">
import { onMount, tick } from 'svelte';
import { parseLevelInput } from '#lib/perks/levels';
import { stationWorkers } from '#lib/stations/stationWorkers.svelte';
import { type Gear, type NameProblem, workerPerks, zombieStore } from './zombies.svelte';

onMount(() => zombieStore.load());

/** Tick-box columns at the start of each row. */
const GEAR: { id: Gear; label: string }[] = [
	{ id: 'armor', label: 'Armor' },
	{ id: 'bow', label: 'Battle Bow' }
];

const NAME_MESSAGES: Record<NameProblem, string> = {
	empty: 'Enter a name.',
	taken: 'Another zombie has this name.'
};

/** Name fields holding text that can't be used (not saved), by zombie id. */
let nameErrors: Record<string, NameProblem> = $state({});
/** Level fields holding text that isn't a valid level (not saved), by `zombieId:perkId`. */
let invalid: Record<string, boolean> = $state({});

const invalidLevelIn = (id: string) => workerPerks.some((p) => invalid[`${id}:${p.id}`]);

/** Shows the saved name unless the field already holds it, so typing is never overwritten. */
function showSavedName(id: string) {
	return (input: HTMLInputElement) => {
		const name = zombieStore.get(id)?.name ?? '';
		if (input.value.trim() !== name && !nameErrors[id]) input.value = name;
	};
}

function showSavedLevel(id: string, perk: string) {
	return (input: HTMLInputElement) => {
		const level = zombieStore.get(id)?.levels[perk] ?? 0;
		if (parseLevelInput(input.value) !== level) input.value = String(level);
	};
}

function onNameInput(id: string, text: string) {
	const problem = zombieStore.rename(id, text);
	if (problem) nameErrors[id] = problem;
	else delete nameErrors[id];
}

function onLevelInput(id: string, perk: string, text: string) {
	const level = parseLevelInput(text);
	invalid[`${id}:${perk}`] = level === null;
	if (level !== null) zombieStore.setLevel(id, perk, level);
}

/** A new zombie's name field gets focus, with its text selected for typing over. */
let focusId: string | null = null;

function addZombie() {
	focusId = zombieStore.add().id;
}

const focusIfNew = (id: string) => (input: HTMLInputElement) => {
	if (focusId !== id) return;
	focusId = null;
	input.focus();
	input.select();
};

/** Zombie whose removal is being asked about inline; one at a time. */
let confirmingRemove: string | null = $state(null);

/** Closes the question; focus goes back to the × (Cancel) or to Add zombie (Remove). */
async function closeRemoveConfirm(id: string, doRemove: boolean) {
	confirmingRemove = null;
	if (doRemove) {
		zombieStore.remove(id);
		stationWorkers.clearZombie(id);
		delete nameErrors[id];
		for (const p of workerPerks) delete invalid[`${id}:${p.id}`];
	}
	await tick();
	document.getElementById(doRemove ? 'add-zombie' : `remove-${id}`)?.focus();
}

const cancelOnEscape = (id: string) => (e: KeyboardEvent) => {
	if (e.key === 'Escape') closeRemoveConfirm(id, false);
};

const focusOnMount = (el: HTMLElement) => el.focus();
</script>

<h2>Zombies</h2>

{#if zombieStore.warnings.length > 0}
	<div class="warning" role="status">
		<svg class="warning-icon" viewBox="0 0 24 24" aria-hidden="true">
			<path d="M12 3 2 21h20L12 3Z" />
			<path d="M12 10v5M12 18v.01" />
		</svg>
		<div class="warning-text">
			{#each zombieStore.warnings as message}
				<p>{message}</p>
			{/each}
		</div>
		<button
			class="dismiss"
			type="button"
			aria-label="Dismiss"
			onclick={() => zombieStore.dismissWarnings()}>×</button
		>
	</div>
{/if}

<p class="intro">
	Each zombie's perk levels are used for the crafts at the conveyor or zombie station it works.
</p>

{#if zombieStore.zombies.length === 0}
	<p class="empty">No zombies yet.</p>
{:else}
	<div class="scroll">
		<table>
			<thead>
				<tr>
					<th scope="col">Location</th>
					{#each GEAR as gear (gear.id)}
						<th class="gear-col" scope="col">{gear.label}</th>
					{/each}
					<th class="name-col" scope="col">Name</th>
					{#each workerPerks as perk (perk.id)}
						<th scope="col">{perk.name}</th>
					{/each}
					<th scope="col"><span class="visually-hidden">Remove</span></th>
				</tr>
			</thead>
			<tbody>
				{#each zombieStore.zombies as zombie (zombie.id)}
					<tr>
						<td>
							<input
								class="location"
								type="text"
								aria-label="{zombie.name} Location"
								value={zombie.location}
								oninput={(e) => zombieStore.setLocation(zombie.id, e.currentTarget.value)}
							/>
						</td>
						{#each GEAR as gear (gear.id)}
							<td class="gear-col">
								<input
									class="gear"
									type="checkbox"
									aria-label="{zombie.name} {gear.label}"
									checked={zombie[gear.id]}
									onchange={(e) => zombieStore.setGear(zombie.id, gear.id, e.currentTarget.checked)}
								/>
							</td>
						{/each}
						<td class="name-col">
							<input
								id="name-{zombie.id}"
								class="name"
								type="text"
								aria-label="Name"
								aria-invalid={nameErrors[zombie.id] ? 'true' : undefined}
								aria-describedby={nameErrors[zombie.id] ? `name-error-${zombie.id}` : undefined}
								oninput={(e) => onNameInput(zombie.id, e.currentTarget.value)}
								{@attach showSavedName(zombie.id)}
								{@attach focusIfNew(zombie.id)}
							/>
						</td>
						{#each workerPerks as perk (perk.id)}
							<td>
								<input
									class="level"
									type="number"
									min="0"
									step="1"
									aria-label="{zombie.name} {perk.name}"
									aria-invalid={invalid[`${zombie.id}:${perk.id}`] ? 'true' : undefined}
									oninput={(e) => onLevelInput(zombie.id, perk.id, e.currentTarget.value)}
									{@attach showSavedLevel(zombie.id, perk.id)}
								/>
							</td>
						{/each}
						<td class="remove-col">
							{#if confirmingRemove === zombie.id}
								<span class="confirm" role="group" aria-labelledby="remove-question-{zombie.id}">
									<span id="remove-question-{zombie.id}">Remove {zombie.name}?</span>
									<button
										class="button"
										type="button"
										onclick={() => closeRemoveConfirm(zombie.id, true)}
										onkeydown={cancelOnEscape(zombie.id)}>Remove</button
									>
									<button
										class="button"
										type="button"
										onclick={() => closeRemoveConfirm(zombie.id, false)}
										onkeydown={cancelOnEscape(zombie.id)}
										{@attach focusOnMount}>Cancel</button
									>
								</span>
							{:else}
								<button
									id="remove-{zombie.id}"
									class="dismiss"
									type="button"
									aria-label="Remove {zombie.name}"
									onclick={() => (confirmingRemove = zombie.id)}>×</button
								>
							{/if}
						</td>
					</tr>
					{#if nameErrors[zombie.id] || invalidLevelIn(zombie.id)}
						<tr class="error-row">
							<td colspan={GEAR.length + workerPerks.length + 3}>
								{#if nameErrors[zombie.id]}
									<p class="error" id="name-error-{zombie.id}">
										{NAME_MESSAGES[nameErrors[zombie.id]]}
									</p>
								{/if}
								{#if invalidLevelIn(zombie.id)}
									<p class="error">Enter a whole number, 0 or more.</p>
								{/if}
							</td>
						</tr>
					{/if}
				{/each}
			</tbody>
		</table>
	</div>
{/if}

<button id="add-zombie" class="button add" type="button" onclick={addZombie}>Add zombie</button>

<style>
	h2 {
		font-size: var(--font-size-lg);
		margin: 0 0 var(--space-2);
	}

	.intro,
	.empty {
		margin: 0 0 var(--space-3);
	}

	.warning {
		display: flex;
		align-items: flex-start;
		gap: var(--space-2);
		max-width: var(--panel-width);
		margin-bottom: var(--space-3);
		padding: var(--space-2) var(--space-3);
		background: var(--color-field);
		border: 1px solid var(--color-warning);
		border-radius: var(--radius);
	}

	.warning-icon {
		flex: none;
		width: 16px;
		height: 16px;
		margin-top: 1px;
		fill: none;
		stroke: var(--color-warning);
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.warning-text {
		flex: 1;
	}

	.warning-text p {
		margin: 0;
	}

	.warning-text p + p {
		margin-top: var(--space-1);
	}

	.scroll {
		/* Also the containing block for .visually-hidden, so it can't widen the page. */
		position: relative;
		overflow-x: auto;
	}

	table {
		border-collapse: collapse;
	}

	th {
		padding: var(--space-1) var(--space-2);
		font-weight: 500;
		font-size: var(--font-size-sm);
		text-align: left;
		vertical-align: bottom;
		line-height: 1.3;
		min-width: 72px;
		border-bottom: 1px solid var(--color-line);
	}

	td {
		padding: var(--space-2);
		border-bottom: 1px solid var(--color-line);
		vertical-align: middle;
	}

	/*
	 * Once scrolled sideways past it, the name sticks at the left edge, over the columns before
	 * it, so the perk columns always show whose they are without pinning wide columns on phones.
	 */
	.name-col {
		position: sticky;
		left: 0;
		z-index: 1;
		background: var(--color-bg);
	}

	.gear-col {
		width: 64px;
		min-width: 64px;
		max-width: 64px;
		box-sizing: border-box;
		text-align: center;
	}

	.gear {
		width: 16px;
		height: 16px;
		margin: 0;
		accent-color: var(--color-focus);
		cursor: pointer;
	}

	.error-row td {
		padding-top: 0;
	}

	.name,
	.location,
	.level {
		height: 28px;
		padding: 0 var(--space-2);
		background: var(--color-field);
		border: 1px solid var(--color-line);
		border-radius: var(--radius);
		color: var(--color-text);
		font: inherit;
	}

	.name,
	.location {
		width: 150px;
	}

	.level {
		width: 64px;
		padding-right: var(--space-1);
	}

	.level::-webkit-inner-spin-button {
		margin-left: 2px;
	}

	.name:focus,
	.location:focus,
	.level:focus {
		outline: none;
		border-color: var(--color-focus);
	}

	.name[aria-invalid='true'],
	.level[aria-invalid='true'],
	.name[aria-invalid='true']:focus,
	.level[aria-invalid='true']:focus {
		border-color: var(--color-error);
	}

	.error {
		margin: 0;
		font-size: var(--font-size-sm);
	}

	.remove-col {
		white-space: nowrap;
	}

	.confirm {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
	}

	.button {
		padding: var(--space-1) var(--space-3);
		background: var(--color-field);
		border: 1px solid var(--color-line);
		border-radius: var(--radius);
		color: var(--color-text);
		font: inherit;
		cursor: pointer;
	}

	.add {
		margin-top: var(--space-3);
	}

	.dismiss {
		flex: none;
		padding: 0 var(--space-1);
		background: none;
		border: 1px solid transparent;
		border-radius: var(--radius);
		color: var(--color-text);
		font-size: var(--font-size-lg);
		line-height: 1;
		cursor: pointer;
	}

	.button:focus-visible,
	.dismiss:focus-visible {
		outline: none;
		border-color: var(--color-focus);
	}

	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>

<script lang="ts">
import DaysPanel from '#lib/days/DaysPanel.svelte';
import PerkPanel from '#lib/perks/PerkPanel.svelte';
import PlanView from '#lib/plan/PlanView.svelte';
import StationsPanel from '#lib/stations/StationsPanel.svelte';
import TargetPicker from '#lib/targets/TargetPicker.svelte';
import ZombiesPanel from '#lib/zombies/ZombiesPanel.svelte';

const tabs = [
	{ id: 'calculator', label: 'Calculator' },
	{ id: 'days', label: 'Days' },
	{ id: 'stations', label: 'Stations' },
	{ id: 'perks', label: 'Perks' },
	{ id: 'zombies', label: 'Zombies' }
] as const;

type TabId = (typeof tabs)[number]['id'];

let current: TabId = $state('calculator');

/** Left/Right (wrapping), Home and End move between tabs, as in the ARIA tabs pattern. */
function onTabKeydown(e: KeyboardEvent, index: number) {
	const count = tabs.length;
	const moves: Record<string, number> = {
		ArrowRight: (index + 1) % count,
		ArrowLeft: (index - 1 + count) % count,
		Home: 0,
		End: count - 1
	};
	const next = moves[e.key];
	if (next === undefined) return;
	e.preventDefault();
	select(tabs[next].id);
	document.getElementById(`tab-${current}`)?.focus();
}

/** Shows a tab's panel and scrolls the tab fully into view, if the tab bar scrolls (phones). */
function select(id: TabId) {
	current = id;
	document.getElementById(`tab-${id}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
</script>

<div class="page">
	<header class="header">
		<div class="tabs" role="tablist" aria-label="Sections">
			{#each tabs as tab, i (tab.id)}
				<button
					id="tab-{tab.id}"
					class="tab"
					type="button"
					role="tab"
					aria-selected={current === tab.id}
					aria-controls="panel-{tab.id}"
					tabindex={current === tab.id ? 0 : -1}
					onclick={() => select(tab.id)}
					onkeydown={(e) => onTabKeydown(e, i)}>{tab.label}</button
				>
			{/each}
		</div>
	</header>

	<main class="main">
		<div
			id="panel-calculator"
			role="tabpanel"
			aria-labelledby="tab-calculator"
			hidden={current !== 'calculator'}
		>
			<TargetPicker />
			<PlanView />
		</div>
		<div id="panel-days" role="tabpanel" aria-labelledby="tab-days" hidden={current !== 'days'}>
			<DaysPanel />
		</div>
		<div
			id="panel-stations"
			role="tabpanel"
			aria-labelledby="tab-stations"
			hidden={current !== 'stations'}
		>
			<StationsPanel />
		</div>
		<div
			id="panel-perks"
			class="perks"
			role="tabpanel"
			aria-labelledby="tab-perks"
			hidden={current !== 'perks'}
		>
			<PerkPanel />
		</div>
		<div
			id="panel-zombies"
			role="tabpanel"
			aria-labelledby="tab-zombies"
			hidden={current !== 'zombies'}
		>
			<ZombiesPanel />
		</div>
	</main>
</div>

<style>
	.page {
		display: flex;
		flex-direction: column;
		min-height: 100vh;
	}

	.header {
		position: sticky;
		top: 0;
		z-index: 10;
		background: var(--color-panel);
		border-bottom: 1px solid var(--color-line);
		padding: 0 var(--space-4);
	}

	/*
	 * On narrow screens the tabs don't all fit: the tab bar scrolls sideways, not the page. It
	 * overlaps the header's bottom border (not the tabs, which it would clip), so the chosen tab's
	 * underline covers the border. No scrollbar: it would sit over the underline.
	 */
	.tabs {
		display: flex;
		gap: var(--space-1);
		margin-bottom: -1px;
		overflow-x: auto;
		scrollbar-width: none;
	}

	.tab {
		flex: none;
	}

	.tab {
		white-space: nowrap;
		padding: var(--space-3) var(--space-4);
		background: none;
		border: 1px solid transparent;
		border-bottom: 2px solid transparent;
		color: var(--color-text);
		font: inherit;
		font-size: var(--font-size-lg);
		cursor: pointer;
	}

	.tab[aria-selected='true'] {
		border-bottom-color: var(--color-text);
		font-weight: 500;
	}

	.tab:focus-visible {
		outline: none;
		border-color: var(--color-focus);
		border-radius: var(--radius) var(--radius) 0 0;
	}

	.main {
		flex: 1;
		padding: var(--space-4);
	}

	.perks {
		max-width: var(--panel-width);
	}
</style>

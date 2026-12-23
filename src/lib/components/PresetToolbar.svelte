<script lang="ts">
	import type { FieldPreset, OrderSearch, PickupMode, PlannerMode, RobotPreset } from '../types';

	let {
		fields, robots, fieldId, robotId, mode, pickupMode, plannerOptions, pickupOptions, showBeamWidth, beamWidth, beamWidthLimits, onBeamWidth,
		showOrderCount, showSweepWidth, orderCount, onOrderCount, orderSearch, orderSearchOptions, onOrderSearch, onField, onRobot, onPlanner, onPickupMode, onAddField, onAddRobot, onRun, onStop, running
	}: {
		fields: FieldPreset[];
		robots: RobotPreset[];
		fieldId: string;
		robotId: string;
		mode: PlannerMode;
		pickupMode: PickupMode;
		plannerOptions: readonly { value: PlannerMode; label: string }[];
		pickupOptions: readonly { value: PickupMode; label: string }[];
		showBeamWidth: boolean;
		beamWidthLimits: { min: number; max: number };
		beamWidth: number;
		onBeamWidth: (width: number) => void;
		showOrderCount: boolean;
		showSweepWidth: boolean;
		orderCount: number;
		onOrderCount: (count: number) => void;
		orderSearch: OrderSearch;
		orderSearchOptions: readonly { value: OrderSearch; label: string }[];
		onOrderSearch: (cost: OrderSearch) => void;
		onField: (id: string) => void;
		onRobot: (id: string) => void;
		onPlanner: (mode: PlannerMode) => void;
		onPickupMode: (mode: PickupMode) => void;
		onAddField: () => void;
		onAddRobot: () => void;
		onRun: () => void;
		onStop: () => void;
		running: boolean;
	} = $props();

	function choosePreset(select: HTMLSelectElement, current: string, choose: (id: string) => void, add: () => void) {
		if (select.value === 'new') {
			select.value = current;
			add();
		} else {
			choose(select.value);
		}
	}
</script>

<div class={["toolbar", { "with-order-cost": showOrderCount }]}>
	<div class="control">
		<label for="field-preset">Field</label>
		<div class="control-row">
			<select id="field-preset" value={fieldId} onchange={(event) => choosePreset(event.currentTarget, fieldId, onField, onAddField)}>
				{#each fields as preset (preset.id)}<option value={preset.id}>{preset.name}</option>{/each}
				{#if !fields.some(({ id }) => id === fieldId)}<option value={fieldId}>New field (unsaved)</option>{/if}
				<option value="new">+ Add new field…</option>
			</select>
		</div>
	</div>
	<div class="control">
		<label for="robot-preset">Robot</label>
		<div class="control-row">
			<select id="robot-preset" value={robotId} onchange={(event) => choosePreset(event.currentTarget, robotId, onRobot, onAddRobot)}>
				{#each robots as preset (preset.id)}<option value={preset.id}>{preset.name}</option>{/each}
				{#if !robots.some(({ id }) => id === robotId)}<option value={robotId}>New robot (unsaved)</option>{/if}
				<option value="new">+ Add new robot…</option>
			</select>
		</div>
	</div>
	<div class="control">
		<div class="control-labels">
			<label for="pickup-mode">Pickup order</label>
			{#if showOrderCount}<label for="order-count">Top K</label>{/if}
		</div>
		<div class="control-row">
			<select id="pickup-mode" value={pickupMode} onchange={(event) => onPickupMode(event.currentTarget.value as PickupMode)}>
				{#each pickupOptions as { value, label } (value)}<option {value}>{label}</option>{/each}
			</select>
			{#if showOrderCount}
				<input id="order-count" class="numeric-control" type="number" aria-label="Top K ball orders" title="Top K ball orders" value={orderCount}
					min="1" step="1" onchange={(event) => {
						onOrderCount(event.currentTarget.valueAsNumber);
						event.currentTarget.value = String(orderCount);
					}} />
			{/if}
		</div>
	</div>
	{#if showOrderCount}
		<div class="control">
			<div class="control-labels">
				<label for="order-search">Order search</label>
				{#if showSweepWidth}<label for="sweep-width">Width</label>{/if}
			</div>
			<div class="control-row">
				<select id="order-search" value={orderSearch} onchange={(event) => onOrderSearch(event.currentTarget.value as OrderSearch)}>
					{#each orderSearchOptions as { value, label } (value)}<option {value}>{label}</option>{/each}
				</select>
				{#if showSweepWidth}
					<input id="sweep-width" class="numeric-control" type="number" aria-label="Sweep beam width" value={beamWidth}
						min={beamWidthLimits.min} max={beamWidthLimits.max} step="1" onchange={(event) => {
							onBeamWidth(event.currentTarget.valueAsNumber);
							event.currentTarget.value = String(beamWidth);
						}} />
				{/if}
			</div>
		</div>
	{/if}
	<div class="control">
		<label for="planner">Planner</label>
		<div class="control-row">
		<select id="planner" value={mode} onchange={(event) => onPlanner(event.currentTarget.value as PlannerMode)}>
			{#each plannerOptions as { value, label } (value)}<option {value}>{label}</option>{/each}
		</select>
		{#if showBeamWidth}
			<input class="numeric-control" type="number" aria-label="Beam width K" title="Beam width K" value={beamWidth}
				min={beamWidthLimits.min} max={beamWidthLimits.max} step="1" onchange={(event) => {
					onBeamWidth(event.currentTarget.valueAsNumber);
					event.currentTarget.value = String(beamWidth);
				}} />
		{/if}
		</div>
	</div>
	<button class="primary run" onclick={running ? onStop : onRun}>
		<svg viewBox="0 0 20 20" aria-hidden="true"><path d={running ? 'M5 5h10v10H5z' : 'M6 4l10 6-10 6z'} /></svg>
		{running ? 'Stop' : 'Run'}
	</button>
</div>

<style>
	.toolbar { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)) auto; align-items: end; gap: 14px; margin-bottom: 16px; }
	.toolbar.with-order-cost { grid-template-columns: repeat(5, minmax(0, 1fr)) auto; }
	.control { display: grid; gap: 5px; min-width: 0; }
	.control label { color: #c2cbda; font-size: 12px; font-weight: 650; }
	.control-labels { display: flex; justify-content: space-between; }
	.control-row { display: flex; min-width: 0; gap: 5px; }
	select, .numeric-control { color: #e7edf7; border: 1px solid #394354; border-radius: 7px; background: #202734; }
	select { min-width: 0; width: 100%; height: 38px; padding: 0 8px; font-size: 13px; text-overflow: ellipsis; }
	.run { display: flex; justify-content: center; align-items: center; gap: 5px; min-height: 38px; padding: 0 14px; font-size: 13px; }
	.numeric-control { width: 49px; padding: 0 4px; font-size: 13px; }
	.run svg { width: 16px; fill: currentColor; }
	@media (max-width: 800px) {
		.toolbar, .toolbar.with-order-cost { grid-template-columns: 1fr 1fr; gap: 8px; }
		.run { justify-self: stretch; grid-column: 1 / -1; }
	}
</style>

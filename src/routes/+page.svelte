<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { asset } from '$app/paths';
	import FieldView from '$lib/components/FieldView.svelte';
	import PresetEditor from '$lib/components/PresetEditor.svelte';
	import PresetToolbar from '$lib/components/PresetToolbar.svelte';
	import ProposalList from '$lib/components/ProposalList.svelte';
	import ReplayBar from '$lib/components/ReplayBar.svelte';
	import SplineEditor from '$lib/components/SplineEditor.svelte';
	import type { OrderSearch, PickupMode, PlannerMode, PresetKind } from '$lib/types';
	import { createWorkspace } from '$lib/workspace.svelte';

	const plannerOptions: { value: PlannerMode; label: string }[] = [
		{ value: 'spline', label: 'Hermite spline' },
		{ value: 'beam', label: 'Segmentation beam' }
	];
	const pickupOptions: { value: PickupMode; label: string }[] = [
		{ value: 'shortest-four', label: 'Shortest four' },
		{ value: 'ordered', label: 'Field order' }
	];
	const orderSearchOptions: { value: OrderSearch; label: string }[] = [
		{ value: 'drive-turn', label: 'Drive + turn' },
		{ value: 'distance', label: 'Distance only' },
		{ value: 'intake-sweep', label: 'Intake sweep beam' }
	];
	const fieldDisplay = {
		fieldSize: 144,
		ballDiameter: 2.8,
		imageSrc: asset('/fields/biobuzz-dark.webp'),
		fieldLabel: 'BioBuzz field with movable robot and balls'
	};
	const newBallPosition = { x: fieldDisplay.fieldSize / 2, y: fieldDisplay.fieldSize / 2 };
	const presetLimits = { nameLength: 60, minBalls: 1, minRobotDimension: 0.01 };
	const splineLimits = { headingSamples: { min: 4, max: 60 }, handleScale: { min: 0.01, max: 2 } };
	const beamWidthLimits = { min: 1, max: 128 };

	const workspace = createWorkspace(beamWidthLimits, 3);
	const { replay } = workspace;
	const usingSweep = $derived(workspace.pickupMode === 'shortest-four' && workspace.orderSearch === 'intake-sweep');
	let editorKind = $state<PresetKind | 'spline'>('field');
	let showSplineControls = $state(false);
	let showRobotPath = $state(true);
	let showIntakePath = $state(false);
	let showIntakeWaypoints = $state(true);

	function choosePlanner(mode: PlannerMode) {
		if (mode === 'spline') editorKind = 'spline';
		else if (editorKind === 'spline') editorKind = 'field';
		workspace.choosePlanner(mode);
	}

	onMount(workspace.restore);
	onDestroy(workspace.dispose);
</script>

<svelte:head>
	<title>BioBuzz Pathing Lab</title>
	<meta name="description" content="Plan and replay ball pickups on the BioBuzz field." />
</svelte:head>

<header class="topbar">
	<div class="brand">
		<svg viewBox="0 0 32 32" aria-hidden="true">
			<path d="M8 22l8-12 8 12M8 22h16" fill="none" stroke="currentColor" stroke-width="1.6" />
			<circle cx="8" cy="22" r="2.7" fill="currentColor" /><circle cx="16" cy="10" r="2.7" fill="currentColor" /><circle cx="24" cy="22" r="2.7" fill="currentColor" />
		</svg>
		BioBuzz <span>Pathing Lab</span>
	</div>
</header>

<main aria-label="Pathing workspace">
	<PresetToolbar
		fields={workspace.fields} robots={workspace.robots}
		fieldId={workspace.field.id} robotId={workspace.robot.id} mode={workspace.mode}
		{plannerOptions} {pickupOptions} showBeamWidth={workspace.mode === 'beam' && !usingSweep} showSweepWidth={usingSweep}
		{beamWidthLimits} beamWidth={workspace.beamWidth} onBeamWidth={workspace.setBeamWidth}
		{orderSearchOptions} orderSearch={workspace.orderSearch} onOrderSearch={workspace.chooseOrderSearch}
		showOrderCount={workspace.pickupMode === 'shortest-four'} orderCount={workspace.orderCount} onOrderCount={workspace.setOrderCount}
		onField={(id) => { workspace.chooseField(id); editorKind = 'field'; }}
		onRobot={(id) => { workspace.chooseRobot(id); editorKind = 'robot'; }}
		onPlanner={choosePlanner} pickupMode={workspace.pickupMode} onPickupMode={workspace.choosePickupMode}
		onAddField={() => { workspace.newField(); editorKind = 'field'; }}
		onAddRobot={() => { workspace.newRobot(); editorKind = 'robot'; }}
		onRun={workspace.run} onStop={workspace.stopSpline} running={workspace.splinePending}
	/>

	<div class="workspace">
		<div class="editor-pane">
			<PresetEditor
				kind={editorKind} field={workspace.field} robot={workspace.robot}
				fieldSize={fieldDisplay.fieldSize} {newBallPosition} limits={presetLimits}
				fieldDirty={workspace.fieldDirty} robotDirty={workspace.robotDirty}
				onTab={(kind) => { editorKind = kind; }}
				onField={workspace.updateField} onRobot={workspace.updateRobot}
				onFieldName={workspace.renameField} onRobotName={workspace.renameRobot}
				onSaveField={workspace.saveField} onSaveRobot={workspace.saveRobot}
				splineEditor={workspace.mode === 'spline' ? splineOptions : undefined}
			/>
		</div>
		<div class="field-pane">
			<FieldView
				{...fieldDisplay} fieldSetup={workspace.field} robot={workspace.robot} currentPose={workspace.currentPose}
				proposals={workspace.proposals} selected={workspace.selected}
				bind:showRobotPath bind:showIntakePath bind:showIntakeWaypoints
				onMoveBall={workspace.moveBall} onMoveStart={workspace.moveStart} onGrab={replay.stop}
				pickedBalls={workspace.shortestFour?.balls} showBallLabels={workspace.pickupMode === 'ordered'} showReplayRobot={replay.elapsed > 0} {showSplineControls}
			/>
		</div>
		<div class="proposals-pane">
			<ProposalList
				proposals={workspace.proposals} winner={workspace.winner} selected={workspace.selected}
				activeRoute={workspace.activeRoute} ballCount={workspace.ballCount} onSelect={workspace.selectProposal}
				shortestFour={workspace.shortestFour} orderSearch={workspace.orderSearch} availableOrders={workspace.availableOrders} selectedOrderIndex={workspace.selectedOrderIndex} onOrderSelect={workspace.selectOrder}
				pending={workspace.splinePending} message={workspace.planMessage} planningMs={workspace.planningMs}
			/>
		</div>
		<div class="replay-pane">
			<ReplayBar
				total={workspace.activeRoute?.total ?? 0} elapsed={replay.elapsed} playing={replay.playing}
				pickupCount={replay.pickupCount} ballCount={workspace.ballCount} hasNextPickup={replay.hasNextPickup}
				onToggle={replay.toggle} onSeek={replay.seek} onStep={replay.step}
			/>
		</div>
	</div>
</main>

{#snippet splineOptions()}
	<SplineEditor settings={workspace.splineSettings} limits={splineLimits} showControls={showSplineControls}
		onChange={workspace.updateSplineSettings} onShowControls={(visible) => { showSplineControls = visible; }} />
{/snippet}

<style>
	.topbar { min-height: 62px; display: flex; align-items: center; padding: 0 max(24px, calc((100% - 1260px) / 2)); border-bottom: 1px solid #272e3a; background: #171c25; }
	.brand { display: flex; gap: 8px; align-items: center; font-size: 16px; font-weight: 750; white-space: nowrap; }
	.brand svg { width: 31px; height: 31px; color: #68e8c1; border-radius: 8px; background: #203b39; margin-right: 3px; }
	.brand span { color: #a9b4c6; font-weight: 500; }
	main { max-width: 1260px; margin: 0 auto; padding: 24px 24px 38px; }
	.workspace {
		display: grid;
		grid-template-columns: 228px minmax(0, 1fr) minmax(205px, 24%);
		grid-template-areas: 'editor field proposals' 'replay replay replay';
		border: 1px solid #303a49;
		border-radius: 12px;
		overflow: hidden;
		background: #191f29;
	}
	.editor-pane { grid-area: editor; min-width: 0; border-right: 1px solid #303a49; }
	.field-pane { grid-area: field; min-width: 0; }
	.proposals-pane { grid-area: proposals; display: grid; min-width: 0; }
	.replay-pane { grid-area: replay; min-width: 0; }
	@media (max-width: 950px) {
		.workspace {
			grid-template-columns: 210px minmax(0, 1fr);
			grid-template-areas: 'editor field' 'editor proposals' 'replay replay';
		}
		.proposals-pane { border-top: 1px solid #303a49; }
	}
	@media (max-width: 720px) {
		.topbar { padding: 0 16px; min-height: 54px; }
		main { padding: 14px 12px 25px; }
	}
	@media (max-width: 540px) {
		.workspace { grid-template-columns: minmax(0, 1fr); grid-template-areas: 'field' 'replay' 'editor' 'proposals'; }
		.editor-pane { border-right: 0; border-top: 1px solid #303a49; }
	}
</style>

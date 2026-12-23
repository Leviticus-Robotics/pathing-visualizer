<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { FieldPreset, Point, PresetKind, RobotPreset } from '../types';

	let {
		kind, field, robot, fieldSize, newBallPosition, limits, fieldDirty, robotDirty, onTab, onField, onRobot,
		onFieldName, onRobotName, onSaveField, onSaveRobot, splineEditor
	}: {
		kind: PresetKind | 'spline';
		splineEditor?: Snippet;
		field: FieldPreset;
		fieldSize: number;
		newBallPosition: Point;
		limits: { nameLength: number; minBalls: number; minRobotDimension: number };
		robot: RobotPreset;
		fieldDirty: boolean;
		robotDirty: boolean;
		onTab: (kind: PresetKind | 'spline') => void;
		onField: (field: FieldPreset) => void;
		onRobot: (robot: RobotPreset) => void;
		onFieldName: (name: string) => void;
		onRobotName: (name: string) => void;
		onSaveField: () => void;
		onSaveRobot: () => void;
	} = $props();

	const degrees = $derived(Math.round(field.start.heading * 180 / Math.PI * 1e6) / 1e6);
	const dirty = $derived(kind === 'field' ? fieldDirty : robotDirty);
	const name = $derived(kind === 'field' ? field.name : robot.name);

	function numericInput(event: Event, update: (value: number) => void) {
		const input = event.currentTarget as HTMLInputElement;
		if (input.validity.valid && Number.isFinite(input.valueAsNumber)) update(input.valueAsNumber);
	}

	function positiveInput(event: Event, update: (value: number) => void) {
		const input = event.currentTarget as HTMLInputElement;
		input.setCustomValidity(input.valueAsNumber <= 0 ? 'Enter a value greater than zero.' : '');
		numericInput(event, update);
	}

	function updateBall(index: number, axis: keyof Point, value: number) {
		onField({ ...field, balls: field.balls.map((ball, i) => i === index ? { ...ball, [axis]: value } : ball) });
	}

	function save(event: SubmitEvent) {
		event.preventDefault();
		if (kind === 'field') onSaveField();
		else onSaveRobot();
	}
</script>

<section aria-label="Setup editor">
	<div class="editor-header">
		<h2>Setup editor</h2>
		<div class={["tabs", { "with-spline": !!splineEditor }]} role="group" aria-label="Choose what to edit">
			<button aria-pressed={kind === 'field'} onclick={() => onTab('field')}>Field</button>
			<button aria-pressed={kind === 'robot'} onclick={() => onTab('robot')}>Robot</button>
			{#if splineEditor}<button aria-pressed={kind === 'spline'} onclick={() => onTab('spline')}>Spline</button>{/if}
		</div>
	</div>

	{#if kind === 'spline'}
		{@render splineEditor?.()}
	{:else}
	<form onsubmit={save}>
		<div class="editor-content">
			{#if kind === 'field'}
				{#key field.id}
					<label>Field name<input required maxlength={limits.nameLength} placeholder="New field" value={field.name}
						oninput={(event) => onFieldName(event.currentTarget.value)} /></label>
					<fieldset>
						<legend>Robot center (in)</legend>
						<label>X<input type="number" min={Math.min(0, field.start.x)} max={Math.max(fieldSize, field.start.x)} step="any" required value={field.start.x}
							oninput={(event) => numericInput(event, (x) => onField({ ...field, start: { ...field.start, x } }))} /></label>
						<label>Y<input type="number" min={Math.min(0, field.start.y)} max={Math.max(fieldSize, field.start.y)} step="any" required value={field.start.y}
							oninput={(event) => numericInput(event, (y) => onField({ ...field, start: { ...field.start, y } }))} /></label>
						<label>Heading (°)<input type="number" step="any" required value={degrees}
							oninput={(event) => numericInput(event, (angle) => onField({ ...field, start: { ...field.start, heading: angle * Math.PI / 180 } }))} /></label>
					</fieldset>
					{#each field.balls as ball, index}
						<fieldset>
							<legend>Ball {index + 1} (in)</legend>
							<label>X<input type="number" min="0" max={fieldSize} step="any" required value={ball.x}
								oninput={(event) => numericInput(event, (value) => updateBall(index, 'x', value))} /></label>
							<label>Y<input type="number" min="0" max={fieldSize} step="any" required value={ball.y}
								oninput={(event) => numericInput(event, (value) => updateBall(index, 'y', value))} /></label>
							<button class="remove-ball" type="button" disabled={field.balls.length <= limits.minBalls}
								aria-label={`Remove ball ${index + 1}`}
								onclick={() => onField({ ...field, balls: field.balls.filter((_, i) => i !== index) })}>×</button>
						</fieldset>
					{/each}
					<button class="add-ball" type="button"
						onclick={() => onField({ ...field, balls: [...field.balls, { ...newBallPosition }] })}>+ Add ball</button>
				{/key}
			{:else}
				{#key robot.id}
					<label>Robot name<input required maxlength={limits.nameLength} placeholder="New robot" value={robot.name}
						oninput={(event) => onRobotName(event.currentTarget.value)} /></label>
					<fieldset>
						<legend>Dimensions (in)</legend>
						<label>Length<input type="number" min={limits.minRobotDimension} max={fieldSize} step="any" required value={robot.length}
							oninput={(event) => numericInput(event, (length) => onRobot({ ...robot, length }))} /></label>
						<label>Width<input type="number" min={Math.max(limits.minRobotDimension, 2 * robot.intakeSafety)} max={fieldSize} step="any" required value={robot.width}
							oninput={(event) => numericInput(event, (width) => onRobot({ ...robot, width }))} /></label>
					</fieldset>
					<label>Intake safety (in per side)
						<input type="number" min="0" max={robot.width / 2} step="any" required value={robot.intakeSafety}
							oninput={(event) => numericInput(event, (intakeSafety) => onRobot({ ...robot, intakeSafety }))} />
					</label>
					<fieldset class="speeds">
						<legend>Motion limits</legend>
						<label>Drive speed (in/s)<input type="number" min="0" step="any" required value={robot.speed}
							oninput={(event) => positiveInput(event, (speed) => onRobot({ ...robot, speed }))} /></label>
						<label>Turn speed (rad/s)<input type="number" min="0" step="any" required value={robot.turnSpeed}
							oninput={(event) => positiveInput(event, (turnSpeed) => onRobot({ ...robot, turnSpeed }))} /></label>
						<label>Lateral acceleration (in/s²)<input type="number" min="0" step="any" required value={robot.lateralAcceleration}
							oninput={(event) => positiveInput(event, (lateralAcceleration) => onRobot({ ...robot, lateralAcceleration }))} /></label>
					</fieldset>
					<label>Hermite curvature penalty λ (in·s)
						<input type="number" min="0" step="any" required value={robot.curvatureLambda}
							oninput={(event) => numericInput(event, (curvatureLambda) => onRobot({ ...robot, curvatureLambda }))} />
					</label>
				{/key}
			{/if}
		</div>
		<div class="editor-footer">
			<span class="status" role="status">{dirty ? 'Unsaved changes' : 'Saved'}</span>
			<button type="submit" class="primary" disabled={!dirty || !name.trim()}>Save {kind}</button>
		</div>
	</form>
	{/if}
</section>

<style>
	section { min-width: 0; display: flex; flex-direction: column; height: 100%; }
	.editor-header { padding: 13px 12px 10px; border-bottom: 1px solid #303a49; }
	h2 { margin: 0 0 10px; font-size: 15px; font-weight: 750; }
	.tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 3px; padding: 3px; border: 1px solid #334051; border-radius: 8px; background: #131923; }
	.tabs.with-spline { grid-template-columns: repeat(3, 1fr); }
	.tabs button { border: none; border-radius: 5px; padding: 6px 7px; color: #b9c5d5; background: transparent; font-size: 12px; font-weight: 650; }
	.tabs button[aria-pressed="true"] { color: #eff5fb; background: #2d3d4e; }
	form { display: flex; min-height: 0; flex-direction: column; }
	.editor-content { display: grid; gap: 11px; align-content: start; padding: 11px 12px; max-height: 610px; overflow: auto; }
	label { min-width: 0; display: grid; gap: 4px; font-size: 12px; color: #c2cbda; }
	input { box-sizing: border-box; min-width: 0; width: 100%; padding: 7px; color: #eff3f9; border: 1px solid #435066; border-radius: 6px; background: #121822; }
	input:focus:invalid { border-color: #f9c461; }
	input[type='number'] { appearance: textfield; }
	input[type='number']::-webkit-inner-spin-button { appearance: none; }
	fieldset { min-inline-size: 0; display: flex; gap: 6px; margin: 0; border: 1px solid #394354; border-radius: 7px; padding: 6px; }
	fieldset label { flex: 1; }
	.speeds { flex-direction: column; gap: 8px; }
	legend { font-size: 12px; color: #c2cbda; }
	.add-ball, .remove-ball { align-self: end; border: 1px solid #394354; border-radius: 6px; color: #e7edf7; background: #202734; }
	.add-ball { justify-self: start; padding: 6px 8px; font-size: 12px; }
	.remove-ball { min-width: 26px; min-height: 33px; }
	.add-ball:hover, .remove-ball:hover:enabled { background: #2a3546; }
	.editor-footer { display: flex; align-items: center; justify-content: space-between; gap: 6px; border-top: 1px solid #303a49; padding: 10px 12px; }
	.editor-footer button { padding: 6px 8px; font-size: 12px; white-space: nowrap; }
	.status { color: #aab3c5; font-size: 11px; }
</style>

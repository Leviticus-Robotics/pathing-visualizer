<script lang="ts">
	import type { SplineSettings } from '../spline/settings';

	let { settings, limits, showControls, onChange, onShowControls }: {
		settings: SplineSettings;
		limits: { headingSamples: { min: number; max: number }; handleScale: { min: number; max: number } };
		showControls: boolean;
		onChange: (settings: SplineSettings) => void;
		onShowControls: (visible: boolean) => void;
	} = $props();

	function numberInput(event: Event, key: 'headingSamples' | 'departureScale' | 'arrivalScale') {
		const input = event.currentTarget as HTMLInputElement;
		if (!input.validity.valid || !Number.isFinite(input.valueAsNumber)) return;
		onChange({ ...settings, [key]: input.valueAsNumber });
	}
</script>

<div class="spline-editor">
	<fieldset>
		<legend>Heading grid</legend>
		<label>Heading samples<input type="number" min={limits.headingSamples.min} max={limits.headingSamples.max} step="1" required value={settings.headingSamples}
			onchange={(event) => numberInput(event, 'headingSamples')} /></label>
	</fieldset>
	<fieldset>
		<legend>Tangent handles</legend>
		<div class="pair">
			<label>Departure<input type="number" min={limits.handleScale.min} max={limits.handleScale.max} step="any" required value={Number(settings.departureScale.toFixed(4))}
				onchange={(event) => numberInput(event, 'departureScale')} /></label>
			<label>Arrival<input type="number" min={limits.handleScale.min} max={limits.handleScale.max} step="any" required value={Number(settings.arrivalScale.toFixed(4))}
				onchange={(event) => numberInput(event, 'arrivalScale')} /></label>
		</div>
		<p>Handle lengths are fractions of the chord between pickups.</p>
		<label class="check"><input type="checkbox" checked={settings.tryOtherLengths} onchange={(event) =>
			onChange({ ...settings, tryOtherLengths: event.currentTarget.checked })} />Try nearby lengths</label>
		<label class="check"><input type="checkbox" checked={showControls} onchange={(event) =>
			onShowControls(event.currentTarget.checked)} />Show control points</label>
	</fieldset>
</div>

<style>
	.spline-editor { display: grid; align-content: start; gap: 10px; padding: 11px 12px; max-height: 610px; overflow: auto; }
	fieldset { min-inline-size: 0; display: grid; gap: 7px; margin: 0; border: 1px solid #394354; border-radius: 7px; padding: 7px; }
	legend, label { font-size: 12px; color: #c2cbda; }
	label { min-width: 0; display: grid; gap: 4px; }
	.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
	input { box-sizing: border-box; min-width: 0; width: 100%; padding: 6px; color: #eff3f9; border: 1px solid #435066; border-radius: 6px; background: #121822; }
	input[type='number'] { appearance: textfield; }
	input[type='number']::-webkit-inner-spin-button { appearance: none; }
	.check { display: flex; align-items: center; gap: 5px; }
	.check input { width: auto; margin: 0; accent-color: #68e8c1; }
	p { margin: 0; font-size: 11px; color: #aab3c5; line-height: 1.4; }
</style>

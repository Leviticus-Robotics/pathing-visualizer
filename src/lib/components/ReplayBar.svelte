<script lang="ts">
	let { total, elapsed, playing, pickupCount, ballCount, hasNextPickup, onToggle, onSeek, onStep }: {
		total: number;
		elapsed: number;
		playing: boolean;
		pickupCount: number;
		ballCount: number;
		hasNextPickup: boolean;
		onToggle: () => void;
		onSeek: (seconds: number) => void;
		onStep: (direction: -1 | 1) => void;
	} = $props();
</script>

<div class="replay">
	<div class="transport">
		<button class="primary play" onclick={onToggle} disabled={!total} aria-label={playing ? 'Pause route' : 'Play route'}>
			{#if playing}<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 4h3v12H6zm5 0h3v12h-3z" /></svg>
			{:else}<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 4l10 6-10 6z" /></svg>{/if}
		</button>
		<button class="step" onclick={() => onStep(-1)} disabled={!elapsed} aria-label="Previous pickup">
			<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 4h2v12H5zm10 0v12L7 10z" /></svg>
		</button>
		<button class="step" onclick={() => onStep(1)} disabled={!hasNextPickup} aria-label="Next pickup">
			<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 4l8 6-8 6zm8 0h2v12h-2z" /></svg>
		</button>
	</div>
	<input aria-label="Replay time" type="range" min="0" max={total || 1} step="any"
		value={elapsed} disabled={!total} oninput={(event) => onSeek(Number(event.currentTarget.value))} />
	<span class="elapsed">{elapsed.toFixed(2)} / {(total).toFixed(2)} s</span>
	<span class="pickup-status">Pickup {pickupCount} of {ballCount}</span>
</div>

<style>
	.replay { grid-column: 1 / -1; display: flex; align-items: center; gap: 13px; padding: 10px 14px; border-top: 1px solid #303a49; }
	.transport { display: flex; gap: 5px; }
	.play, .step { display: grid; place-items: center; width: 31px; height: 31px; padding: 0; flex-basis: 31px; }
	.replay input { flex: 1; min-width: 0; accent-color: #68e8c1; }
	.elapsed, .pickup-status { font-size: 12px; color: #c0c8d6; white-space: nowrap; font-variant-numeric: tabular-nums; }
	.pickup-status { padding-left: 13px; border-left: 1px solid #394354; }
	.play svg, .step svg { width: 16px; fill: currentColor; }
	.step { border-radius: 7px; border: 1px solid #394354; background: #202734; color: #e7edf7; }
	.step:hover:enabled { background: #2a3546; }
	@media (max-width: 460px) {
		.replay { flex-wrap: wrap; gap: 7px; }
		.pickup-status { flex: 0 0 100%; padding: 0; border: 0; text-align: right; }
	}
</style>

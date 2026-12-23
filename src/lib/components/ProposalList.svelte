<script lang="ts">
	import type { RankedBallOrder } from '../shortest-four';
	import { splineScore } from '../spline/score';
	import type { OrderSearch, Proposal, ProposalId, Route } from '../types';

	let { proposals, winner, selected, activeRoute, ballCount, shortestFour, orderSearch, availableOrders, selectedOrderIndex, onOrderSelect, pending, message, planningMs, onSelect }: {
		proposals: Proposal[];
		winner: ProposalId | null;
		selected: ProposalId;
		activeRoute: Route | null;
		ballCount: number;
		shortestFour: RankedBallOrder | null;
		orderSearch: OrderSearch;
		availableOrders: number;
		selectedOrderIndex: number;
		onOrderSelect: (index: number) => void;
		pending: boolean;
		message: string;
		planningMs: number | null;
		onSelect: (id: ProposalId) => void;
	} = $props();

	const time = (seconds: number) => seconds.toFixed(3);
	const planningTime = (ms: number) => ms >= 1000 ? `${time(ms / 1000)} s` : ms < 0.1 ? '< 0.1 ms' : `${ms.toFixed(1)} ms`;
</script>

<aside aria-label="Route proposals">
	<h2>Proposals</h2>
	<p class="subtitle">Terminal tangency · {shortestFour ? `Shortest order · ${ballCount} ${ballCount === 1 ? 'ball' : 'balls'}` : `${ballCount} ordered ${ballCount === 1 ? 'ball' : 'balls'}`}</p>
	{#if shortestFour}
		<div class="order-summary" aria-label="Ball order estimate">
			{#if availableOrders > 1}
				<label class="order-picker">
					<span>Pickup order <b>{selectedOrderIndex + 1} of {availableOrders}</b></span>
					<input type="range" min="1" max={availableOrders} step="1" value={selectedOrderIndex + 1}
						aria-label="Ranked pickup order" aria-valuetext={`Order ${selectedOrderIndex + 1} of ${availableOrders}`}
						disabled={planningMs === null} oninput={(event) => onOrderSelect(event.currentTarget.valueAsNumber - 1)} />
				</label>
			{/if}
			{#if orderSearch === 'distance'}
				<span>Straight-line distance {shortestFour.distance.toFixed(2)} in</span>
			{:else if orderSearch === 'intake-sweep'}
				<span>Intake sweep {time(shortestFour.time)} s · {shortestFour.distance.toFixed(2)} in</span>
			{:else}
				<span>Straight-leg estimate {time(shortestFour.time)} s · {shortestFour.distance.toFixed(2)} in</span>
			{/if}
		</div>
	{/if}
	<div class="proposals">
		{#each proposals as info (info.id)}
			{const route = $derived(info.route)}
			<button class={["proposal", { active: selected === info.id }]} style:--route-color={info.color}
				aria-pressed={selected === info.id} onclick={() => onSelect(info.id)}>
				<span class="proposal-name"><i></i>{info.name}</span>
				<span class="proposal-value">{route ? `${time(route.total)} s` : pending ? 'Searching…' : 'Unavailable'}</span>
				{#if winner === info.id}<span class="proposal-note">Best complete</span>{/if}
			</button>
		{/each}
	</div>
	{#if planningMs !== null}
		<p class="planning-time">Planning time <b>{planningTime(planningMs)}</b></p>
	{/if}
	<div class="details">
		{#if activeRoute}
			<span>Drive <b>{time(activeRoute.driveTime)} s</b></span>
			<span>Turn <b>{time(activeRoute.turnTime)} s</b></span>
			{#if activeRoute.curvatureTime > 0}
				<span>Curvature delay <b>{time(activeRoute.curvatureTime)} s</b></span>
			{/if}
			{#if activeRoute.curvaturePenalty > 0}
				<span>Smoothness penalty <b>{time(activeRoute.curvaturePenalty)} s</b></span>
			{/if}
			{#if selected === 'spline'}
				<span>Planner score <b>{time(splineScore(activeRoute))} s</b></span>
			{/if}
		{:else if pending || message}
			<span role="status">{message || 'Evaluating spline headings and pickup order…'}</span>
		{:else}
			<span>No route found.</span>
		{/if}
	</div>
</aside>

<style>
	aside { padding: 15px; min-width: 0; display: flex; flex-direction: column; }
	.subtitle { font-size: 12px; color: #aab3c5; margin: 5px 0 15px; }
	.order-summary { display: grid; gap: 4px; margin: 0 0 14px; font-size: 12px; color: #cbd6e4; }
	.order-summary span { color: #aab3c5; }
	.order-picker { display: grid; gap: 4px; margin-bottom: 4px; }
	.order-picker b { color: #eff3f9; }
	.order-picker input { width: 100%; min-width: 0; margin: 0; accent-color: #68e8c1; }
	.proposals { display: grid; gap: 7px; }
	.proposal { min-width: 0; display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 4px 8px; text-align: left; padding: 11px 10px; border: 1px solid #354051; border-radius: 7px; background: #202733; color: inherit; font-size: 13px; }
	.proposal:hover { background: #293343; }
	.proposal.active { border-color: var(--route-color); background: color-mix(in srgb, #202733 92%, var(--route-color)); }
	.proposal-name { display: flex; align-items: center; gap: 8px; font-weight: 650; }
	.proposal i { width: 17px; height: 0; border-top: 2px solid var(--route-color); }
	.proposal-value { color: #c9d2e2; font-variant-numeric: tabular-nums; }
	.proposal-note { font-size: 11px; padding-left: 25px; color: #8deacb; }
	.planning-time { margin: 0 0 12px; color: #aab3c5; font-size: 12px; }
	.planning-time b { color: #eff3f9; font-variant-numeric: tabular-nums; }
	.details { display: flex; flex-wrap: wrap; gap: 8px 14px; font-size: 12px; color: #aab3c5; border-top: 1px solid #303a49; margin-top: auto; padding-top: 12px; }
	.details b { font-weight: 650; color: #eff3f9; margin-left: 2px; font-variant-numeric: tabular-nums; }
	aside h2 { margin: 0; font-size: 15px; font-weight: 750; }
	aside .proposals { margin-bottom: 16px; }
	@media (max-width: 720px) { aside { padding: 12px; } }
</style>

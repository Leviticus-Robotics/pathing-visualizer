<script lang="ts">
	import { signedTurn } from '../angles';
	import { intakePath, routePath } from '../spline/svg-path';
	import type { FieldPreset, Point, Pose, Proposal, ProposalId, RobotPreset } from '../types';

	type DragTarget = number | 'robot' | 'heading';

	let { fieldSize, imageSrc, fieldLabel, fieldSetup, robot, currentPose, proposals, selected, pickedBalls, showBallLabels, showReplayRobot, showSplineControls, showRobotPath = $bindable(), showIntakePath = $bindable(), showIntakeWaypoints = $bindable(), onMoveBall, onMoveStart, onGrab }: {
		fieldSize: number;
		imageSrc: string;
		fieldLabel: string;
		fieldSetup: FieldPreset;
		robot: RobotPreset;
		currentPose: Pose;
		proposals: Proposal[];
		selected: ProposalId;
		pickedBalls: readonly number[] | undefined;
		showBallLabels: boolean;
		showReplayRobot: boolean;
		showSplineControls: boolean;
		showRobotPath: boolean;
		showIntakePath: boolean;
		showIntakeWaypoints: boolean;
		onMoveBall: (index: number, point: Point) => void;
		onMoveStart: (pose: Pose) => void;
		onGrab: () => void;
	} = $props();

	let field: SVGGElement;
	let drag = $state<
		{ target: number | 'robot'; pointer: number; offset: Point } |
		{ target: 'heading'; pointer: number; offset: number } | null
	>(null);
	const intakeOffset = $derived(robot.length / 2);
	const visiblePaths = $derived(proposals.filter(({ id }) => id !== 'first' || selected === id));
	const rotationHandle = $derived.by(() => {
		const start = fieldSetup.start;
		const reach = intakeOffset + 15;
		const dx = reach * Math.cos(start.heading);
		const dy = reach * Math.sin(start.heading);
		const ahead = { x: clamp(start.x + dx, 4), y: clamp(start.y + dy, 4) };
		if (Math.hypot(ahead.x - start.x, ahead.y - start.y) >= 9) return ahead;
		return { x: clamp(start.x - dx, 4), y: clamp(start.y - dy, 4) };
	});
	const arrowDirections: Record<string, [number, number]> = {
		ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1]
	};

	function clamp(value: number, margin = 0) {
		return Math.max(margin, Math.min(fieldSize - margin, value));
	}

	function moveTarget(target: number | 'robot', x: number, y: number) {
		const margin = target === 'robot' ? 0 : 3.12;
		const point = {
			x: Math.round(clamp(x, margin) * 100) / 100,
			y: Math.round(clamp(y, margin) * 100) / 100
		};
		if (target === 'robot') onMoveStart({ ...fieldSetup.start, ...point });
		else onMoveBall(target, point);
	}

	function fieldPoint(event: PointerEvent) {
		const matrix = field.getScreenCTM();
		return matrix && new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
	}

	function startDrag(event: PointerEvent, target: DragTarget) {
		if (event.button !== 0 || drag) return;
		const point = fieldPoint(event);
		if (!point) return;
		if (event.currentTarget instanceof Element) event.currentTarget.setPointerCapture(event.pointerId);
		const start = fieldSetup.start;
		const pointer = event.pointerId;

		if (target === 'heading') {
			const handleAngle = Math.atan2(point.y - start.y, point.x - start.x);
			drag = { target, pointer, offset: signedTurn(handleAngle, start.heading) };
		} else {
			const origin = target === 'robot' ? start : fieldSetup.balls[target];
			drag = { target, pointer, offset: { x: origin.x - point.x, y: origin.y - point.y } };
		}
		onGrab();
	}

	function moveDrag(event: PointerEvent) {
		if (!drag || event.pointerId !== drag.pointer) return;
		const point = fieldPoint(event);
		if (!point) return;
		if (drag.target === 'heading') {
			const start = fieldSetup.start;
			const dx = point.x - start.x;
			const dy = point.y - start.y;
			if (Math.hypot(dx, dy) > 1) {
				onMoveStart({ ...start, heading: signedTurn(0, Math.atan2(dy, dx) + drag.offset) });
			}
		} else {
			moveTarget(drag.target, point.x + drag.offset.x, point.y + drag.offset.y);
		}
	}

	function endDrag(event: PointerEvent) {
		if (drag?.pointer === event.pointerId) drag = null;
	}

	function keyboardMove(event: KeyboardEvent, target: DragTarget) {
		const direction = arrowDirections[event.key];
		if (!direction) return;
		event.preventDefault();
		if (target === 'heading') {
			const turn = (event.shiftKey ? 15 : 5) * Math.PI / 180;
			onMoveStart({ ...fieldSetup.start, heading: signedTurn(0, fieldSetup.start.heading + turn * (direction[1] - direction[0])) });
			return;
		}
		const origin = target === 'robot' ? fieldSetup.start : fieldSetup.balls[target];
		const step = event.shiftKey ? 6 : 1;
		moveTarget(target, origin.x + direction[0] * step, origin.y + direction[1] * step);
	}

	function transform(pose: Pose) {
		return `translate(${pose.x} ${pose.y}) rotate(${pose.heading * 180 / Math.PI})`;
	}

</script>

<section class="field-panel" aria-label="Interactive field">
	<div class="field-header">
		<h1>Field view</h1>
		<div class="legend">
			<label><input type="checkbox" bind:checked={showRobotPath} /><i class="center-key" aria-hidden="true"></i>Robot path</label>
			<label><input type="checkbox" bind:checked={showIntakePath} /><i class="intake-key" aria-hidden="true"></i>Intake path</label>
			<label><input type="checkbox" bind:checked={showIntakeWaypoints} /><i class="waypoint-key" aria-hidden="true"></i>Intake waypoints</label>
			<span><i class="ball-key"></i>Ball</span>
			<span class="field-size">{fieldSize} × {fieldSize} in</span>
		</div>
	</div>

	<svg class="field" viewBox={`0 0 ${fieldSize} ${fieldSize}`} role="group" aria-label={fieldLabel}>
		<image href={imageSrc} width={fieldSize} height={fieldSize} />
		<g bind:this={field} transform={`translate(0 ${fieldSize}) scale(1 -1)`}>
			{#each visiblePaths as { id, route, color } (id)}
				{#if route}
					{#if showRobotPath}
						<path
							d={routePath(route)}
							fill="none" stroke={color} stroke-width={selected === id ? 3 : 2}
							stroke-opacity={selected === id ? 1 : 0.66}
							stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"
						/>
					{/if}
					{#if showIntakePath}
						<path d={intakePath(route, intakeOffset)} class="intake-trace"
							fill="none" stroke-width="2" stroke-opacity={selected === id ? 0.9 : 0.35}
							stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" />
					{/if}
					{#if showRobotPath && showSplineControls && selected === id}
						{#each route.legs as leg}
							{#if leg.spline}
								{const [start, departure, arrival, end] = $derived(leg.spline.controls)}
								<path d={`M${start.x} ${start.y} L${departure.x} ${departure.y} M${arrival.x} ${arrival.y} L${end.x} ${end.y}`}
									fill="none" stroke="#f9c461" stroke-width="1.5" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" />
								<circle cx={departure.x} cy={departure.y} r="1.5" fill="#f9c461" />
								<circle cx={arrival.x} cy={arrival.y} r="1.5" fill="#f9c461" />
							{/if}
						{/each}
					{/if}
					{#each route.legs.flatMap((leg) => leg.pickups) as pickup (pickup.ball)}
						<g transform={`translate(${pickup.x} ${pickup.y}) rotate(${pickup.heading * 180 / Math.PI})`}>
							{#if showRobotPath}<circle r=".78" fill={color} />{/if}
							{#if showIntakeWaypoints}
								{@render intakeConnector()}
								<line class="intake-trace" x1={intakeOffset} x2={intakeOffset} y1={-robot.width / 2} y2={robot.width / 2}
									stroke-opacity={selected === id ? 0.75 : 0.33} stroke-width="1.5" vector-effect="non-scaling-stroke" />
								<circle class="intake-dot" cx={intakeOffset} r=".72" />
							{/if}
						</g>
					{/each}
				{/if}
			{/each}

			{#snippet intakeConnector()}
				<line class="intake-connector" x1="0" y1="0" x2={intakeOffset} y2="0"
					stroke-width="1.5" stroke-dasharray="1 4" stroke-linecap="round" vector-effect="non-scaling-stroke" />
			{/snippet}

			{#snippet robotBody()}
				<rect class="chassis" x={-intakeOffset} y={-robot.width / 2} width={robot.length} height={robot.width} rx={Math.min(1.44, robot.length / 4, robot.width / 4)} fill="#151c2a" stroke="#f5f7ff" stroke-width="1.6" vector-effect="non-scaling-stroke" />
				{@render intakeConnector()}
				<path d={`M${-robot.length * 0.12} ${-robot.width * 0.16}L${robot.length * 0.21} 0L${-robot.length * 0.12} ${robot.width * 0.16}`} fill="none" stroke="#f5f7ff" stroke-width="1.5" vector-effect="non-scaling-stroke" />
				<circle r=".85" fill="#57edc2" />
				<line class="intake-trace" x1={intakeOffset} x2={intakeOffset} y1={-robot.width / 2} y2={robot.width / 2} stroke-width="4" stroke-linecap="round" vector-effect="non-scaling-stroke" />
			{/snippet}

			<g class="robot-drag" transform={transform(fieldSetup.start)} opacity={showReplayRobot ? 0.56 : 1}
				role="button" tabindex="0" aria-label="Move robot start. Use arrow keys or drag."
				onpointerdown={(event) => startDrag(event, 'robot')} onpointermove={moveDrag}
				onpointerup={endDrag} onpointercancel={endDrag} onlostpointercapture={endDrag}
				onkeydown={(event) => keyboardMove(event, 'robot')}>
				<rect x={-Math.max(intakeOffset, 3.5) - 1} y={-Math.max(robot.width / 2, 4)} width={Math.max(robot.length, 7) + 2} height={Math.max(robot.width, 8)} fill="transparent" />
				{@render robotBody()}
			</g>

			{#if showReplayRobot}
				<g transform={transform(currentPose)} pointer-events="none">
					{@render robotBody()}
				</g>
			{/if}

			<line x1={fieldSetup.start.x} y1={fieldSetup.start.y} x2={rotationHandle.x} y2={rotationHandle.y}
				stroke="#79f4d1" stroke-width="1.5" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" pointer-events="none" />
			<g class="heading-handle" transform={`translate(${rotationHandle.x} ${rotationHandle.y})`}
				role="button" tabindex="0" aria-label="Rotate robot start. Use arrow keys or drag."
				onpointerdown={(event) => startDrag(event, 'heading')} onpointermove={moveDrag}
				onpointerup={endDrag} onpointercancel={endDrag} onlostpointercapture={endDrag}
				onkeydown={(event) => keyboardMove(event, 'heading')}>
				<circle r="4.4" fill="transparent" />
				<circle class="handle-disc" r="2.65" fill="#151c2a" stroke="#79f4d1" stroke-width="2" vector-effect="non-scaling-stroke" />
				<circle r=".86" fill="#79f4d1" />
			</g>

			{#each fieldSetup.balls as ball, index}
				<g transform={`translate(${ball.x} ${ball.y})`} class={["ball", { dragging: drag?.target === index, excluded: pickedBalls !== undefined && !pickedBalls.includes(index) }]} role="button" tabindex="0"
					aria-label={`Move ball ${index + 1}. Use arrow keys or drag.`}
					onpointerdown={(event) => startDrag(event, index)} onpointermove={moveDrag}
					onpointerup={endDrag} onpointercancel={endDrag} onlostpointercapture={endDrag}
					onkeydown={(event) => keyboardMove(event, index)}>
					<circle r="4.08" fill="transparent" />
					<circle class="ball-disc" r="2.88" fill="#f9c461" stroke="#201709" stroke-width="2" vector-effect="non-scaling-stroke" />
					{#if showBallLabels}
						<text transform="scale(1 -1)" text-anchor="middle" dominant-baseline="central" font-size="3.12" font-weight="800" fill="#241a0b" pointer-events="none">{index + 1}</text>
					{/if}
				</g>
			{/each}
		</g>
	</svg>
	<div class="field-footer">Drag the robot or a ball to move it. Drag the green ring to rotate the robot.</div>
</section>

<style>
	.field-panel { min-width: 0; background: #151a22; border-right: 1px solid #303a49; }
	.field-header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; padding: 13px 16px; border-bottom: 1px solid #303a49; }
	.legend { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; font-size: 12px; color: #c0c8d6; }
	.legend span, .legend label { display: flex; align-items: center; gap: 5px; }
	.legend label { white-space: nowrap; cursor: pointer; }
	.legend input { margin: 0; accent-color: #68e8c1; }
	.legend i { display: block; width: 13px; height: 3px; border-radius: 3px; }
	.center-key { background: #57edc2; }
	.intake-key { background: #b9a3ff; }
	.legend .waypoint-key, .legend .ball-key { width: 8px; height: 8px; border-radius: 50%; }
	.waypoint-key { background: #b9a3ff; }
	.ball-key { background: #f9c461; }
	.intake-trace { stroke: #b9a3ff; }
	.intake-dot { fill: #b9a3ff; }
	.intake-connector { stroke: #d7caff; opacity: .75; }
	.field { display: block; width: min(100%, 630px); height: auto; margin: 0 auto; background: #282828; }
	.field-footer { border-top: 1px solid #303a49; padding: 10px 16px; color: #a8b3c5; font-size: 12px; }
	.ball, .robot-drag, .heading-handle { cursor: grab; touch-action: none; outline: none; }
	.ball.excluded .ball-disc { fill: #a2a9b5; }
	.ball.dragging, .robot-drag:active, .heading-handle:active { cursor: grabbing; }
	.robot-drag:focus-visible .chassis, .robot-drag:hover .chassis,
	.heading-handle:focus-visible .handle-disc, .heading-handle:hover .handle-disc { stroke: white; }
	.field-size { white-space: nowrap; }
	.ball:focus-visible .ball-disc, .ball:hover .ball-disc { stroke: #fff3d4; }
	.field-header h1 { margin: 0; font-size: 15px; font-weight: 750; }
	@media (max-width: 950px) { .field-panel { border-right: 0; } }
</style>

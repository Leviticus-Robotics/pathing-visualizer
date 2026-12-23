import { replayPose } from './planner';
import { copyField, defaultField, defaultRobot, readPresets, writePresets } from './presets';
import { buildProposals } from './proposals';
import { planSegmentation } from './segmentation';
import { rankIntakeSweeps } from './intake-sweep';
import { rankBallOrders, type RankedBallOrder } from './shortest-four';
import { planBallOrders, type PlannedOrders } from './plan-ball-orders';
import { defaultSplineSettings, type SplineSettings } from './spline/settings';
import type { SplineRequest, SplineResponse } from './spline/worker';
import { createReplay } from './replay.svelte';
import type { FieldPreset, OrderSearch, PickupMode, PlannerMode, Point, Pose, ProposalId, RobotPreset } from './types';

export function createWorkspace(beamWidthLimits: { min: number; max: number }, defaultOrderCount: number) {
	let fields = $state<FieldPreset[]>([defaultField]);
	let robots = $state<RobotPreset[]>([defaultRobot]);
	let fieldSetup = $state(copyField(defaultField));
	let robot = $state({ ...defaultRobot });
	let fieldDirty = $state(false);
	let robotDirty = $state(false);
	let mode = $state<PlannerMode>('spline');
	let pickupMode = $state<PickupMode>('shortest-four');
	let selected = $state<ProposalId>('spline');
	let beamWidth = $state(8);
	let orderCount = $state(defaultOrderCount);
	let orderSearch = $state<OrderSearch>('drive-turn');
	let sweepOrders = $state.raw<RankedBallOrder[]>([]);
	let selectedOrderIndex = $state(0);
	let splineSettings = $state({ ...defaultSplineSettings });
	let splinePending = $state(false);
	let splineMessage = $state('');
	let splineWorker: Worker | undefined;
	let splineTimer: ReturnType<typeof setTimeout> | undefined;
	let plans = $state.raw<PlannedOrders | null>(null);
	let planningMs = $state<number | null>(null);

	const orders = $derived.by(() => {
		if (pickupMode === 'ordered') return null;
		return orderSearch === 'intake-sweep'
			? sweepOrders
			: rankBallOrders(fieldSetup.start, fieldSetup.balls, robot, orderCount, orderSearch);
	});
	const shortestFour = $derived(orders?.[selectedOrderIndex] ?? null);
	const ballCount = $derived(pickupMode === 'ordered' ? fieldSetup.balls.length : Math.min(fieldSetup.balls.length, 4));
	const planMessage = $derived(ballCount === 0 ? 'Add a ball to plan a route.' : splineMessage);
	const route = $derived(plans?.routes[selectedOrderIndex] ?? null);
	const proposals = $derived(buildProposals(route, mode));
	const winner = $derived(route && (orders === null || selectedOrderIndex === plans?.bestOrderIndex) ? mode : null);
	const activeRoute = $derived(proposals.find(({ id }) => id === selected)?.route ?? null);
	const replay = createReplay(() => activeRoute, () => robot.speed);
	const currentPose = $derived(replayPose(activeRoute, fieldSetup.start, replay.elapsed));

	function cancelSpline() {
		if (splineTimer !== undefined) clearTimeout(splineTimer);
		splineTimer = undefined;
		splineWorker?.terminate();
		splineWorker = undefined;
		splinePending = false;
	}

	function stopSpline() {
		cancelSpline();
		splineMessage = 'Spline search stopped.';
	}

	function dispose() {
		cancelSpline();
		replay.stop();
	}

	function planRoutes(delay = 0) {
		cancelSpline();
		splineMessage = '';
		planningMs = null;
		plans = null;
		sweepOrders = [];
		selectedOrderIndex = 0;
		if (ballCount === 0) return;
		const setup = {
			balls: fieldSetup.balls.map((ball) => ({ ...ball })),
			robot: {
				start: { ...fieldSetup.start },
				intakeOffset: robot.length / 2,
				halfWidth: robot.width / 2 - robot.intakeSafety,
				speed: robot.speed,
				turnSpeed: robot.turnSpeed,
				lateralAcceleration: robot.lateralAcceleration,
				curvatureLambda: robot.curvatureLambda
			}
		};
		let sweepMs = 0;
		if (pickupMode === 'shortest-four' && orderSearch === 'intake-sweep') {
			const startedAt = performance.now();
			const ranked = rankIntakeSweeps(setup, beamWidth, orderCount);
			sweepMs = performance.now() - startedAt;
			sweepOrders = ranked;
			if (!ranked.length) {
				splineMessage = 'The intake sweep found no complete order.';
				applyPlans({ routes: [], bestOrderIndex: null }, sweepMs);
				return;
			}
			if (mode === 'beam') {
				applyPlans({ routes: ranked.map(({ route }) => route), bestOrderIndex: 0 }, sweepMs);
				return;
			}
		}
		const orderIndices = orders?.map(({ balls }) => balls) ?? null;
		if (mode === 'spline') {
			splinePending = true;
			const settings = { ...splineSettings };
			splineTimer = setTimeout(() => {
				const worker = new Worker(new URL('./spline/worker.ts', import.meta.url), { type: 'module' });
				splineWorker = worker;
				worker.onmessage = ({ data }: MessageEvent<SplineResponse>) => {
					if (splineWorker !== worker) return;
					cancelSpline();
					if ('error' in data) splineMessage = data.error;
					else applyPlans(data, sweepMs + data.planningMs);
				};
				worker.onerror = () => {
					if (splineWorker !== worker) return;
					cancelSpline();
					splineMessage = 'Spline search failed to load.';
				};
				worker.postMessage({ setup, orders: orderIndices, settings } satisfies SplineRequest);
			}, delay);
			return;
		}
		const startedAt = performance.now();
		const result = planBallOrders(setup, orderIndices, (input) => planSegmentation(input, beamWidth));
		applyPlans(result, performance.now() - startedAt);
	}

	function applyPlans(result: PlannedOrders, elapsed: number) {
		plans = result;
		selectedOrderIndex = result.bestOrderIndex ?? 0;
		planningMs = elapsed;
	}

	function selectOrder(index: number) {
		if (orders === null || !plans || !Number.isInteger(index) || index < 0 || index >= plans.routes.length) return;
		selectedOrderIndex = index;
		selectProposal(mode);
	}

	function updateSplineSettings(settings: SplineSettings) {
		splineSettings = settings;
		run();
	}

	function selectProposal(id: ProposalId) {
		selected = id;
		replay.seek(0);
	}

	function run() {
		planRoutes();
		selectProposal(mode);
	}

	function persist() {
		writePresets({
			fields, robots,
			fieldId: fields.find(({ id }) => id === fieldSetup.id)?.id ?? fields[0].id,
			robotId: robots.find(({ id }) => id === robot.id)?.id ?? robots[0].id
		});
	}

	function restore() {
		const saved = readPresets();
		if (saved) {
			fields = saved.fields;
			robots = saved.robots;
			loadField(fields.find(({ id }) => id === saved.fieldId) ?? fields[0]);
			robot = { ...(robots.find(({ id }) => id === saved.robotId) ?? robots[0]) };
		}
		run();
	}

	function loadField(preset: FieldPreset) {
		fieldSetup = copyField(preset);
		fieldDirty = false;
	}

	function chooseField(id: string) {
		const preset = fields.find((field) => field.id === id);
		if (!preset) return;
		loadField(preset);
		run();
		persist();
	}

	function chooseRobot(id: string) {
		const preset = robots.find((item) => item.id === id);
		if (!preset) return;
		robot = { ...preset };
		robotDirty = false;
		run();
		persist();
	}

	function choosePlanner(nextMode: PlannerMode) {
		mode = nextMode;
		run();
	}

	function choosePickupMode(nextMode: PickupMode) {
		pickupMode = nextMode;
		run();
	}

	function chooseOrderSearch(value: OrderSearch) {
		if (orderSearch === value) return;
		orderSearch = value;
		run();
	}

	function setOrderCount(value: number) {
		if (!Number.isSafeInteger(value) || value < 1 || value === orderCount) return;
		orderCount = value;
		run();
	}

	function setBeamWidth(value: number) {
		if (!Number.isSafeInteger(value) || value < beamWidthLimits.min || value > beamWidthLimits.max) return;
		beamWidth = value;
		run();
	}

	function updateField(preset: FieldPreset) {
		fieldSetup = preset;
		fieldDirty = true;
		run();
	}

	function updateRobot(preset: RobotPreset) {
		robot = preset;
		robotDirty = true;
		run();
	}

	function newField() {
		fieldSetup = { ...copyField(fieldSetup), id: crypto.randomUUID(), name: '' };
		fieldDirty = true;
	}

	function newRobot() {
		robot = { ...robot, id: crypto.randomUUID(), name: '' };
		robotDirty = true;
	}

	function renameField(name: string) {
		fieldSetup.name = name;
		fieldDirty = true;
	}

	function renameRobot(name: string) {
		robot.name = name;
		robotDirty = true;
	}

	function saveField() {
		const name = fieldSetup.name.trim();
		if (!name) return;
		const preset = copyField({ ...fieldSetup, name });
		fields = fields.some(({ id }) => id === preset.id)
			? fields.map((field) => field.id === preset.id ? preset : field)
			: [...fields, preset];
		fieldSetup.name = name;
		fieldDirty = false;
		persist();
	}

	function saveRobot() {
		const name = robot.name.trim();
		if (!name) return;
		const preset = { ...robot, name };
		robots = robots.some(({ id }) => id === preset.id)
			? robots.map((item) => item.id === preset.id ? preset : item)
			: [...robots, preset];
		robot.name = name;
		robotDirty = false;
		persist();
	}

	function moveStart(pose: Pose) {
		replay.seek(0);
		fieldSetup.start = pose;
		fieldDirty = true;
		if (mode === 'spline') selected = mode;
		planRoutes(90);
	}

	function moveBall(index: number, point: Point) {
		replay.seek(0);
		fieldSetup.balls[index] = point;
		fieldDirty = true;
		if (mode === 'spline') selected = mode;
		planRoutes(90);
	}

	return {
		get fields() { return fields; },
		get robots() { return robots; },
		get field() { return fieldSetup; },
		get robot() { return robot; },
		get fieldDirty() { return fieldDirty; },
		get robotDirty() { return robotDirty; },
		get mode() { return mode; },
		get pickupMode() { return pickupMode; },
		get ballCount() { return ballCount; },
		get shortestFour() { return shortestFour; },
		get orderCount() { return orderCount; },
		get orderSearch() { return orderSearch; },
		get availableOrders() { return orders?.length ?? 0; },
		get selectedOrderIndex() { return selectedOrderIndex; },
		get beamWidth() { return beamWidth; },
		get splineSettings() { return splineSettings; },
		get splinePending() { return splinePending; },
		get planMessage() { return planMessage; },
		get planningMs() { return planningMs; },
		get proposals() { return proposals; },
		get winner() { return winner; },
		get selected() { return selected; },
		get activeRoute() { return activeRoute; },
		get currentPose() { return currentPose; },
		replay, restore, run, dispose, stopSpline, updateSplineSettings, chooseField, chooseRobot, choosePlanner, choosePickupMode, chooseOrderSearch, setOrderCount, setBeamWidth, selectOrder, selectProposal, saveField, saveRobot, moveStart, moveBall,
		updateField, updateRobot, newField, newRobot, renameField, renameRobot
	};
}

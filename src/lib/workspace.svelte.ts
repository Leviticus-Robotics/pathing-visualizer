import { replayPose } from './planner';
import { copyField, defaultField, defaultRobot, readPresets, writePresets } from './presets';
import { buildProposals } from './proposals';
import { planSegmentation } from './segmentation';
import { findShortestFour } from './shortest-four';
import { defaultSplineSettings, type SplineSettings } from './spline/settings';
import type { SplineRequest, SplineResponse } from './spline/worker';
import { createReplay } from './replay.svelte';
import type { FieldPreset, PickupMode, PlannerMode, Point, Pose, ProposalId, RobotPreset, Route } from './types';

export function createWorkspace(beamWidthLimits: { min: number; max: number }) {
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
	let splineSettings = $state({ ...defaultSplineSettings });
	let splinePending = $state(false);
	let splineMessage = $state('');
	let splineWorker: Worker | undefined;
	let splineTimer: ReturnType<typeof setTimeout> | undefined;
	let route = $state.raw<Route | null>(null);
	let planningMs = $state<number | null>(null);

	const shortestFour = $derived(pickupMode === 'shortest-four' ? findShortestFour(fieldSetup.start, fieldSetup.balls) : null);
	const ballCount = $derived(pickupMode === 'shortest-four' ? shortestFour?.balls.length ?? 0 : fieldSetup.balls.length);
	const planMessage = $derived(ballCount === 0
		? 'Add a ball to plan a route.'
		: splineMessage);
	const proposals = $derived(buildProposals(route, mode, robot.speed));
	const winner = $derived(route ? mode : null);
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
		if (ballCount === 0) {
			route = null;
			return;
		}
		const orderedBalls = shortestFour ? shortestFour.balls.map((index) => fieldSetup.balls[index]) : fieldSetup.balls;
		const setup = {
			balls: orderedBalls.map((ball) => ({ ...ball })),
			robot: {
				start: { ...fieldSetup.start },
				intakeOffset: robot.length / 2,
				halfWidth: robot.width / 2 - robot.intakeSafety,
				speed: robot.speed,
				turnSpeed: robot.turnSpeed,
				lateralAcceleration: robot.lateralAcceleration
			}
		};
		if (mode === 'spline') {
			route = null;
			splinePending = true;
			const settings = { ...splineSettings };
			splineTimer = setTimeout(() => {
				const worker = new Worker(new URL('./spline/worker.ts', import.meta.url), { type: 'module' });
				splineWorker = worker;
				worker.onmessage = ({ data }: MessageEvent<SplineResponse>) => {
					if (splineWorker !== worker) return;
					cancelSpline();
					if ('error' in data) splineMessage = data.error;
					else {
						route = data.route;
						planningMs = data.planningMs;
					}
				};
				worker.onerror = () => {
					if (splineWorker !== worker) return;
					cancelSpline();
					splineMessage = 'Spline search failed to load.';
				};
				worker.postMessage({ setup, settings } satisfies SplineRequest);
			}, delay);
			return;
		}
		const startedAt = performance.now();
		route = planSegmentation(setup, beamWidth);
		planningMs = performance.now() - startedAt;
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
		replay, restore, run, dispose, stopSpline, updateSplineSettings, chooseField, chooseRobot, choosePlanner, choosePickupMode, setBeamWidth, selectProposal, saveField, saveRobot, moveStart, moveBall,
		updateField, updateRobot, newField, newRobot, renameField, renameRobot
	};
}

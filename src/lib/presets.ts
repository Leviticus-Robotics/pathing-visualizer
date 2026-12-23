import { intakeMidpoint } from './intake-geometry';
import { INCHES_PER_FOOT } from './planner';
import { defaultRobot } from './robot-defaults';
import type { FieldPreset, RobotPreset, SavedPresets } from './types';

const defaultIntakeStart = { x: 20.4, y: 25.2, heading: 0.31 };

export const defaultField: FieldPreset = {
	id: 'five-ball-example',
	name: 'Five-ball example',
	start: { ...defaultIntakeStart, ...intakeMidpoint(defaultIntakeStart, -defaultRobot.length / 2) },
	balls: [
		{ x: 46.6, y: 14 },
		{ x: 53, y: 10.9 },
		{ x: 82.5, y: 26.4 },
		{ x: 77, y: 42.4 },
		{ x: 44, y: 37.3 }
	]
};

const previousDefaultField: FieldPreset = {
	id: 'two-ball-example',
	name: 'Two-ball example',
	start: { x: 15, y: 27, heading: 0.4 },
	balls: [{ x: 51, y: 27 }, { x: 66, y: 27 }]
};

export { defaultRobot } from './robot-defaults';

const previousDefault = { length: 9.84, width: 24, speed: 12, turnSpeed: 10, lateralAcceleration: 24 };

function refreshDefaultRobot(robot: RobotPreset): RobotPreset {
	if (robot.id === defaultRobot.id && robot.name === defaultRobot.name &&
		robot.length === previousDefault.length && robot.width === previousDefault.width &&
		robot.speed === previousDefault.speed && robot.turnSpeed === previousDefault.turnSpeed &&
		robot.lateralAcceleration === previousDefault.lateralAcceleration && robot.intakeSafety === defaultRobot.intakeSafety) {
		return { ...defaultRobot, curvatureLambda: robot.curvatureLambda };
	}
	return robot;
}

export function copyField(field: FieldPreset): FieldPreset {
	return { ...field, start: { ...field.start }, balls: field.balls.map((ball) => ({ ...ball })) };
}

function refreshDefaultField(saved: SavedPresets): SavedPresets {
	const previous = previousDefaultField;
	const unmodified = saved.fields.find((field) =>
		field.id === previous.id && field.name === previous.name &&
		field.start.x === previous.start.x && field.start.y === previous.start.y &&
		field.start.heading === previous.start.heading && field.balls.length === previous.balls.length &&
		field.balls.every((ball, index) => ball.x === previous.balls[index].x && ball.y === previous.balls[index].y)
	);
	const fields = saved.fields.filter((field) => field !== unmodified);
	if (!fields.some(({ id }) => id === defaultField.id)) fields.unshift(copyField(defaultField));
	return { ...saved, fields, fieldId: saved.fieldId === unmodified?.id ? defaultField.id : saved.fieldId };
}

const storageKey = 'biobuzz-pathing-presets-v3';
const intakeStartStorageKey = 'biobuzz-pathing-presets-v2';
const legacyStorageKey = 'biobuzz-pathing-presets-v1';

function positiveOrDefault(value: number | undefined, fallback: number) {
	return value !== undefined && Number.isFinite(value) && value > 0 ? value : fallback;
}

function readStoredPresets(key: string): SavedPresets | null {
	type OptionalRobotSettings = 'speed' | 'turnSpeed' | 'lateralAcceleration' | 'intakeSafety' | 'curvatureLambda';
	type StoredRobot = Omit<RobotPreset, OptionalRobotSettings> & Partial<Pick<RobotPreset, OptionalRobotSettings>>;
	const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as
		(Omit<SavedPresets, 'robots'> & { robots: StoredRobot[] }) | null;
	if (!Array.isArray(saved?.fields) || !saved.fields.length ||
		!Array.isArray(saved?.robots) || !saved.robots.length) return null;

	return {
		...saved,
		robots: saved.robots.map((robot) => ({
			...robot,
			speed: positiveOrDefault(robot.speed, previousDefault.speed),
			turnSpeed: positiveOrDefault(robot.turnSpeed, previousDefault.turnSpeed),
			intakeSafety: Math.min(robot.width / 2, positiveOrDefault(robot.intakeSafety, defaultRobot.intakeSafety)),
			lateralAcceleration: positiveOrDefault(robot.lateralAcceleration, previousDefault.lateralAcceleration),
			curvatureLambda: positiveOrDefault(robot.curvatureLambda, defaultRobot.curvatureLambda)
		}))
	};
}

function migrateIntakeStarts(saved: SavedPresets): SavedPresets {
	// Fields and robots are independent, so use the previously selected robot for the offset.
	const robot = saved.robots.find(({ id }) => id === saved.robotId) ?? saved.robots[0];
	const refreshed = refreshDefaultField(saved);
	const migrated: SavedPresets = {
		...refreshed,
		fields: refreshed.fields.map((field) => saved.fields.includes(field) ? {
			...field,
			start: { ...field.start, ...intakeMidpoint(field.start, -robot.length / 2) }
		} : field),
		robots: saved.robots.map(refreshDefaultRobot)
	};
	writePresets(migrated);
	return migrated;
}

export function readPresets(): SavedPresets | null {
	try {
		const saved = readStoredPresets(storageKey);
		if (saved) return saved;

		const intakeStarts = readStoredPresets(intakeStartStorageKey);
		if (intakeStarts) return migrateIntakeStarts(intakeStarts);

		const legacy = readStoredPresets(legacyStorageKey);
		if (!legacy) return null;
		const toInches = (feet: number) => Number((feet * INCHES_PER_FOOT).toPrecision(15));
		return migrateIntakeStarts({
			...legacy,
			fields: legacy.fields.map((field) => ({
				...field,
				start: { ...field.start, x: toInches(field.start.x), y: toInches(field.start.y) },
				balls: field.balls.map(({ x, y }) => ({ x: toInches(x), y: toInches(y) }))
			})),
			robots: legacy.robots.map((robot) => ({
				...robot, length: toInches(robot.length), width: toInches(robot.width),
				intakeSafety: toInches(robot.intakeSafety)
			}))
		});
	} catch {
		return null;
	}
}

export function writePresets(presets: SavedPresets) {
	try {
		localStorage.setItem(storageKey, JSON.stringify(presets));
	} catch {
		// Presets remain available in the current session.
	}
}

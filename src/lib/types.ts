export type Point = { x: number; y: number };
export type Pose = Point & { heading: number };
export type Pickup = Pose & { ball: number; distance: number; elapsed?: number; parameter?: number };
export type BezierControls = [Point, Point, Point, Point];
export type SplineSample = { t: number; distance: number; turnTime: number; curvatureTime: number; time: number };
export type SplineLeg = { controls: BezierControls; samples: SplineSample[] };

export type Leg = {
	start: Pose;
	end: Pose;
	pickups: Pickup[];
	driveTime: number;
	turnTime: number;
	curvatureTime?: number;
	curvaturePenalty?: number;
	spline?: SplineLeg;
};

export type Route = {
	legs: Leg[];
	driveTime: number;
	turnTime: number;
	curvatureTime: number;
	curvaturePenalty: number;
	total: number;
};

export type Robot = { start: Pose; intakeOffset: number; halfWidth: number; speed: number; turnSpeed: number; lateralAcceleration: number; curvatureLambda: number };
export type Setup = { balls: Point[]; robot: Robot };
export type PickupMode = 'ordered' | 'shortest-four';
export type OrderSearch = 'drive-turn' | 'distance' | 'intake-sweep';
export type PlannerMode = 'spline' | 'beam';
export type ProposalId = PlannerMode;
export type Proposal = { id: ProposalId; name: string; color: string; route: Route | null };

export type FieldPreset = {
	id: string;
	name: string;
	start: Pose;
	balls: Point[];
};

export type RobotPreset = Pick<Robot, 'speed' | 'turnSpeed' | 'lateralAcceleration' | 'curvatureLambda'> & {
	id: string;
	name: string;
	length: number;
	width: number;
	intakeSafety: number;
};
export type PresetKind = 'field' | 'robot';
export type SavedPresets = {
	fields: FieldPreset[];
	robots: RobotPreset[];
	fieldId: string;
	robotId: string;
};

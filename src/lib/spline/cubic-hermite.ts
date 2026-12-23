import type { BezierControls, Point, Pose } from '../types';
import { derivative, evaluate, product, rootsBetweenBoundaries, rootsOnUnitInterval, sortedUnique, sum } from './polynomial';

function coefficients(a: number, b: number, c: number, d: number) {
	return [a, 3 * (b - a), 3 * (a - 2 * b + c), d - a + 3 * (b - c)];
}

function interpolate(a: Point, b: Point, t: number): Point {
	return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export class CubicHermite {
	private readonly x: number[];
	private readonly y: number[];
	private readonly dx: number[];
	private readonly dy: number[];
	private readonly ddx: number[];
	private readonly ddy: number[];

	constructor(readonly controls: BezierControls) {
		const [a, b, c, d] = controls;
		this.x = coefficients(a.x, b.x, c.x, d.x);
		this.y = coefficients(a.y, b.y, c.y, d.y);
		this.dx = derivative(this.x);
		this.dy = derivative(this.y);
		this.ddx = derivative(this.dx);
		this.ddy = derivative(this.dy);
	}

	static fromDerivatives(start: Point, end: Point, departure: Point, arrival: Point) {
		return new CubicHermite([
			start,
			{ x: start.x + departure.x / 3, y: start.y + departure.y / 3 },
			{ x: end.x - arrival.x / 3, y: end.y - arrival.y / 3 },
			end
		]);
	}

	position(t: number): Point {
		if (t === 0) return this.controls[0];
		if (t === 1) return this.controls[3];
		return { x: evaluate(this.x, t), y: evaluate(this.y, t) };
	}

	tangent(t: number): Point {
		return { x: evaluate(this.dx, t), y: evaluate(this.dy, t) };
	}

	secondDerivative(t: number): Point {
		return { x: evaluate(this.ddx, t), y: evaluate(this.ddy, t) };
	}

	pose(t: number): Pose {
		const tangent = this.tangent(t);
		return { ...this.position(t), heading: Math.atan2(tangent.y, tangent.x) };
	}

	contactParameters(ball: Point, intakeOffset: number): number[] {
		const x = [-this.x[0] + ball.x, ...this.x.slice(1).map((value) => -value)];
		const y = [-this.y[0] + ball.y, ...this.y.slice(1).map((value) => -value)];
		const projection = sum(product(x, this.dx), product(y, this.dy));
		const speedSquared = sum(product(this.dx, this.dx), product(this.dy, this.dy));

		// The ball touches the intake line when its forward projection is the intake offset.
		// Isolate extrema of projection / speed to bracket roots of the unsquared contact equation.
		const twiceDerivative = derivative(projection).map((coefficient) => 2 * coefficient);
		const extrema = sum(product(twiceDerivative, speedSquared), product(projection, derivative(speedSquared)), -1);
		return rootsBetweenBoundaries((t) => {
			const point = this.position(t);
			const tangent = this.tangent(t);
			return ((ball.x - point.x) * tangent.x + (ball.y - point.y) * tangent.y) /
				Math.hypot(tangent.x, tangent.y) - intakeOffset;
		}, rootsOnUnitInterval(extrema), 1e-8);
	}

	isRegular(): boolean {
		const lengthSquared = sum(product(this.dx, this.dx), product(this.dy, this.dy));
		const extrema = rootsOnUnitInterval(derivative(lengthSquared));
		return [0, ...extrema, 1].every((t) => {
			const { x, y } = this.tangent(t);
			return Math.hypot(x, y) > 1e-6;
		});
	}

	headingBreakpoints(): number[] {
		const cross = sum(product(this.dx, this.ddy), product(this.dy, this.ddx), -1);
		return sortedUnique([
			...rootsOnUnitInterval(cross),
			...rootsOnUnitInterval(this.dx),
			...rootsOnUnitInterval(this.dy)
		]);
	}

	prefix(t: number): CubicHermite {
		const [a, b, c] = this.controls;
		const ab = interpolate(a, b, t);
		const bc = interpolate(b, c, t);
		const abc = interpolate(ab, bc, t);
		return new CubicHermite([a, ab, abc, this.position(t)]);
	}
}

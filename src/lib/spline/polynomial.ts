type Polynomial = readonly number[];
const ROOT_EPSILON = 1e-9;

export function evaluate(coefficients: Polynomial, t: number): number {
	let value = 0;
	for (let i = coefficients.length - 1; i >= 0; i--) value = value * t + coefficients[i];
	return value;
}

export function derivative(coefficients: Polynomial): number[] {
	return coefficients.slice(1).map((value, i) => value * (i + 1));
}

export function product(a: Polynomial, b: Polynomial): number[] {
	const coefficients = new Array<number>(a.length + b.length - 1).fill(0);
	for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
		coefficients[i + j] += a[i] * b[j];
	}
	return coefficients;
}

export function sum(a: Polynomial, b: Polynomial, sign = 1): number[] {
	return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => (a[i] ?? 0) + sign * (b[i] ?? 0));
}

export function sortedUnique(values: number[]): number[] {
	return values.sort((a, b) => a - b).filter((value, i) => i === 0 || value - values[i - 1] > ROOT_EPSILON);
}

// Derivative roots partition the interval into monotone pieces. Testing those
// boundaries also captures even-multiplicity roots with no sign change.
export function rootsOnUnitInterval(coefficients: Polynomial): number[] {
	const scale = Math.max(...coefficients.map(Math.abs));
	if (!scale) return [];
	const p = coefficients.map((coefficient) => coefficient / scale);
	while (p.length > 1 && Math.abs(p[p.length - 1]) < 1e-14) p.pop();
	if (p.length < 2) return [];

	return rootsBetweenBoundaries((t) => evaluate(p, t), rootsOnUnitInterval(derivative(p)), 1e-11);
}

export function rootsBetweenBoundaries(
	evaluateAt: (t: number) => number, interior: number[], tolerance: number
): number[] {
	const boundaries = sortedUnique([0, ...interior, 1]);
	const values = boundaries.map(evaluateAt);
	const roots: number[] = [];
	for (const [i, t] of boundaries.entries()) {
		if (Math.abs(values[i]) < tolerance) roots.push(t);
		if (i === 0 || Math.sign(values[i - 1]) * Math.sign(values[i]) >= 0) continue;
		let low = boundaries[i - 1];
		let high = t;
		const sign = Math.sign(values[i - 1]);
		for (let step = 0; step < 40; step++) {
			const middle = (low + high) / 2;
			if (evaluateAt(middle) * sign > 0) low = middle;
			else high = middle;
		}
		roots.push((low + high) / 2);
	}
	return sortedUnique(roots);
}

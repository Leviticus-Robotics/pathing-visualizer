export type SplineSettings = {
	headingSamples: number;
	departureScale: number;
	arrivalScale: number;
	tryOtherLengths: boolean;
};

export const defaultSplineSettings: SplineSettings = {
	headingSamples: 20,
	departureScale: 0.5,
	arrivalScale: 0.5,
	tryOtherLengths: false
};

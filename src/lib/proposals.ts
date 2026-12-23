import type { PlannerMode, Proposal, Route } from './types';

const plannerInfo: Record<PlannerMode, Omit<Proposal, 'id' | 'route'>> = {
	spline: { name: 'Hermite spline route', color: '#69e5c1' },
	beam: { name: 'Segmentation beam', color: '#3dddb0' }
};

export function buildProposals(route: Route | null, mode: PlannerMode): Proposal[] {
	return [{ id: mode, ...plannerInfo[mode], route }];
}

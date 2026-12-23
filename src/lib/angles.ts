export function signedTurn(from: number, to: number) {
	return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

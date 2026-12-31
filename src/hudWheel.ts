// Mouse-wheel adjustment for the volume and brightness HUD cards.

/** One wheel step changes the volume by 2% (as Windows' volume keys do). */
export const VOLUME_WHEEL_STEP = 0.02;
/** One wheel step changes the brightness by 5 points. */
export const BRIGHTNESS_WHEEL_STEP = 5;

/** `WheelEvent.deltaMode` values. */
export const DOM_DELTA_PIXEL = 0;
export const DOM_DELTA_LINE = 1;
export const DOM_DELTA_PAGE = 2;

// One mouse-wheel notch is 100 px in Chromium, or 3 lines; a page is one step.
const PIXELS_PER_STEP = 100;
const LINES_PER_STEP = 3;
// Partial deltas such as 3 x 33.333 px must still add up to a whole step.
const EPSILON = 1e-6;

/**
 * Turns vertical wheel movement into whole steps, positive for wheel up.
 * `pending` carries the fraction of a step left over from earlier events, so
 * a precision touchpad's small deltas add up instead of each being lost or
 * each counting as a full step. Reversing direction drops that leftover.
 * Horizontal movement is never passed in, so it is ignored.
 */
export function wheelSteps(
	pending: number,
	deltaY: number,
	deltaMode: number
): { steps: number; pending: number } {
	const unit =
		deltaMode === DOM_DELTA_LINE ? LINES_PER_STEP : deltaMode === DOM_DELTA_PAGE ? 1 : PIXELS_PER_STEP;
	// Scrolling down has a positive deltaY; up means "more".
	const up = Number.isFinite(deltaY) ? -deltaY / unit : 0;
	if (up === 0) return { steps: 0, pending };
	const carried = Math.sign(pending) === Math.sign(up) ? pending : 0;
	const total = carried + up;
	const steps = Math.trunc(total + Math.sign(total) * EPSILON);
	const rest = total - steps;
	return { steps, pending: Math.abs(rest) < EPSILON ? 0 : rest };
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * The volume (0 to 1) after `steps` wheel steps, or `null` when nothing would
 * change, so no redundant update is sent at a limit. While muted, wheel up
 * unmutes one step above the kept level and wheel down leaves it at zero.
 * Results sit on a whole-percent grid, so repeated steps never drift.
 */
export function stepVolume(current: number, muted: boolean, steps: number): number | null {
	if (steps === 0) return null;
	if (muted && steps < 0) return null;
	const base = muted ? Math.max(0, current) : current;
	const next = clamp(Math.round((base + steps * VOLUME_WHEEL_STEP) * 100) / 100, 0, 1);
	// Unmuting is a change even when the level itself stays the same.
	if (muted) return next > 0 ? next : null;
	return next === current ? null : next;
}

/**
 * The brightness (0 to 100, whole numbers) after `steps` wheel steps, or
 * `null` when nothing would change.
 */
export function stepBrightness(current: number, steps: number): number | null {
	if (steps === 0) return null;
	const next = clamp(Math.round(current + steps * BRIGHTNESS_WHEEL_STEP), 0, 100);
	return next === Math.round(current) ? null : next;
}

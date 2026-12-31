import { describe, expect, test } from "bun:test";
import {
	BRIGHTNESS_WHEEL_STEP,
	DOM_DELTA_LINE,
	DOM_DELTA_PAGE,
	DOM_DELTA_PIXEL,
	VOLUME_WHEEL_STEP,
	stepBrightness,
	stepVolume,
	wheelSteps
} from "../src/hudWheel";

/** Feeds deltas through `wheelSteps` like successive wheel events. */
function feed(deltas: number[], mode = DOM_DELTA_PIXEL) {
	let pending = 0;
	const steps: number[] = [];
	for (const delta of deltas) {
		const result = wheelSteps(pending, delta, mode);
		pending = result.pending;
		steps.push(result.steps);
	}
	return { steps, pending };
}

describe("wheelSteps", () => {
	test("one mouse notch is one step; up is positive, down negative", () => {
		expect(wheelSteps(0, -100, DOM_DELTA_PIXEL)).toEqual({ steps: 1, pending: 0 });
		expect(wheelSteps(0, 100, DOM_DELTA_PIXEL)).toEqual({ steps: -1, pending: 0 });
		expect(wheelSteps(0, -300, DOM_DELTA_PIXEL)).toEqual({ steps: 3, pending: 0 });
	});

	test("precision touchpad deltas accumulate into whole steps", () => {
		const { steps, pending } = feed([-30, -30, -30, -30, -30]);
		// 150 px up: one step once 100 px is reached, the rest carried.
		expect(steps).toEqual([0, 0, 0, 1, 0]);
		expect(pending).toBeCloseTo(0.5);
	});

	test("fractional pixel deltas still add up to exact steps", () => {
		const third = 100 / 3;
		expect(feed([-third, -third, -third]).steps).toEqual([0, 0, 1]);
		expect(feed([-third, -third, -third]).pending).toBe(0);
	});

	test("reversing direction drops the leftover instead of undoing it", () => {
		const { steps } = feed([-90, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10]);
		// The 90 px up is forgotten; 100 px down then makes one step down.
		expect(steps.slice(0, 1)).toEqual([0]);
		expect(steps.reduce((a, b) => a + b, 0)).toBe(-1);
		expect(steps[steps.length - 1]).toBe(-1);
	});

	test("line mode: three lines are one step", () => {
		expect(wheelSteps(0, -3, DOM_DELTA_LINE)).toEqual({ steps: 1, pending: 0 });
		expect(wheelSteps(0, 6, DOM_DELTA_LINE)).toEqual({ steps: -2, pending: 0 });
		expect(feed([-1, -1, -1], DOM_DELTA_LINE).steps).toEqual([0, 0, 1]);
	});

	test("page mode: each page is one step", () => {
		expect(wheelSteps(0, -1, DOM_DELTA_PAGE)).toEqual({ steps: 1, pending: 0 });
		expect(wheelSteps(0, 2, DOM_DELTA_PAGE)).toEqual({ steps: -2, pending: 0 });
	});

	test("no vertical movement (a horizontal-only event) changes nothing", () => {
		expect(wheelSteps(0, 0, DOM_DELTA_PIXEL)).toEqual({ steps: 0, pending: 0 });
		// The carried fraction survives a horizontal-only event.
		expect(wheelSteps(0.4, 0, DOM_DELTA_PIXEL)).toEqual({ steps: 0, pending: 0.4 });
		expect(wheelSteps(0, Number.NaN, DOM_DELTA_PIXEL)).toEqual({ steps: 0, pending: 0 });
	});
});

describe("stepVolume", () => {
	test("steps of 2% in both directions", () => {
		expect(VOLUME_WHEEL_STEP).toBe(0.02);
		expect(stepVolume(0.5, false, 1)).toBe(0.52);
		expect(stepVolume(0.5, false, -1)).toBe(0.48);
		expect(stepVolume(0.5, false, 3)).toBe(0.56);
	});

	test("stays within 0 and 1", () => {
		expect(stepVolume(0.99, false, 1)).toBe(1);
		expect(stepVolume(0.01, false, -1)).toBe(0);
		expect(stepVolume(0.5, false, 100)).toBe(1);
		expect(stepVolume(0.5, false, -100)).toBe(0);
	});

	test("no redundant update at a limit", () => {
		expect(stepVolume(1, false, 1)).toBeNull();
		expect(stepVolume(0, false, -1)).toBeNull();
		expect(stepVolume(0.5, false, 0)).toBeNull();
	});

	test("repeated steps never drift off the whole-percent grid", () => {
		let volume = 0;
		for (let i = 0; i < 50; i++) volume = stepVolume(volume, false, 1) ?? volume;
		expect(volume).toBe(1);
		for (let i = 0; i < 7; i++) volume = stepVolume(volume, false, -1) ?? volume;
		expect(volume).toBe(0.86);
		// An off-grid value from a drag lands back on the grid.
		expect(stepVolume(0.437, false, 1)).toBe(0.46);
		expect(stepVolume(0.1, false, 1)).toBe(0.12);
	});

	test("wheel up while muted unmutes one step above the kept level", () => {
		expect(stepVolume(0.4, true, 1)).toBe(0.42);
		expect(stepVolume(0, true, 1)).toBe(0.02);
		// At full volume the level stays, but unmuting is still an update.
		expect(stepVolume(1, true, 1)).toBe(1);
	});

	test("wheel down while muted leaves it at zero", () => {
		expect(stepVolume(0.4, true, -1)).toBeNull();
		expect(stepVolume(0, true, -3)).toBeNull();
	});
});

describe("stepBrightness", () => {
	test("steps of 5 in both directions", () => {
		expect(BRIGHTNESS_WHEEL_STEP).toBe(5);
		expect(stepBrightness(50, 1)).toBe(55);
		expect(stepBrightness(50, -1)).toBe(45);
		expect(stepBrightness(50, -2)).toBe(40);
	});

	test("stays within 0 and 100 as whole numbers", () => {
		expect(stepBrightness(98, 1)).toBe(100);
		expect(stepBrightness(3, -1)).toBe(0);
		expect(stepBrightness(47.3, 1)).toBe(52);
		expect(stepBrightness(50, 100)).toBe(100);
	});

	test("no redundant update at a limit", () => {
		expect(stepBrightness(100, 1)).toBeNull();
		expect(stepBrightness(0, -1)).toBeNull();
		expect(stepBrightness(99.8, 1)).toBeNull();
		expect(stepBrightness(50, 0)).toBeNull();
	});
});

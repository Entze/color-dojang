// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { EXAMPLE, recolor, removeColor } from "./palette.ts";
import {
	checkRequirements,
	dropRequirement,
	requireContrast,
} from "./requirements.ts";

const empty = { ...EXAMPLE, requirements: [] };

describe("requirements", () => {
	it("holds one requirement per pair, regardless of the order", () => {
		let palette = requireContrast(empty, ["c1", "c2"], 4.5);
		palette = requireContrast(palette, ["c2", "c1"], 7);
		expect(palette.requirements.map(({ minimum }) => minimum)).toEqual([7]);
		expect(dropRequirement(palette, ["c1", "c2"]).requirements).toEqual([]);
	});

	it.each([
		[["c1", "c1"], 4.5],
		[["c1", "c2"], 0.5],
		[["c1", "c2"], 22],
		[["c1", "c2"], Number.NaN],
	] as const)("ignores %j with %d", (pair, minimum) => {
		expect(requireContrast(empty, pair, minimum)).toBe(empty);
	});

	it("stays the same object if nothing changes", () => {
		const palette = requireContrast(empty, ["c1", "c2"], 4.5);
		expect(requireContrast(palette, ["c1", "c2"], 4.5)).toBe(palette);
	});

	it("is met from the minimum on", () => {
		let palette = recolor(empty, "c1", "#ffffff");
		palette = recolor(palette, "c2", "#000000");
		palette = requireContrast(palette, ["c1", "c2"], 21);
		expect(checkRequirements(palette)[0]?.met).toBe(true);
		palette = recolor(palette, "c2", "#010101");
		expect(checkRequirements(palette)[0]?.met).toBe(false);
	});

	it("disappears together with a color", () => {
		const palette = requireContrast(empty, ["c1", "c2"], 4.5);
		expect(removeColor(palette, "c2").requirements).toEqual([]);
		expect(removeColor(palette, "c3").requirements).toHaveLength(1);
	});
});

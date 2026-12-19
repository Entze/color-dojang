// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { VISIONS } from "../color/metrics.ts";
import {
	addGroup,
	changeGroup,
	findOverlaps,
	type Group,
	isThreshold,
	removeGroup,
	toggleMember,
} from "./groups.ts";
import { EXAMPLE, type Palette, recolor, removeColor } from "./palette.ts";

const group: Group = {
	id: "g1",
	name: "states",
	members: ["c3", "c4"],
	threshold: 10,
};
const withColors = (a: `#${string}`, b: `#${string}`): Palette => ({
	...recolor(recolor(EXAMPLE, "c3", a), "c4", b),
	groups: [group],
});

describe("groups", () => {
	it("finds colors that only overlap for some visions", () => {
		const palette = withColors("#9c5a3c", "#6f7030");
		const counts = VISIONS.map((v) => findOverlaps(palette, group, v).length);
		expect(counts[0]).toBe(0);
		expect(Math.max(...counts)).toBe(1);
	});

	it("does not count a difference that equals the threshold", () => {
		const palette = withColors("#2f6f5e", "#2f6f5e");
		expect(findOverlaps(palette, group, "normal")[0]?.difference).toBe(0);
		expect(findOverlaps(palette, { ...group, threshold: 0 }, "normal")).toEqual(
			[],
		);
	});

	it("lists the closest pairs first", () => {
		const all = { ...group, members: ["c1", "c2", "c3", "c4"], threshold: 100 };
		const found = findOverlaps(EXAMPLE, all, "protan").map((o) => o.difference);
		expect(found.length).toBeGreaterThan(3);
		expect(found).toEqual([...found].sort((a, b) => a - b));
	});

	it("gives added groups unused names", () => {
		let palette: Palette = { ...EXAMPLE, groups: [] };
		for (let i = 0; i < 3; i++) palette = addGroup(palette).palette;
		palette = addGroup(removeGroup(palette, "g2")).palette;
		expect(new Set(palette.groups.map(({ name }) => name)).size).toBe(3);
	});

	it("lets a color belong to several groups", () => {
		let { palette, id } = addGroup({ ...EXAMPLE, groups: [group] });
		palette = toggleMember(palette, id, "c3");
		expect(palette.groups.map(({ members }) => members)).toEqual([
			["c3", "c4"],
			["c3"],
		]);
		expect(toggleMember(palette, id, "c3").groups[1]?.members).toEqual([]);
	});

	it("loses a color that is removed from the palette", () => {
		const palette = { ...EXAMPLE, groups: [group] };
		expect(removeColor(palette, "c3").groups[0]?.members).toEqual(["c4"]);
	});

	it("stays the same object if nothing changes", () => {
		const palette = { ...EXAMPLE, groups: [group] };
		expect(changeGroup(palette, "g1", { threshold: 10 })).toBe(palette);
	});

	it.each([
		[0, true],
		[100, true],
		[-1, false],
		[101, false],
		[Number.NaN, false],
	])("accepts the threshold %d: %s", (value, expected) => {
		expect(isThreshold(value)).toBe(expected);
	});
});

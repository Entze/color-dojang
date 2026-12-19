// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { contrast, difference, VISIONS } from "../color/metrics.ts";
import {
	type Cell,
	COLUMNS,
	type ContrastConstraint,
	cellsAt,
	createTest,
	findChroma,
	findNearest,
	ROWS,
	withoutMissing,
} from "./constraints.ts";
import { EXAMPLE, recolor } from "./palette.ts";

const white = recolor(EXAMPLE, "c1", "#ffffff");
const minimum = (color: string, ratio: number): ContrastConstraint => ({
	color,
	limit: "minimum",
	ratio,
});
const maximum = (color: string, ratio: number): ContrastConstraint => ({
	color,
	limit: "maximum",
	ratio,
});

describe("cells", () => {
	it("cover the whole range of lightness and hue", () => {
		const cells = cellsAt(0.04);
		expect(cells).toHaveLength(COLUMNS * ROWS);
		expect(cells[0]?.lightness).toBe(100);
		expect(cells.at(-1)).toMatchObject({ lightness: 0, hue: 355 });
	});

	it("have no color where sRGB ends", () => {
		const missing = (chroma: number) =>
			cellsAt(chroma).filter(({ color }) => !color).length;
		expect(missing(0)).toBe(0);
		expect(missing(0.2)).toBeGreaterThan(missing(0.04));
	});
});

describe("dark cells", () => {
	it("do not show black at a chroma that black does not have", () => {
		for (const chroma of [0.04, 0.12, 0.2, 0.32])
			expect(cellsAt(chroma).some(({ color }) => color === "#000000")).toBe(
				false,
			);
		expect(cellsAt(0).some(({ color }) => color === "#000000")).toBe(true);
	});
});

describe("createTest", () => {
	it("agrees with the contrast that the palette shows", () => {
		const constraints = [minimum("c1", 4.5), maximum("c2", 3)];
		const test = createTest(white, constraints);
		const text = white.colors[1]?.color ?? "#000000";
		let available = 0;
		for (const cell of [0, 0.08, 0.16].flatMap((c) => cellsAt(c))) {
			if (!cell.color) {
				expect(test(cell)).toBe(false);
				continue;
			}
			const expected =
				contrast(cell.color, "#ffffff") >= 4.5 &&
				contrast(cell.color, text) <= 3;
			expect(test(cell)).toBe(expected);
			if (expected) available += 1;
		}
		expect(available).toBeGreaterThan(0);
	});

	it("agrees with the differences that groups show, also combined", () => {
		const constraint = { colors: ["c3", "c4"], visions: VISIONS, minimum: 20 };
		const test = createTest(white, [constraint, minimum("c1", 3)]);
		const references = white.colors.slice(2, 4).map(({ color }) => color);
		let available = 0;
		for (const cell of cellsAt(0.12)) {
			const { color } = cell;
			if (!color) continue;
			const expected =
				contrast(color, "#ffffff") >= 3 &&
				references.every((reference) =>
					VISIONS.every((vision) => difference(color, reference, vision) >= 20),
				);
			expect(test(cell)).toBe(expected);
			if (expected) available += 1;
		}
		expect(available).toBeGreaterThan(0);
	});

	it("loses colors that were removed, and then its meaning", () => {
		const constraint = { colors: ["c1", "gone"], visions: VISIONS, minimum: 5 };
		expect(withoutMissing(white, constraint)).toEqual({
			...constraint,
			colors: ["c1"],
		});
		expect(
			withoutMissing(white, { ...constraint, colors: ["gone"] }),
		).toBeUndefined();
		expect(withoutMissing(white, minimum("gone", 2))).toBeUndefined();
	});

	it("ignores constraints on colors that were removed", () => {
		const test = createTest(white, [minimum("gone", 21)]);
		expect(cellsAt(0).every(test)).toBe(true);
	});
});

describe("searching", () => {
	it("finds the closest chroma, or none", () => {
		const test = createTest(white, [minimum("c2", 14)]);
		const found = findChroma(test, 0.32) ?? Number.NaN;
		expect(cellsAt(found).some(test)).toBe(true);
		for (let chroma = 0.32; chroma > found + 0.001; chroma -= 0.01)
			expect(cellsAt(Number(chroma.toFixed(2))).some(test)).toBe(false);
		const impossible = [minimum("c1", 5), maximum("c1", 4)];
		expect(findChroma(createTest(white, impossible), 0.1)).toBeUndefined();
	});

	it("misses no chroma that the slider can reach", () => {
		const test = createTest(EXAMPLE, [minimum("c1", 5.2), maximum("c1", 5.21)]);
		const found = findChroma(test, 0.12) ?? Number.NaN;
		expect(cellsAt(found).some(test)).toBe(true);
	});

	it("finds the closest cell across the edge of the hues", () => {
		const cells = cellsAt(0);
		const only = (index: number[]) => (cell: Cell) =>
			index.includes(cells.indexOf(cell));
		expect(findNearest(cells, only([COLUMNS - 1, 10]), 0)).toBe(COLUMNS - 1);
		expect(findNearest(cells, () => false, 0)).toBeUndefined();
	});
});

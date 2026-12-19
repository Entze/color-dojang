// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from "vitest";
import {
	CVD_MATRICES,
	contrast,
	difference,
	formatRatio,
	simulate,
	VISIONS,
	weakestDifference,
} from "./metrics.ts";
import {
	convertCoordinates,
	fromCoordinates,
	type Hex,
	isDisplayable,
	parseColor,
	SCHEMAS,
	type SchemaId,
	toCoordinates,
} from "./schema.ts";

const ids = Object.keys(SCHEMAS) as SchemaId[];
const levels = ["00", "33", "80", "cc", "ff"];
const samples = levels.flatMap((r) =>
	levels.flatMap((g) => levels.map((b): Hex => `#${r}${g}${b}`)),
);

describe("coordinates", () => {
	it.each(ids)("%s survives the round trip for every sample", (id) => {
		for (const color of samples)
			expect(fromCoordinates(toCoordinates(color, id), id)).toBe(color);
	});

	it.each(ids)("%s stays within the limits of its sliders", (id) => {
		for (const color of samples)
			toCoordinates(color, id).forEach((value, i) => {
				expect(value).toBeGreaterThanOrEqual(-1e-6);
				expect(value).toBeLessThanOrEqual(
					(SCHEMAS[id].coordinates[i]?.max ?? 0) + 1e-6,
				);
			});
	});

	it.each<[SchemaId, [number, number, number], Hex]>([
		["rgb", [255, 128, 0], "#ff8000"],
		["hsl", [120, 100, 25], "#008000"],
		["hsv", [240, 100, 100], "#0000ff"],
		["hwb", [0, 50, 50], "#808080"],
		["oklch", [100, 0, 0], "#ffffff"],
	])("%s %j is %s", (id, values, expected) => {
		expect(fromCoordinates(values, id)).toBe(expected);
	});

	it("moves colors outside of sRGB into it and keeps the hue", () => {
		const color = fromCoordinates([70, 0.33, 150], "oklch");
		expect(color).toMatch(/^#[0-9a-f]{6}$/);
		expect(Math.abs(toCoordinates(color, "oklch")[2] - 150)).toBeLessThan(5);
	});
});

describe("displayable colors", () => {
	it("accepts every sample and rejects colors outside of sRGB", () => {
		for (const id of ids)
			for (const color of samples)
				expect(isDisplayable(toCoordinates(color, id), id)).toBe(true);
		expect(isDisplayable([70, 0.33, 150], "oklch")).toBe(false);
	});
});

describe("parseColor", () => {
	it.each([
		["#ABC", "#aabbcc"],
		[" rebeccapurple ", "#663399"],
		["hsl(120 100% 25%)", "#008000"],
		["hsl(120 150% 50%)", "#00ff00"],
		["rgb(300 0 0)", "#ff0000"],
		["rgba(255, 0, 0, 1)", "#ff0000"],
		["rgb(none 128 0)", "#008000"],
		["OKLCH(100% 0 0)", "#ffffff"],
		["oklch(150% 0 0)", "#ffffff"],
		["hwb(120 150% 50%)", "#bfbfbf"],
	])("reads %j as %s", (text, color) => {
		expect(parseColor(text)).toEqual({ color, moved: false });
	});

	it.each(["nonsense", "", "bad", "123", "#ff000080", "rgb(255 0 0 / none)"])(
		"does not accept %j",
		(text) => {
			expect(parseColor(text)).toBeUndefined();
		},
	);

	it("says when a color had to be moved into sRGB", () => {
		expect(parseColor("color(display-p3 0 1 0)")?.moved).toBe(true);
		expect(parseColor("color(srgb 1.5 0 0)")?.moved).toBe(true);
	});
});

describe("convertCoordinates", () => {
	it("does not invent a hue for a gray", () => {
		expect(convertCoordinates([60, 0, 0], "oklch", "hsl")[0]).toBe(0);
	});

	it("keeps the hue of a gray", () => {
		const hsv = convertCoordinates([164, 0, 50], "hsl", "hsv");
		expect(hsv[0]).toBeCloseTo(164, 0);
		expect(hsv[1]).toBe(0);
		const oklch = convertCoordinates([164, 0, 50], "hsl", "oklch");
		expect(oklch[2]).toBeGreaterThan(130);
		expect(oklch[2]).toBeLessThan(190);
		expect(convertCoordinates([164, 0, 50], "hsl", "rgb")).toEqual([
			128, 128, 128,
		]);
	});
});

describe("contrast", () => {
	it("ranges from 1 to 21 and is symmetric", () => {
		expect(formatRatio(contrast("#000000", "#ffffff"))).toBe("21.00:1");
		expect(formatRatio(contrast("#123456", "#123456"))).toBe("1.00:1");
		expect(contrast("#ff0000", "#ffffff")).toBe(contrast("#ffffff", "#ff0000"));
	});

	it("never rounds up to a threshold", () => {
		// #777777 on white is the well-known near miss of 4.5:1.
		expect(formatRatio(contrast("#777777", "#ffffff"))).toBe("4.47:1");
		expect(formatRatio(4.4999)).toBe("4.49:1");
		expect(formatRatio(4.5)).toBe("4.50:1");
	});
});

describe("simulation", () => {
	it("keeps grays, because every row of a matrix adds up to 1", () => {
		for (const matrix of Object.values(CVD_MATRICES))
			for (const row of matrix)
				expect(row.reduce((a, b) => a + b)).toBeCloseTo(1, 5);
		for (const vision of VISIONS)
			expect(simulate("#808080", vision)).toBe("#808080");
	});

	it("brings red and green closer together for protan and deutan vision", () => {
		const [red, green]: [Hex, Hex] = ["#b04a3a", "#6b7a2a"];
		const normal = difference(red, green);
		expect(difference(red, green, "protan")).toBeLessThan(normal / 2);
		expect(difference(red, green, "deutan")).toBeLessThan(normal / 2);
		expect(weakestDifference(red, green).vision).toMatch(/protan|deutan/);
	});
});

// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from "vitest";
import {
	fromCoordinates,
	type Hex,
	parseColor,
	SCHEMAS,
	type SchemaId,
} from "../color/schema.ts";
import { EXAMPLE } from "../palette/palette.ts";
import {
	exportPalette,
	fileName,
	roundedCoordinates,
	toCss,
} from "./export.ts";

const ids = Object.keys(SCHEMAS) as SchemaId[];
const levels = Array.from({ length: 18 }, (_, i) =>
	(i * 15).toString(16).padStart(2, "0"),
);
const samples = levels.flatMap((r) =>
	levels.flatMap((g) => levels.map((b): Hex => `#${r}${g}${b}`)),
);

describe("export", () => {
	it.each(ids)("leads back to the same color from %s", (schema) => {
		const wrong = samples.filter(
			(color) =>
				fromCoordinates(roundedCoordinates(color, schema), schema) !== color,
		);
		expect(wrong).toEqual([]);
	});

	it.each(ids.filter((id) => id !== "hsv"))(
		"writes %s in a notation that CSS reads back",
		(schema) => {
			const wrong = samples.filter(
				(color) => parseColor(toCss(color, schema))?.color !== color,
			);
			expect(wrong).toEqual([]);
		},
	);

	it("writes CSS", () => {
		expect(exportPalette(EXAMPLE, "css", "rgb")).toContain(
			":root {\n  --background: rgb(247 245 240);\n",
		);
		expect(exportPalette(EXAMPLE, "css", "hsv")).toMatch(
			/^\/\* CSS has no hsv/,
		);
	});

	it("writes SCSS", () => {
		expect(exportPalette(EXAMPLE, "scss", "hsl")).toMatch(
			/^\$background: hsl\([\d.]+ [\d.]+% [\d.]+%\);\n/,
		);
	});

	it("writes SCSS names that start with a letter or an underscore", () => {
		const names = ["500", "color 500", "1st"];
		const colors = EXAMPLE.colors
			.slice(0, 3)
			.map((color, i) => ({ ...color, name: names[i] ?? "" }));
		const found = exportPalette({ ...EXAMPLE, colors }, "scss", "rgb")
			.trim()
			.split("\n")
			.map((line) => line.split(":")[0]);
		expect(found).toEqual(["$_500", "$color-500", "$_1st"]);
	});

	it("writes JSON with the original names", () => {
		const { title, colors } = JSON.parse(exportPalette(EXAMPLE, "json", "rgb"));
		expect(title).toBe("My palette");
		expect(colors[2]).toEqual({
			name: "primary",
			schema: "rgb",
			coordinates: { r: 47, g: 111, b: 94 },
		});
	});

	it.each([
		["My palette!", "my-palette.css"],
		["../../etc", "etc.css"],
		["", "palette.css"],
		[`${"a".repeat(59)} b`, `${"a".repeat(59)}.css`],
		["𠀀".repeat(70), `${"𠀀".repeat(60)}.css`],
	])("names the file for %j %s", (title, expected) => {
		expect(fileName(title, "css")).toBe(expected);
	});
});

// SPDX-License-Identifier: AGPL-3.0-or-later

/** Writes a palette in a format and a coordinate schema for use in other programs. */
import {
	type Coordinates,
	type Hex,
	SCHEMAS,
	type SchemaId,
	toCoordinates,
} from "../color/schema.ts";
import type { Palette } from "../palette/palette.ts";
import { paletteProperties } from "../specimen/document.ts";

export type FormatId = "css" | "scss" | "json";

export const FORMATS: Readonly<
	Record<FormatId, { label: string; type: string }>
> = {
	css: { label: "CSS custom properties", type: "text/css" },
	scss: { label: "SCSS variables", type: "text/x-scss" },
	json: { label: "JSON", type: "application/json" },
};

/** Rounds so finely that reading the coordinates back leads to the same color. */
export function roundedCoordinates(color: Hex, schema: SchemaId): Coordinates {
	return toCoordinates(color, schema).map((value, i) => {
		const digits = SCHEMAS[schema].coordinates[i]?.key === "c" ? 6 : 3;
		return Number(value.toFixed(digits));
	}) as unknown as Coordinates;
}

/** A color in CSS notation. CSS has no hsv(), so HSV becomes three plain values. */
export function toCss(color: Hex, schema: SchemaId): string {
	const values = roundedCoordinates(color, schema).map((value, i) =>
		SCHEMAS[schema].coordinates[i]?.unit === "%" ? `${value}%` : `${value}`,
	);
	return schema === "hsv" ? values.join(" ") : `${schema}(${values.join(" ")})`;
}

const HSV_NOTE =
	"CSS has no hsv() function. The values are hue, saturation and value.";

export function exportPalette(
	palette: Palette,
	format: FormatId,
	schema: SchemaId,
): string {
	const { title, colors } = palette;
	if (format === "json") {
		const entries = colors.map(({ name, color }) => {
			const values = roundedCoordinates(color, schema);
			return {
				name,
				schema,
				coordinates: Object.fromEntries(
					SCHEMAS[schema].coordinates.map(({ key }, i) => [key, values[i]]),
				),
			};
		});
		return `${JSON.stringify({ title, colors: entries }, null, 2)}\n`;
	}
	const note = schema === "hsv" ? [HSV_NOTE] : [];
	const properties = [...paletteProperties(palette)];
	if (format === "scss")
		return [
			...note.map((text) => `// ${text}`),
			...properties.map(
				([name, color]) => `${variableName(name)}: ${toCss(color, schema)};`,
			),
			"",
		].join("\n");
	return [
		...note.map((text) => `/* ${text} */`),
		":root {",
		...properties.map(([name, color]) => `  ${name}: ${toCss(color, schema)};`),
		"}",
		"",
	].join("\n");
}

/** Names of SCSS variables must not start with a digit. No other name starts with "_". */
function variableName(property: string): string {
	const name = property.slice(2);
	return /^\p{N}/u.test(name) ? `$_${name}` : `$${name}`;
}

/** A file name that works on every system. */
export function fileName(title: string, format: FormatId): string {
	const words = title
		.normalize("NFC")
		.toLowerCase()
		.replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
		.replace(/^-/, "");
	// By code point, so that no character is cut in half.
	const slug = [...words].slice(0, 60).join("").replace(/-$/, "");
	return `${slug || "palette"}.${format}`;
}

// SPDX-License-Identifier: AGPL-3.0-or-later

/** Coordinate schemas: the ways in which a user can write down and edit a color. */
import {
	type Color,
	converter,
	formatHex,
	parse,
	type Rgb,
	toGamut,
} from "culori";

/** An opaque sRGB color as `#rrggbb`. This is the only form in which colors are stored. */
export type Hex = `#${string}`;

export type SchemaId = "oklch" | "hwb" | "hsl" | "hsv" | "rgb";

export interface Coordinate {
	readonly key: string;
	readonly label: string;
	readonly max: number;
	readonly step: number;
	readonly unit: "" | "%" | "°";
}

export interface Schema {
	readonly id: SchemaId;
	readonly label: string;
	readonly coordinates: readonly [Coordinate, Coordinate, Coordinate];
}

const hue: Coordinate = {
	key: "h",
	label: "Hue",
	max: 360,
	step: 1,
	unit: "°",
};
const percent = (key: string, label: string): Coordinate => ({
	key,
	label,
	max: 100,
	step: 1,
	unit: "%",
});
const channel = (key: string, label: string): Coordinate => ({
	key,
	label,
	max: 255,
	step: 1,
	unit: "",
});

export const SCHEMAS: Readonly<Record<SchemaId, Schema>> = {
	oklch: {
		id: "oklch",
		label: "OKLCH",
		coordinates: [
			{ ...percent("l", "Lightness"), step: 0.1 },
			{ key: "c", label: "Chroma", max: 0.33, step: 0.001, unit: "" },
			{ ...hue, step: 0.1 },
		],
	},
	hwb: {
		id: "hwb",
		label: "HWB",
		coordinates: [hue, percent("w", "Whiteness"), percent("b", "Blackness")],
	},
	hsl: {
		id: "hsl",
		label: "HSL",
		coordinates: [hue, percent("s", "Saturation"), percent("l", "Lightness")],
	},
	hsv: {
		id: "hsv",
		label: "HSV",
		coordinates: [hue, percent("s", "Saturation"), percent("v", "Value")],
	},
	rgb: {
		id: "rgb",
		label: "RGB",
		coordinates: [
			channel("r", "Red"),
			channel("g", "Green"),
			channel("b", "Blue"),
		],
	},
};

export type Coordinates = readonly [number, number, number];

const toRgb = converter("rgb");
const intoSrgb = toGamut("rgb", "oklch");

/** Half a step of an 8-bit channel: a smaller excess disappears when rounding. */
const TOLERANCE = 0.5 / 255;

/**
 * Rounds a color to 8 bits per channel. Colors outside of sRGB are moved into it
 * by reducing their chroma. Other colors are not touched, because the mapping
 * would shift them slightly.
 */
function toHex(color: Color): Hex {
	return formatHex(inSrgb(color) ? toRgb(color) : intoSrgb(color)) as Hex;
}

function inSrgb(color: Color): boolean {
	const { r, g, b } = toRgb(color);
	return [r, g, b].every(
		(value) => value >= -TOLERANCE && value <= 1 + TOLERANCE,
	);
}

/** The factor between the number shown to the user and the number culori uses. */
function scale({ max, unit }: Coordinate): number {
	if (unit === "%") return 100;
	return max === 255 ? 255 : 1;
}

/** Reads any opaque CSS color. Returns undefined if the text is not a color. */
export function parseColor(text: string): Hex | undefined {
	const color = parse(text.trim());
	if (!color || (color.alpha ?? 1) !== 1) return undefined;
	return toHex(color);
}

export function rgbOf(color: Hex): Rgb {
	const rgb = toRgb(color);
	if (!rgb) throw new Error(`"${color}" is not a color`);
	return rgb;
}

/** The coordinates of a color. The hue of a gray is 0. */
export function toCoordinates(color: Hex, id: SchemaId): Coordinates {
	const converted = converter(id)(rgbOf(color)) as unknown as Record<
		string,
		number | undefined
	>;
	const [a, b, c] = SCHEMAS[id].coordinates;
	const read = (coordinate: Coordinate) =>
		(converted[coordinate.key] ?? 0) * scale(coordinate);
	return [read(a), read(b), read(c)];
}

function colorAt(values: Coordinates, id: SchemaId): Color {
	const entries = SCHEMAS[id].coordinates.map((coordinate, i) => [
		coordinate.key,
		(values[i] ?? 0) / scale(coordinate),
	]);
	return { mode: id, ...Object.fromEntries(entries) } as Color;
}

/** The color at the coordinates, moved into sRGB if it lies outside of it. */
export function fromCoordinates(values: Coordinates, id: SchemaId): Hex {
	return toHex(colorAt(values, id));
}

/** Whether sRGB contains the color at the coordinates. */
export function isDisplayable(values: Coordinates, id: SchemaId): boolean {
	return inSrgb(colorAt(values, id));
}

/** Whether the text is a color that sRGB contains. */
export function isDisplayableText(text: string): boolean {
	const color = parse(text.trim());
	return color !== undefined && inSrgb(color);
}

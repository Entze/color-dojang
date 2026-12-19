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
 * Rounds a color to 8 bits per channel. The chroma of colors outside of sRGB is
 * reduced until clipping the channels makes no visible difference. Other colors
 * are not touched, because the mapping would shift them slightly.
 */
function toHex(color: Color): Hex {
	return formatHex(inSrgb(color) ? toRgb(color) : intoSrgb(color)) as Hex;
}

function inSrgb(color: Color): boolean {
	// Components that CSS calls "none" are missing and count as 0.
	const { r = 0, g = 0, b = 0 } = toRgb(color);
	return [r, g, b].every(
		(value) => value >= -TOLERANCE && value <= 1 + TOLERANCE,
	);
}

/** The factor between the number shown to the user and the number culori uses. */
function scale({ max, unit }: Coordinate): number {
	if (unit === "%") return 100;
	return max === 255 ? 255 : 1;
}

export interface Reading {
	readonly color: Hex;
	/** Whether sRGB does not contain the color, so that it had to be moved. */
	readonly moved: boolean;
}

/** Limits that CSS applies to the components of a color function when it reads it. */
const CSS_LIMITS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
	rgb: { r: 1, g: 1, b: 1 },
	hsl: { s: 1, l: 1 },
	hwb: { w: Number.POSITIVE_INFINITY, b: Number.POSITIVE_INFINITY },
	oklch: { l: 1, c: Number.POSITIVE_INFINITY },
	lch: { l: 100, c: Number.POSITIVE_INFINITY },
	oklab: { l: 1 },
	lab: { l: 100 },
};

/** Reads an opaque CSS color. Returns undefined if the text is something else. */
export function parseColor(text: string): Reading | undefined {
	const css = text.trim().toLowerCase();
	// culori also accepts hexadecimal digits without a "#", which CSS does not.
	if (/^[0-9a-f]+$/.test(css)) return undefined;
	// A missing alpha means transparent, but culori drops it.
	if (/\/\s*none\s*\)$/.test(css)) return undefined;
	const parsed = parse(css);
	if (!parsed || (parsed.alpha ?? 1) !== 1) return undefined;

	const limits = CSS_LIMITS[/^([a-z]+?)a?\(/.exec(css)?.[1] ?? ""] ?? {};
	const components = Object.entries(parsed).map(([key, value]) => {
		if (key === "mode") return [key, value];
		const number = Number(value ?? 0);
		const limit = limits[key];
		return [
			key,
			limit === undefined ? number : Math.min(limit, Math.max(0, number)),
		];
	});
	const color = Object.fromEntries(components) as Color;
	return { color: toHex(color), moved: !inSrgb(color) };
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

/** A vivid color for each schema with a hue, to translate hues between schemas. */
const VIVID: Readonly<Partial<Record<SchemaId, (hue: number) => Coordinates>>> =
	{
		oklch: (h) => [70, 0.1, h],
		hwb: (h) => [h, 0, 0],
		hsl: (h) => [h, 100, 50],
		hsv: (h) => [h, 100, 100],
	};

function hueIndex(id: SchemaId): number {
	return SCHEMAS[id].coordinates.findIndex(({ key }) => key === "h");
}

/** Translates coordinates. A gray has no hue, so it keeps the one that was entered. */
export function convertCoordinates(
	values: Coordinates,
	from: SchemaId,
	to: SchemaId,
): Coordinates {
	const color = fromCoordinates(values, from);
	const converted = toCoordinates(color, to);
	const { r, g, b } = rgbOf(color);
	const vivid = VIVID[from];
	const entered = values[hueIndex(from)] ?? 0;
	if (r !== g || g !== b || !vivid || entered === 0 || hueIndex(to) === -1)
		return converted;
	const tinted = fromCoordinates(vivid(entered), from);
	const hue = toCoordinates(tinted, to)[hueIndex(to)] ?? 0;
	return converted.map((value, i) =>
		i === hueIndex(to) ? hue : value,
	) as unknown as Coordinates;
}

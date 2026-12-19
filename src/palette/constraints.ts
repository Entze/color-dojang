// SPDX-License-Identifier: AGPL-3.0-or-later

/** Constraints on the next color, and the part of the color space that meets them. */
import { wcagLuminance } from "culori";
import {
	type Coordinates,
	fromCoordinates,
	type Hex,
	isDisplayable,
	toCoordinates,
} from "../color/schema.ts";
import type { Palette } from "./palette.ts";

export interface ContrastConstraint {
	/** The id of the color to compare with. */
	readonly color: string;
	readonly limit: "minimum" | "maximum";
	readonly ratio: number;
}

/** The map shows hue from left to right and lightness from bottom to top. */
export const COLUMNS = 72;
export const ROWS = 41;
export const MAX_CHROMA = 0.32;
export const CHROMA_STEP = 0.01;
/** Colors that lose more chroma than this by rounding are left out. */
const MAX_LOSS = 0.02;

export interface Cell {
	readonly hue: number;
	readonly lightness: number;
	/** Undefined if sRGB does not contain the color. */
	readonly color: Hex | undefined;
	readonly luminance: number;
}

/**
 * The color at the coordinates, if sRGB contains it. Almost black colors round
 * to black whatever their chroma is, so those that lose it do not count.
 */
function colorAt(values: Coordinates): Hex | undefined {
	if (!isDisplayable(values, "oklch")) return undefined;
	const color = fromCoordinates(values, "oklch");
	const lost = Math.abs(toCoordinates(color, "oklch")[1] - values[1]);
	return lost < MAX_LOSS ? color : undefined;
}

const maps = new Map<number, readonly Cell[]>();

/** All cells for a chroma, row by row from the top. They never change. */
export function cellsAt(chroma: number): readonly Cell[] {
	const known = maps.get(chroma);
	if (known) return known;
	const cells = Array.from({ length: COLUMNS * ROWS }, (_, i): Cell => {
		const hue = ((i % COLUMNS) * 360) / COLUMNS;
		const lightness = 100 - (Math.floor(i / COLUMNS) * 100) / (ROWS - 1);
		const values = [lightness, chroma, hue] as const;
		const color = colorAt(values);
		return {
			hue,
			lightness,
			color,
			luminance: color ? wcagLuminance(color) : 0,
		};
	});
	maps.set(chroma, cells);
	return cells;
}

/** Makes a fast test for many cells. Constraints on missing colors do not count. */
export function createTest(
	palette: Palette,
	constraints: readonly ContrastConstraint[],
): (cell: Cell) => boolean {
	const limits = constraints.flatMap(({ color, limit, ratio }) => {
		const reference = palette.colors.find(({ id }) => id === color);
		return reference
			? [{ luminance: wcagLuminance(reference.color), limit, ratio }]
			: [];
	});
	return (cell) =>
		cell.color !== undefined &&
		limits.every(({ luminance, limit, ratio }) => {
			const lighter = Math.max(luminance, cell.luminance) + 0.05;
			const darker = Math.min(luminance, cell.luminance) + 0.05;
			const contrast = lighter / darker;
			return limit === "minimum" ? contrast >= ratio : contrast <= ratio;
		});
}

/** The chroma closest to the given one at which the map has an available color. */
export function findChroma(
	test: (cell: Cell) => boolean,
	near: number,
): number | undefined {
	const steps = Math.round(MAX_CHROMA / CHROMA_STEP);
	return Array.from({ length: steps + 1 }, (_, i) =>
		Number((i * CHROMA_STEP).toFixed(2)),
	)
		.sort((a, b) => Math.abs(a - near) - Math.abs(b - near))
		.find((chroma) => cellsAt(chroma).some(test));
}

/** The index of the available cell that is closest to the given one. */
export function findNearest(
	cells: readonly Cell[],
	test: (cell: Cell) => boolean,
	from: number,
): number | undefined {
	const place = (i: number) => [i % COLUMNS, Math.floor(i / COLUMNS)] as const;
	const [x, y] = place(from);
	let best: number | undefined;
	let least = Number.POSITIVE_INFINITY;
	cells.forEach((cell, i) => {
		if (!test(cell)) return;
		const [column, row] = place(i);
		// Hues form a circle, so the left edge touches the right one.
		const across = Math.abs(column - x);
		const distance = Math.hypot(Math.min(across, COLUMNS - across), row - y);
		if (distance < least) [best, least] = [i, distance];
	});
	return best;
}

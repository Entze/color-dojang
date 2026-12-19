// SPDX-License-Identifier: AGPL-3.0-or-later

/** Requirements: the minimum contrast between pairs of colors in a palette. */
import { contrast } from "../color/metrics.ts";
import type { Palette, PaletteColor } from "./palette.ts";

export interface Requirement {
	/** The ids of the two colors. Their order has no meaning. */
	readonly pair: readonly [string, string];
	/** The minimum contrast, from 1 to 21. */
	readonly minimum: number;
}

export interface Result {
	readonly requirement: Requirement;
	readonly colors: readonly [PaletteColor, PaletteColor];
	readonly contrast: number;
	readonly met: boolean;
}

/** Identifies a pair regardless of the order of its colors. */
export function pairKey([a, b]: Requirement["pair"]): string {
	return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function isRatio(value: number): boolean {
	return value >= 1 && value <= 21;
}

/** Adds a requirement. It replaces an earlier one for the same pair. */
export function requireContrast(
	palette: Palette,
	pair: Requirement["pair"],
	minimum: number,
): Palette {
	if (pair[0] === pair[1] || !isRatio(minimum)) return palette;
	const requirement = { pair, minimum };
	const key = pairKey(pair);
	const known = palette.requirements.find((r) => pairKey(r.pair) === key);
	if (known?.minimum === minimum && known.pair[0] === pair[0]) return palette;
	return {
		...palette,
		requirements: known
			? palette.requirements.map((r) =>
					pairKey(r.pair) === key ? requirement : r,
				)
			: [...palette.requirements, requirement],
	};
}

export function dropRequirement(
	palette: Palette,
	pair: Requirement["pair"],
): Palette {
	return {
		...palette,
		requirements: palette.requirements.filter(
			(r) => pairKey(r.pair) !== pairKey(pair),
		),
	};
}

/** Compares every requirement with the colors of the palette. */
export function checkRequirements(palette: Palette): Result[] {
	const colors = new Map(palette.colors.map((color) => [color.id, color]));
	return palette.requirements.flatMap((requirement) => {
		const a = colors.get(requirement.pair[0]);
		const b = colors.get(requirement.pair[1]);
		if (!a || !b) return [];
		const ratio = contrast(a.color, b.color);
		return [
			{
				requirement,
				colors: [a, b] as const,
				contrast: ratio,
				met: ratio >= requirement.minimum,
			},
		];
	});
}

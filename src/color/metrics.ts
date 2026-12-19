// SPDX-License-Identifier: AGPL-3.0-or-later

/** Contrast, color difference and the simulation of color vision deficiency (CVD). */
import {
	converter,
	differenceCiede2000,
	formatHex,
	wcagContrast,
} from "culori";
import { type Hex, rgbOf } from "./schema.ts";

export type Vision = "normal" | "protan" | "deutan" | "tritan";

export const VISIONS: readonly Vision[] = [
	"normal",
	"protan",
	"deutan",
	"tritan",
];

type Row = readonly [number, number, number];
export type Matrix = readonly [Row, Row, Row];

/**
 * Machado, Oliveira and Fernandes, "A Physiologically-based Model for
 * Simulation of Color Vision Deficiency" (2009), severity 1.0.
 * The matrices apply to linear RGB.
 */
export const CVD_MATRICES: Readonly<Record<Exclude<Vision, "normal">, Matrix>> =
	{
		protan: [
			[0.152286, 1.052583, -0.204868],
			[0.114503, 0.786281, 0.099216],
			[-0.003882, -0.048116, 1.051998],
		],
		deutan: [
			[0.367322, 0.860646, -0.227968],
			[0.280085, 0.672501, 0.047413],
			[-0.01182, 0.04294, 0.968881],
		],
		tritan: [
			[1.255528, -0.076749, -0.178779],
			[-0.078411, 0.930809, 0.147602],
			[0.004733, 0.691367, 0.3039],
		],
	};

const toLinear = converter("lrgb");
const ciede2000 = differenceCiede2000();

/** The WCAG 2 contrast ratio between two colors, from 1 to 21. */
export function contrast(a: Hex, b: Hex): number {
	return wcagContrast(a, b);
}

/** Formats a ratio as x:1. Rounds down, so that 4.499 is never shown as 4.5:1. */
export function formatRatio(ratio: number): string {
	return `${(Math.floor(ratio * 100 + 1e-9) / 100).toFixed(2)}:1`;
}

/** The color as a person with the given vision sees it. */
export function simulate(color: Hex, vision: Vision): Hex {
	if (vision === "normal") return color;
	const { r, g, b } = toLinear(rgbOf(color));
	const [red, green, blue] = CVD_MATRICES[vision].map(([x, y, z]) =>
		Math.min(1, Math.max(0, x * r + y * g + z * b)),
	) as [number, number, number];
	return formatHex({ mode: "lrgb", r: red, g: green, b: blue }) as Hex;
}

/** The CIEDE2000 difference between two colors for the given vision. */
export function difference(a: Hex, b: Hex, vision: Vision = "normal"): number {
	return ciede2000(simulate(a, vision), simulate(b, vision));
}

/** The vision for which two colors are hardest to tell apart. */
export function weakestDifference(
	a: Hex,
	b: Hex,
): { vision: Vision; difference: number } {
	return VISIONS.map((vision) => ({
		vision,
		difference: difference(a, b, vision),
	})).reduce((least, next) =>
		next.difference < least.difference ? next : least,
	);
}

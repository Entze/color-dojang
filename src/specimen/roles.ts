// SPDX-License-Identifier: AGPL-3.0-or-later

/** Roles: the purposes that the colors of a palette serve in a specimen. */
import { contrast } from "../color/metrics.ts";
import type { Hex } from "../color/schema.ts";
import type { Palette, PaletteColor } from "../palette/palette.ts";

export const ROLES = {
	background: "Background",
	text: "Text",
	primary: "Primary",
	accent: "Accent",
	highlight: "Highlight",
} as const;

export type Role = keyof typeof ROLES;
export type Roles = Readonly<Partial<Record<Role, string>>>;

function blackOrWhite(against: Hex): Hex {
	return contrast(against, "#000000") >= contrast(against, "#ffffff")
		? "#000000"
		: "#ffffff";
}

/**
 * Finds a color for every role: the assigned one, else the one that is named
 * like the role, else one that has no role yet. If none is left, the text and
 * the background become readable on each other, and the other roles share the
 * color of the text.
 */
export function resolveRoles(
	{ colors }: Palette,
	assigned: Roles = {},
): Record<Role, Hex> {
	const roles = Object.keys(ROLES) as Role[];
	const found = new Map<Role, PaletteColor>();
	const isFree = (color: PaletteColor) => ![...found.values()].includes(color);
	// One rule after the other for all roles, so that a guess for one role never
	// takes a color that another role has a better claim to.
	const rules: ((color: PaletteColor, role: Role) => boolean)[] = [
		({ id }, role) => id === assigned[role],
		(color, role) => isFree(color) && color.name.trim().toLowerCase() === role,
		isFree,
	];
	for (const matches of rules)
		for (const role of roles) {
			const color = found.has(role)
				? undefined
				: colors.find((candidate) => matches(candidate, role));
			if (color) found.set(role, color);
		}
	const text = found.get("text")?.color;
	const background =
		found.get("background")?.color ?? (text ? blackOrWhite(text) : "#ffffff");
	const readable = text ?? blackOrWhite(background);
	return {
		background,
		text: readable,
		primary: found.get("primary")?.color ?? readable,
		accent: found.get("accent")?.color ?? readable,
		highlight: found.get("highlight")?.color ?? readable,
	};
}

/** Of the background and the text color, the one that is easier to read on a color. */
export function readableOn(color: Hex, roles: Record<Role, Hex>): Hex {
	return contrast(color, roles.background) >= contrast(color, roles.text)
		? roles.background
		: roles.text;
}

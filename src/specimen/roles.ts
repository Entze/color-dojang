// SPDX-License-Identifier: AGPL-3.0-or-later

/** Roles: the purposes that the colors of a palette serve in a specimen. */
import { contrast } from "../color/metrics.ts";
import type { Hex } from "../color/schema.ts";
import type { Palette } from "../palette/palette.ts";

export const ROLES = {
	background: "Background",
	text: "Text",
	primary: "Primary",
	accent: "Accent",
	highlight: "Highlight",
} as const;

export type Role = keyof typeof ROLES;
export type Roles = Readonly<Partial<Record<Role, string>>>;

const FALLBACK: Readonly<Record<Role, Hex>> = {
	background: "#ffffff",
	text: "#000000",
	primary: "#000000",
	accent: "#000000",
	highlight: "#000000",
};

/**
 * Finds a color for every role: the assigned one, else the one that is named
 * like the role, else the one at the position of the role.
 */
export function resolveRoles(
	{ colors }: Palette,
	assigned: Roles = {},
): Record<Role, Hex> {
	const entries = (Object.keys(ROLES) as Role[]).map((role, index) => {
		const color =
			colors.find(({ id }) => id === assigned[role]) ??
			colors.find(({ name }) => name.trim().toLowerCase() === role) ??
			colors[index % Math.max(1, colors.length)];
		return [role, color?.color ?? FALLBACK[role]] as const;
	});
	return Object.fromEntries(entries) as Record<Role, Hex>;
}

/** Of the background and the text color, the one that is easier to read on a color. */
export function readableOn(color: Hex, roles: Record<Role, Hex>): Hex {
	return contrast(color, roles.background) >= contrast(color, roles.text)
		? roles.background
		: roles.text;
}

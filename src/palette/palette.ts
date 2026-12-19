// SPDX-License-Identifier: AGPL-3.0-or-later

/** The palette and the changes that a user can make to it. Palettes are never mutated. */
import { fromCoordinates, type Hex, toCoordinates } from "../color/schema.ts";
import type { Role, Roles } from "../specimen/roles.ts";
import type { Group } from "./groups.ts";
import type { Requirement } from "./requirements.ts";

export interface PaletteColor {
	/** Identifies the color within its palette, even if its name changes. */
	readonly id: string;
	readonly name: string;
	readonly color: Hex;
}

export interface Palette {
	/** Identifies the palette among the saved ones. Changes and undo keep it. */
	readonly key: string;
	readonly title: string;
	readonly colors: readonly PaletteColor[];
	readonly requirements: readonly Requirement[];
	/** The ids of the colors that the user assigned to roles. */
	readonly roles: Roles;
	readonly groups: readonly Group[];
}

export const EXAMPLE: Palette = {
	key: "example",
	title: "My palette",
	colors: [
		{ id: "c1", name: "background", color: "#f7f5f0" },
		{ id: "c2", name: "text", color: "#1f2a2e" },
		{ id: "c3", name: "primary", color: "#2f6f5e" },
		{ id: "c4", name: "accent", color: "#c8553d" },
		{ id: "c5", name: "highlight", color: "#e9b44c" },
	],
	requirements: [
		{ pair: ["c2", "c1"], minimum: 7 },
		{ pair: ["c3", "c1"], minimum: 4.5 },
	],
	roles: {},
	groups: [
		{
			id: "g1",
			name: "signals",
			members: ["c3", "c4", "c5"],
			threshold: 10,
		},
	],
};

/** A key that no other palette has, also in other browsers. */
export function newKey(): string {
	return crypto.randomUUID();
}

/** The longest names and titles. Longer ones would only slow the application down. */
export const MAX_NAME = 200;
export const MAX_TITLE = 500;

/**
 * Names are compared the way people read them: case, spacing, invisible
 * characters and the encoding of accents do not matter.
 */
export function comparable(name: string): string {
	return name
		.normalize("NFKC")
		.replace(/\p{Default_Ignorable_Code_Point}/gu, "")
		.trim()
		.replace(/\s+/g, " ")
		.toLowerCase();
}

export function isNameEmpty(name: string): boolean {
	return comparable(name) === "";
}

/** Whether another color of the palette already has the name. */
export function isNameTaken(
	{ colors }: Pick<Palette, "colors">,
	name: string,
	except?: string,
): boolean {
	return colors.some(
		(color) =>
			color.id !== except && comparable(color.name) === comparable(name),
	);
}

function unusedName(palette: Palette): string {
	for (let i = palette.colors.length + 1; ; i++)
		if (!isNameTaken(palette, `color ${i}`)) return `color ${i}`;
}

/** The highest number in an id since the application was started. */
let highest = 0;

function noteIds(palette: Palette): void {
	for (const { id } of palette.colors)
		highest = Math.max(highest, Number(id.slice(1)));
}

/**
 * An id that was not used before, not even by a color that was removed. Undo can
 * bring that one back, and whatever refers to it.
 */
function unusedId(palette: Palette): string {
	noteIds(palette);
	highest += 1;
	return `c${highest}`;
}

/** A color whose hue is far away from the last one, as a start for editing. */
function suggestColor(palette: Palette): Hex {
	const last = palette.colors.at(-1)?.color ?? "#2f6f5e";
	const hue = (toCoordinates(last, "oklch")[2] + 137.5) % 360;
	return fromCoordinates([65, 0.12, hue], "oklch");
}

/** Adds a color at the end and returns its id along with the palette. */
export function addColor(
	palette: Palette,
	color: Hex = suggestColor(palette),
): { palette: Palette; id: string } {
	const id = unusedId(palette);
	const added = { id, name: unusedName(palette), color };
	return { palette: { ...palette, colors: [...palette.colors, added] }, id };
}

/** Removes a color along with everything that refers to it. */
export function removeColor(palette: Palette, id: string): Palette {
	noteIds(palette);
	return {
		...palette,
		colors: palette.colors.filter((color) => color.id !== id),
		requirements: palette.requirements.filter(({ pair }) => !pair.includes(id)),
		roles: Object.fromEntries(
			Object.entries(palette.roles).filter(([, color]) => color !== id),
		),
		groups: palette.groups.map((group) =>
			group.members.includes(id)
				? { ...group, members: group.members.filter((m) => m !== id) }
				: group,
		),
	};
}

/** Moves a color by a number of positions, but not beyond the ends. */
export function moveColor(
	palette: Palette,
	id: string,
	offset: number,
): Palette {
	const from = palette.colors.findIndex((color) => color.id === id);
	const moved = palette.colors[from];
	if (!moved) return palette;
	const to = Math.min(palette.colors.length - 1, Math.max(0, from + offset));
	if (to === from) return palette;
	const colors = palette.colors.filter((color) => color.id !== id);
	colors.splice(to, 0, moved);
	return { ...palette, colors };
}

export function setTitle(palette: Palette, title: string): Palette {
	return palette.title === title ? palette : { ...palette, title };
}

/** Returns the same palette if nothing changes, so that there is nothing to undo. */
function change(
	palette: Palette,
	id: string,
	changes: Partial<Pick<PaletteColor, "name" | "color">>,
): Palette {
	const old = palette.colors.find((color) => color.id === id);
	if (!old) return palette;
	const changed = { ...old, ...changes };
	if (changed.name === old.name && changed.color === old.color) return palette;
	return {
		...palette,
		colors: palette.colors.map((color) => (color === old ? changed : color)),
	};
}

export function recolor(palette: Palette, id: string, color: Hex): Palette {
	return change(palette, id, { color });
}

/** Renames a color. Returns undefined if the name is empty or already taken. */
export function renameColor(
	palette: Palette,
	id: string,
	name: string,
): Palette | undefined {
	const trimmed = name.trim();
	if (isNameEmpty(trimmed) || isNameTaken(palette, trimmed, id))
		return undefined;
	return change(palette, id, { name: trimmed });
}

/** Assigns a color to a role, or leaves the choice to color-dojang. */
export function assignRole(
	palette: Palette,
	role: Role,
	id: string | undefined,
): Palette {
	if (palette.roles[role] === id) return palette;
	const { [role]: _, ...others } = palette.roles;
	return { ...palette, roles: id ? { ...others, [role]: id } : others };
}

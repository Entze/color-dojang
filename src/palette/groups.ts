// SPDX-License-Identifier: AGPL-3.0-or-later

/** Groups: colors that have to be distinguishable from each other for everyone. */
import { difference, type Vision } from "../color/metrics.ts";
import type { Palette, PaletteColor } from "./palette.ts";

export interface Group {
	/** Identifies the group within its palette, even if its name changes. */
	readonly id: string;
	readonly name: string;
	/** The ids of the colors. */
	readonly members: readonly string[];
	/** Two colors overlap if their color difference is below this number. */
	readonly threshold: number;
}

export interface Overlap {
	readonly colors: readonly [PaletteColor, PaletteColor];
	readonly difference: number;
}

export const DEFAULT_THRESHOLD = 10;

export function isThreshold(value: number): boolean {
	return value >= 0 && value <= 100;
}

function unusedName(palette: Palette): string {
	for (let i = palette.groups.length + 1; ; i++)
		if (!palette.groups.some(({ name }) => name === `group ${i}`))
			return `group ${i}`;
}

export function addGroup(palette: Palette): { palette: Palette; id: string } {
	const numbers = palette.groups.map(({ id }) => Number(id.slice(1)));
	const id = `g${Math.max(0, ...numbers) + 1}`;
	const group: Group = {
		id,
		name: unusedName(palette),
		members: [],
		threshold: DEFAULT_THRESHOLD,
	};
	return { palette: { ...palette, groups: [...palette.groups, group] }, id };
}

export function removeGroup(palette: Palette, id: string): Palette {
	return {
		...palette,
		groups: palette.groups.filter((group) => group.id !== id),
	};
}

/** Changes a group. Returns the same palette if nothing changes. */
export function changeGroup(
	palette: Palette,
	id: string,
	changes: Partial<Pick<Group, "name" | "threshold">>,
): Palette {
	const old = palette.groups.find((group) => group.id === id);
	if (!old) return palette;
	const changed = { ...old, ...changes };
	if (changed.name === old.name && changed.threshold === old.threshold)
		return palette;
	return {
		...palette,
		groups: palette.groups.map((group) => (group === old ? changed : group)),
	};
}

/** Adds a color to a group, or takes it out if it already belongs to it. */
export function toggleMember(
	palette: Palette,
	id: string,
	color: string,
): Palette {
	return {
		...palette,
		groups: palette.groups.map((group) => {
			if (group.id !== id) return group;
			const members = group.members.includes(color)
				? group.members.filter((member) => member !== color)
				: [...group.members, color];
			return { ...group, members };
		}),
	};
}

/** The colors of a group in the order of the palette. */
export function membersOf(palette: Palette, group: Group): PaletteColor[] {
	return palette.colors.filter(({ id }) => group.members.includes(id));
}

/** The pairs of a group that overlap for a vision, the closest ones first. */
export function findOverlaps(
	palette: Palette,
	group: Group,
	vision: Vision,
): Overlap[] {
	const members = membersOf(palette, group);
	return members
		.flatMap((a, i) =>
			members.slice(i + 1).map((b) => ({
				colors: [a, b] as const,
				difference: difference(a.color, b.color, vision),
			})),
		)
		.filter((pair) => pair.difference < group.threshold)
		.sort((a, b) => a.difference - b.difference);
}

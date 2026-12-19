// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Turns palettes into data and back. The data may come from an older version,
 * another program or a damaged link, so nothing in it is trusted.
 */
import type { Hex } from "../color/schema.ts";
import { ROLES, type Role } from "../specimen/roles.ts";
import { type Group, isThreshold } from "./groups.ts";
import {
	isNameEmpty,
	isNameTaken,
	type Palette,
	type PaletteColor,
} from "./palette.ts";
import {
	isRatio,
	pairKey,
	type Requirement,
	requireContrast,
} from "./requirements.ts";

const VERSION = 1;
const MAX_COLORS = 500;

type Data = Readonly<Record<string, unknown>>;

const isData = (value: unknown): value is Data =>
	typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string";

/** The key is left out, because it belongs to the place where a palette is saved. */
export function toData({ key: _, ...palette }: Palette): Data {
	return { version: VERSION, ...palette };
}

function readColors(value: unknown): PaletteColor[] | undefined {
	if (!Array.isArray(value) || value.length > MAX_COLORS) return undefined;
	const colors: PaletteColor[] = [];
	for (const item of value) {
		if (!isData(item)) return undefined;
		const { id, name, color } = item;
		if (!isText(id) || !/^c\d{1,9}$/.test(id)) return undefined;
		if (!isText(name) || isNameEmpty(name)) return undefined;
		if (!isText(color) || !/^#[0-9a-f]{6}$/.test(color)) return undefined;
		if (colors.some((other) => other.id === id)) return undefined;
		if (isNameTaken({ colors }, name)) return undefined;
		colors.push({ id, name, color: color as Hex });
	}
	return colors;
}

function readRequirement(value: unknown): Requirement | undefined {
	if (!isData(value) || !Array.isArray(value["pair"])) return undefined;
	const [a, b] = value["pair"] as unknown[];
	const minimum = value["minimum"];
	if (!isText(a) || !isText(b) || a === b) return undefined;
	if (typeof minimum !== "number" || !isRatio(minimum)) return undefined;
	return { pair: [a, b], minimum };
}

function readGroup(value: unknown): Group | undefined {
	if (!isData(value) || !Array.isArray(value["members"])) return undefined;
	const { id, name, threshold } = value;
	if (!isText(id) || !/^g\d{1,9}$/.test(id)) return undefined;
	if (!isText(name) || isNameEmpty(name)) return undefined;
	if (typeof threshold !== "number" || !isThreshold(threshold))
		return undefined;
	const members = [...new Set(value["members"].filter(isText))];
	return { id, name, threshold, members };
}

/**
 * Reads a palette. Returns undefined if the colors cannot be read. Other parts
 * that are damaged or refer to missing colors are left out.
 */
export function fromData(data: unknown, key: string): Palette | undefined {
	if (!isData(data) || data["version"] !== VERSION) return undefined;
	const colors = readColors(data["colors"]);
	if (!colors) return undefined;
	const exists = (id: string) => colors.some((color) => color.id === id);
	const list = (name: string): unknown[] =>
		Array.isArray(data[name]) ? (data[name] as unknown[]) : [];

	const groups: Group[] = [];
	for (const item of list("groups").slice(0, MAX_COLORS)) {
		const group = readGroup(item);
		if (group && !groups.some(({ id }) => id === group.id))
			groups.push({ ...group, members: group.members.filter(exists) });
	}
	const assigned = isData(data["roles"]) ? data["roles"] : {};
	const roles = Object.fromEntries(
		(Object.keys(ROLES) as Role[]).flatMap((role) => {
			const id = assigned[role];
			return isText(id) && exists(id) ? [[role, id]] : [];
		}),
	);
	let palette: Palette = {
		key,
		title: isText(data["title"]) ? data["title"] : "",
		colors,
		requirements: [],
		groups,
		roles,
	};
	const seen = new Set<string>();
	for (const item of list("requirements")) {
		const requirement = readRequirement(item);
		if (!requirement?.pair.every(exists)) continue;
		if (seen.has(pairKey(requirement.pair))) continue;
		seen.add(pairKey(requirement.pair));
		palette = requireContrast(palette, requirement.pair, requirement.minimum);
	}
	return palette;
}

/** Whether two palettes have the same content, regardless of the order of fields. */
export function isSamePalette(a: Palette, b: Palette): boolean {
	const normalize = (palette: Palette) =>
		JSON.stringify(fromData(toData(palette), ""));
	return normalize(a) === normalize(b);
}

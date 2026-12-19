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
import { isRatio, pairKey, type Requirement } from "./requirements.ts";

const VERSION = 1;
/** Limits that keep damaged or hostile data from freezing the application. */
const MAX_COLORS = 200;
const MAX_GROUPS = 100;
const MAX_REQUIREMENTS = 1000;
/** All groups together. Every pair is compared for every kind of vision. */
const MAX_PAIRS = 5000;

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
	let pairs = 0;
	for (const item of list("groups").slice(0, MAX_GROUPS)) {
		const group = readGroup(item);
		if (!group || groups.some(({ id }) => id === group.id)) continue;
		const members = group.members.filter(exists);
		pairs += (members.length * (members.length - 1)) / 2;
		if (pairs > MAX_PAIRS) break;
		groups.push({ ...group, members });
	}
	const assigned = isData(data["roles"]) ? data["roles"] : {};
	const roles = Object.fromEntries(
		(Object.keys(ROLES) as Role[]).flatMap((role) => {
			const id = assigned[role];
			return isText(id) && exists(id) ? [[role, id]] : [];
		}),
	);
	const requirements: Requirement[] = [];
	const seen = new Set<string>();
	for (const item of list("requirements").slice(0, MAX_REQUIREMENTS)) {
		const requirement = readRequirement(item);
		if (!requirement?.pair.every(exists)) continue;
		const pair = pairKey(requirement.pair);
		if (seen.has(pair)) continue;
		seen.add(pair);
		requirements.push(requirement);
	}
	return {
		key,
		title: isText(data["title"]) ? data["title"] : "",
		colors,
		requirements,
		groups,
		roles,
	};
}

/** Whether `fromData` restores the palette without losing a part to the limits. */
export function isReadable(palette: Palette): boolean {
	const restored = fromData(toData(palette), palette.key);
	return (
		restored !== undefined &&
		restored.requirements.length === palette.requirements.length &&
		restored.groups.length === palette.groups.length
	);
}

/** Whether two palettes have the same content, regardless of the order of fields. */
export function isSamePalette(a: Palette, b: Palette): boolean {
	// Whatever lies beyond the limits would not take part in the comparison.
	if (!isReadable(a) || !isReadable(b)) return false;
	const normalize = (palette: Palette) =>
		JSON.stringify(fromData(toData(palette), ""));
	return normalize(a) === normalize(b);
}

// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Turns palettes into data and back. The data may come from an older version,
 * another program or a damaged link, so nothing in it is trusted.
 */
import type { Hex } from "../color/schema.ts";
import { ROLES, type Role } from "../specimen/roles.ts";
import { type Group, isThreshold } from "./groups.ts";
import {
	comparable,
	isNameEmpty,
	MAX_NAME,
	MAX_TITLE,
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
const isName = (value: unknown): value is string =>
	// Only the part that is kept, because the rest could be very long.
	isText(value) && !isNameEmpty(shortenName(value));

/** Earlier versions did not limit names, so longer ones are shortened, not rejected. */
function shortenName(name: string, length = MAX_NAME): string {
	// A character outside of the basic plane must not be cut in half.
	return name.slice(0, length).replace(/[\uD800-\uDBFF]$/, "");
}

/** The key is left out, because it belongs to the place where a palette is saved. */
export function toData({ key: _, ...palette }: Palette): Data {
	return { version: VERSION, ...palette };
}

/**
 * Ids count upwards, so those of foreign data could leave no room for new ones.
 * Usual ids stay as they are, because constraints refer to them.
 */
function shorten(prefix: string, ids: readonly string[]): Map<string, string> {
	const usual = ids.every((id) => Number(id.slice(1)) <= 1_000_000);
	return new Map(ids.map((id, i) => [id, usual ? id : `${prefix}${i + 1}`]));
}

function readColors(value: unknown): PaletteColor[] | undefined {
	if (!Array.isArray(value) || value.length > MAX_COLORS) return undefined;
	const ids = new Set<string>();
	const names = new Set<string>();
	const colors: PaletteColor[] = [];
	for (const item of value) {
		if (!isData(item)) return undefined;
		const { id, name, color } = item;
		if (!isText(id) || !/^c\d{1,9}$/.test(id) || ids.has(id)) return undefined;
		if (!isName(name)) return undefined;
		if (!isText(color) || !/^#[0-9a-f]{6}$/.test(color)) return undefined;
		ids.add(id);
		colors.push({ id, name, color: color as Hex });
	}
	for (const { name } of colors) {
		if (name.length > MAX_NAME) continue;
		if (names.has(comparable(name))) return undefined;
		names.add(comparable(name));
	}
	return colors.map((color) => {
		if (color.name.length <= MAX_NAME) return color;
		// Names that only differ in the part that is cut off get a number.
		let name = shortenName(color.name);
		for (let i = 2; names.has(comparable(name)); i++)
			name = `${shortenName(color.name, MAX_NAME - 4)} ${i}`;
		names.add(comparable(name));
		return { ...color, name };
	});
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
	if (!isName(name)) return undefined;
	if (typeof threshold !== "number" || !isThreshold(threshold))
		return undefined;
	const members = [...new Set(value["members"].filter(isText))];
	return { id, name: shortenName(name), threshold, members };
}

/**
 * Reads a palette. Returns undefined if the colors cannot be read. Other parts
 * that are damaged or refer to missing colors are left out.
 */
export function fromData(data: unknown, key: string): Palette | undefined {
	if (!isData(data) || data["version"] !== VERSION) return undefined;
	const colors = readColors(data["colors"]);
	if (!colors) return undefined;
	const newIds = shorten(
		"c",
		colors.map(({ id }) => id),
	);
	const translate = (ids: readonly string[]) =>
		ids.flatMap((id) => newIds.get(id) ?? []);
	const list = (name: string): unknown[] =>
		Array.isArray(data[name]) ? (data[name] as unknown[]) : [];

	const groups: Group[] = [];
	let pairs = 0;
	for (const item of list("groups").slice(0, MAX_GROUPS)) {
		const group = readGroup(item);
		if (!group || groups.some(({ id }) => id === group.id)) continue;
		const members = translate(group.members);
		pairs += (members.length * (members.length - 1)) / 2;
		if (pairs > MAX_PAIRS) break;
		groups.push({ ...group, members });
	}
	const groupIds = shorten(
		"g",
		groups.map(({ id }) => id),
	);
	const assigned = isData(data["roles"]) ? data["roles"] : {};
	const roles = Object.fromEntries(
		(Object.keys(ROLES) as Role[]).flatMap((role) => {
			const id = assigned[role];
			const color = isText(id) ? newIds.get(id) : undefined;
			return color ? [[role, color]] : [];
		}),
	);
	const requirements: Requirement[] = [];
	const seen = new Set<string>();
	for (const item of list("requirements").slice(0, MAX_REQUIREMENTS)) {
		const requirement = readRequirement(item);
		if (!requirement) continue;
		const [a, b] = translate(requirement.pair);
		if (!a || !b || seen.has(pairKey([a, b]))) continue;
		seen.add(pairKey([a, b]));
		requirements.push({ pair: [a, b], minimum: requirement.minimum });
	}
	return {
		key,
		title: isText(data["title"]) ? shortenName(data["title"], MAX_TITLE) : "",
		colors: colors.map((color) => ({
			...color,
			id: newIds.get(color.id) ?? color.id,
		})),
		requirements,
		groups: groups.map((group) => ({
			...group,
			id: groupIds.get(group.id) ?? group.id,
		})),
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

// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { Library, TooLargeError } from "./library.ts";
import { EXAMPLE } from "./palette.ts";
import { fromData, isSamePalette, toData } from "./serialize.ts";

const copy = () => JSON.parse(JSON.stringify(toData(EXAMPLE)));

function memory(): Storage {
	const entries = new Map<string, string>();
	return {
		get length() {
			return entries.size;
		},
		key: (i) => [...entries.keys()][i] ?? null,
		getItem: (name) => entries.get(name) ?? null,
		setItem: (name, value) => void entries.set(name, value),
		removeItem: (name) => void entries.delete(name),
		clear: () => entries.clear(),
	};
}

describe("fromData", () => {
	it("restores everything but the key", () => {
		const palette = { ...EXAMPLE, roles: { accent: "c5" } };
		const data = JSON.parse(JSON.stringify(toData(palette)));
		expect(fromData(data, "new")).toEqual({ ...palette, key: "new" });
	});

	it.each([
		["no object", () => 1],
		["null", () => null],
		["another version", () => ({ ...copy(), version: 2 })],
		["no colors", () => ({ ...copy(), colors: undefined })],
		["too many colors", () => ({ ...copy(), colors: Array(501).fill({}) })],
		[
			"a wrong color",
			() => ({
				...copy(),
				colors: [{ id: "c1", name: "a", color: "url(//a)" }],
			}),
		],
		[
			"a wrong id",
			() => ({ ...copy(), colors: [{ id: "x", name: "a", color: "#000000" }] }),
		],
		[
			"equal names",
			() => ({
				...copy(),
				colors: [1, 2].map((i) => ({
					id: `c${i}`,
					name: "a",
					color: "#000000",
				})),
			}),
		],
	])("rejects %s", (_, data) => {
		expect(fromData(data(), "k")).toBeUndefined();
	});

	it("leaves out parts that are damaged or refer to nothing", () => {
		const data = {
			...copy(),
			title: 5,
			requirements: [
				{ pair: ["c1", "c9"], minimum: 3 },
				{ pair: ["c1"], minimum: 3 },
				{ pair: ["c1", "c2"], minimum: 99 },
				{ pair: ["c1", "c2"], minimum: 3 },
				{ pair: ["c2", "c1"], minimum: 7 },
			],
			groups: [
				{ id: "g1", name: "a", members: ["c1", "c1", "c9", 4], threshold: 5 },
				{ id: "g1", name: "b", members: [], threshold: 5 },
				{ id: "g2", name: "", members: [], threshold: 5 },
				null,
			],
			roles: { accent: "c9", text: "c1", constructor: "c1" },
		};
		const palette = fromData(data, "k");
		expect(palette?.title).toBe("");
		expect(palette?.requirements).toEqual([{ pair: ["c1", "c2"], minimum: 3 }]);
		expect(palette?.groups).toEqual([
			{ id: "g1", name: "a", members: ["c1"], threshold: 5 },
		]);
		expect(palette?.roles).toEqual({ text: "c1" });
	});
});

describe("isSamePalette", () => {
	it("ignores the key and the order of fields, but not the content", () => {
		const { title, ...rest } = EXAMPLE;
		const groups = EXAMPLE.groups.map(({ id, ...group }) => ({ ...group, id }));
		const same = { ...rest, groups, key: "other", title };
		expect(isSamePalette(EXAMPLE, same)).toBe(true);
		expect(isSamePalette(EXAMPLE, { ...same, title: "New" })).toBe(false);
	});
});

describe("Library", () => {
	it("saves under the key and lists the latest first", () => {
		const library = new Library(memory);
		const storage = memory();
		const shared = new Library(() => storage);
		shared.save({ ...EXAMPLE, key: "a" }, 1);
		shared.save({ ...EXAMPLE, key: "b" }, 2);
		shared.save({ ...EXAMPLE, key: "a", title: "New" }, 3);
		expect(shared.list().map(({ palette }) => palette.key)).toEqual(["a", "b"]);
		expect(shared.find("a")?.palette.title).toBe("New");
		shared.delete("a");
		expect(shared.list()).toHaveLength(1);
		expect(library.list()).toEqual([]);
	});

	it("does not replace a palette by one that cannot be read", () => {
		const storage = memory();
		const library = new Library(() => storage);
		const colors = Array.from({ length: 501 }, (_, i) => ({
			id: `c${i}`,
			name: `color ${i}`,
			color: "#000000" as const,
		}));
		library.save({ ...EXAMPLE, colors: colors.slice(1), key: "a" }, 1);
		expect(() => library.save({ ...EXAMPLE, colors, key: "a" })).toThrow(
			TooLargeError,
		);
		expect(library.find("a")?.palette.colors).toHaveLength(500);
	});

	it("skips entries that it cannot read", () => {
		const storage = memory();
		storage.setItem("color-dojang/palette/x", "{");
		storage.setItem("color-dojang/palette/y", "null");
		storage.setItem("something else", "{}");
		expect(new Library(() => storage).list()).toEqual([]);
	});
});

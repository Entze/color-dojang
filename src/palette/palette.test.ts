// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it, vi } from "vitest";
import { History } from "./history.ts";
import {
	addColor,
	EXAMPLE,
	moveColor,
	type Palette,
	recolor,
	removeColor,
	renameColor,
} from "./palette.ts";
import { Store } from "./store.ts";

const names = (palette: Palette) => palette.colors.map(({ name }) => name);

describe("palette", () => {
	it("gives added colors unused ids and names", () => {
		let palette = EXAMPLE;
		for (let i = 0; i < 5; i++) palette = addColor(palette).palette;
		const removed = palette.colors[6]?.id ?? "";
		palette = removeColor(palette, removed);
		palette = addColor(palette).palette;
		expect(new Set(palette.colors.map(({ id }) => id)).size).toBe(10);
		expect(palette.colors.some(({ id }) => id === removed)).toBe(false);
		expect(new Set(names(palette)).size).toBe(10);
	});

	it("can be emptied and filled again", () => {
		let palette = EXAMPLE;
		for (const { id } of EXAMPLE.colors) palette = removeColor(palette, id);
		expect(palette.colors).toEqual([]);
		expect(addColor(palette).palette.colors).toHaveLength(1);
	});

	it("moves colors but not beyond the ends", () => {
		expect(names(moveColor(EXAMPLE, "c2", 1))).toEqual([
			"background",
			"primary",
			"text",
			"accent",
			"highlight",
		]);
		expect(names(moveColor(EXAMPLE, "c5", -10))[0]).toBe("highlight");
		expect(moveColor(EXAMPLE, "c1", -1)).toBe(EXAMPLE);
		expect(moveColor(EXAMPLE, "unknown", 1)).toBe(EXAMPLE);
	});

	it("keeps names unique and not empty", () => {
		expect(renameColor(EXAMPLE, "c1", " Text ")).toBeUndefined();
		expect(renameColor(EXAMPLE, "c1", "  ")).toBeUndefined();
		const renamed = renameColor(EXAMPLE, "c1", " Background ");
		expect(renamed && names(renamed)[0]).toBe("Background");
	});

	it.each([
		["\u00fc", "u\u0308"],
		["ab", "a\u200bb"],
		["a b", "A  b"],
	])("treats %j and %j as the same name", (a, b) => {
		const palette = renameColor(EXAMPLE, "c1", a) ?? EXAMPLE;
		expect(renameColor(palette, "c2", b)).toBeUndefined();
	});

	it("does not accept an invisible name", () => {
		expect(renameColor(EXAMPLE, "c1", "\u200b")).toBeUndefined();
	});

	it("stays the same object if nothing changes", () => {
		expect(recolor(EXAMPLE, "c1", "#f7f5f0")).toBe(EXAMPLE);
		expect(renameColor(EXAMPLE, "c1", "background ")).toBe(EXAMPLE);
	});

	it("does not change the original", () => {
		const before = structuredClone(EXAMPLE);
		recolor(EXAMPLE, "c1", "#000000");
		moveColor(EXAMPLE, "c1", 2);
		expect(EXAMPLE).toEqual(before);
	});
});

describe("History", () => {
	it("undoes and redoes changes and tells listeners", () => {
		const history = new History(0);
		const listener = vi.fn();
		history.subscribe(listener);
		history.update(1);
		history.update(2);
		history.undo();
		expect([history.state, history.redoCount]).toEqual([1, 1]);
		history.redo();
		expect([history.state, history.redoCount]).toEqual([2, 0]);
		history.undo();
		history.update(3);
		expect(history.redoCount).toBe(0);
		expect(listener).toHaveBeenCalledTimes(6);
	});

	it("undoes a series with the same key at once", () => {
		const history = new History(0);
		history.update(1, "a");
		history.update(2, "a");
		history.seal();
		history.update(3, "a");
		history.update(4, "b");
		const states = [];
		while (history.undoCount > 0) {
			history.undo();
			states.push(history.state);
		}
		expect(states).toEqual([3, 2, 0]);
	});
});

describe("Store", () => {
	it("returns to the selection of each step", () => {
		const store = new Store(EXAMPLE, "c3");
		store.change(removeColor(store.palette, "c3"));
		expect(store.selected).toBe("c4");
		store.undo();
		expect(store.selected).toBe("c3");
		const { palette, id } = addColor(store.palette);
		store.change(palette, undefined, id);
		store.undo();
		expect(store.selected).toBe("c3");
		store.redo();
		expect(store.selected).toBe(id);
	});

	it("redoes with the color that was changed", () => {
		const store = new Store(EXAMPLE, "c3");
		store.change(recolor(store.palette, "c3", "#000000"));
		store.select("c4");
		store.undo();
		expect(store.selected).toBe("c3");
		store.redo();
		expect(store.selected).toBe("c3");
	});

	it("selects without a step and keeps what can be redone", () => {
		const store = new Store(EXAMPLE);
		store.change(recolor(store.palette, "c1", "#000000"));
		store.undo();
		store.select("c5");
		expect([store.undoCount, store.redoCount]).toEqual([0, 1]);
		store.change(recolor(store.palette, "c1", "#f7f5f0"));
		expect(store.redoCount).toBe(1);
	});

	it("selects nothing in an empty palette", () => {
		const store = new Store({ ...EXAMPLE, colors: EXAMPLE.colors.slice(0, 1) });
		store.change(removeColor(store.palette, "c1"));
		expect(store.selected).toBeUndefined();
	});
});

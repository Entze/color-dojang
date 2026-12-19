// SPDX-License-Identifier: AGPL-3.0-or-later
import { VISIONS } from "../color/metrics.ts";
import {
	type Cell,
	CHROMA_STEP,
	COLUMNS,
	type Constraint,
	type ContrastConstraint,
	cellsAt,
	createTest,
	findChroma,
	findNearest,
	MAX_CHROMA,
	ROWS,
	withoutMissing,
} from "../palette/constraints.ts";
import { DEFAULT_THRESHOLD, isThreshold } from "../palette/groups.ts";
import { addColor } from "../palette/palette.ts";
import { isRatio } from "../palette/requirements.ts";
import type { Store } from "../palette/store.ts";
import {
	button,
	el,
	focusedChild,
	type Panel,
	setInert,
	setText,
	uniqueId,
} from "./dom.ts";
import { VISION_LABELS } from "./visions.ts";

const SIZE = 12;
const LIMITS = { minimum: "at least", maximum: "at most" } as const;

const MOVES: Readonly<Record<string, readonly [number, number]>> = {
	ArrowLeft: [-1, 0],
	ArrowRight: [1, 0],
	ArrowUp: [0, -1],
	ArrowDown: [0, 1],
	PageUp: [0, -5],
	PageDown: [0, 5],
};

/** Shows which colors are available for the next one, and adds it. */
export function createNextColorPanel(store: Store): Panel {
	/** The constraints of each palette by its key, because ids repeat between palettes. */
	const byPalette = new Map<string, readonly Constraint[]>();
	const own = () => byPalette.get(store.palette.key) ?? [];
	const setOwn = (constraints: readonly Constraint[]) => {
		byPalette.set(store.palette.key, constraints);
	};
	let chroma = 0.12;
	let cursor = Math.floor(ROWS / 2) * COLUMNS;
	let test: (cell: Cell) => boolean = () => true;

	const heading = el("h2", { id: uniqueId("next") }, "Next color");
	const list = el("ul", { className: "requirements" });
	const reference = el("select", { id: uniqueId("reference") });
	const limit = el("select", { id: uniqueId("limit") });
	for (const [value, label] of Object.entries(LIMITS))
		limit.append(new Option(label, value));
	const ratio = el("input", {
		type: "number",
		id: uniqueId("ratio"),
		min: "1",
		max: "21",
		step: "any",
	});
	setText(ratio, "4.5");
	const news = el("p", { className: "message" });
	news.setAttribute("aria-live", "polite");
	const constrain = button("Add constraint", () => {
		const entered = ratio.valueAsNumber;
		if (!isRatio(entered)) {
			news.textContent = "A ratio lies between 1 and 21.";
			return;
		}
		setOwn([
			...own(),
			{
				color: reference.value,
				limit: limit.value as ContrastConstraint["limit"],
				ratio: entered,
			},
		]);
		setText(ratio, ratio.value);
		render();
		news.textContent = "The constraint was added.";
	});

	const visions = VISIONS.map((vision) => ({
		vision,
		box: el("input", { type: "checkbox", checked: true }),
	}));
	const others = el("div", { className: "choices" });
	/** The choices for each palette by its key, because ids repeat between palettes. */
	const choices = new Map<string, Map<string, HTMLInputElement>>();
	const boxOf = (id: string): HTMLInputElement => {
		const { key } = store.palette;
		const boxes = choices.get(key) ?? new Map<string, HTMLInputElement>();
		choices.set(key, boxes);
		// The boxes of removed colors stay, because undo can bring the colors back.
		const box =
			boxes.get(id) ?? el("input", { type: "checkbox", checked: true });
		boxes.set(id, box);
		return box;
	};
	const difference = el("input", {
		type: "number",
		id: uniqueId("difference"),
		min: "0",
		max: "100",
		step: "any",
	});
	setText(difference, String(DEFAULT_THRESHOLD));
	const separate = button("Add difference constraint", () => {
		const minimum = difference.valueAsNumber;
		const colors = store.palette.colors.flatMap(({ id }) =>
			boxOf(id).checked ? [id] : [],
		);
		const chosen = visions.flatMap(({ vision, box }) =>
			box.checked ? [vision] : [],
		);
		if (!isThreshold(minimum)) {
			news.textContent = "The difference lies between 0 and 100.";
		} else if (colors.length === 0 || chosen.length === 0) {
			news.textContent = "Choose at least one color and one vision.";
		} else {
			setOwn([...own(), { colors, visions: chosen, minimum }]);
			setText(difference, difference.value);
			render();
			news.textContent = "The constraint was added.";
		}
	});

	/** Offers every color of the palette and keeps what the user chose. */
	function renderOthers(): void {
		const { colors, key } = store.palette;
		const names = colors.map(({ id, name }) => [id, name]);
		const signature = JSON.stringify([key, names]);
		if (others.dataset["colors"] === signature) return;
		others.dataset["colors"] = signature;
		others.replaceChildren(
			...colors.map(({ id, name }) => el("label", {}, boxOf(id), name)),
		);
	}

	function describe(constraint: Constraint): string {
		const nameOf = (id: string) =>
			store.palette.colors.find((color) => color.id === id)?.name ?? "";
		if (!("colors" in constraint))
			return `Contrast with ${nameOf(constraint.color)}: ${LIMITS[constraint.limit]} ${constraint.ratio}:1`;
		const seenBy = constraint.visions.map((vision) => VISION_LABELS[vision]);
		return `Difference from ${constraint.colors.map(nameOf).join(", ")}: at least ${constraint.minimum} for ${seenBy.join(", ")}`;
	}

	const slider = el("input", {
		type: "range",
		id: uniqueId("chroma"),
		min: "0",
		max: String(MAX_CHROMA),
		step: String(CHROMA_STEP),
		value: String(chroma),
	});
	slider.addEventListener("input", () => {
		chroma = slider.valueAsNumber;
		draw();
	});

	const canvas = el("canvas", {
		width: COLUMNS * SIZE,
		height: ROWS * SIZE,
		tabIndex: 0,
	});
	canvas.setAttribute("role", "application");
	canvas.setAttribute(
		"aria-label",
		"Color space. The arrow keys change hue and lightness, Enter adds the color.",
	);
	const swatch = el("div", { className: "chip" });
	const position = el("p");
	position.setAttribute("aria-live", "polite");
	const availability = el("p", { className: "verdict" });
	availability.setAttribute("aria-live", "polite");

	const add = button("Add this color", () => {
		const cell = cellsAt(chroma)[cursor];
		if (!cell?.color || !test(cell)) return;
		const { palette, id } = addColor(store.palette, cell.color);
		store.change(palette, undefined, id);
		const name = palette.colors.find((color) => color.id === id)?.name;
		news.textContent = `${name} was added to the palette.`;
	});
	const nearest = button("Go to the nearest available color", () => {
		const closest = findChroma(test, chroma);
		if (closest === undefined) return;
		if (!cellsAt(chroma).some(test)) {
			chroma = closest;
			slider.value = String(chroma);
		}
		cursor = findNearest(cellsAt(chroma), test, cursor) ?? cursor;
		draw();
	});

	function summary(): string {
		if (cellsAt(chroma).some(test)) return "Some colors are available.";
		return findChroma(test, chroma) === undefined
			? "No color on the map meets all constraints. Remove or relax one of them."
			: "No color is available at this chroma, but at another one.";
	}

	function draw(): void {
		const context = canvas.getContext("2d");
		const cells = cellsAt(chroma);
		if (context) {
			context.clearRect(0, 0, canvas.width, canvas.height);
			cells.forEach((cell, i) => {
				if (!cell.color) return;
				const x = (i % COLUMNS) * SIZE;
				const y = Math.floor(i / COLUMNS) * SIZE;
				context.fillStyle = cell.color;
				context.fillRect(x, y, SIZE, SIZE);
				if (test(cell)) return;
				// A stripe in black or white stands out from every color.
				context.strokeStyle = cell.luminance > 0.18 ? "#000000" : "#ffffff";
				context.lineWidth = 2;
				context.beginPath();
				context.moveTo(x + 1, y + SIZE - 1);
				context.lineTo(x + SIZE - 1, y + 1);
				context.stroke();
			});
			const x = (cursor % COLUMNS) * SIZE;
			const y = Math.floor(cursor / COLUMNS) * SIZE;
			for (const [color, offset] of [
				["#000000", 3],
				["#ffffff", 1],
			] as const) {
				context.strokeStyle = color;
				context.lineWidth = 2;
				context.strokeRect(
					x - offset,
					y - offset,
					SIZE + 2 * offset,
					SIZE + 2 * offset,
				);
			}
		}

		const cell = cells[cursor];
		const available = cell !== undefined && test(cell);
		swatch.style.backgroundColor = cell?.color ?? "transparent";
		const place = `lightness ${cell?.lightness}%, hue ${cell?.hue}°`;
		const found = !cell?.color
			? `✗ sRGB has no color here: ${place}`
			: `${available ? "✓ Available" : "✗ Not available"}: ${cell.color}, ${place}`;
		// Screen readers would announce the same text again.
		if (position.textContent !== found) position.textContent = found;
		const text = summary();
		if (availability.textContent !== text) availability.textContent = text;
		setInert(add, !available);
		setInert(nearest, available || findChroma(test, chroma) === undefined);
	}

	canvas.addEventListener("keydown", (event) => {
		if (event.ctrlKey || event.metaKey || event.altKey) return;
		const move = MOVES[event.key];
		if (event.key === "Enter") {
			// Holding the key must not add the color again and again.
			if (!event.repeat) add.click();
		} else if (move) {
			const column = ((cursor % COLUMNS) + move[0] + COLUMNS) % COLUMNS;
			const row = Math.floor(cursor / COLUMNS) + move[1];
			cursor = Math.min(ROWS - 1, Math.max(0, row)) * COLUMNS + column;
			draw();
		} else return;
		event.preventDefault();
	});
	const point = (event: PointerEvent) => {
		const box = canvas.getBoundingClientRect();
		const at = (value: number, size: number, count: number) =>
			Math.min(count - 1, Math.max(0, Math.floor((value / size) * count)));
		cursor =
			at(event.clientY - box.top, box.height, ROWS) * COLUMNS +
			at(event.clientX - box.left, box.width, COLUMNS);
		draw();
	};
	canvas.addEventListener("pointerdown", (event) => {
		canvas.setPointerCapture(event.pointerId);
		point(event);
	});
	canvas.addEventListener("pointermove", (event) => {
		if (canvas.hasPointerCapture(event.pointerId)) point(event);
	});

	function render(): void {
		const { colors } = store.palette;
		// The others stay, because undo can bring their colors back.
		const active = own().flatMap((original) => {
			const shown = withoutMissing(store.palette, original);
			return shown ? [{ original, shown }] : [];
		});
		const chosen = reference.value;
		reference.replaceChildren(
			...colors.map(({ id, name }) => new Option(name, id)),
		);
		if (colors.some(({ id }) => id === chosen)) reference.value = chosen;
		setInert(constrain, colors.length === 0);
		renderOthers();
		setInert(separate, colors.length === 0);

		list.replaceChildren(
			...active.map(({ original, shown }) => {
				const text = describe(shown);
				const remove = button("Remove", () => {
					const index = active.findIndex(
						(entry) => entry.original === original,
					);
					setOwn(own().filter((other) => other !== original));
					render();
					focus(index);
					news.textContent = "The constraint was removed.";
				});
				remove.setAttribute("aria-label", `Remove constraint: ${text}`);
				return el("li", {}, text, remove);
			}),
		);
		list.hidden = active.length === 0;
		news.textContent = "";
		test = createTest(
			store.palette,
			active.map(({ shown }) => shown),
		);
		draw();
	}

	function focus(index: number): void {
		const entry = list.children[index] ?? list.lastElementChild;
		const target = index === -1 ? undefined : entry?.querySelector("button");
		(target ?? constrain).focus();
	}

	const labelled = (label: string, control: HTMLElement) =>
		el("div", {}, el("label", { htmlFor: control.id }, label), control);
	const element = el(
		"section",
		{ className: "panel wide next-color" },
		heading,
		el(
			"p",
			{},
			"Constrain the next color, then pick one in the color space. Striped colors are not available, and empty areas lie outside of sRGB.",
		),
		list,
		el(
			"div",
			{ className: "new-requirement" },
			labelled("Contrast with", reference),
			labelled("Limit", limit),
			labelled("Contrast ratio (x:1)", ratio),
			constrain,
		),
		el(
			"fieldset",
			{},
			el("legend", {}, "Distinguishable from"),
			others,
			el(
				"fieldset",
				{},
				el("legend", {}, "For these kinds of vision"),
				el(
					"div",
					{ className: "choices" },
					...visions.map(({ vision, box }) =>
						el("label", {}, box, VISION_LABELS[vision]),
					),
				),
			),
			el(
				"div",
				{ className: "new-requirement" },
				labelled("Minimum difference of the next color", difference),
				separate,
			),
		),
		news,
		el(
			"div",
			{ className: "field" },
			el("label", { htmlFor: slider.id }, "Chroma of the color space"),
			slider,
		),
		canvas,
		availability,
		el("div", { className: "picked" }, swatch, position),
		el("div", { className: "actions" }, add, nearest),
	);
	element.setAttribute("aria-labelledby", heading.id);
	return { element, render, focusedIndex: () => focusedChild(list), focus };
}

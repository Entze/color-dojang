// SPDX-License-Identifier: AGPL-3.0-or-later
import { contrast, formatRatio } from "../color/metrics.ts";
import type { Palette } from "../palette/palette.ts";
import {
	checkRequirements,
	dropRequirement,
	isRatio,
	pairKey,
	type Requirement,
	type Result,
	requireContrast,
} from "../palette/requirements.ts";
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

const OTHER = "other";
const THRESHOLDS: readonly (readonly [string, string])[] = [
	["4.5", "4.5:1 – text (AA)"],
	["3", "3:1 – large text and controls (AA)"],
	["7", "7:1 – text (AAA)"],
	[OTHER, "Other ratio"],
];

interface Row {
	readonly element: HTMLLIElement;
	readonly remove: HTMLButtonElement;
	update(result: Result): void;
}

function labelled(label: string, control: HTMLElement): HTMLDivElement {
	control.id = uniqueId("control");
	return el("div", {}, el("label", { htmlFor: control.id }, label), control);
}

/** The minimum is not rounded, so that a ratio never seems to equal one that it misses. */
function describe({ colors: [a, b], contrast, requirement }: Result): string {
	return `${a.name} and ${b.name}: ${formatRatio(contrast)}, at least ${requirement.minimum}:1 required`;
}

/** Shows the contrast of all pairs and the requirements that the user set. */
export function createContrastPanel(store: Store): Panel {
	const heading = el("h2", { id: uniqueId("contrast") }, "Contrast");
	const table = el("table");
	const scroll = el("div", { className: "scroll", tabIndex: 0 }, table);
	scroll.setAttribute("role", "region");
	scroll.setAttribute("aria-label", "Contrast of all pairs");

	const list = el("ul", { className: "requirements" });
	const none = el("p", {}, "There are no requirements yet.");
	const rows = new Map<string, Row>();

	const first = el("select");
	const second = el("select");
	const threshold = el("select");
	for (const [value, label] of THRESHOLDS)
		threshold.append(new Option(label, value));
	const ratio = el("input", {
		type: "number",
		min: "1",
		max: "21",
		step: "any",
	});
	setText(ratio, "4.5");
	const other = labelled("Ratio (x:1)", ratio);
	const news = el("p", { className: "message" });
	news.setAttribute("aria-live", "polite");
	const add = button("Require contrast", () => {
		const minimum = Number(
			threshold.value === OTHER ? ratio.value : threshold.value,
		);
		if (first.value === second.value) {
			news.textContent = "Choose two different colors.";
		} else if (!isRatio(minimum)) {
			news.textContent = "A ratio lies between 1 and 21.";
		} else {
			const pair = [first.value, second.value] as const;
			store.change(requireContrast(store.palette, pair, minimum));
			setText(ratio, ratio.value);
			const result = checkRequirements(store.palette).find(
				({ requirement }) => pairKey(requirement.pair) === pairKey(pair),
			);
			if (result)
				news.textContent = `${describe(result)}: ${result.met ? "met" : "not met"}.`;
		}
	});
	const showOther = () => {
		other.hidden = threshold.value !== OTHER;
	};
	threshold.addEventListener("change", showOther);

	function createRow(pair: Requirement["pair"]): Row {
		const sample = el("span", { className: "sample" }, "Sample");
		sample.setAttribute("aria-hidden", "true");
		const verdict = el("span", { className: "verdict" });
		const text = el("span");
		const remove = button("Remove", () => {
			const names = pair.map(
				(id) => store.palette.colors.find((color) => color.id === id)?.name,
			);
			store.change(dropRequirement(store.palette, pair));
			news.textContent = `The requirement for ${names.join(" and ")} was removed.`;
		});
		return {
			element: el("li", {}, sample, verdict, text, remove),
			remove,
			update(result) {
				const [a, b] = result.colors;
				sample.style.color = a.color;
				sample.style.backgroundColor = b.color;
				verdict.textContent = result.met ? "✓ Met" : "✗ Not met";
				text.textContent = describe(result);
				remove.setAttribute(
					"aria-label",
					`Remove requirement for ${a.name} and ${b.name}`,
				);
			},
		};
	}

	function renderTable({ colors }: Palette): void {
		const header = (text: string, scope: string) => el("th", { scope }, text);
		table.replaceChildren(
			el(
				"thead",
				{},
				el(
					"tr",
					{},
					el("td"),
					...colors.map(({ name }) => header(name, "col")),
				),
			),
			el(
				"tbody",
				{},
				...colors.map((row) =>
					el(
						"tr",
						{},
						header(row.name, "row"),
						...colors.map((column) =>
							el(
								"td",
								{},
								row.id === column.id
									? "–"
									: formatRatio(contrast(row.color, column.color)),
							),
						),
					),
				),
			),
		);
	}

	function renderOptions(select: HTMLSelectElement, fallback: number): void {
		const { colors } = store.palette;
		const value = select.value;
		const current = [...select.options].map((o) => `${o.value} ${o.text}`);
		if (
			current.join("\n") === colors.map((c) => `${c.id} ${c.name}`).join("\n")
		)
			return;
		select.replaceChildren(...colors.map((c) => new Option(c.name, c.id)));
		select.value = colors.some(({ id }) => id === value)
			? value
			: ((colors[fallback] ?? colors[0])?.id ?? "");
	}

	function render(): void {
		const palette = store.palette;
		renderTable(palette);
		renderOptions(first, 1);
		renderOptions(second, 0);
		if (first.value === second.value)
			second.value =
				palette.colors.find(({ id }) => id !== first.value)?.id ?? second.value;
		setInert(add, palette.colors.length < 2);
		scroll.hidden = palette.colors.length < 2;
		// A message describes the last change, so any other change outdates it.
		news.textContent = "";

		const results = checkRequirements(palette);
		const keys = new Set(results.map((r) => pairKey(r.requirement.pair)));
		for (const [key, row] of rows)
			if (!keys.has(key)) {
				row.element.remove();
				rows.delete(key);
			}
		results.forEach((result, index) => {
			const key = pairKey(result.requirement.pair);
			const row = rows.get(key) ?? createRow(result.requirement.pair);
			rows.set(key, row);
			const current = list.children[index];
			if (current !== row.element)
				list.insertBefore(row.element, current ?? null);
			row.update(result);
		});
		none.hidden = results.length > 0;
		list.hidden = results.length === 0;
	}

	showOther();
	const element = el(
		"section",
		{ className: "panel contrast" },
		heading,
		scroll,
		el("h3", {}, "Requirements"),
		none,
		list,
		el(
			"div",
			{ className: "new-requirement" },
			labelled("First color", first),
			labelled("Second color", second),
			labelled("Minimum contrast", threshold),
			other,
			add,
		),
		news,
	);
	element.setAttribute("aria-labelledby", heading.id);
	return {
		element,
		render,
		focusedIndex: () => focusedChild(list),
		focus(index) {
			const buttons = store.palette.requirements.flatMap(
				({ pair }) => rows.get(pairKey(pair))?.remove ?? [],
			);
			(index === -1 ? add : (buttons[index] ?? buttons.at(-1) ?? add)).focus();
		},
	};
}

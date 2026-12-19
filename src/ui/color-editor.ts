// SPDX-License-Identifier: AGPL-3.0-or-later
import {
	type Coordinates,
	convertCoordinates,
	fromCoordinates,
	type Hex,
	isDisplayable,
	parseColor,
	SCHEMAS,
	type SchemaId,
	toCoordinates,
} from "../color/schema.ts";
import { el, setText, uniqueId } from "./dom.ts";

const MOVED =
	"sRGB does not contain this color. The nearest displayable color is selected.";
const NOT_A_COLOR =
	"This cannot be read as an opaque color. Try #2f6f5e, teal or oklch(50% 0.08 170).";

export interface ColorEditor {
	readonly element: HTMLElement;
	/** The color that is being edited. */
	readonly color: Hex;
	/** Says which color is being edited. */
	setName(name: string): void;
	/** Shows another color without calling `onChange`. */
	show(color: Hex): void;
}

/** Lets the user edit one color by coordinates or in CSS notation. */
export function createColorEditor(
	initial: Hex,
	onChange: (color: Hex) => void,
): ColorEditor {
	let color = initial;
	let schema: SchemaId = "oklch";
	// The coordinates as entered. Reading them back from the rounded color would
	// move the other sliders while the user drags one.
	let values: Coordinates = toCoordinates(color, schema);

	const swatch = el("div", { className: "swatch" });
	const text = el("input", {
		type: "text",
		id: uniqueId("css"),
		spellcheck: false,
	});
	text.autocomplete = "off";
	const message = el("p", { id: uniqueId("message"), className: "message" });
	message.setAttribute("role", "status");
	text.setAttribute("aria-describedby", message.id);

	const select = el("select", { id: uniqueId("schema") });
	for (const { id, label } of Object.values(SCHEMAS))
		select.append(new Option(label, id));
	const fields = el("div", { className: "coordinates" });

	let inputs: { range: HTMLInputElement; number: HTMLInputElement }[] = [];

	/** Leaves an unchanged message alone, so that it is not announced again. */
	function tell(news: string): void {
		if (message.textContent !== news) message.textContent = news;
	}

	function buildFields(): void {
		inputs = SCHEMAS[schema].coordinates.map(({ label, max, step }, i) => {
			const shared = { min: "0", max: String(max), step: String(step) };
			const range = el("input", { type: "range", ...shared });
			const number = el("input", { type: "number", ...shared });
			range.addEventListener("input", () => edit(i, range.valueAsNumber));
			number.addEventListener("input", () => {
				const entered = number.valueAsNumber;
				if (Number.isNaN(entered)) return;
				const value = Math.min(max, Math.max(0, entered));
				const limited =
					value === entered ? "" : `${label} ranges from 0 to ${max}.`;
				edit(i, value, number, limited);
			});
			number.addEventListener("change", () => renderValues());
			return { range, number };
		});
		fields.replaceChildren(
			...SCHEMAS[schema].coordinates.map(({ label, unit }, i) => {
				const { range, number } = inputs[i] as (typeof inputs)[number];
				const name = unit ? `${label} (${unit})` : label;
				number.id = uniqueId("coordinate");
				range.setAttribute("aria-label", `${name} slider`);
				return el(
					"div",
					{ className: "coordinate" },
					el("label", { htmlFor: number.id }, name),
					range,
					number,
				);
			}),
		);
	}

	function edit(
		index: number,
		value: number,
		source?: HTMLInputElement,
		news = "",
	): void {
		values = values.map((old, i) =>
			i === index ? value : old,
		) as unknown as Coordinates;
		color = fromCoordinates(values, schema);
		tell(isDisplayable(values, schema) ? news : `${news} ${MOVED}`.trim());
		text.removeAttribute("aria-invalid");
		setText(text, color);
		renderValues(source);
		onChange(color);
	}

	/** Updates the controls, except for the one in which the user is typing. */
	function renderValues(except?: HTMLInputElement): void {
		swatch.style.backgroundColor = color;
		SCHEMAS[schema].coordinates.forEach(({ step }, i) => {
			const digits = String(step).split(".")[1]?.length ?? 0;
			const value = (values[i] ?? 0).toFixed(digits);
			const input = inputs[i];
			if (!input) return;
			input.range.value = value;
			if (input.number !== except) setText(input.number, value);
		});
	}

	function show(next: Hex): void {
		color = next;
		values = toCoordinates(color, schema);
		setText(text, color);
		text.removeAttribute("aria-invalid");
		tell("");
		renderValues();
	}

	select.addEventListener("change", () => {
		const next = select.value as SchemaId;
		const converted = convertCoordinates(values, schema, next);
		schema = next;
		buildFields();
		show(color);
		values = converted;
		renderValues();
	});
	text.addEventListener("change", () => {
		const parsed = parseColor(text.value);
		if (parsed === undefined) {
			text.setAttribute("aria-invalid", "true");
			tell(NOT_A_COLOR);
			return;
		}
		show(parsed.color);
		if (parsed.moved) tell(MOVED);
		onChange(color);
	});

	buildFields();
	show(color);

	const heading = el("h2", { id: uniqueId("editor") }, "Color");
	const element = el(
		"section",
		{ className: "panel color-editor" },
		heading,
		swatch,
		el(
			"div",
			{ className: "field" },
			el("label", { htmlFor: text.id }, "CSS color"),
			text,
		),
		message,
		el(
			"div",
			{ className: "field" },
			el("label", { htmlFor: select.id }, "Coordinate schema"),
			select,
		),
		fields,
	);
	element.setAttribute("aria-labelledby", heading.id);
	return {
		element,
		get color() {
			return color;
		},
		setName(name) {
			heading.textContent = `Color: ${name}`;
		},
		show,
	};
}

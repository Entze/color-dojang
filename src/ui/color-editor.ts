// SPDX-License-Identifier: AGPL-3.0-or-later
import {
	type Coordinates,
	fromCoordinates,
	type Hex,
	isDisplayable,
	isDisplayableText,
	parseColor,
	SCHEMAS,
	type SchemaId,
	toCoordinates,
} from "../color/schema.ts";
import { el, uniqueId } from "./dom.ts";

const MOVED =
	"sRGB does not contain this color. The nearest displayable color is selected.";
const NOT_A_COLOR =
	"This is not an opaque CSS color. Try #2f6f5e, teal or oklch(50% 0.08 170).";

export interface ColorEditor {
	readonly element: HTMLElement;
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

	function buildFields(): void {
		inputs = SCHEMAS[schema].coordinates.map(({ max, step }, i) => {
			const shared = { min: "0", max: String(max), step: String(step) };
			const range = el("input", { type: "range", ...shared });
			const number = el("input", { type: "number", ...shared });
			range.addEventListener("input", () => edit(i, range.valueAsNumber));
			number.addEventListener("input", () => {
				if (!Number.isNaN(number.valueAsNumber))
					edit(i, Math.min(max, Math.max(0, number.valueAsNumber)), number);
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

	function edit(index: number, value: number, source?: HTMLInputElement): void {
		values = values.map((old, i) =>
			i === index ? value : old,
		) as unknown as Coordinates;
		color = fromCoordinates(values, schema);
		message.textContent = isDisplayable(values, schema) ? "" : MOVED;
		text.removeAttribute("aria-invalid");
		text.value = color;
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
			if (input.number !== except) input.number.value = value;
		});
	}

	function show(next: Hex): void {
		color = next;
		values = toCoordinates(color, schema);
		text.value = color;
		text.removeAttribute("aria-invalid");
		message.textContent = "";
		renderValues();
	}

	select.addEventListener("change", () => {
		schema = select.value as SchemaId;
		buildFields();
		show(color);
	});
	text.addEventListener("change", () => {
		const entered = text.value;
		const parsed = parseColor(entered);
		if (parsed === undefined) {
			text.setAttribute("aria-invalid", "true");
			message.textContent = NOT_A_COLOR;
			return;
		}
		show(parsed);
		if (!isDisplayableText(entered)) message.textContent = MOVED;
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
	return { element, show };
}

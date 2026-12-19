// SPDX-License-Identifier: AGPL-3.0-or-later
import { VISIONS } from "../color/metrics.ts";
import { assignRole } from "../palette/palette.ts";
import type { Store } from "../palette/store.ts";
import {
	buildDocument,
	paletteProperties,
	preciseSimulationFilter,
	roleProperties,
} from "../specimen/document.ts";
import { ROLES, type Role, resolveRoles } from "../specimen/roles.ts";
import { SPECIMENS, type Specimen } from "../specimen/specimens.ts";
import { el, type Panel, uniqueId } from "./dom.ts";
import { createLoadForm } from "./load-form.ts";
import { createSpecimenFrame, FILTERS_FRAME } from "./specimen-frame.ts";
import { VISION_LABELS } from "./visions.ts";

const KINDS = { widget: "Widgets", site: "Example sites" } as const;

/** Shows a specimen in the colors of the palette. */
export function createSpecimenPanel(store: Store): Panel {
	const heading = el("h2", { id: uniqueId("specimen") }, "Trial");
	const choice = el("select", { id: uniqueId("choice") });
	for (const [kind, label] of Object.entries(KINDS))
		choice.append(
			el(
				"optgroup",
				{ label },
				...SPECIMENS.filter((specimen) => specimen.kind === kind).map(
					(specimen) => new Option(specimen.label, specimen.id),
				),
			),
		);
	choice.value = "landing";
	const own = new Option("Your own page", "own");
	let loaded: Specimen | undefined;
	const form = createLoadForm((content) => {
		loaded = { ...content, id: "own", label: "Your own page", kind: "site" };
		if (!own.isConnected)
			choice.append(el("optgroup", { label: "Loaded" }, own));
		choice.value = "own";
		renderFrames();
	});

	const selects = new Map<Role, HTMLSelectElement>();
	const roles = el("div", { className: "roles" });
	for (const [role, label] of Object.entries(ROLES) as [Role, string][]) {
		const select = el("select", { id: uniqueId("role") });
		select.addEventListener("change", () =>
			store.change(assignRole(store.palette, role, select.value || undefined)),
		);
		selects.set(role, select);
		roles.append(
			el("div", {}, el("label", { htmlFor: select.id }, label), select),
		);
	}

	const views = VISIONS.map((vision) => {
		const label = VISION_LABELS[vision];
		const box = el("input", { type: "checkbox", checked: vision === "normal" });
		box.addEventListener("change", renderFrames);
		const frame = createSpecimenFrame(
			FILTERS_FRAME && vision !== "normal"
				? preciseSimulationFilter(vision)
				: "",
		);
		const figure = el("figure", {}, el("figcaption", {}, label), frame.element);
		return { vision, label, box, frame, figure };
	});
	const none = el("p", {}, "Choose at least one kind of vision.");

	function renderFrames(): void {
		const specimen =
			choice.value === "own"
				? loaded
				: SPECIMENS.find(({ id }) => id === choice.value);
		if (!specimen) return;
		const { palette } = store;
		const properties = new Map([
			...paletteProperties(palette),
			...roleProperties(resolveRoles(palette, palette.roles)),
		]);
		for (const { vision, label, box, frame, figure } of views) {
			figure.hidden = !box.checked;
			if (box.checked)
				frame.show(
					`Specimen: ${specimen.label}, ${label}`,
					buildDocument(
						specimen,
						properties,
						FILTERS_FRAME ? "normal" : vision,
					),
				);
		}
		none.hidden = views.some(({ box }) => box.checked);
		form.showProperties([...properties.keys()]);
	}

	function renderRoles(): void {
		const { colors, roles: assigned } = store.palette;
		const signature = colors.map(({ id, name }) => `${id} ${name}`).join("\n");
		for (const [role, select] of selects) {
			if (select.dataset["colors"] !== signature) {
				select.replaceChildren(
					new Option("Automatic", ""),
					...colors.map(({ id, name }) => new Option(name, id)),
				);
				select.dataset["colors"] = signature;
			}
			select.value = assigned[role] ?? "";
		}
	}

	choice.addEventListener("change", renderFrames);

	const element = el(
		"section",
		{ className: "panel specimen" },
		heading,
		el(
			"div",
			{ className: "field" },
			el("label", { htmlFor: choice.id }, "Specimen"),
			choice,
		),
		form.element,
		el("h3", {}, "Roles"),
		el(
			"p",
			{},
			"Automatic picks the color that is named like the role, or else one that has no role yet. If none is left, text and background become black or white.",
		),
		roles,
		el(
			"fieldset",
			{},
			el("legend", {}, "Seen with this vision"),
			el(
				"div",
				{ className: "choices" },
				...views.map(({ box, label }) => el("label", {}, box, label)),
			),
		),
		none,
		el("div", { className: "frames" }, ...views.map(({ figure }) => figure)),
	);
	element.setAttribute("aria-labelledby", heading.id);
	return {
		element,
		render() {
			renderRoles();
			renderFrames();
		},
		focusedIndex: () => -1,
		focus: () => choice.focus(),
	};
}

// SPDX-License-Identifier: AGPL-3.0-or-later
import { assignRole } from "../palette/palette.ts";
import type { Store } from "../palette/store.ts";
import {
	buildDocument,
	paletteProperties,
	roleProperties,
} from "../specimen/document.ts";
import { ROLES, type Role, resolveRoles } from "../specimen/roles.ts";
import { SPECIMENS } from "../specimen/specimens.ts";
import { el, type Panel, uniqueId } from "./dom.ts";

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

	const frame = el("iframe");
	// Empty on purpose: every permission is denied. See adr/0005.
	frame.setAttribute("sandbox", "");
	let shown = "";
	let loading = false;

	function load(html: string): void {
		shown = html;
		loading = true;
		frame.srcdoc = html;
	}

	// A click on a link leads to an empty page, because the policy of the
	// application blocks it. Show the specimen again.
	frame.addEventListener("load", () => {
		if (loading) loading = false;
		else load(shown);
	});

	function renderFrame(): void {
		const specimen = SPECIMENS.find(({ id }) => id === choice.value);
		if (!specimen) return;
		frame.title = `Specimen: ${specimen.label}`;
		const { palette } = store;
		const html = buildDocument(
			specimen,
			new Map([
				...paletteProperties(palette),
				...roleProperties(resolveRoles(palette, palette.roles)),
			]),
		);
		// Loading the document again would scroll it back to the top.
		if (html !== shown) load(html);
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

	choice.addEventListener("change", renderFrame);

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
		el("h3", {}, "Roles"),
		el(
			"p",
			{},
			"Automatic picks the color that is named like the role, or else one by its position.",
		),
		roles,
		frame,
	);
	element.setAttribute("aria-labelledby", heading.id);
	return {
		element,
		render() {
			renderRoles();
			renderFrame();
		},
		focusedIndex: () => -1,
		focus: () => choice.focus(),
	};
}

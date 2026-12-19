// SPDX-License-Identifier: AGPL-3.0-or-later
import { simulate, VISIONS, type Vision } from "../color/metrics.ts";
import {
	addGroup,
	changeGroup,
	findOverlaps,
	type Group,
	isThreshold,
	membersOf,
	removeGroup,
	toggleMember,
} from "../palette/groups.ts";
import { isNameEmpty, MAX_NAME } from "../palette/palette.ts";
import type { Store } from "../palette/store.ts";
import {
	button,
	el,
	focusedChild,
	isEdited,
	type Panel,
	setText,
	uniqueId,
} from "./dom.ts";

const VISION_LABELS: Readonly<Record<Vision, string>> = {
	normal: "Normal",
	protan: "Protan (red)",
	deutan: "Deutan (green)",
	tritan: "Tritan (blue)",
};

interface View {
	readonly element: HTMLElement;
	readonly name: HTMLInputElement;
	readonly remove: HTMLButtonElement;
	update(group: Group): void;
}

/** Lets the user group colors and shows which of them overlap for which vision. */
export function createGroupsPanel(store: Store): Panel {
	const heading = el("h2", { id: uniqueId("groups") }, "Groups");
	const list = el("div", { className: "groups" });
	const none = el("p", {}, "There are no groups yet.");
	const news = el("p", { className: "message" });
	news.setAttribute("aria-live", "polite");
	const views = new Map<string, View>();
	const add = button("Add group", () => {
		const { palette, id } = addGroup(store.palette);
		store.change(palette);
		news.textContent = "";
		views.get(id)?.name.focus();
	});

	/** Tells the result of a change to people who do not see the table. */
	function announce(id: string): void {
		const group = store.palette.groups.find((g) => g.id === id);
		if (!group) return;
		const affected = VISIONS.filter(
			(vision) => findOverlaps(store.palette, group, vision).length > 0,
		).map((vision) => VISION_LABELS[vision]);
		news.textContent = `${group.name}: ${affected.length > 0 ? `overlaps for ${affected.join(", ")}` : "no overlaps"}.`;
	}

	function createView(id: string): View {
		const nameOf = () =>
			store.palette.groups.find((group) => group.id === id)?.name ?? "";
		const title = el("h3", { id: uniqueId("group") });
		const name = el("input", { type: "text", id: uniqueId("name") });
		name.autocomplete = "off";
		name.maxLength = MAX_NAME;
		name.addEventListener("change", () => {
			const entered = name.value.trim();
			const empty = isNameEmpty(entered);
			news.textContent = empty ? "A group needs a name." : "";
			if (!empty)
				store.change(changeGroup(store.palette, id, { name: entered }));
			setText(name, nameOf());
		});
		const threshold = el("input", {
			type: "number",
			id: uniqueId("threshold"),
			min: "0",
			max: "100",
			step: "any",
		});
		threshold.addEventListener("change", () => {
			const entered = threshold.valueAsNumber;
			const valid = isThreshold(entered);
			news.textContent = valid ? "" : "The difference lies between 0 and 100.";
			if (valid) {
				store.change(changeGroup(store.palette, id, { threshold: entered }));
				announce(id);
			}
			const group = store.palette.groups.find((g) => g.id === id);
			setText(threshold, String(group?.threshold ?? ""));
		});
		const boxes = new Map<
			string,
			{ label: HTMLElement; box: HTMLInputElement; text: Text }
		>();
		const choices = el("div", { className: "choices" });
		const members = el("fieldset", {}, el("legend", {}, "Colors"), choices);
		const body = el("tbody");
		const head = el("tr");
		const table = el("table", {}, el("thead", {}, head), body);
		const scroll = el("div", { className: "scroll", tabIndex: 0 }, table);
		scroll.setAttribute("role", "region");
		const remove = button("Remove group", () => {
			const old = nameOf();
			store.change(removeGroup(store.palette, id));
			news.textContent = `The group ${old} was removed.`;
		});

		function renderChoices(group: Group): void {
			const { colors } = store.palette;
			for (const [color, { label }] of boxes)
				if (!colors.some((c) => c.id === color)) {
					label.remove();
					boxes.delete(color);
				}
			colors.forEach((color, index) => {
				let choice = boxes.get(color.id);
				if (!choice) {
					const box = el("input", { type: "checkbox" });
					box.addEventListener("change", () => {
						store.change(toggleMember(store.palette, id, color.id));
						announce(id);
					});
					const text = document.createTextNode("");
					choice = { box, text, label: el("label", {}, box, text) };
					boxes.set(color.id, choice);
				}
				choice.box.checked = group.members.includes(color.id);
				choice.text.data = color.name;
				const current = choices.children[index];
				if (current !== choice.label)
					choices.insertBefore(choice.label, current ?? null);
			});
		}

		function renderTable(group: Group): void {
			const colors = membersOf(store.palette, group);
			head.replaceChildren(
				...["Vision", "Overlaps", ...colors.map(({ name }) => name)].map(
					(text) => el("th", { scope: "col" }, text),
				),
			);
			body.replaceChildren(
				...VISIONS.map((vision) => {
					const overlaps = findOverlaps(store.palette, group, vision);
					const verdict =
						overlaps.length === 0
							? "✓ None"
							: `✗ ${overlaps
									.map(
										({ colors: [a, b], difference }) =>
											// Rounded down, so that it never seems to reach the threshold.
											`${a.name} and ${b.name} (${(Math.floor(difference * 10) / 10).toFixed(1)})`,
									)
									.join(", ")}`;
					return el(
						"tr",
						{},
						el("th", { scope: "row" }, VISION_LABELS[vision]),
						el("td", { className: "overlaps" }, verdict),
						...colors.map(({ color }) => {
							const chip = el("span", { className: "chip" });
							chip.style.backgroundColor = simulate(color, vision);
							return el("td", {}, chip);
						}),
					);
				}),
			);
		}

		const element = el(
			"section",
			{ className: "group" },
			title,
			el(
				"div",
				{ className: "field" },
				el("label", { htmlFor: name.id }, "Group name"),
				name,
			),
			el(
				"div",
				{ className: "field" },
				el("label", { htmlFor: threshold.id }, "Minimum difference"),
				threshold,
			),
			// Above everything that can grow, so that a click on it does not miss.
			el("div", { className: "actions" }, remove),
			members,
			scroll,
		);
		element.setAttribute("aria-labelledby", title.id);
		return {
			element,
			name,
			remove,
			update(group) {
				title.textContent = group.name;
				scroll.setAttribute("aria-label", `Overlaps in ${group.name}`);
				remove.setAttribute("aria-label", `Remove group ${group.name}`);
				const focused = document.activeElement;
				if (focused !== name || !isEdited(name)) setText(name, group.name);
				if (focused !== threshold || !isEdited(threshold))
					setText(threshold, String(group.threshold));
				renderChoices(group);
				renderTable(group);
			},
		};
	}

	function render(): void {
		const { groups } = store.palette;
		for (const [id, view] of views)
			if (!groups.some((group) => group.id === id)) {
				view.element.remove();
				views.delete(id);
			}
		groups.forEach((group, index) => {
			const view = views.get(group.id) ?? createView(group.id);
			views.set(group.id, view);
			const current = list.children[index];
			if (current !== view.element)
				list.insertBefore(view.element, current ?? null);
			view.update(group);
		});
		none.hidden = groups.length > 0;
		// A message describes the last change, so any other change outdates it.
		news.textContent = "";
	}

	const element = el(
		"section",
		{ className: "panel wide" },
		heading,
		el(
			"p",
			{},
			"Colors of a group have to be distinguishable for everyone. The difference is calculated with CIEDE2000: 0 means equal, and about 2 is only visible side by side.",
		),
		none,
		list,
		el("div", { className: "actions" }, add),
		news,
	);
	element.setAttribute("aria-labelledby", heading.id);
	return {
		element,
		render,
		focusedIndex: () => focusedChild(list),
		focus(index) {
			const buttons = store.palette.groups.flatMap(
				({ id }) => views.get(id)?.remove ?? [],
			);
			(index === -1 ? add : (buttons[index] ?? buttons.at(-1) ?? add)).focus();
		},
	};
}

// SPDX-License-Identifier: AGPL-3.0-or-later
import { el } from "./dom.ts";

/** Lists the parts of the page and leads to them. */
export function createNavigation(
	parts: readonly (readonly [label: string, element: HTMLElement])[],
): HTMLElement {
	const navigation = el("nav", { className: "parts" });
	navigation.setAttribute("aria-label", "Parts of the application");
	navigation.append(
		el(
			"ul",
			{},
			...parts.map(([label, element]) => {
				const heading = element.querySelector("h2");
				const link = el("a", { href: `#${heading?.id}` }, label);
				link.addEventListener("click", (event) => {
					// The user wants a new tab or window.
					if (event.ctrlKey || event.metaKey || event.shiftKey) return;
					// The address may contain a shared palette, which has to stay there.
					event.preventDefault();
					if (!heading) return;
					heading.tabIndex = -1;
					heading.focus({ preventScroll: true });
					element.scrollIntoView();
				});
				return el("li", {}, link);
			}),
		),
	);
	// The list can have several lines, and the page keeps clear of all of them.
	new ResizeObserver(() => {
		document.documentElement.style.setProperty(
			"--parts-height",
			`${navigation.offsetHeight}px`,
		);
	}).observe(navigation);
	return navigation;
}

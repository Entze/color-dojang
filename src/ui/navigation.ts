// SPDX-License-Identifier: AGPL-3.0-or-later
import { el } from "./dom.ts";

/**
 * Scrolls a focused control into view if the bar covers it completely. Browsers
 * should keep it clear of `scroll-padding`, but WebKit does not. Controls that are
 * partly visible stay where they are, so that the page never moves under a click.
 */
function uncoverFocus(bar: HTMLElement): void {
	const { activeElement } = document;
	if (!activeElement || bar.contains(activeElement)) return;
	if (getComputedStyle(bar).position !== "sticky") return;
	const { bottom } = bar.getBoundingClientRect();
	const control = activeElement.getBoundingClientRect();
	if (control.height === 0 || control.bottom > bottom) return;
	window.scrollBy(0, control.top - bottom - 16);
}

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
	// In the next frame, because the browser scrolls to the control by itself first.
	document.addEventListener("focusin", () =>
		requestAnimationFrame(() => uncoverFocus(navigation)),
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

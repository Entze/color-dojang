// SPDX-License-Identifier: AGPL-3.0-or-later

type Child = Node | string;

/** A part of the page that shows the state of the store. */
export interface Panel {
	readonly element: HTMLElement;
	render(): void;
	/** The position of the entry whose controls have the focus, or -1. */
	focusedIndex(): number;
	/** Focuses the entry at the position, or what comes closest to it. */
	focus(index: number): void;
}

/** The position of the child that contains the focus, or -1. */
export function focusedChild(list: HTMLElement): number {
	return [...list.children].findIndex((child) =>
		child.contains(document.activeElement),
	);
}

/** Creates an element with properties (not attributes) and children. */
export function el<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	properties: Partial<HTMLElementTagNameMap[K]> = {},
	...children: Child[]
): HTMLElementTagNameMap[K] {
	const element = Object.assign(document.createElement(tag), properties);
	element.append(...children);
	return element;
}

let count = 0;

/** An id that is unique in the document, to connect labels and descriptions. */
export function uniqueId(prefix: string): string {
	count += 1;
	return `${prefix}-${count}`;
}

/** Sets a text field to a value that counts as not edited by the user. */
export function setText(field: HTMLInputElement, value: string): void {
	field.defaultValue = value;
	field.value = value;
}

/** Whether a text field holds an edit that was not accepted yet. */
export function isEdited(field: HTMLInputElement): boolean {
	return field.value !== field.defaultValue;
}

/**
 * Runs an update that may move, hide or remove the focused element. Focuses it
 * again if it is still there, and calls the fallback if it is not.
 */
export function keepFocus(update: () => void, fallback: () => void): void {
	const focused = document.activeElement;
	update();
	if (!(focused instanceof HTMLElement) || focused === document.body) return;
	if (!focused.checkVisibility()) fallback();
	else if (document.activeElement !== focused) focused.focus();
}

/** Creates a button. It does nothing while it is inert. */
export function button(label: string, action: () => void): HTMLButtonElement {
	const element = el("button", { type: "button" }, label);
	element.addEventListener("click", () => {
		if (element.getAttribute("aria-disabled") !== "true") action();
	});
	return element;
}

/** Makes a button inert but leaves it focusable, so that the focus is not lost. */
export function setInert(element: HTMLButtonElement, inert: boolean): void {
	element.setAttribute("aria-disabled", String(inert));
}

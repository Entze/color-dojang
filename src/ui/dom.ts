// SPDX-License-Identifier: AGPL-3.0-or-later

type Child = Node | string;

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

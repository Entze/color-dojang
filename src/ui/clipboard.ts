// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Copies the text of a field and returns what to tell the user. If the browser
 * refuses, the text is selected, so that the user can copy it.
 */
export async function copyText(
	field: HTMLInputElement | HTMLTextAreaElement,
): Promise<string> {
	try {
		await navigator.clipboard.writeText(field.value);
		return "Copied to the clipboard.";
	} catch {
		field.focus();
		field.select();
		return "The browser does not allow access to the clipboard. The text is selected, so you can copy it yourself.";
	}
}

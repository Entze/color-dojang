// SPDX-License-Identifier: AGPL-3.0-or-later

/** Links that contain a palette. Browsers do not send the part after "#" to a server. */
import type { Palette } from "./palette.ts";
import { fromData, toData } from "./serialize.ts";

const PREFIX = "#palette=";

export function toLink(palette: Palette, address: string): string {
	const bytes = new TextEncoder().encode(JSON.stringify(toData(palette)));
	let binary = "";
	for (const byte of bytes) binary += String.fromCharCode(byte);
	const text = btoa(binary)
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replace(/=+$/, "");
	const url = new URL(address);
	url.hash = `${PREFIX}${text}`;
	return url.href;
}

/** Reads the fragment of an address. It is "damaged" if it should contain a palette. */
export function readLink(
	fragment: string,
	key: string,
): Palette | "none" | "damaged" {
	if (!fragment.startsWith(PREFIX)) return "none";
	try {
		const text = fragment
			.slice(PREFIX.length)
			.replaceAll("-", "+")
			.replaceAll("_", "/");
		const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
		const json = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
		return fromData(JSON.parse(json), key) ?? "damaged";
	} catch {
		return "damaged";
	}
}

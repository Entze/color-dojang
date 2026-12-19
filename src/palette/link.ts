// SPDX-License-Identifier: AGPL-3.0-or-later

/** Links that contain a palette. Browsers do not send the part after "#" to a server. */
import type { Palette } from "./palette.ts";
import { fromData, toData } from "./serialize.ts";

const PREFIX = "#palette=";

/** FNV-1a with 32 bits. It finds accidental changes, and is no protection against others. */
function checksum(text: string): string {
	let hash = 0x811c9dc5;
	for (let i = 0; i < text.length; i++)
		hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
	return hash.toString(36);
}

export function toLink(palette: Palette, address: string): string {
	const bytes = new TextEncoder().encode(JSON.stringify(toData(palette)));
	let binary = "";
	for (const byte of bytes) binary += String.fromCharCode(byte);
	const text = btoa(binary)
		.replaceAll("+", "-")
		.replaceAll("/", "_")
		.replace(/=+$/, "");
	const url = new URL(address);
	url.hash = `${PREFIX}${text}.${checksum(text)}`;
	return url.href;
}

/** Reads the fragment of an address. It is "damaged" if it should contain a palette. */
export function readLink(
	fragment: string,
	key: string,
): Palette | "none" | "damaged" {
	if (!fragment.startsWith(PREFIX)) return "none";
	try {
		const [text = "", sum] = fragment.slice(PREFIX.length).split(".");
		if (sum !== checksum(text)) return "damaged";
		const base64 = text.replaceAll("-", "+").replaceAll("_", "/");
		const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
		const json = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
		return fromData(JSON.parse(json), key) ?? "damaged";
	} catch {
		return "damaged";
	}
}

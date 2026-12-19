// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, type Locator, type Page, test } from "@playwright/test";
import { difference, simulate, type Vision } from "../src/color/metrics.ts";
import type { Hex } from "../src/color/schema.ts";
import {
	buildDocument,
	type Content,
	preciseSimulationFilter,
	simulationFilter,
} from "../src/specimen/document.ts";

const CVD = ["protan", "deutan", "tritan"] as const;
const panel = (page: Page) =>
	page.getByRole("region", { name: "Trial", exact: true });

/** Reads the painted pixels, because computed styles do not include the filter. */
async function pixels(page: Page, target: Locator, points: [number, number][]) {
	const png = (await target.screenshot({ scale: "css" })).toString("base64");
	return page.evaluate(
		async ([data, positions]) => {
			const image = new Image();
			image.src = `data:image/png;base64,${data}`;
			await image.decode();
			const canvas = document.createElement("canvas");
			canvas.width = image.width;
			canvas.height = image.height;
			const context = canvas.getContext("2d");
			context?.drawImage(image, 0, 0);
			return positions.map(([x, y]) => [
				...(context?.getImageData(x, y, 1, 1).data ?? []),
			]);
		},
		[png, points] as const,
	);
}

/** Browsers round differently than we do, but the difference must not be visible. */
const LIMIT = 2.5;

function toHex(pixel: number[] | undefined): Hex {
	const digits = (pixel ?? [])
		.slice(0, 3)
		.map((channel) => channel.toString(16).padStart(2, "0"));
	return `#${digits.join("")}` as Hex;
}

/** Describes a painted color that differs visibly from the calculated one. */
function findMiss(
	pixel: number[] | undefined,
	color: Hex,
	vision: Vision,
): string[] {
	const painted = toHex(pixel);
	const want = simulate(color, vision);
	const distance = difference(painted, want);
	return distance < LIMIT
		? []
		: [`${vision} ${color}: ${painted} instead of ${want} (${distance})`];
}

function expectColor(
	pixel: number[] | undefined,
	color: Hex,
	vision: Vision,
): void {
	expect(findMiss(pixel, color, vision)).toEqual([]);
}

test("the simulations are shown next to the original", async ({ page }) => {
	await page.goto("./");
	await panel(page)
		.getByLabel("Specimen", { exact: true })
		.selectOption("Navigation");
	for (const name of ["Protan (red)", "Deutan (green)", "Tritan (blue)"])
		await panel(page).getByRole("checkbox", { name }).check();
	await expect(panel(page).locator("iframe:not([aria-hidden])")).toHaveCount(4);
	for (const [vision, name] of [
		["normal", "Normal"],
		["protan", "Protan (red)"],
		["deutan", "Deutan (green)"],
		["tritan", "Tritan (blue)"],
	] as const) {
		const title = `Specimen: Navigation, ${name}`;
		await expect(
			page
				.frameLocator(`iframe[title="${title}"]:not([aria-hidden])`)
				.getByRole("navigation"),
		).toBeVisible();
		// The corner inside of the border belongs to the navigation bar.
		const [corner, bottom] = await pixels(page, page.getByTitle(title), [
			[8, 8],
			[8, 480],
		]);
		expectColor(corner, "#2f6f5e", vision);
		// The page is shorter than the frame, but its background is not.
		expectColor(bottom, "#f7f5f0", vision);
	}
	for (const box of await panel(page).getByRole("checkbox").all())
		await box.uncheck();
	await expect(panel(page).getByText("Choose at least one")).toBeVisible();
	await panel(page).getByRole("checkbox", { name: "Protan (red)" }).check();
	await expect(
		page
			.frameLocator('iframe[title$="Protan (red)"]:not([aria-hidden])')
			.getByRole("navigation"),
	).toBeVisible();
});

/** Shows a document in a simulation, with the same distinction as in src/ui/specimen-frame.ts. */
async function showProbe(
	page: Page,
	browserName: string,
	content: Content,
	vision: Vision,
): Promise<Locator> {
	const filtersFrame = browserName === "firefox";
	const chosen =
		browserName === "chromium" ? simulationFilter : preciseSimulationFilter;
	const filter = vision === "normal" ? "" : chosen(vision);
	await page.evaluate(
		([html, outer]) =>
			new Promise<void>((done) => {
				document.querySelector("#probe")?.remove();
				const frame = document.createElement("iframe");
				frame.id = "probe";
				frame.setAttribute("sandbox", "");
				frame.style.cssText =
					"border:0;width:300px;height:200px;background:#fff";
				frame.style.filter = outer;
				frame.onload = () => done();
				frame.srcdoc = html;
				document.body.prepend(frame);
			}),
		[
			buildDocument(content, new Map(), filtersFrame ? "" : filter),
			filtersFrame ? filter : "",
		] as const,
	);
	return page.locator("#probe");
}

test("the simulation covers images, gradients and the page itself", async ({
	page,
	browserName,
}) => {
	const svg = encodeURIComponent(
		'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#2f6f5e"/></svg>',
	);
	const content = {
		html: `<img src="data:image/svg+xml,${svg}"><div></div>`,
		css: "body{margin:0;display:flex;background:#7fb8a8}div{width:100px;height:100px;background:linear-gradient(#e9b44c,#e9b44c)}svg{display:none!important}",
	};
	await page.goto("./");
	for (const vision of CVD) {
		const probe = await showProbe(page, browserName, content, vision);
		const seen = await pixels(page, probe, [
			[50, 50],
			[150, 50],
			[250, 50],
		]);
		expectColor(seen[0], "#2f6f5e", vision);
		expectColor(seen[1], "#e9b44c", vision);
		expectColor(seen[2], "#7fb8a8", vision);
	}
});

test("dark colors are as precise as all others", async ({
	page,
	browserName,
}) => {
	const channels = [0, 6, 13, 23, 45, 62, 64, 71, 90, 122];
	const colors = channels.flatMap((r) =>
		channels.flatMap((g) =>
			channels.map((b) => {
				const digits = [r, g, b].map((c) => c.toString(16).padStart(2, "0"));
				return `#${digits.join("")}` as Hex;
			}),
		),
	);
	// The matrix makes these brighter. They are cut off if the filter of adr/0009
	// leaves no room for that.
	colors.push("#464600", "#888800");
	const content = {
		html: colors.map((c) => `<i style="background:${c}"></i>`).join(""),
		css: "body{margin:0;display:flex;flex-wrap:wrap}i{width:5px;height:5px}",
	};
	await page.goto("./");
	for (const vision of CVD) {
		const seen = await pixels(
			page,
			await showProbe(page, browserName, content, vision),
			colors.map((_, i) => [(i % 60) * 5 + 2, Math.floor(i / 60) * 5 + 2]),
		);
		expect(
			colors.flatMap((color, i) => findMiss(seen[i], color, vision)),
		).toEqual([]);
	}
});

test("translucent colors on a page without a background keep their opacity", async ({
	page,
	browserName,
}) => {
	const content = {
		html: "",
		css: "body{height:100px;margin:0}body::before{content:'';display:block;height:100px;background:rgb(0 0 0/.5)}",
	};
	await page.goto("./");
	for (const vision of CVD) {
		const probe = await showProbe(page, browserName, content, vision);
		const [half, none] = await pixels(page, probe, [
			[50, 50],
			[50, 150],
		]);
		expectColor(half, "#7f7f7f", vision);
		expectColor(none, "#ffffff", vision);
	}
});

test("a page that only asks for a dark color scheme stays dark", async ({
	page,
	browserName,
}) => {
	const content = { html: "", css: ":root{color-scheme:dark}" };
	await page.goto("./");
	const paint = async (vision: Vision) => {
		const probe = await showProbe(page, browserName, content, vision);
		return (await pixels(page, probe, [[50, 50]]))[0];
	};
	const original = await paint("normal");
	expect(Math.max(...(original ?? []).slice(0, 3))).toBeLessThan(64);
	for (const vision of CVD)
		expectColor(await paint(vision), toHex(original), vision);
});

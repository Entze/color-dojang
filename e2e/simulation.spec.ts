// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, type Locator, type Page, test } from "@playwright/test";
import { simulate, type Vision } from "../src/color/metrics.ts";
import type { Hex } from "../src/color/schema.ts";
import { buildDocument, simulationFilter } from "../src/specimen/document.ts";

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

const toLinear = (channel: number) => {
	const value = channel / 255;
	return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

/**
 * Browsers round differently than we do, usually by less than 3 steps. Firefox
 * calculates in linear light with 8 bits, where one step is many steps of a very
 * dark channel. That can be visible, but adr/0008 accepts it.
 */
function expectColor(
	pixel: number[] | undefined,
	color: Hex,
	vision: Vision,
): void {
	const want = simulate(color, vision);
	[1, 3, 5].forEach((at, i) => {
		const expected = Number.parseInt(want.slice(at, at + 2), 16);
		const seen = pixel?.[i] ?? Number.NaN;
		const isClose =
			Math.abs(seen - expected) <= 3 ||
			Math.abs(toLinear(seen) - toLinear(expected)) <= 1.5 / 255;
		expect(isClose, `${vision}: ${pixel} instead of ${want}`).toBe(true);
	});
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
		await page.evaluate(
			([html, filter]) =>
				new Promise<void>((done) => {
					document.querySelector("#probe")?.remove();
					const frame = document.createElement("iframe");
					frame.id = "probe";
					frame.setAttribute("sandbox", "");
					frame.style.cssText = "border:0;width:300px;height:100px";
					frame.style.filter = filter;
					frame.onload = () => done();
					frame.srcdoc = html;
					document.body.prepend(frame);
				}),
			// The same distinction as in src/ui/specimen-frame.ts.
			browserName === "firefox"
				? ([
						buildDocument(content, new Map()),
						simulationFilter(vision),
					] as const)
				: ([buildDocument(content, new Map(), vision), ""] as const),
		);
		const seen = await pixels(page, page.locator("#probe"), [
			[50, 50],
			[150, 50],
			[250, 50],
		]);
		expectColor(seen[0], "#2f6f5e", vision);
		expectColor(seen[1], "#e9b44c", vision);
		expectColor(seen[2], "#7fb8a8", vision);
	}
});

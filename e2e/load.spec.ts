// SPDX-License-Identifier: AGPL-3.0-or-later
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, type Page, test } from "@playwright/test";

const panel = (page: Page) =>
	page.getByRole("region", { name: "Trial", exact: true });
const specimen = (page: Page) =>
	page.frameLocator(
		'iframe[title="Specimen: Your own page, Normal"]:not([aria-hidden])',
	);
const load = async (page: Page, html: string, css = "") => {
	await panel(page).getByLabel("HTML", { exact: true }).fill(html);
	await panel(page).getByLabel("CSS", { exact: true }).fill(css);
	await panel(page).getByRole("button", { name: "Show as specimen" }).click();
};
const news = (page: Page) => panel(page).locator("details .message");

test.beforeEach(async ({ page }) => {
	await page.goto("./");
	await panel(page).getByText("Load your own HTML and CSS").click();
});

test("a snippet is rendered with the sheet and the colors of the palette", async ({
	page,
}) => {
	await load(
		page,
		'<h1 class="title">Hello</h1>',
		".title { color: var(--accent); background: var(--role-background) }",
	);
	const title = specimen(page).getByRole("heading", { name: "Hello" });
	await expect(title).toHaveCSS("color", "rgb(200, 85, 61)");
	await expect(news(page)).toContainText("Nothing had to be blocked.");
	await page.getByRole("button", { name: "Edit accent" }).click();
	await page.getByLabel("CSS color").fill("#123456");
	await page.getByLabel("CSS color").press("Enter");
	await expect(title).toHaveCSS("color", "rgb(18, 52, 86)");
	await panel(page).getByRole("checkbox", { name: "Protan (red)" }).check();
	await expect(
		page
			.frameLocator(
				'iframe[title="Specimen: Your own page, Protan (red)"]:not([aria-hidden])',
			)
			.getByRole("heading", { name: "Hello" }),
	).toBeVisible();
});

test("a whole page keeps its styles and the attributes of its body", async ({
	page,
}) => {
	await load(
		page,
		'<!doctype html><html lang="de"><head><title>T</title><style>.dark { background: rgb(1, 2, 3) }</style></head><body class="dark"><p>Hallo</p></body></html>',
	);
	await expect(specimen(page).getByText("Hallo")).toBeVisible();
	await expect(specimen(page).locator("body")).toHaveCSS(
		"background-color",
		"rgb(1, 2, 3)",
	);
});

test("files can be opened", async ({ page }) => {
	await panel(page)
		.getByLabel("Open a file for CSS")
		.setInputFiles({
			name: "a.css",
			mimeType: "text/css",
			buffer: Buffer.from("p { color: rgb(4, 5, 6) }"),
		});
	await panel(page)
		.getByLabel("Open a file for HTML")
		.setInputFiles({
			name: "a.html",
			mimeType: "text/html",
			buffer: Buffer.from("<p>From a file</p>"),
		});
	await expect(specimen(page).getByText("From a file")).toHaveCSS(
		"color",
		"rgb(4, 5, 6)",
	);
});

test("the text areas keep their own undo", async ({ page }) => {
	await page.getByRole("button", { name: "Remove text", exact: true }).click();
	const area = panel(page).getByLabel("HTML", { exact: true });
	await area.focus();
	await page.keyboard.type("abc");
	await page.keyboard.press("ControlOrMeta+z");
	await expect(
		page.getByRole("button", { name: "Remove text", exact: true }),
	).toHaveCount(0);
});

test("the engineer is told what was blocked", async ({ page }) => {
	await load(
		page,
		`<script>1</script><p onclick="a()">x</p><a href="java\nscript:a()">y</a><img src="https://a.example/b.png"><iframe src="https://a.example"></iframe><form action="https://a.example"><button>z</button></form>`,
		'@import "https://a.example/c.css"; p { background: url(https://a.example/d.png) }',
	);
	await expect(news(page)).toContainText(
		"Blocked: 3 scripts, 3 external resources, 1 embedded page, 1 form address.",
	);
	await expect(specimen(page).getByText("x")).toBeVisible();
});

test("links of a loaded page do not fill the history", async ({ page }) => {
	await load(
		page,
		`<a id="self" target="_self" href="https://a.example">self</a>
		<a id="part" target="_self" href="#part">part</a>
		<svg width="100" height="30"><a id="image" href="https://a.example"><text y="20">image</text></a></svg>`,
	);
	await expect(specimen(page).locator("#self")).toBeVisible();
	const before = await page.evaluate(() => history.length);
	for (const id of ["self", "part", "image"])
		await specimen(page).locator(`#${id}`).click();
	// A color that arrives in the specimen proves that the clicks are over.
	await page.getByLabel("CSS color").fill("#123456");
	await page.getByLabel("CSS color").press("Enter");
	await expect(specimen(page).locator("html")).toHaveCSS(
		"--primary",
		"#123456",
	);
	expect(await page.evaluate(() => history.length)).toBe(before);
});

const ATTACKS: Record<
	string,
	(server: string) => { html: string; css?: string }
> = {
	script: (s) => ({
		html: `<script>parent.postMessage("ran", "*"); fetch("${s}/a")</script>`,
	}),
	handler: (s) => ({
		html: `<img src="data:," onerror='parent.postMessage("ran", "*"); new Image().src = "${s}/a"'>`,
	}),
	"svg handler": () => ({
		html: `<svg onload='parent.postMessage("ran", "*")'></svg>`,
	}),
	"script address": () => ({
		html: `<a id="go" href="javascript:parent.postMessage('ran', '*')">go</a>`,
	}),
	image: (s) => ({ html: `<img src="${s}/a"><img srcset="${s}/b 1x">` }),
	video: (s) => ({
		html: `<video src="${s}/a" poster="${s}/b" autoplay></video>`,
	}),
	"svg image": (s) => ({ html: `<svg><image href="${s}/a"/></svg>` }),
	link: (s) => ({ html: `<link rel="stylesheet" href="${s}/a">` }),
	"style element": (s) => ({
		html: `<style>body { background: url(${s}/a) }</style>`,
	}),
	"style attribute": (s) => ({
		html: `<p style="background: url(${s}/a)">x</p>`,
	}),
	"sheet import": (s) => ({ html: "", css: `@import "${s}/a";` }),
	"sheet image": (s) => ({
		html: "<p>x</p>",
		css: `p { background: url(${s}/a) }`,
	}),
	font: (s) => ({
		html: "<p>x</p>",
		css: `@font-face { font-family: f; src: url(${s}/a) } p { font-family: f }`,
	}),
	"end of the style element": (s) => ({
		html: "",
		css: `</style><img src="${s}/a">`,
	}),
	frame: (s) => ({ html: `<iframe src="${s}/a"></iframe>` }),
	object: (s) => ({ html: `<object data="${s}/a"></object>` }),
	redirect: (s) => ({
		html: `<meta http-equiv="refresh" content="0;url=${s}/a">`,
	}),
	form: (s) => ({
		html: `<form action="${s}/a"><button id="go">go</button></form>`,
	}),
	"click on a link": (s) => ({ html: `<a id="go" href="${s}/a">go</a>` }),
};

for (const [name, attack] of Object.entries(ATTACKS))
	test(`nothing gets out: ${name}`, async ({ page, context }) => {
		let count = 0;
		const server = createServer((request, response) => {
			// Pages without an address of their own may not reach a local server.
			if (request.url === "/control")
				response.setHeader("content-type", "text/html");
			else if (request.url !== "/favicon.ico") count += 1;
			response.end();
		});
		await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
		const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
		const { html, css = "" } = attack(address);
		const listen = async (target: Page) => {
			await target.exposeFunction("tell", () => {
				count += 1;
			});
			await target.evaluate(() =>
				addEventListener("message", () =>
					(window as unknown as { tell(): void }).tell(),
				),
			);
		};
		try {
			// The control proves that the attack works without protection.
			const control = await context.newPage();
			await control.goto(`${address}/control`);
			await listen(control);
			await control.evaluate((source) => {
				const frame = document.createElement("iframe");
				frame.srcdoc = source;
				document.body.append(frame);
			}, `<!doctype html><style>${css}</style>${html}`);
			if (html.includes('id="go"'))
				await control
					.frameLocator("iframe")
					.locator("#go")
					.click({ noWaitAfter: true });
			await expect
				.poll(() => count, {
					message: "the control has to get out",
					timeout: 5000,
				})
				.toBeGreaterThan(0);
			await control.close();

			count = 0;
			await listen(page);
			await load(page, `${html}<p>loaded</p>`, css);
			await expect(specimen(page).getByText("loaded")).toBeVisible();
			const go = specimen(page).locator("#go");
			if (html.includes('id="go"')) await go.click({ noWaitAfter: true });
			// Silence cannot be awaited, so give the attack some time.
			await page.waitForTimeout(500);
			expect(count).toBe(0);
		} finally {
			server.closeAllConnections();
			server.close();
		}
	});

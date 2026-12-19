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
	await expect(news(page)).toContainText(
		"Nothing was found that had to be blocked.",
	);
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

for (const [html, css, told] of [
	[
		'<link rel="icon" href="data:,"><template><img src="https://a.example/x"></template>',
		"",
		"Nothing was found that had to be blocked.",
	],
	[
		"<p>data import</p>",
		'@import "data:text/css,p{}";',
		"Blocked: 1 external resource.",
	],
	[
		'<svg><image><set attributeName="href" to="https://a.example/x"/></image></svg>',
		"",
		"Blocked: 1 external resource.",
	],
	[
		'<div><template shadowrootmode="open"><script>1</script><img src="https://a.example/x"><iframe src="https://a.example"></iframe></template></div>',
		"",
		"Blocked: 1 script, 1 external resource, 1 embedded page.",
	],
	[
		"<p>x</p>",
		'@import"https://a.example/a.css";',
		"Blocked: 1 external resource.",
	],
	[
		"<p>x</p>",
		'p{background:image-set("https://a.example/a.png" 1x)}',
		"Blocked: 1 external resource.",
	],
	[
		"<p>x</p>",
		"p{background:\\75 rl(https://a.example/a.png)}",
		"Blocked: 1 external resource.",
	],
	[
		'<svg><rect fill="url(https://a.example/s.svg#g)"/></svg>',
		"",
		"Blocked: 1 external resource.",
	],
	[
		'<img srcset="data:image/gif;base64,AA== 1x, https://a.example/b 2x">',
		"",
		"Blocked: 1 external resource.",
	],
	[
		'<link rel="preload" as="image" imagesrcset="https://a.example/b 1x">',
		"",
		"Blocked: 1 external resource.",
	],
	[
		'<svg><rect><animate attributeName="fill" to="url(https://a.example/x#a)"/><animate attributeName="fill" values="red;url(#b)"/></rect></svg>',
		"",
		"Blocked: 1 external resource.",
	],
	['<video src="data:video/mp4,x"></video>', "", "Blocked: 1 video or sound."],
	[
		'<svg><a><text>x</text><set attributeName="href" to="javascript:1"/></a></svg>',
		"",
		"Blocked: 1 script.",
	],
	[
		'<link rel="canonical" href="https://a.example"><p title="JavaScript: the good parts" one="1" only-text="y">x</p><a href="https://a.example">y</a>',
		'@namespace svg url(http://www.w3.org/2000/svg);p::before{content:"url(https://a.example)"}',
		"Nothing was found that had to be blocked.",
	],
] as const)
	test(`the message is right for ${html.slice(0, 40)} ${css.slice(0, 30)}`, async ({
		page,
	}) => {
		await load(page, html, css);
		await expect(news(page)).toContainText(told);
	});

test("harmless attributes and the root element are kept in every view", async ({
	page,
}) => {
	await panel(page).getByRole("checkbox", { name: "Protan (red)" }).check();
	await load(
		page,
		'<html lang="de" class="dark" style="--brand: rgb(1, 2, 3); font-size: 20px"><body><p title="JavaScript: the good parts">x</p></body></html>',
		".dark p { color: var(--brand); font-size: 1rem }",
	);
	for (const vision of ["Normal", "Protan (red)"]) {
		const frame = page.frameLocator(
			`iframe[title="Specimen: Your own page, ${vision}"]:not([aria-hidden])`,
		);
		await expect(frame.getByTitle("JavaScript: the good parts")).toHaveCSS(
			"color",
			"rgb(1, 2, 3)",
		);
		await expect(frame.getByText("x")).toHaveCSS("font-size", "20px");
		await expect(frame.locator("html")).toHaveAttribute("lang", "de");
	}
});

test("a file with thousands of lines opens at once", async ({ page }) => {
	// Chromium needs more than ten seconds to insert such a text as if it was typed.
	test.setTimeout(10_000);
	const lines = Array.from({ length: 4000 }, (_, i) => `.a${i} {}`);
	await panel(page).getByLabel("HTML", { exact: true }).fill("<p>long</p>");
	await panel(page)
		.getByLabel("Open a file for CSS")
		.setInputFiles({
			name: "long.css",
			mimeType: "text/css",
			buffer: Buffer.from(`${lines.join("\n")}\np { color: rgb(7, 8, 9) }`),
		});
	await expect(specimen(page).getByText("long")).toHaveCSS(
		"color",
		"rgb(7, 8, 9)",
	);
});

test("the page cannot turn off the simulation", async ({ page }) => {
	await panel(page).getByRole("checkbox", { name: "Protan (red)" }).check();
	const frame = page.locator(
		'iframe[title="Specimen: Your own page, Protan (red)"]:not([aria-hidden])',
	);
	for (const [i, style] of [
		"--x:(",
		"--x:{a",
		"--x:url(a",
		"filter:none!important",
		"all:unset!important",
		"all:initial!important;filter:none!important",
	].entries()) {
		await load(page, `<html style='${style}'><p>number ${i}</p></html>`);
		await expect(frame.contentFrame().getByText(`number ${i}`)).toBeVisible();
		// Firefox filters the frame, the others the page inside of it.
		const inside = await frame
			.contentFrame()
			.locator("html")
			.evaluate((html) => getComputedStyle(html).filter);
		const outside = await frame.evaluate(
			(element) => getComputedStyle(element).filter,
		);
		expect(`${inside} ${outside}`, style).toContain("url(");
	}
});

test("a file in another encoding can be opened", async ({ page }) => {
	await panel(page)
		.getByLabel("Open a file for HTML")
		.setInputFiles({
			name: "a.html",
			mimeType: "text/html",
			buffer: Buffer.from('<meta charset="iso-8859-1"><p>Größe</p>', "latin1"),
		});
	await expect(specimen(page).getByText("Größe")).toBeVisible();
});

test("the text that a file replaced can be brought back", async ({ page }) => {
	const area = panel(page).getByLabel("HTML", { exact: true });
	const back = panel(page).getByRole("button", {
		name: "Bring back the previous HTML",
	});
	const open = (text: string) =>
		panel(page)
			.getByLabel("Open a file for HTML")
			.setInputFiles({
				name: "a.html",
				mimeType: "text/html",
				buffer: Buffer.from(text),
			});
	await open("<p>First file</p>");
	await expect(specimen(page).getByText("First file")).toBeVisible();
	await expect(back).toBeHidden();
	await area.fill("<p>By hand</p>");
	await open("<p>Second file</p>");
	await expect(specimen(page).getByText("Second file")).toBeVisible();
	await back.click();
	await expect(area).toHaveValue("<p>By hand</p>");
	await expect(specimen(page).getByText("By hand")).toBeVisible();
	// The text that was replaced by that is not lost either.
	await back.click();
	await expect(area).toHaveValue("<p>Second file</p>");
	// Opening an unchanged file again replaces nothing.
	await area.fill("<p>By hand</p>");
	for (const _ of [1, 2]) {
		await open("<p>Third</p>\r\n<p>file</p>");
		await expect(area).toHaveValue("<p>Third</p>\n<p>file</p>");
		await expect(news(page)).toContainText("The specimen is shown below.");
	}
	await back.click();
	await expect(area).toHaveValue("<p>By hand</p>");
});

test("names of elements do not get in the way", async ({ page }) => {
	const names = [
		..."matches attributes localName contains remove cloneNode".split(" "),
		..."querySelector querySelectorAll documentElement head body".split(" "),
	];
	const fields = names
		.map((name) => `<input name="${name}"><input name="${name}">`)
		.join("");
	const images = names.map((name) => `<img name="${name}">`).join("");
	const forms = names.map((name) => `<form name="${name}"></form>`).join("");
	await load(
		page,
		`<form action="https://a.example" onsubmit="x()" class="kept">${fields}</form>${images}${forms}<p>All there</p>`,
	);
	await expect(news(page)).toContainText("Blocked: 1 script, 1 form address.");
	// Read from the outside, because the names get in the way of Playwright too.
	const frame = page.locator(
		'iframe[title="Specimen: Your own page, Normal"]:not([aria-hidden])',
	);
	await expect(frame).toHaveAttribute(
		"srcdoc",
		/<form class="kept"><input name="matches">.*<p>All there<\/p>/,
	);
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
	"shadow tree": (s) => ({
		html: `<div><template shadowrootmode="open"><img src="${s}/a"></template></div>`,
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
		// Counted apart, because a request of the control can arrive after its page
		// was closed.
		const control: string[] = [];
		const guarded: string[] = [];
		const server = createServer((request, response) => {
			const url = request.url ?? "";
			// Pages without an address of their own may not reach a local server.
			if (url === "/page") response.setHeader("content-type", "text/html");
			else if (url.startsWith("/control/")) control.push(url);
			else if (url !== "/favicon.ico") guarded.push(url);
			response.end();
		});
		await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
		const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
		const listen = async (target: Page, seen: string[]) => {
			await target.exposeFunction("tell", () => {
				seen.push("message");
			});
			await target.evaluate(() =>
				addEventListener("message", () =>
					(window as unknown as { tell(): void }).tell(),
				),
			);
		};
		try {
			// The control proves that the attack works without protection.
			const open = attack(`${address}/control`);
			const other = await context.newPage();
			await other.goto(`${address}/page`);
			await listen(other, control);
			await other.evaluate(
				(source) => {
					const frame = document.createElement("iframe");
					frame.srcdoc = source;
					document.body.append(frame);
				},
				`<!doctype html><style>${open.css ?? ""}</style>${open.html}`,
			);
			if (open.html.includes('id="go"'))
				await other
					.frameLocator("iframe")
					.locator("#go")
					.click({ noWaitAfter: true });
			await expect
				.poll(() => control.length, {
					message: "the control has to get out",
					timeout: 5000,
				})
				.toBeGreaterThan(0);
			await other.close();

			const { html, css = "" } = attack(`${address}/guarded`);
			await listen(page, guarded);
			await load(page, `${html}<p>loaded</p>`, css);
			await expect(specimen(page).getByText("loaded")).toBeVisible();
			const go = specimen(page).locator("#go");
			if (html.includes('id="go"')) await go.click({ noWaitAfter: true });
			// Silence cannot be awaited, so give the attack some time.
			await page.waitForTimeout(500);
			expect(guarded).toEqual([]);
		} finally {
			server.closeAllConnections();
			server.close();
		}
	});

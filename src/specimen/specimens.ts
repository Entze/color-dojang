// SPDX-License-Identifier: AGPL-3.0-or-later

/** The specimens that come with color-dojang: common widgets and example sites. */
import type { Content } from "./document.ts";

export interface Specimen extends Content {
	readonly id: string;
	readonly label: string;
	readonly kind: "widget" | "site";
}

const BASE = `
*{box-sizing:border-box}
body{margin:0;padding:1.5rem;background:var(--role-background);color:var(--role-text);font:1rem/1.5 system-ui,sans-serif}
h1,h2,h3,p{margin:0 0 .75rem;line-height:1.25}p{line-height:1.5}
a{color:var(--role-primary)}
button,.button{display:inline-block;padding:.5rem 1rem;border:2px solid var(--role-primary);border-radius:.4rem;background:var(--role-primary);color:var(--role-on-primary);font:inherit;text-decoration:none}
.outline{background:transparent;color:var(--role-primary)}
.accent{border-color:var(--role-accent);background:var(--role-accent);color:var(--role-on-accent)}
.highlight{border-color:var(--role-highlight);background:var(--role-highlight);color:var(--role-on-highlight)}
.row{display:flex;flex-wrap:wrap;gap:.75rem;align-items:center}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(10rem,1fr));gap:1rem}
.card{padding:1rem;border:1px solid var(--role-text);border-radius:.5rem}
nav{display:flex;flex-wrap:wrap;gap:1rem;align-items:center;padding:.75rem 1.5rem;background:var(--role-primary);color:var(--role-on-primary)}
nav a{color:inherit}nav [aria-current]{font-weight:700;border-bottom:3px solid var(--role-highlight)}
table{width:100%;border-collapse:collapse}th,td{padding:.4rem .6rem;border-bottom:1px solid var(--role-text);text-align:start}
@media(max-width:20rem){body{padding:.5rem}table{font-size:.8125rem}th,td{padding:.3rem .2rem}}
.site{padding:0}main{padding:1.5rem}footer{padding:1rem 1.5rem;border-top:1px solid var(--role-text)}
`;

const CHART = `<svg viewBox="0 0 300 150" role="img" aria-label="Bar chart of three products over four quarters" style="width:100%;max-width:32rem">
<line x1="10" y1="130" x2="290" y2="130" stroke="var(--role-text)"/>
${[
	[70, 50, 30],
	[85, 60, 45],
	[60, 80, 55],
	[100, 90, 70],
]
	.flatMap((quarter, q) =>
		quarter.map(
			(height, i) =>
				`<rect x="${20 + q * 70 + i * 18}" y="${130 - height}" width="16" height="${height}" fill="var(--role-${["primary", "accent", "highlight"][i]})"/>`,
		),
	)
	.join("")}
</svg>`;

const NAVIGATION = `<nav aria-label="Main"><strong>Harbor</strong><a href="#" aria-current="page">Home</a><a href="#">Products</a><a href="#">About</a></nav>`;

export const SPECIMENS: readonly Specimen[] = [
	{
		id: "buttons",
		label: "Buttons",
		kind: "widget",
		html: `<div class="row"><button>Save</button><button class="outline">Cancel</button><button class="accent">Delete</button><button class="highlight">Upgrade</button><a href="#">Learn more</a></div>`,
		css: BASE,
	},
	{
		id: "form",
		label: "Form",
		kind: "widget",
		html: `<form><p><label>Name<br><input value="Ada Lovelace"></label></p><p><label>E-mail<br><input class="wrong" value="ada@" aria-invalid="true"></label><br><span class="error">⚠ This address is incomplete.</span></p><p><label><input type="checkbox" checked> Send me news</label></p><button type="button">Sign up</button></form>`,
		css: `${BASE}input:not([type]){width:100%;max-width:20rem;padding:.5rem;border:1px solid var(--role-text);border-radius:.3rem;background:var(--role-background);color:inherit;font:inherit}input.wrong{border:2px solid var(--role-accent)}.error{color:var(--role-accent)}input[type=checkbox]{accent-color:var(--role-primary)}`,
	},
	{
		id: "alerts",
		label: "Alerts",
		kind: "widget",
		html: `<p class="alert button">✓ Your changes were saved.</p><p class="alert button highlight">⚠ Your trial ends in three days.</p><p class="alert button accent">✗ The payment failed.</p>`,
		css: `${BASE}.alert{display:block}`,
	},
	{
		id: "navigation",
		label: "Navigation",
		kind: "widget",
		html: NAVIGATION,
		css: `${BASE}body{padding:0}`,
	},
	{
		id: "table",
		label: "Table",
		kind: "widget",
		html: `<table><thead><tr><th>Order</th><th>Customer</th><th>State</th></tr></thead><tbody><tr><td>1041</td><td>Ada</td><td><span class="tag">Paid</span></td></tr><tr><td>1042</td><td>Grace</td><td><span class="tag highlight">Open</span></td></tr><tr><td>1043</td><td>Alan</td><td><span class="tag accent">Overdue</span></td></tr></tbody></table>`,
		css: `${BASE}thead{background:var(--role-primary);color:var(--role-on-primary)}.tag{padding:.1rem .5rem;border-radius:1rem;background:var(--role-primary);color:var(--role-on-primary)}.tag.highlight{background:var(--role-highlight);color:var(--role-on-highlight)}.tag.accent{background:var(--role-accent);color:var(--role-on-accent)}`,
	},
	{
		id: "chart",
		label: "Chart",
		kind: "widget",
		html: `${CHART}<p class="row"><span class="key" style="--c:var(--role-primary)">Boats</span><span class="key" style="--c:var(--role-accent)">Sails</span><span class="key" style="--c:var(--role-highlight)">Ropes</span></p>`,
		css: `${BASE}.key::before{content:"";display:inline-block;width:.8rem;height:.8rem;margin-inline-end:.4rem;background:var(--c)}`,
	},
	{
		id: "landing",
		label: "Landing page",
		kind: "site",
		html: `${NAVIGATION}<header><h1>Set sail this summer</h1><p>Small boats, calm waters and somebody who knows the way.</p><a class="button highlight" href="#">Book a trip</a></header><main><div class="cards"><section class="card"><h2>Safe</h2><p>Every trip has an experienced skipper.</p></section><section class="card"><h2>Simple</h2><p>Pick a day and bring a friend.</p></section><section class="card"><h2>Fair</h2><p>Cancel until the evening before.</p></section></div></main><footer>Harbor, since 1987</footer>`,
		css: `${BASE}body{padding:0}header{padding:3rem 1.5rem;background:linear-gradient(120deg,var(--role-primary),var(--role-accent));color:var(--role-on-primary)}`,
	},
	{
		id: "article",
		label: "Article",
		kind: "site",
		html: `${NAVIGATION}<main><h1>How to read the tides</h1><p class="by">By Grace, 4 minutes</p><p>The sea rises and falls twice a day. A <a href="#">tide table</a> tells you when, and a look at the moon tells you how much.</p><blockquote>Trust the table, but look at the water.</blockquote><p>Around the full moon and the new moon, the difference is <mark>largest</mark>.</p></main><footer>Harbor, since 1987</footer>`,
		css: `${BASE}body{padding:0}main{max-width:38rem}blockquote{margin:0 0 .75rem;padding-inline-start:1rem;border-inline-start:4px solid var(--role-accent)}mark{background:var(--role-highlight);color:var(--role-on-highlight)}`,
	},
	{
		id: "dashboard",
		label: "Dashboard",
		kind: "site",
		html: `${NAVIGATION}<main><h1>This year</h1><div class="cards"><section class="card"><h2>Revenue</h2><p class="big">48 200</p></section><section class="card bad"><h2>Returns</h2><p class="big">312</p></section></div><h2>Sales per quarter</h2>${CHART}</main>`,
		css: `${BASE}body{padding:0}.cards{margin-block-end:1.5rem}.big{margin:0;font-size:2rem;font-weight:700;color:var(--role-primary)}.bad{border-color:var(--role-accent)}.bad .big{color:var(--role-accent)}`,
	},
];

// SPDX-License-Identifier: AGPL-3.0-or-later
import { createColorEditor } from "./ui/color-editor.ts";

const app = document.querySelector("#app");
if (!app) throw new Error("the page has no #app element");
app.append(createColorEditor("#2f6f5e", () => {}).element);

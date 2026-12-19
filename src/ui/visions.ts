// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Vision } from "../color/metrics.ts";

export const VISION_LABELS: Readonly<Record<Vision, string>> = {
	normal: "Normal",
	protan: "Protan (red)",
	deutan: "Deutan (green)",
	tritan: "Tritan (blue)",
};

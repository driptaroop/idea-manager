import { expect, type Page, test } from "@playwright/test";

/*
 * Every colour token pair the app draws, resolved from the live CSS in each theme, checked against
 * WCAG 2.2 AA: 4.5:1 for text, 3:1 for the edges of controls (1.4.11). Rules between rows are
 * decoration, not controls, so they're reported but not held to 3:1.
 */

const TEXT = [
	"ink",
	"muted",
	"accent",
	"danger",
	...["raw", "exploring", "building", "shipped", "shelved", "rejected"].map((s) => `status-${s}`),
];
const SURFACES = ["card", "drawer"];

type Pair = { fg: string; bg: string; min: number };
const PAIRS: Pair[] = [
	...TEXT.flatMap((fg) => SURFACES.map((bg) => ({ fg, bg, min: 4.5 }))),
	{ fg: "on-accent", bg: "accent", min: 4.5 }, // primary button
	{ fg: "card", bg: "danger", min: 4.5 }, // "Delete permanently" in the dialog
	{ fg: "card", bg: "ink", min: 4.5 }, // filter count badge
	...SURFACES.map((bg) => ({ fg: "edge", bg, min: 3 })), // text field and select outlines
	...SURFACES.map((bg) => ({ fg: "accent", bg, min: 3 })), // focus ring
];

async function resolve(page: Page, token: string): Promise<[number, number, number]> {
	return page.evaluate((t) => {
		const el = document.createElement("div");
		el.style.color = `var(--${t})`;
		document.body.append(el);
		const rgb =
			getComputedStyle(el)
				.color.match(/[\d.]+/g)
				?.map(Number) ?? [];
		el.remove();
		return [rgb[0], rgb[1], rgb[2]] as [number, number, number];
	}, token);
}

const luminance = ([r, g, b]: [number, number, number]) => {
	const c = [r, g, b].map((v) => {
		const s = v / 255;
		return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * (c[0] as number) + 0.7152 * (c[1] as number) + 0.0722 * (c[2] as number);
};
const ratio = (a: [number, number, number], b: [number, number, number]) => {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
	return (hi + 0.05) / (lo + 0.05);
};

for (const theme of ["light", "dark"] as const) {
	test(`every token pair meets AA contrast in the ${theme} theme`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: theme });
		await page.goto("/");
		const failures: string[] = [];
		const report: string[] = [];
		for (const { fg, bg, min } of PAIRS) {
			const r = ratio(await resolve(page, fg), await resolve(page, bg));
			report.push(`${fg} on ${bg}: ${r.toFixed(2)}`);
			if (r < min) failures.push(`${fg} on ${bg}: ${r.toFixed(2)} < ${min}`);
		}
		for (const bg of SURFACES)
			report.push(
				`rule on ${bg}: ${ratio(await resolve(page, "rule"), await resolve(page, bg)).toFixed(2)} (decorative)`,
			);
		test.info().annotations.push({ type: "contrast", description: report.join("; ") });
		console.log(`${theme}:\n  ${report.join("\n  ")}`);
		expect(failures).toEqual([]);
	});
}

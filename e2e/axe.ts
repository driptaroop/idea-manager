import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

const WCAG_22_AA = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/**
 * Runs axe on the page as it is now, in the light and the dark theme, and fails with a readable list of
 * WCAG 2.2 A/AA violations. Motion is reduced first, so no colour is caught halfway through a transition.
 */
export async function expectAccessible(page: Page, where: string) {
	for (const colorScheme of ["light", "dark"] as const) {
		await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
		const { violations } = await new AxeBuilder({ page }).withTags(WCAG_22_AA).analyze();
		const found = violations.map(
			(v) =>
				`${v.id} (${v.impact}): ${v.help}\n${v.nodes.map((n) => `    ${n.target.join(" ")} ${n.failureSummary ?? ""}`).join("\n")}`,
		);
		expect(found, `${where}, ${colorScheme} theme`).toEqual([]);
	}
}

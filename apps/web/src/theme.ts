export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

// Must match the pre-paint script in index.html.
const KEY = "idea-manager.theme";

export function getTheme(): Theme {
	const saved = localStorage.getItem(KEY);
	return THEMES.includes(saved as Theme) ? (saved as Theme) : "system";
}

export function setTheme(theme: Theme): void {
	if (theme === "system") {
		localStorage.removeItem(KEY);
		delete document.documentElement.dataset.theme;
	} else {
		localStorage.setItem(KEY, theme);
		document.documentElement.dataset.theme = theme;
	}
}

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const require = createRequire(import.meta.url);

/** The bundled fonts are OFL 1.1, which requires shipping the licence with them (ADR 0004). */
function fontLicenses(): Plugin {
	const fonts = {
		"atkinson-hyperlegible-next": "@fontsource-variable/atkinson-hyperlegible-next",
		literata: "@fontsource-variable/literata",
	};
	return {
		name: "font-licenses",
		apply: "build",
		generateBundle() {
			for (const [name, pkg] of Object.entries(fonts)) {
				this.emitFile({
					type: "asset",
					fileName: `licenses/${name}-OFL.txt`,
					source: readFileSync(require.resolve(`${pkg}/LICENSE`), "utf8"),
				});
			}
		},
	};
}

export default defineConfig({
	plugins: [react(), fontLicenses()],
	server: {
		port: 5173,
		proxy: { "/api": `http://127.0.0.1:${process.env.IDEA_MANAGER_PORT ?? 8080}` },
	},
});

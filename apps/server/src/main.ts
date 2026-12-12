import { fileURLToPath } from "node:url";
import { startServer } from "./server.ts";

const webDir = fileURLToPath(new URL("../../web/dist", import.meta.url));

try {
	const server = await startServer({ webDir });
	for (const signal of ["SIGINT", "SIGTERM"] as const) {
		process.once(signal, () => void server.close().then(() => process.exit(0)));
	}
} catch (err) {
	process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
	process.exit(1);
}

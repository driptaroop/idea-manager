import { Idea, ProblemDetails } from "@idea-manager/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startTestServer, type TestServer } from "./helpers.ts";

let server: TestServer;
beforeEach(async () => {
	server = await startTestServer();
});
afterEach(async () => {
	await server.stop();
});

const base = { title: "tuigrep", shortDescription: "A TUI for grep", kind: "tool" };

async function create(extra: Record<string, unknown> = {}) {
	const res = await server.post("/api/v1/ideas", { ...base, ...extra });
	expect(res.status).toBe(201);
	return Idea.parse(await res.json());
}

async function errorsOf(res: Response) {
	expect(res.status).toBe(422);
	return ProblemDetails.parse(await res.json()).errors;
}

const fzf = { name: "fzf", url: "https://github.com/junegunn/fzf", notes: "Fuzzy finder, **no** preview of matches" };
const ripgrep = { name: "ripgrep", url: "https://github.com/BurntSushi/ripgrep" };
const repo = { label: "Repo", url: "https://github.com/example/tuigrep" };

describe("Competitors and Links", () => {
	it("start empty", async () => {
		expect(await create()).toMatchObject({ competitors: [], links: [] });
	});

	it("are saved in the order given, with blank optional parts as null", async () => {
		const idea = await create({
			competitors: [ripgrep, fzf, { name: "  ag ", url: " ", notes: "" }],
			links: [repo, { label: "Notes", url: "http://localhost:3000/notes" }],
		});
		expect(idea.competitors).toEqual([{ ...ripgrep, notes: null }, fzf, { name: "ag", url: null, notes: null }]);
		expect(idea.links).toEqual([repo, { label: "Notes", url: "http://localhost:3000/notes" }]);

		const read = Idea.parse(await (await server.get(`/api/v1/ideas/${idea.id}`)).json());
		expect(read).toEqual(idea);
		const listed = (await (await server.get("/api/v1/ideas")).json()) as { items: Idea[] };
		expect(listed.items[0]).toEqual(idea);
	});

	it("are replaced whole by PATCH, which bumps the version", async () => {
		const idea = await create({ competitors: [fzf, ripgrep], links: [repo] });
		const res = await server.patch(`/api/v1/ideas/${idea.id}`, { version: 1, competitors: [ripgrep, fzf] });
		const updated = Idea.parse(await res.json());
		expect(updated.competitors.map((c) => c.name)).toEqual(["ripgrep", "fzf"]);
		expect(updated.links).toEqual([repo]);
		expect(updated.version).toBe(2);

		const cleared = Idea.parse(
			await (await server.patch(`/api/v1/ideas/${idea.id}`, { version: 2, links: [] })).json(),
		);
		expect(cleared).toMatchObject({ links: [], version: 3 });
		expect(cleared.competitors).toHaveLength(2);
	});

	it("aren't changed by a PATCH that loses the version check", async () => {
		const idea = await create({ links: [repo] });
		await server.patch(`/api/v1/ideas/${idea.id}`, { version: 1, title: "moved on" });
		const res = await server.patch(`/api/v1/ideas/${idea.id}`, { version: 1, links: [] });
		expect(res.status).toBe(409);
		expect(Idea.parse(await (await server.get(`/api/v1/ideas/${idea.id}`)).json()).links).toEqual([repo]);
	});

	it("keep each Idea's lists to itself", async () => {
		const a = await create({ links: [repo] });
		const b = await create({ links: [{ label: "Site", url: "https://b.example" }] });
		await server.patch(`/api/v1/ideas/${a.id}`, { version: 1, links: [] });
		expect(Idea.parse(await (await server.get(`/api/v1/ideas/${b.id}`)).json()).links).toHaveLength(1);
	});

	it("accept only http and https links", async () => {
		for (const url of [
			"javascript:alert(1)",
			"data:text/html,hi",
			"ftp://x.example",
			"mailto:a@b.example",
			"x.example",
		]) {
			const errors = await errorsOf(
				await server.post("/api/v1/ideas", {
					...base,
					competitors: [{ name: "c", url }],
					links: [{ label: "l", url }],
				}),
			);
			expect(errors).toEqual([
				{ field: "competitors.0.url", message: "Must be an http or https link" },
				{ field: "links.0.url", message: "Must be an http or https link" },
			]);
		}
	});

	it("enforce their limits", async () => {
		const errors = await errorsOf(
			await server.post("/api/v1/ideas", {
				...base,
				competitors: [{ name: "x".repeat(121) }, { name: "", notes: "n".repeat(2_001) }, { name: "ok", colour: "red" }],
				links: [{ label: "" }],
			}),
		);
		expect(errors).toEqual([
			{ field: "competitors.0.name", message: "Must be at most 120 characters" },
			{ field: "competitors.1.name", message: "Required" },
			{ field: "competitors.1.notes", message: "Must be at most 2000 characters" },
			{ field: "competitors.2.colour", message: "Unknown field" },
			{ field: "links.0.label", message: "Required" },
			{ field: "links.0.url", message: "Required" },
		]);

		const tooMany = await errorsOf(
			await server.post("/api/v1/ideas", {
				...base,
				competitors: Array.from({ length: 51 }, (_, i) => ({ name: `c${i}` })),
				links: Array.from({ length: 21 }, (_, i) => ({ label: `l${i}`, url: "https://x.example" })),
			}),
		);
		expect(tooMany).toEqual([
			{ field: "competitors", message: "Must have at most 50 entries" },
			{ field: "links", message: "Must have at most 20 entries" },
		]);

		const atLimit = await create({
			competitors: Array.from({ length: 50 }, (_, i) => ({ name: `c${i}`, notes: "n".repeat(2_000) })),
			links: Array.from({ length: 20 }, (_, i) => ({ label: `l${i}`, url: `https://x.example/${i}` })),
		});
		expect(atLimit.competitors.map((c) => c.name)).toEqual(Array.from({ length: 50 }, (_, i) => `c${i}`));
		expect(atLimit.links).toHaveLength(20);
	});

	it("must be lists", async () => {
		const errors = await errorsOf(await server.post("/api/v1/ideas", { ...base, competitors: "fzf", links: null }));
		expect(errors).toEqual([
			{ field: "competitors", message: "Must be a list" },
			{ field: "links", message: "Must be a list" },
		]);
	});

	it("are documented in the OpenAPI spec", async () => {
		const doc = (await (await server.get("/api/v1/openapi.json")).json()) as {
			components: { schemas: Record<string, { properties: Record<string, { items?: { properties?: object } }> }> };
		};
		for (const name of ["IdeaCreate", "IdeaUpdate", "Idea"]) {
			const props = doc.components.schemas[name]?.properties ?? {};
			expect(Object.keys(props.competitors?.items?.properties ?? {})).toEqual(["name", "url", "notes"]);
			expect(Object.keys(props.links?.items?.properties ?? {})).toEqual(["label", "url"]);
		}
	});
});

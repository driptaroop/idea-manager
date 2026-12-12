import { Idea, IdeaList, ProblemDetails, SourceList } from "@idea-manager/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestServer, type TestServer } from "./helpers.ts";

/*
 * One server and one fixed set of Ideas for all the read-only list tests below.
 * Each Idea gets a short code as its title prefix, so expectations read as lists of codes.
 */
let server: TestServer;
const byCode = new Map<string, Idea>();

type Seed = {
	code: string;
	title: string;
	kind: string;
	status?: string;
	tags?: string[];
	source?: string;
	description?: string;
	pitch?: string;
};

const SEEDS: Seed[] = [
	{ code: "A", title: "zebra CLI", kind: "tool", tags: ["rust", "cli"], pitch: "Grep for ÜBER-fast search" },
	{ code: "B", title: "Alpha app", kind: "product", status: "exploring", tags: ["web"], source: "agent" },
	{ code: "C", title: "beta TUI", kind: "tool", status: "shipped", tags: ["rust", "tui"], description: "A grep TUI" },
	{ code: "D", title: "Gamma", kind: "startup", status: "raw", tags: ["web", "rust"], source: "agent" },
	{ code: "E", title: "delta", kind: "other", status: "rejected", source: "research-bot" },
	{ code: "F", title: "Épée", kind: "tool", status: "building", tags: ["cli"] },
	{ code: "G", title: "alpha clone", kind: "product", status: "shelved", tags: ["web"] },
];

const codes = (list: IdeaList) => list.items.map((i) => [...byCode].find(([, v]) => v.id === i.id)?.[0]);

async function list(search = "") {
	const res = await server.get(`/api/v1/ideas${search ? `?${search}` : ""}`);
	expect(res.status).toBe(200);
	return IdeaList.parse(await res.json());
}

const tick = () => new Promise((r) => setTimeout(r, 3));

beforeAll(async () => {
	server = await startTestServer();
	for (const s of SEEDS) {
		const res = await server.post("/api/v1/ideas", {
			title: s.title,
			shortDescription: s.description ?? `Idea ${s.code}`,
			kind: s.kind,
			...(s.tags && { tags: s.tags }),
			...(s.source && { source: s.source }),
			...(s.pitch && { pitch: s.pitch }),
		});
		let idea = Idea.parse(await res.json());
		if (s.status) {
			idea = Idea.parse(
				await (await server.patch(`/api/v1/ideas/${idea.id}`, { version: 1, status: s.status })).json(),
			);
		}
		byCode.set(s.code, idea);
		await tick(); // distinct timestamps, so date sorts are deterministic
	}
	// Touch C last, so it's the most recently updated.
	const c = byCode.get("C") as Idea;
	byCode.set(
		"C",
		Idea.parse(await (await server.patch(`/api/v1/ideas/${c.id}`, { version: c.version, usp: "Fast" })).json()),
	);
});
afterAll(async () => {
	await server.stop();
});

describe("GET /api/v1/ideas: defaults", () => {
	it("returns every Idea in Priority order (creation order for now), with paging info", async () => {
		const page = await list();
		expect(codes(page)).toEqual(["A", "B", "C", "D", "E", "F", "G"]);
		expect(page).toMatchObject({ total: 7, limit: 50, offset: 0 });
	});
});

describe("filters", () => {
	it.each([
		["kind=tool", ["A", "C", "F"]],
		["kind=tool&kind=startup", ["A", "C", "D", "F"]],
		["status=raw", ["A", "D"]],
		["status=exploring&status=shipped", ["B", "C"]],
		["source=agent", ["B", "D"]],
		["source=agent&source=research-bot", ["B", "D", "E"]],
		["source=manual", ["A", "C", "F", "G"]],
		["tag=rust", ["A", "C", "D"]],
		["tag=rust&tag=cli", ["A"]],
		["tag=rust&tag=web", ["D"]],
		["tag=rust&tag=nope", []],
		["tag=RUST", ["A", "C", "D"]],
		["kind=tool&tag=rust", ["A", "C"]],
		["kind=tool&status=raw&tag=rust", ["A"]],
		["kind=product&source=agent", ["B"]],
		["status=shelved&status=rejected&kind=other", ["E"]],
	])("%s", async (search, expected) => {
		const page = await list(search);
		expect(codes(page)).toEqual(expected);
		expect(page.total).toBe(expected.length);
	});
});

describe("search", () => {
	it.each([
		["q=grep", ["A", "C"]], // A's Pitch, C's Short description
		["q=GREP", ["A", "C"]],
		["q=alpha", ["B", "G"]],
		["q=über", ["A"]], // case folding beyond ASCII
		["q=épée", ["F"]],
		["q=%25", []], // % is just a character, not a wildcard
		["q=_", []],
		["q=Idea%20B", ["B"]],
		["q=nothing-like-this", []],
		["q=alpha&kind=product&status=shelved", ["G"]],
		["q=grep&tag=tui", ["C"]],
	])("%s", async (search, expected) => {
		expect(codes(await list(search))).toEqual(expected);
	});
});

describe("sorting", () => {
	it.each([
		["sort=priority", ["A", "B", "C", "D", "E", "F", "G"]],
		["sort=priority&order=desc", ["G", "F", "E", "D", "C", "B", "A"]],
		["sort=created", ["G", "F", "E", "D", "C", "B", "A"]], // newest first by default
		["sort=created&order=asc", ["A", "B", "C", "D", "E", "F", "G"]],
		["sort=updated", ["C", "G", "F", "E", "D", "B", "A"]],
		// Case-insensitive, and é sorts after a-z (plain code point order after folding)
		["sort=title", ["B", "G", "C", "E", "D", "A", "F"]],
		["sort=title&order=desc", ["F", "A", "D", "E", "C", "G", "B"]],
		// Lifecycle order; Raw ties (A, D) break on Priority order
		["sort=status", ["A", "D", "B", "F", "C", "G", "E"]],
		// Reversed lifecycle; ties still break on Priority order, top first
		["sort=status&order=desc", ["E", "G", "C", "F", "B", "A", "D"]],
		["sort=status&kind=tool", ["A", "F", "C"]],
	])("%s", async (search, expected) => {
		expect(codes(await list(search))).toEqual(expected);
	});
});

describe("pagination", () => {
	it("pages through the sorted, filtered list with the total of all matches", async () => {
		const first = await list("sort=title&limit=3");
		expect(codes(first)).toEqual(["B", "G", "C"]);
		expect(first).toMatchObject({ total: 7, limit: 3, offset: 0 });
		expect(codes(await list("sort=title&limit=3&offset=3"))).toEqual(["E", "D", "A"]);
		const last = await list("sort=title&limit=3&offset=6");
		expect(codes(last)).toEqual(["F"]);
		expect(last.total).toBe(7);
		const past = await list("sort=title&limit=3&offset=30");
		expect(past).toMatchObject({ items: [], total: 7, offset: 30 });
		expect(codes(await list("tag=rust&limit=2&offset=1"))).toEqual(["C", "D"]);
	});

	it("returns each Idea's Tags, Competitors and Links on every page", async () => {
		const page = await list("kind=tool&limit=1&offset=1");
		expect(page.items[0]).toMatchObject({ tags: ["rust", "tui"], competitors: [], links: [] });
	});

	it("allows up to 200 per page", async () => {
		expect((await list("limit=200")).limit).toBe(200);
	});
});

describe("bad queries", () => {
	it.each([
		["kind=app", "kind", "Must be one of startup, product, tool, other"],
		["status=done", "status", "Must be one of raw, exploring, building, shipped, shelved, rejected"],
		["sort=random", "sort", "Must be one of priority, created, updated, title, status"],
		["order=up", "order", "Must be one of asc, desc"],
		["limit=0", "limit", "Must be a whole number from 1 to 200"],
		["limit=201", "limit", "Must be a whole number from 1 to 200"],
		["offset=-1", "offset", "Must be a whole number, 0 or more"],
		["tags=rust", "tags", "Unknown parameter"],
		["tag=", "tag", "Must not be blank"],
		["q=a&q=b", "q", "Give at most one value"],
	])("%s → 422", async (search, field, message) => {
		const res = await server.get(`/api/v1/ideas?${search}`);
		expect(res.status).toBe(422);
		expect(res.headers.get("content-type")).toContain("application/problem+json");
		expect(ProblemDetails.parse(await res.json()).errors).toEqual([{ field, message }]);
	});
});

describe("GET /api/v1/sources", () => {
	it("counts Ideas per Source, most used first", async () => {
		const res = await server.get("/api/v1/sources");
		expect(SourceList.parse(await res.json()).items).toEqual([
			{ name: "manual", count: 4 },
			{ name: "agent", count: 2 },
			{ name: "research-bot", count: 1 },
		]);
	});
});

describe("OpenAPI", () => {
	it("documents the list parameters and /sources", async () => {
		const doc = (await (await server.get("/api/v1/openapi.json")).json()) as {
			paths: Record<string, { get?: { parameters?: { name: string }[] } }>;
		};
		expect(doc.paths["/ideas"]?.get?.parameters?.map((p) => p.name)).toEqual([
			"kind",
			"status",
			"tag",
			"source",
			"q",
			"archived",
			"sort",
			"order",
			"limit",
			"offset",
		]);
		expect(doc.paths["/sources"]?.get).toBeDefined();
	});
});

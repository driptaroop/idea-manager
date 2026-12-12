import { describe, expect, it } from "vitest";
import { DEFAULT_QUERY, type IdeaQuery, isFiltered, readIdeaQuery, writeIdeaQuery } from "./query.ts";

const read = (search: string) => readIdeaQuery(new URLSearchParams(search));
const write = (q: Partial<IdeaQuery>) => writeIdeaQuery(q).toString();

describe("readIdeaQuery", () => {
	it("gives the default view for no parameters", () => {
		expect(read("")).toEqual({ query: DEFAULT_QUERY, errors: [] });
	});

	it("reads repeated filters, search, sort and paging", () => {
		const { query, errors } = read(
			"kind=tool&kind=product&status=raw&tag=rust&tag=cli&source=agent&q=grep&archived=all&sort=title&order=desc&limit=10&offset=20",
		);
		expect(errors).toEqual([]);
		expect(query).toEqual({
			kind: ["tool", "product"],
			status: ["raw"],
			tag: ["rust", "cli"],
			source: ["agent"],
			q: "grep",
			archived: "all",
			sort: "title",
			order: "desc",
			limit: 10,
			offset: 20,
		});
	});

	it("normalises Tags like stored Tags, and drops repeats", () => {
		expect(read("tag=Dev%20Tools&tag=dev-tools&tag=RUST&kind=tool&kind=tool").query).toMatchObject({
			tag: ["dev-tools", "rust"],
			kind: ["tool"],
		});
	});

	it("trims search and sources", () => {
		expect(read("q=%20%20grep%20&source=%20agent%20").query).toMatchObject({ q: "grep", source: ["agent"] });
		expect(read("q=%20%20").query.q).toBe("");
	});

	it("uses each sort's natural order unless one is given", () => {
		expect(read("sort=created").query.order).toBe("desc");
		expect(read("sort=updated").query.order).toBe("desc");
		expect(read("sort=title").query.order).toBe("asc");
		expect(read("sort=status").query.order).toBe("asc");
		expect(read("sort=created&order=asc").query.order).toBe("asc");
		expect(read("order=desc").query).toMatchObject({ sort: "priority", order: "desc" });
	});

	it("reports bad values and leaves them out of the query", () => {
		const { query, errors } = read("kind=app&kind=tool&status=done&sort=random&order=up&tag=%20&source=");
		expect(query).toMatchObject({ kind: ["tool"], status: [], tag: [], source: [], sort: "priority", order: "asc" });
		expect(errors).toEqual([
			{ field: "kind", message: "Must be one of startup, product, tool, other" },
			{ field: "status", message: "Must be one of raw, exploring, building, shipped, shelved, rejected" },
			{ field: "tag", message: "Must not be blank" },
			{ field: "source", message: "Must not be blank" },
			{ field: "sort", message: "Must be one of priority, created, updated, title, status" },
			{ field: "order", message: "Must be one of asc, desc" },
		]);
	});

	it.each([
		["limit=0", "limit"],
		["limit=201", "limit"],
		["limit=1.5", "limit"],
		["limit=", "limit"],
		["limit=ten", "limit"],
		["offset=-1", "offset"],
		["offset=1e3", null],
		["limit=200", null],
		["limit=1", null],
		["offset=0", null],
	])("checks paging: %s", (search, field) => {
		const { errors } = read(search);
		expect(errors.map((e) => e.field)).toEqual(field ? [field] : []);
	});

	it("falls back to the default page when paging is bad", () => {
		expect(read("limit=999&offset=-5").query).toMatchObject({ limit: 50, offset: 0 });
	});

	it("rejects unknown parameters once each, and repeats of single-value ones", () => {
		expect(read("tags=rust&tags=cli&archive=true&q=a&q=b&archived=all&archived=true").errors).toEqual([
			{ field: "tags", message: "Unknown parameter" },
			{ field: "archive", message: "Unknown parameter" },
			{ field: "q", message: "Give at most one value" },
			{ field: "archived", message: "Give at most one value" },
		]);
	});

	it("reads which Archived Ideas to show, hiding them by default", () => {
		expect(read("").query.archived).toBe("false");
		expect(read("archived=all").query.archived).toBe("all");
		expect(read("archived=true").query.archived).toBe("true");
		expect(read("archived=yes")).toMatchObject({
			query: { archived: "false" },
			errors: [{ field: "archived", message: "Must be one of false, true, all" }],
		});
	});
});

describe("writeIdeaQuery", () => {
	it("writes nothing for the default view", () => {
		expect(write({})).toBe("");
		expect(write(DEFAULT_QUERY)).toBe("");
		expect(write({ sort: "created", order: "desc" })).toBe("sort=created");
		expect(write({ archived: "false" })).toBe("");
		expect(write({ archived: "all" })).toBe("archived=all");
	});

	it("writes only what differs from the defaults", () => {
		expect(write({ status: ["raw", "exploring"], q: " grep ", sort: "title", order: "desc", offset: 50 })).toBe(
			"status=raw&status=exploring&q=grep&sort=title&order=desc&offset=50",
		);
		expect(write({ order: "desc" })).toBe("order=desc");
		expect(write({ q: "   " })).toBe("");
	});

	it("round-trips through readIdeaQuery", () => {
		const queries: Partial<IdeaQuery>[] = [
			{},
			{ kind: ["startup", "other"], tag: ["c++", "dev-tools", "🦀"] },
			{ source: ["research agent", "a&b=c"], q: "50% off & more?" },
			{ sort: "status", order: "desc", limit: 200, offset: 400 },
			{ sort: "updated", order: "asc" },
		];
		for (const q of queries) {
			const { query, errors } = readIdeaQuery(writeIdeaQuery(q));
			expect(errors).toEqual([]);
			expect(query).toEqual({ ...DEFAULT_QUERY, ...q, ...stableOrder(q), ...trimmed(q) });
		}
	});
});

describe("isFiltered", () => {
	it("is false for sort and paging alone", () => {
		expect(isFiltered({ ...DEFAULT_QUERY })).toBe(false);
		expect(isFiltered(read("sort=title&offset=50").query)).toBe(false);
	});

	it("is true for any filter or search", () => {
		for (const s of ["kind=tool", "status=raw", "tag=rust", "source=agent", "q=x"]) {
			expect(isFiltered(read(s).query)).toBe(true);
		}
	});
});

/** The order a written query reads back with: the sort's natural one unless given. */
function stableOrder(q: Partial<IdeaQuery>) {
	const sort = q.sort ?? "priority";
	const natural = { priority: "asc", created: "desc", updated: "desc", title: "asc", status: "asc" } as const;
	return { order: q.order ?? natural[sort] };
}
const trimmed = (q: Partial<IdeaQuery>) => (q.q === undefined ? {} : { q: q.q.trim() });

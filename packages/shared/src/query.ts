import { type FieldError, KINDS, type Kind, STATUSES, type Status } from "./idea.ts";
import { normalizeTag } from "./tags.ts";

/*
 * The list query, shared by GET /api/v1/ideas and the Dashboard's URL, so both read the same
 * parameters the same way: `?kind=tool&status=raw&status=exploring&tag=rust&q=grep&sort=title`.
 */

export const SORTS = ["priority", "created", "updated", "title", "status"] as const;
export type Sort = (typeof SORTS)[number];
export type Order = "asc" | "desc";

/** Each sort's natural direction: newest first for dates, A→Z and lifecycle order otherwise. */
export const DEFAULT_ORDER: Record<Sort, Order> = {
	priority: "asc",
	created: "desc",
	updated: "desc",
	title: "asc",
	status: "asc",
};

export const PAGE = { defaultLimit: 50, maxLimit: 200 } as const;

/** Which Ideas a list shows: not Archived (the default), only Archived, or both. */
export const ARCHIVED_VIEWS = ["false", "true", "all"] as const;
export type ArchivedView = (typeof ARCHIVED_VIEWS)[number];

export type IdeaFilters = {
	kind: Kind[];
	status: Status[];
	tag: string[];
	source: string[];
	q: string;
};

export type IdeaQuery = IdeaFilters & {
	archived: ArchivedView;
	sort: Sort;
	order: Order;
	limit: number;
	offset: number;
};

export const DEFAULT_QUERY: IdeaQuery = {
	kind: [],
	status: [],
	tag: [],
	source: [],
	q: "",
	archived: "false",
	sort: "priority",
	order: "asc",
	limit: PAGE.defaultLimit,
	offset: 0,
};

const PARAMS = ["kind", "status", "tag", "source", "q", "archived", "sort", "order", "limit", "offset"] as const;
const LIST_PARAMS = ["kind", "status", "tag", "source"] as const;

const unique = <T>(values: T[]) => [...new Set(values)];

/**
 * Reads a list query. Every problem is reported in `errors` (the API answers 422 with them), and the
 * query is still usable without the bad values (the Dashboard just drops a stale or mistyped filter).
 */
export function readIdeaQuery(params: URLSearchParams): { query: IdeaQuery; errors: FieldError[] } {
	const errors: FieldError[] = [];
	const query: IdeaQuery = { ...DEFAULT_QUERY, kind: [], status: [], tag: [], source: [] };

	for (const key of unique([...params.keys()])) {
		if (!(PARAMS as readonly string[]).includes(key)) errors.push({ field: key, message: "Unknown parameter" });
	}
	for (const key of ["q", "archived", "sort", "order", "limit", "offset"] as const) {
		if (params.getAll(key).length > 1) errors.push({ field: key, message: "Give at most one value" });
	}

	const oneOf = <T extends string>(field: string, allowed: readonly T[], value: string): value is T => {
		if ((allowed as readonly string[]).includes(value)) return true;
		errors.push({ field, message: `Must be one of ${allowed.join(", ")}` });
		return false;
	};

	for (const v of params.getAll("kind")) if (oneOf("kind", KINDS, v)) query.kind.push(v);
	for (const v of params.getAll("status")) if (oneOf("status", STATUSES, v)) query.status.push(v);
	for (const v of params.getAll("tag")) {
		const tag = normalizeTag(v);
		if (tag) query.tag.push(tag);
		else errors.push({ field: "tag", message: "Must not be blank" });
	}
	for (const v of params.getAll("source")) {
		const source = v.trim();
		if (source) query.source.push(source);
		else errors.push({ field: "source", message: "Must not be blank" });
	}
	for (const key of LIST_PARAMS) query[key] = unique(query[key] as string[]) as never;

	query.q = (params.get("q") ?? "").trim();

	const archived = params.get("archived");
	if (archived !== null && oneOf("archived", ARCHIVED_VIEWS, archived)) query.archived = archived;

	const sort = params.get("sort");
	if (sort !== null && oneOf("sort", SORTS, sort)) query.sort = sort;
	query.order = DEFAULT_ORDER[query.sort];
	const order = params.get("order");
	if (order !== null && oneOf("order", ["asc", "desc"] as const, order)) query.order = order;

	const int = (field: string, raw: string | null, min: number, max: number, fallback: number) => {
		if (raw === null) return fallback;
		const n = Number(raw);
		if (raw.trim() !== "" && Number.isInteger(n) && n >= min && n <= max) return n;
		errors.push({
			field,
			message: Number.isFinite(max)
				? `Must be a whole number from ${min} to ${max}`
				: `Must be a whole number, ${min} or more`,
		});
		return fallback;
	};
	query.limit = int("limit", params.get("limit"), 1, PAGE.maxLimit, PAGE.defaultLimit);
	query.offset = int("offset", params.get("offset"), 0, Number.POSITIVE_INFINITY, 0);

	return { query, errors };
}

/**
 * Writes a query back as URL parameters, leaving out anything at its default, so the Dashboard's URL
 * stays short (`/` for the default view) and equal views have equal URLs.
 */
export function writeIdeaQuery(query: Partial<IdeaQuery>): URLSearchParams {
	const q = { ...DEFAULT_QUERY, ...query };
	const params = new URLSearchParams();
	for (const key of LIST_PARAMS) for (const v of unique(q[key] as string[])) params.append(key, v);
	if (q.q.trim()) params.set("q", q.q.trim());
	if (q.archived !== DEFAULT_QUERY.archived) params.set("archived", q.archived);
	if (q.sort !== DEFAULT_QUERY.sort) params.set("sort", q.sort);
	if (q.order !== DEFAULT_ORDER[q.sort]) params.set("order", q.order);
	if (q.limit !== DEFAULT_QUERY.limit) params.set("limit", String(q.limit));
	if (q.offset !== DEFAULT_QUERY.offset) params.set("offset", String(q.offset));
	return params;
}

/** True when any filter or search narrows the list (sort, paging and which Archived Ideas show don't). */
export const isFiltered = (f: IdeaFilters) =>
	f.kind.length + f.status.length + f.tag.length + f.source.length > 0 || f.q !== "";

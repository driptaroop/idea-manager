import { z } from "zod";
import { Tags } from "./tags.ts";

export const KINDS = ["startup", "product", "tool", "other"] as const;
export const STATUSES = ["raw", "exploring", "building", "shipped", "shelved", "rejected"] as const;

const required = (expected: string) => (issue: { input?: unknown }) =>
	issue.input === undefined ? "Required" : `Must be ${expected}`;

export const Kind = z.enum(KINDS, { error: required(`one of ${KINDS.join(", ")}`) });
export const Status = z.enum(STATUSES, { error: required(`one of ${STATUSES.join(", ")}`) });

export const LIMITS = {
	title: 120,
	shortDescription: 280,
	source: 100,
	longField: 20_000,
	competitors: 50,
	competitorName: 120,
	competitorNotes: 2_000,
	links: 20,
	linkLabel: 120,
	url: 2_000,
} as const;

/** The optional markdown details, in the order the Idea page shows them. */
export const LONG_FIELDS = ["pitch", "targetAudience", "gap", "risks", "whyBuild", "whyNotBuild", "usp"] as const;
export type LongField = (typeof LONG_FIELDS)[number];

/** Fields only the server sets; an update that tries to change one is rejected by name. */
export const READ_ONLY_FIELDS = ["id", "source", "archived", "createdAt", "updatedAt"] as const;

const text = (max: number) =>
	z
		.string({ error: required("text") })
		.trim()
		.min(1, "Required")
		.max(max, `Must be at most ${max} characters`);

/** Optional markdown. Blank (or whitespace-only) is stored as null, meaning "not filled in yet". */
const longText = z
	.string({ error: required("text") })
	.trim()
	.max(LIMITS.longField, `Must be at most ${LIMITS.longField} characters`)
	.transform((v) => (v === "" ? null : v))
	.nullable()
	.optional();

const longFields = Object.fromEntries(LONG_FIELDS.map((f) => [f, longText])) as Record<LongField, typeof longText>;

/** A web address. Only http(s), so a stored link can never run script when clicked. */
const httpUrl = z
	.string({ error: required("a link") })
	.trim()
	.min(1, "Required")
	.max(LIMITS.url, `Must be at most ${LIMITS.url} characters`)
	.pipe(z.url({ protocol: /^https?$/i, error: "Must be an http or https link" }))
	.meta({ format: "uri", description: "An http or https link" });

const blankToNull = <T extends z.ZodType>(s: T) =>
	z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? null : v), s.nullable().optional());

export const CompetitorInput = z.strictObject({
	name: text(LIMITS.competitorName),
	url: blankToNull(httpUrl),
	notes: blankToNull(
		z
			.string({ error: required("text") })
			.trim()
			.max(LIMITS.competitorNotes, `Must be at most ${LIMITS.competitorNotes} characters`),
	),
});

export const LinkInput = z.strictObject({
	label: text(LIMITS.linkLabel),
	url: httpUrl,
});

/** Lists are sent whole: the order given is the order kept, and sending one replaces the old list. */
const lists = {
	competitors: z
		.array(CompetitorInput, { error: required("a list") })
		.max(LIMITS.competitors, `Must have at most ${LIMITS.competitors} entries`)
		.optional(),
	links: z
		.array(LinkInput, { error: required("a list") })
		.max(LIMITS.links, `Must have at most ${LIMITS.links} entries`)
		.optional(),
};

/** Body of POST /ideas. Strict, so a misspelt field is reported instead of silently dropped. */
export const IdeaCreate = z.strictObject({
	title: text(LIMITS.title),
	shortDescription: text(LIMITS.shortDescription),
	kind: Kind,
	source: text(LIMITS.source).optional(),
	tags: Tags.optional(),
	...longFields,
	...lists,
});

/** Body of PATCH /ideas/:id: any editable fields, plus the version the client last saw. */
export const IdeaUpdate = z.strictObject({
	version: z.int({ error: required("a whole number") }).min(1, "Must be at least 1"),
	title: text(LIMITS.title).optional(),
	shortDescription: text(LIMITS.shortDescription).optional(),
	kind: Kind.optional(),
	status: Status.optional(),
	tags: Tags.optional(),
	...longFields,
	...lists,
});

const IdeaId = z.uuid("Must be an Idea id");

/** Body of POST /ideas/:id/move: the Idea to place this one directly before or after. */
export const IdeaMove = z.union([z.strictObject({ before: IdeaId }), z.strictObject({ after: IdeaId })]);

export const Competitor = z.object({ name: z.string(), url: z.string().nullable(), notes: z.string().nullable() });
export const Link = z.object({ label: z.string(), url: z.string() });

export const Idea = z.object({
	id: z.uuid(),
	title: z.string(),
	shortDescription: z.string(),
	kind: Kind,
	status: Status,
	source: z.string(),
	tags: z.array(z.string()),
	...(Object.fromEntries(LONG_FIELDS.map((f) => [f, z.string().nullable()])) as Record<
		LongField,
		z.ZodNullable<z.ZodString>
	>),
	competitors: z.array(Competitor),
	links: z.array(Link),
	archived: z.boolean(),
	version: z.int().min(1),
	createdAt: z.iso.datetime(),
	updatedAt: z.iso.datetime(),
});

export const IdeaList = z.object({
	items: z.array(Idea),
	/** How many Ideas match, across all pages. */
	total: z.int().min(0),
	limit: z.int().min(1),
	offset: z.int().min(0),
});

export const ProblemDetails = z.object({
	type: z.string(),
	title: z.string(),
	status: z.int(),
	detail: z.string().optional(),
	errors: z.array(z.object({ field: z.string(), message: z.string() })).optional(),
	/** On 409 Conflict: the Idea's version now, so the client knows how far behind it is. */
	currentVersion: z.int().optional(),
});

export type Kind = z.infer<typeof Kind>;
export type Status = z.infer<typeof Status>;
export type IdeaCreate = z.infer<typeof IdeaCreate>;
export type IdeaCreateInput = z.input<typeof IdeaCreate>;
export type IdeaUpdate = z.infer<typeof IdeaUpdate>;
export type IdeaUpdateInput = z.input<typeof IdeaUpdate>;
export type Idea = z.infer<typeof Idea>;
export type Competitor = z.infer<typeof Competitor>;
export type Link = z.infer<typeof Link>;
export type IdeaList = z.infer<typeof IdeaList>;
export type IdeaMove = z.infer<typeof IdeaMove>;
export type ProblemDetails = z.infer<typeof ProblemDetails>;
export type FieldError = NonNullable<ProblemDetails["errors"]>[number];

/** Turns a Zod error into Problem Details field errors (dotted paths, e.g. `competitors.0.url`). */
export function toFieldErrors(error: z.ZodError): FieldError[] {
	return error.issues.flatMap((issue) => {
		const at = issue.path.join(".");
		if (issue.code === "unrecognized_keys") {
			return issue.keys.map((key) => ({ field: at ? `${at}.${key}` : key, message: "Unknown field" }));
		}
		return [{ field: at || "(body)", message: issue.message }];
	});
}

/** Validates a PATCH body; read-only fields get "Can't be changed" rather than "Unknown field". */
export function parseIdeaUpdate(
	body: unknown,
): { success: true; data: IdeaUpdate } | { success: false; errors: FieldError[] } {
	const readOnly: FieldError[] = [];
	let rest = body;
	if (body && typeof body === "object" && !Array.isArray(body)) {
		const copy: Record<string, unknown> = { ...body };
		for (const field of READ_ONLY_FIELDS) {
			if (field in copy) {
				readOnly.push({ field, message: "Can't be changed" });
				delete copy[field];
			}
		}
		rest = copy;
	}
	const parsed = IdeaUpdate.safeParse(rest);
	const errors = [...readOnly, ...(parsed.success ? [] : toFieldErrors(parsed.error))];
	return parsed.success && errors.length === 0 ? { success: true, data: parsed.data } : { success: false, errors };
}

/** Validates a move body, with one clear message per problem (a union's own errors don't say which field). */
export function parseIdeaMove(
	body: unknown,
): { success: true; data: IdeaMove } | { success: false; errors: FieldError[] } {
	if (!body || typeof body !== "object" || Array.isArray(body)) {
		return { success: false, errors: [{ field: "(body)", message: "Must be an object with `before` or `after`" }] };
	}
	const fields = Object.keys(body);
	const errors: FieldError[] = fields
		.filter((f) => f !== "before" && f !== "after")
		.map((field) => ({ field, message: "Unknown field" }));
	const given = fields.filter((f) => f === "before" || f === "after");
	if (given.length !== 1) {
		errors.push({ field: "(body)", message: "Give exactly one of `before` or `after`" });
	} else if (!IdeaId.safeParse((body as Record<string, unknown>)[given[0] as string]).success) {
		errors.push({ field: given[0] as string, message: "Must be an Idea id" });
	}
	if (errors.length > 0) return { success: false, errors };
	const parsed = IdeaMove.safeParse(body);
	return parsed.success
		? { success: true, data: parsed.data }
		: { success: false, errors: toFieldErrors(parsed.error) };
}

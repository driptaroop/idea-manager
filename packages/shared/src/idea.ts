import { z } from "zod";

export const KINDS = ["startup", "product", "tool", "other"] as const;
export const STATUSES = ["raw", "exploring", "building", "shipped", "shelved", "rejected"] as const;

const required = (expected: string) => (issue: { input?: unknown }) =>
	issue.input === undefined ? "Required" : `Must be ${expected}`;

export const Kind = z.enum(KINDS, { error: required(`one of ${KINDS.join(", ")}`) });
export const Status = z.enum(STATUSES);

export const LIMITS = {
	title: 120,
	shortDescription: 280,
	source: 100,
} as const;

const text = (max: number) =>
	z
		.string({ error: required("text") })
		.trim()
		.min(1, "Required")
		.max(max, `Must be at most ${max} characters`);

/** Body of POST /ideas. Strict, so a misspelt field is reported instead of silently dropped. */
export const IdeaCreate = z.strictObject({
	title: text(LIMITS.title),
	shortDescription: text(LIMITS.shortDescription),
	kind: Kind,
	source: text(LIMITS.source).optional(),
});

export const Idea = z.object({
	id: z.uuid(),
	title: z.string(),
	shortDescription: z.string(),
	kind: Kind,
	status: Status,
	source: z.string(),
	archived: z.boolean(),
	version: z.int().min(1),
	createdAt: z.iso.datetime(),
	updatedAt: z.iso.datetime(),
});

export const IdeaList = z.object({
	items: z.array(Idea),
	total: z.int().min(0),
});

export const ProblemDetails = z.object({
	type: z.string(),
	title: z.string(),
	status: z.int(),
	detail: z.string().optional(),
	errors: z.array(z.object({ field: z.string(), message: z.string() })).optional(),
});

export type Kind = z.infer<typeof Kind>;
export type Status = z.infer<typeof Status>;
export type IdeaCreate = z.infer<typeof IdeaCreate>;
export type IdeaCreateInput = z.input<typeof IdeaCreate>;
export type Idea = z.infer<typeof Idea>;
export type IdeaList = z.infer<typeof IdeaList>;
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

import type { Kind, LongField, Order, Sort, Status } from "@idea-manager/shared";

export const KIND_LABELS: Record<Kind, string> = {
	startup: "Startup",
	product: "Product",
	tool: "Tool",
	other: "Other",
};

export const STATUS_LABELS: Record<Status, string> = {
	raw: "Raw",
	exploring: "Exploring",
	building: "Building",
	shipped: "Shipped",
	shelved: "Shelved",
	rejected: "Rejected",
};

/** Each detail's label on the card, and the prompt shown while it's still blank. */
export const LONG_FIELD_TEXT: Record<LongField, { label: string; prompt: string }> = {
	pitch: { label: "Pitch", prompt: "What is it, and why is it compelling?" },
	targetAudience: { label: "Target audience", prompt: "Who is this for?" },
	gap: { label: "Gap", prompt: "What isn't being solved today?" },
	risks: { label: "Risks", prompt: "What could make this fail, or not worth building?" },
	whyBuild: { label: "Why build", prompt: "What's the case for building it?" },
	whyNotBuild: { label: "Why not build", prompt: "What's the case against?" },
	usp: { label: "USP", prompt: "What does it offer that competitors don't?" },
};

/** Competitors and Links: lists of small records rather than one block of text. */
export const LIST_TEXT = {
	competitors: {
		label: "Competitors",
		prompt: "Who else is doing this, and how is this different?",
		item: "Competitor",
		add: "Add competitor",
	},
	links: { label: "Links", prompt: "Repo, site or research notes", item: "Link", add: "Add link" },
} as const;
export type ListName = keyof typeof LIST_TEXT;

export type Detail = LongField | ListName;
/** Every detail, in the order the Idea page and the form show them. */
export const DETAILS: Detail[] = [
	"pitch",
	"targetAudience",
	"gap",
	"risks",
	"competitors",
	"whyBuild",
	"whyNotBuild",
	"usp",
	"links",
];
export const isList = (d: string): d is ListName => d === "competitors" || d === "links";

export const SORT_LABELS: Record<Sort, string> = {
	priority: "Priority",
	created: "Date added",
	updated: "Last updated",
	title: "Title",
	status: "Status",
};

/** Each sort's two directions, in words that say what comes first. */
export const ORDER_LABELS: Record<Sort, Record<Order, string>> = {
	priority: { asc: "Top first", desc: "Bottom first" },
	created: { desc: "Newest first", asc: "Oldest first" },
	updated: { desc: "Newest first", asc: "Oldest first" },
	title: { asc: "A to Z", desc: "Z to A" },
	status: { asc: "Raw first", desc: "Rejected first" },
};

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** e.g. "12 Dec 2026" */
export const formatDate = (iso: string) => dateFormat.format(new Date(iso));

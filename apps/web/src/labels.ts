import type { Kind, Status } from "@idea-manager/shared";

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

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** e.g. "12 Dec 2026" */
export const formatDate = (iso: string) => dateFormat.format(new Date(iso));

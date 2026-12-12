import type { Status } from "@idea-manager/shared";
import { STATUS_LABELS } from "./labels.ts";
import styles from "./StatusStamp.module.css";

/** The one memorable element (ADR 0004): Status colour, always with the word, never colour alone. */
export function StatusStamp({ status }: { status: Status }) {
	return (
		<span className={styles.stamp} data-status={status}>
			<span className="visually-hidden">Status: </span>
			{STATUS_LABELS[status]}
		</span>
	);
}

import type { Status } from "@idea-manager/shared";
import { STATUS_LABELS } from "./labels.ts";
import styles from "./StatusStamp.module.css";

/** The one memorable element (ADR 0004): Status colour, always with the word, never colour alone. */
export function StatusStamp({ status, land = false }: { status: Status; land?: boolean }) {
	// `land` plays the one-off press when the Status has just been changed; give the stamp a `key`
	// of the Status so each change mounts a fresh stamp and replays it.
	return (
		<span className={styles.stamp} data-status={status} data-land={land || undefined}>
			<span className="visually-hidden">Status: </span>
			{STATUS_LABELS[status]}
		</span>
	);
}

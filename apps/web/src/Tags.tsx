import styles from "./Tags.module.css";

/** An Idea's Tags as small ink-outlined labels. Never coloured: colour means Status (ADR 0004). */
export function Tags({ tags }: { tags: string[] }) {
	if (tags.length === 0) return null;
	return (
		<ul className={styles.tags} aria-label="Tags">
			{tags.map((t) => (
				<li key={t} className={styles.tag}>
					{t}
				</li>
			))}
		</ul>
	);
}

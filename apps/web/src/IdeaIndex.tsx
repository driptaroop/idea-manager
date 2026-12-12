import type { Idea } from "@idea-manager/shared";
import styles from "./IdeaIndex.module.css";
import { formatDate, KIND_LABELS } from "./labels.ts";
import { ideaPath, linkClick } from "./router.ts";
import { StatusStamp } from "./StatusStamp.tsx";
import { Tags } from "./Tags.tsx";

/** The Dashboard's ruled card index: one Idea per row, Kind in the margin column. */
export function IdeaIndex({ ideas }: { ideas: Idea[] }) {
	return (
		<ul className={styles.index} aria-label="Ideas">
			{ideas.map((idea) => (
				<li key={idea.id} className={styles.row}>
					<span className={styles.kind}>
						<span className="visually-hidden">Kind: </span>
						{KIND_LABELS[idea.kind]}
					</span>
					<div className={styles.body}>
						<h2 className={styles.title}>
							<a href={ideaPath(idea.id)} className={styles.link} onClick={linkClick(ideaPath(idea.id))}>
								{idea.title}
							</a>
						</h2>
						<p className={styles.description}>{idea.shortDescription}</p>
						<Tags tags={idea.tags} />
					</div>
					<div className={styles.meta}>
						<StatusStamp status={idea.status} />
						<time className={styles.updated} dateTime={idea.updatedAt}>
							<span className="visually-hidden">Updated </span>
							{formatDate(idea.updatedAt)}
						</time>
					</div>
				</li>
			))}
		</ul>
	);
}

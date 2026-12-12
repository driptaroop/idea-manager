import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import styles from "./Markdown.module.css";

// Agents write these fields through the API, so they are untrusted: raw HTML is dropped, only web and
// mail links survive, and images are not rendered (no requests to other sites from someone else's text).
const SAFE_URL = /^(https?:|mailto:)/i;

const components: Components = {
	a({ node: _node, href, children, ...props }) {
		// A link whose URL was dropped as unsafe shows as plain text.
		if (!href) return <span>{children}</span>;
		return (
			<a {...props} href={href} target="_blank" rel="noopener noreferrer">
				{children}
			</a>
		);
	},
};

export function Markdown({ children }: { children: string }) {
	return (
		<div className={styles.markdown}>
			<ReactMarkdown
				remarkPlugins={[remarkGfm]}
				skipHtml
				disallowedElements={["img"]}
				components={components}
				urlTransform={(url) => (SAFE_URL.test(url) ? url : "")}
			>
				{children}
			</ReactMarkdown>
		</div>
	);
}

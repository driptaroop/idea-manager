import { Dialog } from "radix-ui";
import dialog from "./Dialog.module.css";
import styles from "./ShortcutsHelp.module.css";
import { SHORTCUTS } from "./shortcuts.ts";

/** The `?` dialog: every keyboard shortcut, from the same list the code uses. */
export function ShortcutsHelp({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
	return (
		<Dialog.Root open={open} onOpenChange={onOpenChange}>
			<Dialog.Portal>
				<Dialog.Overlay className={dialog.overlay} />
				<Dialog.Content className={dialog.content}>
					<Dialog.Title className={dialog.title}>Keyboard shortcuts</Dialog.Title>
					<Dialog.Description className={dialog.text}>
						They work anywhere except while you're typing in a field.
					</Dialog.Description>
					<dl className={styles.list}>
						{SHORTCUTS.map((s) => (
							<div key={s.action} className={styles.row}>
								<dt className={styles.keys}>
									{s.keys.map((k, i) => (
										<span key={k}>
											{i > 0 && <span className={styles.joiner}>{"together" in s ? "+" : "or"}</span>}
											<kbd className={styles.key}>{k}</kbd>
										</span>
									))}
								</dt>
								<dd className={styles.action}>{s.action}</dd>
							</div>
						))}
					</dl>
					<div className={dialog.actions}>
						<Dialog.Close className="button">Close</Dialog.Close>
					</div>
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	);
}

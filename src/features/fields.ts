import type { SuburbContent } from "../core/contracts";
import { t } from "../i18n";

/** One content field: guide line or tile (SPEC content rules). */
export type ContentField = SuburbContent["guideLine"];

/** Text to show for a field; placeholders read "Coming later" and sit muted. */
export function fieldText(field: ContentField): { text: string; faint: boolean } {
	if (field.status === "placeholder") return { text: t("content.placeholder"), faint: true };
	return { text: field.value, faint: false };
}

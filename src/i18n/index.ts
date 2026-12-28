import { en, type StringKey } from "./en";

export type { StringKey };
export { tileLabels } from "./en";

/** Look up an English string and fill `{placeholder}` values. */
export function t(key: StringKey, vars?: Record<string, string | number>): string {
	let text: string = en[key];
	if (vars) {
		for (const [name, value] of Object.entries(vars)) {
			text = text.replaceAll(`{${name}}`, String(value));
		}
	}
	return text;
}

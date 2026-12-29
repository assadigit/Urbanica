import { registry, type IconName } from "./registry";
import "./icons.css";

export type { IconName };

export type IconSize = "xs" | "sm" | "md" | "lg" | "xl" | "2xl";
/** Colour tone. Every value aliases an existing Urbanica token (icons.css). */
export type IconTone = "inherit" | "muted" | "normal" | "accent";

type IconProps = {
	name: IconName;
	/** Size token; `md` (18 px) unless a layout rule says otherwise. */
	size?: IconSize;
	/** Inherits the parent's text colour unless a tone is given. */
	tone?: IconTone;
	/**
	 * Accessible name for a standalone, meaningful icon. Omit it beside visible
	 * text or inside a control that already has a name: the icon is then decorative.
	 */
	title?: string;
	className?: string;
};

const SIZE_CLASS = {
	xs: "u-icon-xs",
	sm: "u-icon-sm",
	md: "u-icon-md",
	lg: "u-icon-lg",
	xl: "u-icon-xl",
	"2xl": "u-icon-2xl",
} as const satisfies Record<IconSize, string>;

const TONE_CLASS = {
	inherit: "",
	muted: "u-icon-muted",
	normal: "u-icon-normal",
	accent: "u-icon-accent",
} as const satisfies Record<IconTone, string>;

/**
 * The one way to render an interface icon (docs/ICON-SYSTEM-SPEC.md §3).
 * Decorative by default: hidden from assistive technology, never a tab stop,
 * no tooltip. Size and stroke come from the tokens in icons.css and cannot be
 * overridden per instance, so every icon shares one scale and one weight.
 */
export function Icon({ name, size = "md", tone = "inherit", title, className = "" }: IconProps) {
	const Glyph = registry[name];
	const cls = ["u-icon", SIZE_CLASS[size], TONE_CLASS[tone], className].filter(Boolean).join(" ");
	return title === undefined ? (
		<Glyph className={cls} aria-hidden="true" focusable="false" />
	) : (
		<Glyph className={cls} role="img" aria-label={title} focusable="false" />
	);
}

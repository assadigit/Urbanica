import type { ReactNode } from "react";
import { Icon, type IconName } from "./icons/Icon";

/** One of the six content tiles (concept 05). Presentational only. */
export function Tile({
	label,
	value,
	faint,
	badge,
	meta,
	icon,
}: {
	/** Tile caption, e.g. "Transport". */
	label: string;
	/** Semantic icon shown before the caption (the tile id). */
	icon?: IconName;
	/** Value shown; faint styling marks placeholders ("Coming later"). */
	value: string;
	faint?: boolean;
	/** Small chip under the value, e.g. "Not yet checked" for draft content. */
	badge?: string;
	/** Extra small print under the value, e.g. source and date. */
	meta?: ReactNode;
}) {
	return (
		<div className="u-tile">
			<span className={icon !== undefined ? "u-tile-label u-tile-label-icon" : "u-tile-label"}>
				{icon !== undefined && <Icon name={icon} size="sm" />}
				{label}
			</span>
			<span className={faint ? "u-tile-value u-faint" : "u-tile-value"}>{value}</span>
			{(badge !== undefined || meta !== undefined) && (
				<span className="u-tile-meta">
					{badge !== undefined && <span className="u-chip">{badge}</span>}
					{meta}
				</span>
			)}
		</div>
	);
}

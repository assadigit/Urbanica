/**
 * A decorative skyline strip for the top of the scope card (visual-fidelity
 * round, Agent C §2): an abstract city in tints of the brand teal. It
 * carries no text, no data and no landmark — it is pure decoration
 * (aria-hidden), and the brief caps it at 72 px.
 *
 * Geometry lives in a 760×72 box that is bottom-anchored and cropped to
 * the band's width (preserveAspectRatio "xMidYMax slice"), so the strip
 * keeps one height at every container width — the 312 px desktop panel,
 * the 350 px phone sheet and a tablet's sheet alike — and simply shows more
 * or less of the same street. The spired tower and the domed hall sit
 * right of centre, clear of the pill that the card lays over the band's
 * lower-left (ui.css .u-skyband). Colours come from ui.css
 * (.u-skyline-*), so the whole strip follows --u-map-teal.
 */
export function Skyline() {
	return (
		<svg
			className="u-skyline"
			aria-hidden="true"
			focusable="false"
			viewBox="0 0 760 72"
			preserveAspectRatio="xMidYMax slice"
		>
			{/* far slabs: large and faint, behind everything */}
			<g className="u-skyline-far">
				<rect x="0" y="36" width="90" height="36" />
				<rect x="120" y="24" width="80" height="48" />
				<rect x="250" y="30" width="70" height="42" />
				<rect x="330" y="14" width="60" height="58" />
				<rect x="470" y="22" width="100" height="50" />
				<rect x="620" y="20" width="80" height="52" />
				<rect x="710" y="34" width="50" height="38" />
			</g>
			{/* mid blocks: the street wall */}
			<g className="u-skyline-mid">
				<rect x="30" y="48" width="28" height="24" />
				<rect x="70" y="40" width="24" height="32" />
				<rect x="140" y="52" width="30" height="20" />
				<rect x="180" y="44" width="24" height="28" />
				<rect x="240" y="50" width="30" height="22" />
				<rect x="290" y="42" width="22" height="30" />
				<rect x="330" y="46" width="24" height="26" />
				<rect x="392" y="44" width="22" height="28" />
				<rect x="440" y="50" width="24" height="22" />
				<rect x="500" y="44" width="26" height="28" />
				<rect x="560" y="50" width="30" height="22" />
				<rect x="610" y="40" width="26" height="32" />
				<rect x="660" y="48" width="30" height="24" />
				<rect x="716" y="44" width="24" height="28" />
			</g>
			{/* near blocks: the strongest tint, with a spired tower and a
			    domed hall at the centre of the usual crop */}
			<g className="u-skyline-near">
				<rect x="100" y="54" width="24" height="18" />
				<rect x="210" y="56" width="22" height="16" />
				<rect x="300" y="52" width="24" height="20" />
				{/* tower */}
				<path d="M352 72V16h6v-6h14v6h6v56z" />
				<rect x="364" y="3" width="2" height="8" />
				{/* domed hall */}
				<path d="M408 72V46h6a17 17 0 0 1 34 0h6v26z" />
				<rect x="430" y="23" width="2" height="7" />
				<rect x="470" y="48" width="30" height="24" />
				<rect x="520" y="54" width="26" height="18" />
				<rect x="572" y="46" width="30" height="26" />
				<rect x="630" y="52" width="24" height="20" />
				<rect x="690" y="54" width="22" height="18" />
				<rect x="740" y="50" width="20" height="22" />
			</g>
			{/* trees along the ground */}
			<g className="u-skyline-trees">
				<circle cx="136" cy="68" r="4" />
				<circle cx="196" cy="67.5" r="4.5" />
				<circle cx="270" cy="68" r="4" />
				<circle cx="326" cy="67" r="5" />
				<circle cx="466" cy="67.5" r="4.5" />
				<circle cx="548" cy="68" r="4" />
				<circle cx="604" cy="67.5" r="4.5" />
				<circle cx="676" cy="68" r="4" />
			</g>
			<rect className="u-skyline-ground" x="0" y="70.5" width="760" height="1.5" />
		</svg>
	);
}

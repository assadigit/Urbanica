/**
 * The Urbanica mark (visual-fidelity round, palette §2 `accentTeal`): two
 * peaks in the brand teal before the wordmark — a quiet nod to the
 * exploration atlas, drawn as a stroke so it stays crisp at 26 px. The far
 * peak is the same teal at lower opacity. Decorative: the mark is
 * aria-hidden, so the link's accessible name is the wordmark alone.
 */
export function LogoMark() {
	return (
		<svg className="u-logo-mark" aria-hidden="true" width="26" height="26" viewBox="0 0 32 32" focusable="false">
			{/* far peak first, so the near peak's valley join sits on top */}
			<path className="u-logo-peak u-logo-peak-far" d="M16 19 22 7l7 18" />
			<path className="u-logo-peak" d="M3 25 10 7l6 12" />
		</svg>
	);
}

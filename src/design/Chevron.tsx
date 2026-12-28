/** Disclosure chevron: points down while closed; the owning CSS rotates it when open. */
export function Chevron({ className = "" }: { className?: string }) {
	return (
		<svg className={className} aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" focusable="false">
			<path
				d="M3 6l5 5 5-5"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.8"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

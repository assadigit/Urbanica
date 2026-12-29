import { Icon } from "./icons/Icon";

/** Disclosure chevron: points down while closed; the owning CSS rotates it when open. */
export function Chevron({ className = "" }: { className?: string }) {
	return <Icon name="chevronDown" size="sm" className={className} />;
}

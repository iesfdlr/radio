// Lets a page put its own items (such as the player's listener count) in the shared header,
// next to the profile button.
import { getContext, setContext, type Snippet } from 'svelte';

const KEY = Symbol('header');
type HeaderSlot = { items: Snippet | null };

/** Called once by the layout that renders the header. */
export function createHeaderSlot() {
	const slot = $state<HeaderSlot>({ items: null });
	setContext(KEY, slot);
	return slot;
}

/** Shows these items in the header while the calling page is mounted. */
export function headerItems(items: Snippet) {
	const slot = getContext<HeaderSlot>(KEY);
	$effect(() => {
		slot.items = items;
		return () => {
			if (slot.items === items) slot.items = null;
		};
	});
}

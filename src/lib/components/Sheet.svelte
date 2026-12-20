<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		title: string;
		onclose: () => void;
		class?: string;
		children: Snippet;
		foot?: Snippet;
	};
	let { title, onclose, class: cls = '', children, foot }: Props = $props();
</script>

<svelte:window onkeydown={(e: KeyboardEvent) => e.key === 'Escape' && onclose()} />

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="scrim open" onclick={(e) => e.target === e.currentTarget && onclose()}>
	<div class="modal {cls}" role="dialog" aria-modal="true" aria-label={title}>
		<header>
			<h2>{title}</h2>
			<div class="spacer"></div>
			<button class="x" type="button" aria-label="Close" onclick={onclose}>×</button>
		</header>
		<div class="body">{@render children()}</div>
		{#if foot}<div class="foot">{@render foot()}</div>{/if}
	</div>
</div>

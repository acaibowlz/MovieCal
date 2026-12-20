<script lang="ts">
	import { posterUrl } from '#lib/people.ts';

	type Props = {
		title: string;
		year?: string;
		path: string | null;
		size?: 'w154' | 'w342' | 'w500';
		/** CSS color for the who-dot; omit for no dot */
		dot?: string;
		class?: string;
		onclick?: (e: MouseEvent) => void;
		children?: import('svelte').Snippet;
	};
	let {
		title,
		year = '',
		path,
		size = 'w342',
		dot,
		class: cls = '',
		onclick,
		children
	}: Props = $props();

	// Placeholder when TMDB has no poster: a neutral gradient varied per title.
	const h = $derived([...title].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 360);
	const placeholder = $derived(
		`linear-gradient(${150 + (h % 4) * 15}deg,color-mix(in srgb,var(--accent) ${3 + (h % 4) * 2}%,color-mix(in srgb,var(--strong) ${(h % 3) * 4}%,var(--panel2))),var(--panel))`
	);
	const url = $derived(posterUrl(path, size));
	// a pasted link can be broken or refuse hotlinking: fall back to the placeholder
	let failed = $derived.by(() => {
		void url; // reset when the link changes
		return false;
	});
	const src = $derived(failed ? null : url);
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div
	class={[`poster ${cls}`, { img: !!src }]}
	style:background={src ? undefined : placeholder}
	title="{title}{year ? ` (${year})` : ''}"
	{onclick}
>
	{#if src}<img
			{src}
			alt=""
			loading="lazy"
			referrerpolicy="no-referrer"
			onerror={() => (failed = true)}
		/>{/if}
	{#if dot}<div class="who"><i style:background={dot}></i></div>{/if}
	{#if !src}<div class="pt">{title}</div>
		<div class="py">{year}</div>{/if}
	{@render children?.()}
</div>

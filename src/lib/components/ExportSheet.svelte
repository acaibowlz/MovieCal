<script lang="ts">
	import { onDestroy } from 'svelte';
	import Sheet from './Sheet.svelte';
	import { download } from '#lib/exportImage.ts';

	/** Phone: preview of the exported image. Sharing needs a fresh tap, so it can't start by itself. */
	type Props = { file: File; onclose: () => void };
	let { file, onclose }: Props = $props();
	const url = $derived(URL.createObjectURL(file));
	onDestroy(() => URL.revokeObjectURL(url));

	async function share() {
		try {
			await navigator.share({ files: [file] });
			onclose();
		} catch {
			/* cancelled: keep the preview open */
		}
	}
</script>

<Sheet title="Export" class="export-sheet" {onclose}>
	<img src={url} alt="Exported calendar" />
	{#snippet foot()}
		<div class="spacer"></div>
		<button class="btn" type="button" onclick={() => download(file)}>Download</button>
		<button class="btn primary" type="button" onclick={share}>Share</button>
	{/snippet}
</Sheet>

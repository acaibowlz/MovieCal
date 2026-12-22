<script lang="ts">
	import { onDestroy } from 'svelte';
	import Sheet from './Sheet.svelte';

	/** Phone: preview of the exported image. Sharing needs a fresh tap, so it can't start by itself. */
	type Props = {
		file: File;
		onclose: () => void;
		/** shared or saved; not when cancelled */
		onshared: () => void;
	};
	let { file, onclose, onshared }: Props = $props();
	const url = $derived(URL.createObjectURL(file));
	onDestroy(() => URL.revokeObjectURL(url));

	async function share() {
		try {
			await navigator.share({ files: [file] });
			onshared();
		} catch {
			/* cancelled: keep the preview open */
		}
	}
</script>

<Sheet title="Export" class="export-sheet" {onclose}>
	<img src={url} alt="Exported calendar" />
	{#snippet foot()}
		<div class="spacer"></div>
		<button class="btn primary" type="button" onclick={share}>Share</button>
	{/snippet}
</Sheet>

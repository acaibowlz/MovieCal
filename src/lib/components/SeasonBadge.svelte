<script lang="ts">
	import type { CalEntry } from '#lib/calendar.ts';

	/** "S2 ✓" / "S2 ✕" on the poster of a season that was finished / dropped. */
	let { entry }: { entry: CalEntry } = $props();
</script>

<span class={['sbadge', { dropped: entry.status === 'dropped' }]}>
	S{entry.season}
	{entry.status === 'dropped' ? '✕' : '✓'}
</span>

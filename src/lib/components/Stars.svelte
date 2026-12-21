<script lang="ts">
	import { stars, type CalEntry } from '#lib/calendar.ts';
	import { viewersOf, whoColor, type Person } from '#lib/people.ts';

	let { entry, people }: { entry: Pick<CalEntry, 'who' | 'ratings'>; people: Person[] } = $props();
	const keys = $derived(viewersOf(entry, people));
	const dash = '—';
</script>

{#if keys.length === 1}
	<div class="stars">{stars(entry.ratings[keys[0]]) || dash}</div>
{:else}
	<div class="prs">
		{#each keys as k (k)}
			<span>
				<b style:color={whoColor(k, people)}>{people.find((p) => p.key === k)?.name[0]}</b><span
					class="stars"
				>
					{stars(entry.ratings[k]) || dash}
				</span>
			</span>
		{/each}
	</div>
{/if}

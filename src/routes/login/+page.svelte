<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';

	const messages: Record<string, string> = {
		'not-allowed': "That Google account isn't on the list for this app.",
		expired: 'The sign-in took too long. Please try again.',
		google: "Google sign-in didn't work. Please try again."
	};
	const error = $derived(messages[page.url.searchParams.get('error') ?? ''] ?? '');
</script>

<svelte:head><title>Sign in · MovieCal</title></svelte:head>

<div class="login">
	<div class="login-card">
		<div class="logo">
			<span class="dots">
				<i style="background:var(--dot1)"></i><i style="background:var(--dot2)"></i><i
					style="background:var(--dot3)"
				></i>
			</span>MovieCal
		</div>
		<p>Your shared film &amp; series diary.</p>
		<a class="btn primary login-btn" href={resolve('/login/google')} data-sveltekit-reload>
			Sign in with Google
		</a>
		{#if error}<div class="form-error">{error}</div>{/if}
	</div>
</div>

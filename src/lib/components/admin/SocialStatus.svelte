<script lang="ts">
	let {
		social
	}: {
		social: { mode: string; site: string; delayMinutes: number; enabled: string[] };
	} = $props();

	const modeLabels: Record<string, string> = {
		off: 'aus – es wird nichts gepostet',
		dry: 'Testmodus – es wird nichts gepostet',
		live: 'live'
	};
</script>

<p class="nk-inset text-sm text-foreground-alt">
	Social Posting auf <strong>{social.site}</strong>: {modeLabels[social.mode] ?? social.mode}.
	{#if social.enabled.length}
		Plattformen: {social.enabled.join(', ')}. Freigegebene Geschichten gehen frühestens
		{social.delayMinutes} Minuten nach dem ersten Lauf raus, der sie sieht.
	{:else}
		Keine Plattform aktiv.
	{/if}
</p>

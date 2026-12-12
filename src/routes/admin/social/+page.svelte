<script lang="ts">
	import Meta from '#lib/components/Meta.svelte';
	import DeliveryTable from '#lib/components/admin/DeliveryTable.svelte';
	import SocialStatus from '#lib/components/admin/SocialStatus.svelte';

	let { data, form } = $props();
</script>

<Meta title="Admin: Social" noindex />

<section class="nk-section">
	<div class="nk-container max-w-prose flex flex-col gap-lg">
		<header class="flex flex-col gap-2xs">
			<h1>Social Posting</h1>
			<p class="text-foreground-alt">Geplante, laufende und fehlgeschlagene Posts.</p>
		</header>

		<SocialStatus social={data.social} />

		{#if form?.message}
			<p class="nk-card bg-destructive/10 text-destructive" role="alert">{form.message}</p>
		{/if}

		{#if data.deliveries.length}
			<DeliveryTable deliveries={data.deliveries} showStory />
		{:else}
			<p class="nk-card text-center text-foreground-alt">Nichts offen – alles erledigt.</p>
		{/if}
	</div>
</section>

<script lang="ts">
	import { resolve } from '$app/paths';
	import Meta from '#lib/components/Meta.svelte';
	import DeliveryTable from '#lib/components/admin/DeliveryTable.svelte';
	import SocialStatus from '#lib/components/admin/SocialStatus.svelte';

	let { data, form } = $props();

	const views = [
		{ history: false, label: 'Offen', query: '' },
		{ history: true, label: 'Verlauf', query: '?ansicht=verlauf' }
	];
</script>

<Meta title="Admin: Social" noindex />

<section class="nk-section">
	<div class="nk-container max-w-prose flex flex-col gap-lg">
		<header class="flex flex-col gap-2xs">
			<h1>Social Posting</h1>
			<p class="text-foreground-alt">
				{data.history
					? 'Die letzten 100 gesendeten und übersprungenen Posts.'
					: 'Geplante, laufende und fehlgeschlagene Posts.'}
			</p>
		</header>

		<nav class="flex flex-wrap gap-xs" aria-label="Ansicht">
			{#each views as view (view.label)}
				<a
					href="{resolve('/admin/social')}{view.query}"
					class="nk-button nk-button-sm {view.history === data.history
						? 'nk-button-primary'
						: 'nk-button-secondary'}"
					aria-current={view.history === data.history ? 'page' : undefined}
				>
					{view.label}
				</a>
			{/each}
		</nav>

		<SocialStatus social={data.social} />

		{#if form?.message}
			<p class="nk-card bg-destructive/10 text-destructive" role="alert">{form.message}</p>
		{/if}

		{#if data.deliveries.length}
			<DeliveryTable deliveries={data.deliveries} showStory />
		{:else}
			<p class="nk-card text-center text-foreground-alt">
				{data.history ? 'Noch nichts gesendet.' : 'Nichts offen – alles erledigt.'}
			</p>
		{/if}
	</div>
</section>

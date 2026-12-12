<script lang="ts">
	import { resolve } from '$app/paths';
	import Meta from '#lib/components/Meta.svelte';
	import DeliveryTable from '#lib/components/admin/DeliveryTable.svelte';
	import SocialStatus from '#lib/components/admin/SocialStatus.svelte';

	let { data, form } = $props();

	const platformLabels = { mastodon: 'Mastodon', bluesky: 'Bluesky', instagram: 'Instagram' };
	const statusLabels = { pending: 'Offen', approved: 'Freigegeben', rejected: 'Abgelehnt' };
</script>

<Meta title="Admin: {data.post.title}" noindex />

<section class="nk-section">
	<div class="nk-container max-w-prose flex flex-col gap-lg">
		<a href={resolve('/admin/geschichten')} class="text-taxi-blue hover:underline text-sm">
			← Alle Geschichten
		</a>

		<header class="flex flex-col gap-2xs">
			<h1>{data.post.title}</h1>
			<p class="text-foreground-alt">
				Status: {statusLabels[data.post.status]} · von {data.post.authorName || 'Anonym'}
			</p>
		</header>

		<SocialStatus social={data.social} />

		{#if form?.message}
			<p class="nk-card bg-destructive/10 text-destructive" role="alert">{form.message}</p>
		{/if}

		<div class="flex flex-col gap-sm">
			<h2>Posts</h2>
			{#if data.deliveries.length}
				<DeliveryTable deliveries={data.deliveries} />
			{:else}
				<p class="text-foreground-alt">
					{#if data.post.status !== 'approved'}
						Wird erst nach der Freigabe eingeplant.
					{:else if data.social.mode === 'live'}
						Noch nicht eingeplant – der nächste Lauf übernimmt die Geschichte.
					{:else}
						Nicht eingeplant: Social Posting ist auf dieser Seite nicht live.
					{/if}
				</p>
			{/if}
		</div>

		<div class="flex flex-col gap-sm">
			<h2>Texte</h2>
			{#each data.previews as preview (preview.platform)}
				<div class="nk-card flex flex-col gap-xs">
					<div class="flex justify-between gap-sm text-sm">
						<span class="font-bold">{platformLabels[preview.platform]}</span>
						<span class={preview.length > preview.limit ? 'text-destructive font-bold' : ''}>
							{preview.length} / {preview.limit}
						</span>
					</div>
					<pre class="whitespace-pre-wrap break-words font-sans text-sm">{preview.text}</pre>
				</div>
			{/each}
		</div>

		<div class="flex flex-col gap-sm">
			<h2>Bilder</h2>
			<p class="text-sm text-foreground-alt">
				Link-Vorschau (Bluesky, Mastodon) und Instagram-Bild (4:5)
			</p>
			<img
				src="/admin/bild/{data.post.id}.png"
				alt="Link-Vorschau"
				width="1200"
				height="630"
				class="w-full h-auto rounded-card border border-border-card"
			/>
			<img
				src="/admin/bild/{data.post.id}.jpg"
				alt="Instagram-Bild"
				width="1080"
				height="1350"
				class="w-full max-w-[24rem] h-auto rounded-card border border-border-card"
			/>
		</div>
	</div>
</section>

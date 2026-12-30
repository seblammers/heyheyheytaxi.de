<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Meta from '#lib/components/Meta.svelte';
	import SimpleEditor from '#lib/components/SimpleEditor.svelte';
	import DeliveryTable from '#lib/components/admin/DeliveryTable.svelte';
	import SocialStatus from '#lib/components/admin/SocialStatus.svelte';

	let { data, form } = $props();

	const platformLabels = { mastodon: 'Mastodon', bluesky: 'Bluesky', instagram: 'Instagram' };
	const statusLabels = { pending: 'Offen', approved: 'Freigegeben', rejected: 'Abgelehnt' };

	// Editor output for the hidden field; follows the saved text after each reload
	let content = $derived(data.post.content);

	const sentPosts = $derived(
		data.deliveries.filter((delivery) => delivery.status === 'sent' && delivery.externalUrl)
	);

	/** Native confirm before irreversible steps; cancels the submit otherwise */
	function confirmSubmit(question: string) {
		return (event: MouseEvent) => {
			if (!confirm(question)) event.preventDefault();
		};
	}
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

		{#if form?.message}
			<p class="nk-card bg-destructive/10 text-destructive" role="alert">{form.message}</p>
		{:else if form && 'saved' in form}
			<p class="nk-card bg-accent text-accent-foreground" role="status">Gespeichert.</p>
		{:else if form && 'emailRemoved' in form}
			<p class="nk-card bg-accent text-accent-foreground" role="status">E-Mail entfernt.</p>
		{/if}

		<div class="nk-card flex flex-wrap items-center gap-sm text-sm">
			{#if data.post.authorEmail}
				<span>E-Mail: {data.post.authorEmail}</span>
				<form method="POST" action="?/removeEmail" use:enhance>
					<button
						type="submit"
						class="nk-button nk-button-sm nk-button-secondary"
						onclick={confirmSubmit('E-Mail-Adresse endgültig entfernen?')}
					>
						E-Mail entfernen
					</button>
				</form>
			{:else}
				<span class="text-foreground-alt">Keine E-Mail gespeichert.</span>
			{/if}
		</div>

		<SocialStatus social={data.social} />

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
				src="/admin/bild/{data.post.id}.png?v={data.imageVersion}"
				alt="Link-Vorschau"
				width="1200"
				height="630"
				class="w-full h-auto rounded-card border border-border-card"
			/>
			<img
				src="/admin/bild/{data.post.id}.jpg?v={data.imageVersion}"
				alt="Instagram-Bild"
				width="1080"
				height="1350"
				class="w-full max-w-[24rem] h-auto rounded-card border border-border-card"
			/>
		</div>

		<div class="flex flex-col gap-sm">
			<h2>Bearbeiten</h2>
			<p class="text-sm text-foreground-alt">
				Für Korrekturen. Der Status bleibt. Schon gesendete Social-Posts behalten den alten Text.
			</p>
			<!-- reset: false keeps the editor and fields as they are after saving -->
			<form
				method="POST"
				action="?/edit"
				use:enhance={() =>
					({ update }) =>
						update({ reset: false })}
				class="flex flex-col gap-md"
			>
				<div class="flex flex-col gap-2xs">
					<label for="title" class="font-bold">Titel</label>
					<input
						id="title"
						name="title"
						value={data.post.title}
						required
						maxlength="200"
						class="w-full px-sm py-xs bg-background border border-border-input rounded-input"
					/>
				</div>
				<div class="flex flex-col gap-2xs">
					<span class="font-bold">Geschichte</span>
					<SimpleEditor
						content={data.post.content}
						onUpdate={(html) => (content = html)}
						class="rounded-input overflow-hidden"
					/>
					<input type="hidden" name="content" value={content} />
				</div>
				<div class="flex flex-col gap-2xs">
					<label for="authorName" class="font-bold">Name</label>
					<input
						id="authorName"
						name="authorName"
						value={data.post.authorName ?? ''}
						required
						maxlength="100"
						class="w-full px-sm py-xs bg-background border border-border-input rounded-input"
					/>
				</div>
				<button type="submit" class="nk-button nk-button-primary self-start">Speichern</button>
			</form>
		</div>

		<div class="flex flex-col gap-sm">
			<h2>Löschen</h2>
			{#if sentPosts.length}
				<p class="text-sm">
					Diese Posts bleiben online und müssen auf den Plattformen gelöscht werden:
				</p>
				<ul class="text-sm list-disc pl-md">
					{#each sentPosts as delivery (delivery.platform)}
						<li>
							<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external post URL -->
							<a href={delivery.externalUrl} target="_blank" class="text-taxi-blue hover:underline">
								{platformLabels[delivery.platform]}
							</a>
						</li>
					{/each}
				</ul>
			{/if}
			<form method="POST" action="?/delete" use:enhance>
				<button
					type="submit"
					class="nk-button nk-button-destructive"
					onclick={confirmSubmit('Geschichte endgültig löschen?')}
				>
					Geschichte löschen
				</button>
			</form>
		</div>
	</div>
</section>

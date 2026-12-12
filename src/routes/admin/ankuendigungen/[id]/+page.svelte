<script lang="ts">
	import { resolve } from '$app/paths';
	import Meta from '#lib/components/Meta.svelte';
	import AnnouncementForm from '#lib/components/admin/AnnouncementForm.svelte';
	import DeliveryTable from '#lib/components/admin/DeliveryTable.svelte';
	import SocialStatus from '#lib/components/admin/SocialStatus.svelte';

	let { data, form } = $props();

	const announcement = $derived(data.announcement);
	const isDraft = $derived(announcement.status === 'draft');
	const alreadyPosted = $derived(
		data.deliveries.some((delivery) => delivery.status === 'sent' || delivery.status === 'sending')
	);

	// Images are rendered from the saved text; the version busts the browser cache after saving
	const imageVersion = $derived(
		(announcement.updatedAt ?? announcement.createdAt).getTime().toString(36)
	);

	function formatDate(date: Date) {
		return new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' }).format(
			date
		);
	}

	/** Native confirm before irreversible steps; cancels the submit otherwise */
	function confirmSubmit(question: string) {
		return (event: MouseEvent) => {
			if (!confirm(question)) event.preventDefault();
		};
	}
</script>

<Meta title="Admin: {announcement.title}" noindex />

<section class="nk-section">
	<div class="nk-container max-w-prose flex flex-col gap-lg">
		<a href={resolve('/admin/ankuendigungen')} class="text-taxi-blue hover:underline text-sm">
			← Alle Ankündigungen
		</a>

		<header class="flex flex-col gap-2xs">
			<h1>{isDraft ? 'Entwurf' : 'Freigegeben'}</h1>
			<p class="text-foreground-alt">
				{#if announcement.readyAt}
					Freigegeben {formatDate(announcement.readyAt)}. Geht frühestens
					{data.social.delayMinutes} Minuten nach dem ersten Lauf raus, der sie sieht.
				{:else}
					Erstellt {formatDate(announcement.createdAt)}. Wird erst nach der Freigabe gepostet.
				{/if}
			</p>
		</header>

		<SocialStatus social={data.social} />

		{#if !isDraft}
			<div class="flex flex-col gap-sm">
				<h2>Posts</h2>
				{#if data.deliveries.length}
					<DeliveryTable deliveries={data.deliveries} />
				{:else}
					<p class="text-foreground-alt">Noch nicht eingeplant.</p>
				{/if}
			</div>
		{/if}

		<AnnouncementForm
			values={form?.values ?? {
				title: announcement.title,
				body: announcement.body,
				linkUrl: announcement.linkUrl ?? ''
			}}
			message={form?.message}
			readonly={!isDraft}
			action="?/save"
		>
			{#snippet buttons()}
				{#if isDraft}
					<button type="submit" class="nk-button nk-button-secondary">Speichern</button>
					<button
						type="submit"
						formaction="?/release"
						class="nk-button nk-button-primary"
						onclick={confirmSubmit(
							'Speichern und freigeben? Die Ankündigung wird dann auf allen aktiven Plattformen gepostet.'
						)}
					>
						Speichern & freigeben
					</button>
					<button
						type="submit"
						formaction="?/delete"
						formnovalidate
						class="nk-button nk-button-destructive"
						onclick={confirmSubmit('Entwurf löschen?')}
					>
						Löschen
					</button>
				{:else if !alreadyPosted}
					<button
						type="submit"
						formaction="?/withdraw"
						formnovalidate
						class="nk-button nk-button-secondary"
					>
						Zurückziehen
					</button>
				{/if}
			{/snippet}
		</AnnouncementForm>

		<div class="flex flex-col gap-sm">
			<h2>Bilder</h2>
			<p class="text-sm text-foreground-alt">
				Aus dem gespeicherten Text: Link-Vorschau (Bluesky) und Instagram-Bild (4:5)
			</p>
			<img
				src="/admin/bild/ankuendigung/{announcement.id}.png?v={imageVersion}"
				alt="Link-Vorschau"
				width="1200"
				height="630"
				class="w-full h-auto rounded-card border border-border-card"
			/>
			<img
				src="/admin/bild/ankuendigung/{announcement.id}.jpg?v={imageVersion}"
				alt="Instagram-Bild"
				width="1080"
				height="1350"
				class="w-full max-w-[24rem] h-auto rounded-card border border-border-card"
			/>
		</div>
	</div>
</section>

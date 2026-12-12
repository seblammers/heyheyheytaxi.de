<script lang="ts">
	import { resolve } from '$app/paths';
	import Meta from '#lib/components/Meta.svelte';

	let { data } = $props();

	const statusLabels = {
		pending: 'geplant',
		sending: 'wird gesendet',
		sent: 'gesendet',
		failed: 'fehlgeschlagen',
		skipped: 'übersprungen'
	};

	function formatDate(date: Date) {
		return new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' }).format(
			date
		);
	}
</script>

<Meta title="Admin: Ankündigungen" noindex />

<section class="nk-section">
	<div class="nk-container max-w-prose flex flex-col gap-lg">
		<header class="flex flex-wrap items-center justify-between gap-sm">
			<h1>Ankündigungen</h1>
			<a href={resolve('/admin/ankuendigungen/neu')} class="nk-button nk-button-primary">
				Neue Ankündigung
			</a>
		</header>

		{#if data.announcements.length === 0}
			<p class="nk-card text-center text-foreground-alt">Noch keine Ankündigungen.</p>
		{/if}

		{#each data.announcements as announcement (announcement.id)}
			<a
				href={resolve('/admin/ankuendigungen/[id]', { id: announcement.id })}
				class="nk-card flex flex-col gap-2xs hover:opacity-90"
			>
				<span class="text-xl font-bold">{announcement.title}</span>
				<span class="text-foreground-alt">{announcement.body}</span>
				<span class="text-sm text-foreground-alt">
					{#if announcement.readyAt}
						Freigegeben {formatDate(announcement.readyAt)}
					{:else}
						<span class="font-bold text-taxi-blue">Entwurf</span> · erstellt
						{formatDate(announcement.createdAt)}
					{/if}
					{#each announcement.deliveries as delivery (delivery.platform)}
						· {delivery.platform}: {statusLabels[delivery.status]}
					{/each}
				</span>
			</a>
		{/each}
	</div>
</section>

<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import type { DeliveryDetails } from '#lib/server/social/store.ts';

	let {
		deliveries,
		showStory = false
	}: {
		deliveries: DeliveryDetails[];
		/** Overview page: link each row to its story */
		showStory?: boolean;
	} = $props();

	const statusLabels: Record<DeliveryDetails['status'], string> = {
		pending: 'Geplant',
		sending: 'Wird gesendet',
		sent: 'Gesendet',
		failed: 'Fehlgeschlagen',
		skipped: 'Übersprungen'
	};

	const platformLabels: Record<DeliveryDetails['platform'], string> = {
		mastodon: 'Mastodon',
		bluesky: 'Bluesky',
		instagram: 'Instagram'
	};

	function formatDate(iso: string | null) {
		if (!iso) return '';
		return new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeStyle: 'short' }).format(
			new Date(iso)
		);
	}
</script>

<ul class="flex flex-col gap-sm">
	{#each deliveries as delivery (`${delivery.post_id}:${delivery.platform}`)}
		<li class="nk-card flex flex-col gap-2xs text-sm">
			<div class="flex flex-wrap items-baseline gap-x-md gap-y-3xs">
				<span class="font-bold">{platformLabels[delivery.platform]}</span>
				<span class={delivery.status === 'failed' ? 'font-bold text-destructive' : ''}>
					{statusLabels[delivery.status]}
				</span>
				{#if showStory}
					<a
						href={delivery.source === 'announcement'
							? resolve('/admin/ankuendigungen/[id]', { id: delivery.post_id })
							: resolve('/admin/geschichten/[id]', { id: delivery.post_id })}
						class="text-taxi-blue hover:underline"
					>
						{delivery.slug}
					</a>
				{/if}
				{#if delivery.status === 'sent'}
					<span class="text-foreground-alt">{formatDate(delivery.sent_at)}</span>
				{:else if delivery.status === 'pending'}
					<span class="text-foreground-alt">
						nächster Versuch ab {formatDate(delivery.next_attempt_at)}
					</span>
				{/if}
				{#if delivery.attempts > 0}
					<span class="text-foreground-alt">Versuche: {delivery.attempts}</span>
				{/if}
				{#if delivery.external_url}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external post URL -->
					<a href={delivery.external_url} target="_blank" class="text-taxi-blue hover:underline">
						Post ansehen →
					</a>
				{/if}
			</div>

			{#if delivery.last_error}
				<p class="text-foreground-alt break-words">{delivery.last_error}</p>
			{/if}

			{#if delivery.status === 'failed' || delivery.status === 'skipped'}
				<form method="POST" action="?/retry" use:enhance>
					<input type="hidden" name="postId" value={delivery.post_id} />
					<input type="hidden" name="platform" value={delivery.platform} />
					<button type="submit" class="nk-button nk-button-sm nk-button-secondary">
						{delivery.status === 'failed' ? 'Erneut versuchen' : 'Doch posten'}
					</button>
				</form>
			{/if}
		</li>
	{/each}
</ul>

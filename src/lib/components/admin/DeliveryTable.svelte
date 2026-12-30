<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import type { SocialDelivery } from '#lib/server/social/store.ts';

	let {
		deliveries,
		showStory = false
	}: {
		deliveries: SocialDelivery[];
		/** Overview page: link each row to its story */
		showStory?: boolean;
	} = $props();

	const statusLabels: Record<SocialDelivery['status'], string> = {
		pending: 'Geplant',
		sending: 'Wird gesendet',
		sent: 'Gesendet',
		failed: 'Fehlgeschlagen',
		skipped: 'Übersprungen'
	};

	const platformLabels: Record<SocialDelivery['platform'], string> = {
		mastodon: 'Mastodon',
		bluesky: 'Bluesky',
		instagram: 'Instagram'
	};

	function formatDate(date: Date | null) {
		if (!date) return '';
		return new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeStyle: 'short' }).format(
			date
		);
	}

	/** "Als gepostet markieren" can't be undone, so it asks first */
	function confirmMarkSent(event: SubmitEvent) {
		if (!confirm('Als gepostet markieren? Das lässt sich nicht rückgängig machen.')) {
			event.preventDefault();
		}
	}
</script>

<ul class="flex flex-col gap-sm">
	{#each deliveries as delivery (`${delivery.postId}:${delivery.platform}`)}
		<li class="nk-card flex flex-col gap-2xs text-sm">
			<div class="flex flex-wrap items-baseline gap-x-md gap-y-3xs">
				<span class="font-bold">{platformLabels[delivery.platform]}</span>
				<span class={delivery.status === 'failed' ? 'font-bold text-destructive' : ''}>
					{statusLabels[delivery.status]}
				</span>
				{#if showStory}
					<a
						href={delivery.source === 'announcement'
							? resolve('/admin/ankuendigungen/[id]', { id: delivery.postId })
							: resolve('/admin/geschichten/[id]', { id: delivery.postId })}
						class="text-taxi-blue hover:underline"
					>
						{delivery.slug}
					</a>
				{/if}
				{#if delivery.status === 'sent'}
					<span class="text-foreground-alt">{formatDate(delivery.sentAt)}</span>
				{:else if delivery.status === 'pending'}
					<span class="text-foreground-alt">
						nächster Versuch ab {formatDate(delivery.nextAttemptAt)}
					</span>
				{/if}
				{#if delivery.attempts > 0}
					<span class="text-foreground-alt">Versuche: {delivery.attempts}</span>
				{/if}
				{#if delivery.externalUrl}
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external post URL -->
					<a href={delivery.externalUrl} target="_blank" class="text-taxi-blue hover:underline">
						Post ansehen →
					</a>
				{/if}
			</div>

			{#if delivery.lastError}
				<p class="text-foreground-alt break-words">{delivery.lastError}</p>
			{/if}

			<!-- Buttons follow deliveryActions in #lib/server/social/rules.ts -->
			{#if delivery.status === 'failed' || delivery.status === 'skipped' || delivery.status === 'pending'}
				<div class="flex flex-wrap items-start gap-xs">
					{#if delivery.status === 'failed' || delivery.status === 'skipped'}
						<form method="POST" action="?/delivery" use:enhance>
							<input type="hidden" name="postId" value={delivery.postId} />
							<input type="hidden" name="platform" value={delivery.platform} />
							<button
								type="submit"
								name="action"
								value="retry"
								class="nk-button nk-button-sm nk-button-secondary"
							>
								{delivery.status === 'failed' ? 'Erneut versuchen' : 'Doch posten'}
							</button>
						</form>
					{/if}
					{#if delivery.status === 'pending' || delivery.status === 'failed'}
						<form method="POST" action="?/delivery" use:enhance>
							<input type="hidden" name="postId" value={delivery.postId} />
							<input type="hidden" name="platform" value={delivery.platform} />
							<button
								type="submit"
								name="action"
								value="skip"
								class="nk-button nk-button-sm nk-button-secondary"
							>
								Nicht posten
							</button>
						</form>
					{/if}
					{#if delivery.status === 'failed'}
						<!-- For interrupted runs: the post did appear, or was posted by hand -->
						<details class="w-full">
							<summary class="cursor-pointer text-taxi-blue">Ist doch erschienen?</summary>
							<form
								method="POST"
								action="?/delivery"
								use:enhance
								onsubmit={confirmMarkSent}
								class="flex flex-wrap gap-xs pt-xs"
							>
								<input type="hidden" name="postId" value={delivery.postId} />
								<input type="hidden" name="platform" value={delivery.platform} />
								<input
									type="url"
									name="externalUrl"
									placeholder="Link zum Post (optional)"
									aria-label="Link zum Post (optional)"
									class="grow px-sm py-3xs bg-background border border-border-input rounded-input"
								/>
								<button
									type="submit"
									name="action"
									value="markSent"
									class="nk-button nk-button-sm nk-button-secondary"
								>
									Als gepostet markieren
								</button>
							</form>
						</details>
					{/if}
				</div>
			{/if}
		</li>
	{/each}
</ul>

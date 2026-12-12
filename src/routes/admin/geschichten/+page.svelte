<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Meta from '#lib/components/Meta.svelte';
	import PostCard from '#lib/components/PostCard.svelte';
	import type { PostStatus } from '#lib/server/admin/posts.ts';
	import { tabs, type Tab } from './tabs.ts';

	let { data, form } = $props();

	type Action = { status: PostStatus; label: string; variant: string };

	const approve: Action = { status: 'approved', label: 'Freigeben', variant: 'nk-button-primary' };
	const reject: Action = {
		status: 'rejected',
		label: 'Ablehnen',
		variant: 'nk-button-destructive'
	};
	const reopen: Action = {
		status: 'pending',
		label: 'Zurück auf offen',
		variant: 'nk-button-secondary'
	};

	// Buttons per current status: always the two other states
	const actionsFor: Record<PostStatus, Action[]> = {
		pending: [approve, reject],
		approved: [reopen, reject],
		rejected: [approve, reopen]
	};

	const tabEntries = Object.entries(tabs) as [Tab, (typeof tabs)[Tab]][];

	function formatDate(date: Date) {
		return new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' }).format(
			date
		);
	}

	const feedbackSubject = (title: string) => encodeURIComponent(`Deine Geschichte „${title}“`);
</script>

<Meta title="Admin: Geschichten" noindex />

<section class="nk-section">
	<div class="nk-container max-w-prose flex flex-col gap-lg">
		<nav class="flex flex-wrap gap-xs" aria-label="Status">
			{#each tabEntries as [tab, { label, status }] (tab)}
				<a
					href="{resolve('/admin/geschichten')}?status={tab}"
					class="nk-button nk-button-sm {tab === data.tab
						? 'nk-button-primary'
						: 'nk-button-secondary'}"
					aria-current={tab === data.tab ? 'page' : undefined}
				>
					{label} ({data.counts[status]})
				</a>
			{/each}
		</nav>

		{#if form?.message}
			<p class="nk-card bg-destructive/10 text-destructive" role="alert">{form.message}</p>
		{/if}

		{#if data.posts.length === 0}
			<p class="nk-card text-center text-foreground-alt">Keine Geschichten in diesem Status.</p>
		{/if}

		{#each data.posts as post (post.id)}
			<div class="flex flex-col gap-sm">
				<!-- Moderation info, kept apart from the card so the card looks exactly like on the site -->
				<div class="nk-card flex flex-col gap-xs text-sm">
					<div class="flex flex-wrap gap-x-md gap-y-3xs text-foreground-alt">
						<span>Eingereicht: {formatDate(post.createdAt)}</span>
						{#if post.updatedAt}
							<!-- Edits send a story back to moderation -->
							<span class="font-bold text-taxi-blue">
								Bearbeitet: {formatDate(post.updatedAt)}
							</span>
						{/if}
						{#if post.authorEmail}
							<a
								href="mailto:{post.authorEmail}?subject={feedbackSubject(post.title)}"
								class="text-taxi-blue hover:underline"
							>
								{post.authorEmail}
							</a>
						{:else}
							<span>Keine E-Mail</span>
						{/if}
						<a
							href={resolve('/admin/geschichten/[id]', { id: post.id })}
							class="text-taxi-blue hover:underline font-medium"
						>
							Social-Vorschau →
						</a>
						{#if post.status === 'approved'}
							<a
								href={resolve('/lesen/[slug]', { slug: post.slug })}
								class="text-taxi-blue hover:underline"
							>
								Auf der Seite ansehen →
							</a>
						{/if}
					</div>

					<form method="POST" action="?/status" use:enhance class="flex flex-wrap gap-xs">
						<input type="hidden" name="id" value={post.id} />
						{#each actionsFor[post.status] as action (action.status)}
							<button
								type="submit"
								name="status"
								value={action.status}
								class="nk-button nk-button-sm {action.variant}"
							>
								{action.label}
							</button>
						{/each}
					</form>
				</div>

				<PostCard {post} showFullContent />
			</div>
		{/each}
	</div>
</section>

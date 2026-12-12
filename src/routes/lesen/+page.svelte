<script lang="ts">
	import { resolve } from '$app/paths';
	import Meta from '#lib/components/Meta.svelte';
	import { pageSeo } from '#lib/seo.ts';
	import PostCard from '#lib/components/PostCard.svelte';
	import { getApprovedPosts } from './data.remote';
</script>

<Meta {...pageSeo('lesen')} />

<section class="nk-section">
	<div class="nk-container max-w-prose">
		<header class="flex flex-col gap-sm mb-xl text-center">
			<h1>Taxi-Geschichten</h1>
			<p class="text-foreground-alt">Hier findest du alle Geschichten aus unserer Community.</p>
		</header>

		<svelte:boundary>
			{#snippet pending()}
				<div class="flex justify-center py-xl">
					<p class="text-foreground-alt">Lade Geschichten...</p>
				</div>
			{/snippet}

			{#snippet failed()}
				<div class="nk-card bg-destructive/10 text-destructive">
					<p>Fehler beim Laden der Geschichten. Bitte versuche es später erneut.</p>
				</div>
			{/snippet}

			{@const posts = await getApprovedPosts()}
			{#if posts.length === 0}
				<div class="nk-card text-center">
					<p class="text-foreground-alt">Noch keine Geschichten vorhanden.</p>
					<a href={resolve('/einreichen')} class="text-taxi-blue hover:underline font-medium">
						Sei der Erste und teile deine Geschichte!
					</a>
				</div>
			{:else}
				<div class="flex flex-col gap-md">
					{#each posts as post (post.id)}
						<PostCard {post} />
					{/each}
				</div>
			{/if}
		</svelte:boundary>

		<div class="mt-xl text-center">
			<a href={resolve('/einreichen')} class="nk-button nk-button-primary">
				Deine Geschichte einreichen
			</a>
		</div>
	</div>
</section>

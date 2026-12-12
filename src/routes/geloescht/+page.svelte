<script lang="ts">
	import Meta from '#lib/components/Meta.svelte';
	import StoryActions from '#lib/components/StoryActions.svelte';
</script>

<!-- Shown after deleting a story (see DeleteStoryDialog). Not meant for search results. -->
<Meta title="Geschichte gelöscht" noindex />

<section class="nk-section">
	<div class="nk-container max-w-prose">
		<div class="p-md bg-accent text-accent-foreground rounded-card text-center">
			<!-- text-lg! because the global h1 size in layout.css would win over the utility -->
			<h1 class="text-lg! mb-xs">✓ Deine Geschichte wurde permanent gelöscht.</h1>
			<p class="text-sm">Vielleicht magst du ja eine neue einreichen...?</p>
		</div>

		<StoryActions class="mt-md sm:justify-center" />
	</div>
</section>

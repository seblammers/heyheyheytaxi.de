<script lang="ts">
	import { resolve } from '$app/paths';
	import { Dialog, Button } from 'bits-ui';
	import { deletePost } from '../../routes/lesen/data.remote';
	import { removeToken } from '#lib/utils/tokenStorage.ts';
	import { goto } from '$app/navigation';
	import { isHttpError } from '@sveltejs/kit';

	let {
		slug,
		token,
		open = $bindable(false)
	}: {
		slug: string;
		token: string;
		open?: boolean;
	} = $props();

	// Set form values when dialog opens or props change
	$effect(() => {
		if (slug && token) {
			deletePost.fields.slug.set(slug);
			deletePost.fields.token.set(token);
		}
	});

	let errorMessage = $state<string | null>(null);

	// Handled per submission instead of reacting to deletePost.result: the remote form
	// is a module-level singleton, so its result survives client-side navigation. An
	// effect on it fired again on the next story's edit page, removed that story's
	// token and redirected as if it had been deleted.
	const enhancedForm = deletePost.enhance(async ({ submit }) => {
		errorMessage = null;
		try {
			// false means validation issues, which are listed below the form
			if (!(await submit())) return;
			removeToken(slug);
			open = false;
			// Redirect to story list with success message
			await goto(resolve('/lesen?deleted=true'));
		} catch (error) {
			// Server errors (wrong token, missing story) carry a German message from data.remote.ts
			errorMessage = isHttpError(error)
				? error.body.message
				: 'Fehler beim Löschen der Geschichte. Bitte versuche es erneut.';
		}
	});
</script>

<Dialog.Root bind:open>
	<Dialog.Trigger class="hidden" />
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 bg-black/50 z-50" />
		<Dialog.Content
			class="nk-card w-full max-w-[95%] md:max-w-prose fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50"
		>
			<Dialog.Title class="text-xl font-bold mb-sm">Geschichte löschen?</Dialog.Title>
			<Dialog.Description class="text-foreground-alt mb-md">
				Bist du sicher, dass du diese Geschichte löschen möchtest? Diese Aktion kann nicht
				rückgängig gemacht werden.
			</Dialog.Description>

			<form {...enhancedForm}>
				<input {...deletePost.fields.slug.as('text')} type="hidden" value={slug} />
				<input {...deletePost.fields.token.as('text')} type="hidden" value={token} />

				<div class="flex flex-col gap-sm">
					<Button.Root
						type="submit"
						disabled={!!deletePost.pending}
						class="nk-button nk-button-destructive w-full"
					>
						{#if deletePost.pending}
							Wird gelöscht...
						{:else}
							Ja, löschen
						{/if}
					</Button.Root>

					<Button.Root
						type="button"
						onclick={() => (open = false)}
						disabled={!!deletePost.pending}
						class="nk-button nk-button-secondary w-full"
					>
						Abbrechen
					</Button.Root>
				</div>
			</form>

			{#if deletePost?.fields}
				{@const allIssues = deletePost.fields.allIssues()}
				{#if allIssues && allIssues.length > 0}
					<div class="mt-sm p-sm bg-destructive/10 text-destructive rounded-card text-sm">
						<p class="font-bold mb-xs">Fehler:</p>
						<ul class="nk-ul">
							{#each allIssues as issue, i (i)}
								<li>{issue.message}</li>
							{/each}
						</ul>
					</div>
				{/if}
			{/if}

			{#if errorMessage}
				<div class="mt-sm p-sm bg-destructive/10 text-destructive rounded-card text-sm">
					<p>{errorMessage}</p>
				</div>
			{/if}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>

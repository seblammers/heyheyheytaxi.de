<script lang="ts">
	import { resolve } from '$app/paths';
	import Meta from '#lib/components/Meta.svelte';
	import AnnouncementForm from '#lib/components/admin/AnnouncementForm.svelte';

	let { form } = $props();
</script>

<Meta title="Admin: Neue Ankündigung" noindex />

<section class="nk-section">
	<div class="nk-container max-w-prose flex flex-col gap-lg">
		<a href={resolve('/admin/ankuendigungen')} class="text-taxi-blue hover:underline text-sm">
			← Alle Ankündigungen
		</a>
		<h1>Neue Ankündigung</h1>

		<AnnouncementForm
			values={form?.values ?? { title: '', body: '', linkUrl: '' }}
			message={form?.message}
		>
			{#snippet buttons()}
				<button type="submit" class="nk-button nk-button-primary">Als Entwurf speichern</button>
			{/snippet}
		</AnnouncementForm>
	</div>
</section>

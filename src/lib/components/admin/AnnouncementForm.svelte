<script lang="ts">
	import type { Snippet } from 'svelte';
	import { enhance } from '$app/forms';
	import { site } from '#lib/site.ts';
	import {
		ANNOUNCEMENT_MAX_BODY,
		ANNOUNCEMENT_MAX_TOTAL,
		announcementLengthError,
		blueskyText,
		codePointLength,
		instagramCaption,
		mastodonText,
		type TextItem
	} from '#lib/utils/social-text.ts';

	let {
		values,
		readonly = false,
		message,
		action,
		buttons
	}: {
		values: { title: string; body: string; linkUrl: string };
		/** Released announcements are shown, not edited */
		readonly?: boolean;
		/** Error from the last submit */
		message?: string;
		/** Default form action; buttons can override it with formaction */
		action?: string;
		buttons: Snippet;
	} = $props();

	// Writable deriveds: follow `values` after a submit, editable in between
	let title = $derived(values.title);
	let body = $derived(values.body);
	let linkUrl = $derived(values.linkUrl);

	const total = $derived(codePointLength(title.trim()) + codePointLength(body.trim()));
	const bodyLength = $derived(codePointLength(body.trim()));
	const lengthError = $derived(announcementLengthError(title.trim(), body.trim()));

	// Same functions the server uses to post, so the preview is exact
	const item: TextItem = $derived({
		kind: 'announcement',
		title: title.trim() || 'Titel',
		byline: null,
		preview: body.trim() || 'Text'
	});
	const previews = $derived([
		{ label: 'Mastodon', text: mastodonText(item, linkUrl.trim() || `${site.url}/`) },
		{ label: 'Bluesky (Link als Karte darunter)', text: blueskyText(item) },
		{ label: 'Instagram', text: instagramCaption(item) }
	]);
</script>

<form method="POST" {action} use:enhance class="flex flex-col gap-md">
	<div class="flex flex-col gap-3xs">
		<label for="title" class="font-bold">Titel</label>
		<input
			id="title"
			name="title"
			bind:value={title}
			{readonly}
			required
			class="rounded-button border-2 border-taxi-blue bg-background px-sm py-xs"
		/>
	</div>

	<div class="flex flex-col gap-3xs">
		<label for="body" class="font-bold">Text</label>
		<textarea
			id="body"
			name="body"
			bind:value={body}
			{readonly}
			required
			rows="5"
			class="rounded-button border-2 border-taxi-blue bg-background px-sm py-xs"></textarea>
		<p class="text-xs {lengthError ? 'text-destructive font-bold' : 'text-foreground-alt'}">
			Text {bodyLength} / {ANNOUNCEMENT_MAX_BODY} · Titel + Text {total} / {ANNOUNCEMENT_MAX_TOTAL}
		</p>
	</div>

	<div class="flex flex-col gap-3xs">
		<label for="linkUrl" class="font-bold">Link (optional)</label>
		<input
			id="linkUrl"
			name="linkUrl"
			type="url"
			bind:value={linkUrl}
			{readonly}
			placeholder="{site.url}/"
			class="rounded-button border-2 border-taxi-blue bg-background px-sm py-xs"
		/>
		<p class="text-xs text-foreground-alt">Ohne Link wird auf die Startseite verlinkt.</p>
	</div>

	{#if message || lengthError}
		<p class="nk-card bg-destructive/10 text-destructive" role="alert">
			{message ?? lengthError}
		</p>
	{/if}

	<div class="flex flex-wrap gap-xs">
		{@render buttons()}
	</div>
</form>

<div class="flex flex-col gap-sm">
	<h2>Vorschau</h2>
	<p class="text-sm text-foreground-alt">
		So wird die Ankündigung gepostet. Wird nie gekürzt; zu lange Texte lassen sich nicht speichern.
	</p>
	{#each previews as preview (preview.label)}
		<div class="nk-card flex flex-col gap-xs">
			<span class="text-sm font-bold">{preview.label}</span>
			<pre class="whitespace-pre-wrap break-words font-sans text-sm">{preview.text}</pre>
		</div>
	{/each}
</div>

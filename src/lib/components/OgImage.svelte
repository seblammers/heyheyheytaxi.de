<script lang="ts">
	// Rendered by Satori, not a browser: only inline styles and flexbox work, and
	// CSS variables are unavailable, so the brand colors are repeated here.
	const taxiYellow = '#ffdf20';
	const taxiBlue = '#1c398e';

	let {
		title,
		description,
		cta
	}: {
		title: string;
		description: string;
		/** Optional button label below the description, e.g. on story previews */
		cta?: string;
	} = $props();

	// The rendered HTML is parsed by satori-html (see #lib/server/og.ts), which doesn't
	// decode entities: an escaped {title} would show "&amp;" in the image.
	// So text is inserted raw via {@html}. Only "<" before a letter, "/", "!" or "?"
	// would start a tag; a zero-width space after it keeps it plain text.
	// Safe: this markup only feeds the image renderer and never reaches a browser.
	function rawText(text: string) {
		return text.replace(/<(?=[a-zA-Z/!?])/g, '<\u200B');
	}

	// Story titles can be up to 200 characters; shrink long ones so they still fit
	const titleSize = $derived(title.length > 80 ? 52 : title.length > 40 ? 64 : 76);
</script>

<div
	style="display: flex; flex-direction: column; justify-content: center; width: 100%; height: 100%; padding: 0 110px; gap: 28px; background-color: {taxiYellow}; color: {taxiBlue}; font-family: 'Zilla Slab';"
>
	<div style="display: flex; font-size: {titleSize}px; font-weight: 700; line-height: 1.1;">
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{@html rawText(title)}
	</div>
	<div style="display: flex; font-size: 34px; font-weight: 400; line-height: 1.4;">
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		{@html rawText(description)}
	</div>
	{#if cta}
		<!-- Mirrors .nk-button-primary, scaled up for the image -->
		<div style="display: flex; justify-content: flex-end;">
			<div
				style="display: flex; padding: 14px 36px; border-radius: 8px; background-color: {taxiBlue}; color: {taxiYellow}; font-size: 34px; font-weight: 700;"
			>
				{cta}
			</div>
		</div>
	{/if}
</div>

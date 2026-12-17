<script lang="ts">
	import type { LogoPose } from '#lib/server/announcement-logo.ts';

	// Rendered by Satori, not a browser: only inline styles and flexbox work, and
	// CSS variables are unavailable, so the brand colors are repeated here.
	const taxiYellow = '#ffdf20';
	const taxiBlue = '#1c398e';

	let {
		title,
		description,
		cta,
		inverted = false,
		logo
	}: {
		title: string;
		description: string;
		/** Optional button label below the description, e.g. on story previews */
		cta?: string;
		/** Blue on yellow instead of yellow on blue, e.g. for announcements */
		inverted?: boolean;
		/** Logo placed beside the text; the text area shrinks to leave it room */
		logo?: LogoPose;
	} = $props();

	const background = $derived(inverted ? taxiBlue : taxiYellow);
	const foreground = $derived(inverted ? taxiYellow : taxiBlue);
	// The image engines can't style an SVG's fill, so the color is baked into the file.
	// The assets use either currentColor or the near-black of the Illustrator export.
	const logoSrc = $derived(
		logo &&
			`data:image/svg+xml;utf8,${encodeURIComponent(logo.svg.replace(/currentColor|#231f20/g, foreground))}`
	);
	const padding = $derived(logo ? `${logo.padTop}px 110px ${logo.padBottom}px` : '0 110px');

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
	style="display: flex; flex-direction: column; justify-content: center; position: relative; overflow: hidden; width: 100%; height: 100%; padding: {padding}; gap: 28px; background-color: {background}; color: {foreground}; font-family: 'Zilla Slab';"
>
	{#if logo}
		<img src={logoSrc} alt="" style="position: absolute; {logo.style}" />
	{/if}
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
				style="display: flex; padding: 14px 36px; border-radius: 8px; background-color: {foreground}; color: {background}; font-size: 34px; font-weight: 700;"
			>
				{cta}
			</div>
		</div>
	{/if}
</div>

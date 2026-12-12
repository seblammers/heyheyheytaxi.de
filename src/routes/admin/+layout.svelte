<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	let { children } = $props();

	const links = [
		{ label: 'Geschichten', href: resolve('/admin/geschichten') },
		{ label: 'Ankündigungen', href: resolve('/admin/ankuendigungen') },
		{ label: 'Social', href: resolve('/admin/social') }
	];
</script>

<section class="nk-section pb-0">
	<div class="nk-container">
		<nav class="nk-card flex flex-wrap items-center gap-md py-sm" aria-label="Admin">
			<span class="font-bold">Admin</span>
			{#each links as link (link.href)}
				<a
					href={link.href}
					class="text-taxi-blue hover:underline font-medium"
					aria-current={page.url.pathname.startsWith(link.href) ? 'page' : undefined}
				>
					{link.label}
				</a>
			{/each}
		</nav>
	</div>
</section>

{@render children()}

<script lang="ts">
	import { resolve } from '$app/paths';

	// Shared "what next" buttons (home, about, error and delete confirmation).
	// Spacing and alignment differ per page, so they come in via `class`.
	let { class: className = '' }: { class?: string } = $props();
</script>

<div class="flex flex-col sm:flex-row gap-sm {className}">
	<a href={resolve('/lesen')} class="nk-button nk-button-primary">Geschichten lesen</a>
	<a href={resolve('/einreichen')} class="nk-button nk-button-secondary">Geschichte einreichen</a>
</div>

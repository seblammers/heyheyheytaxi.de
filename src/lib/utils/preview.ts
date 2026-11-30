// Truncate content for preview
export function getPreview(html: string, maxLength: number = 200): string {
	// Strip HTML tags for preview
	const text = html.replace(/<[^>]*>/g, '');
	if (text.length <= maxLength) return text;
	return text.slice(0, maxLength).trim() + '...';
}

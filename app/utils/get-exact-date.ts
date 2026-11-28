export function getExactDate(value: string | null | undefined): string | undefined {
	const date = value?.trim();
	if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
		const parsed = new Date(date);
		if (Number.isFinite(parsed.getTime()) && parsed.toISOString().startsWith(`${date}T`)) {
			return date;
		}
	}
	return undefined;
}

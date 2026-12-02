import { UnexpectedError } from 'n8n-workflow';

export const MAX_PAGE_SIZE = 100;

export interface Page<T> {
	items: T[];
	next_cursor?: string | null;
}

/** Follows `next_cursor` until the last page, or until `max` items when given. */
export async function collectPages<T>(
	fetchPage: (cursor: string | undefined, limit: number) => Promise<Page<T>>,
	max?: number,
): Promise<T[]> {
	const items: T[] = [];
	const seen = new Set<string>();
	let cursor: string | undefined;
	while (max === undefined || items.length < max) {
		const limit = max === undefined ? MAX_PAGE_SIZE : Math.min(MAX_PAGE_SIZE, max - items.length);
		const page = await fetchPage(cursor, limit);
		items.push(...page.items);
		if (!page.next_cursor) break;
		if (seen.has(page.next_cursor)) {
			throw new UnexpectedError('Postyard returned the same page cursor twice');
		}
		seen.add(page.next_cursor);
		cursor = page.next_cursor;
	}
	return max === undefined ? items : items.slice(0, max);
}

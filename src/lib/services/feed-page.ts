/** Feed page size for SSR first paint + load-more. */
export const FEED_PAGE_SIZE = 6;

export interface FeedPage<T> {
  page: T[];
  total: number;
  hasMore: boolean;
}

export function paginateFeed<T>(items: readonly T[], offset: number, limit: number): FeedPage<T> {
  const safeOffset = Math.max(0, offset);
  const safeLimit = Math.max(0, limit);
  const total = items.length;
  const page = items.slice(safeOffset, safeOffset + safeLimit);
  return {
    page,
    total,
    hasMore: safeOffset + page.length < total,
  };
}

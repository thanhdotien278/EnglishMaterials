import { revalidateTag, unstable_cache } from 'next/cache';

export const CACHE_TAGS = {
  RUNTIME_SETTINGS: 'runtime-settings',
  COURSES: 'courses',
  LESSONS_HUB: 'lessons-hub',
} as const;

export interface CachedQueryOptions {
  tags: string[];
  revalidate: number;
}

/**
 * Runs an async database query through Next.js data cache in runtime environments,
 * bypassing caching during tests and falling back only when incrementalCache is unavailable.
 */
export async function runCachedQuery<T>(
  keyParts: string[],
  options: CachedQueryOptions,
  fetcher: () => Promise<T>,
): Promise<T> {
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') {
    return fetcher();
  }

  try {
    const cached = unstable_cache(fetcher, keyParts, {
      tags: options.tags,
      revalidate: options.revalidate,
    });
    return await cached();
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('incrementalCache')
    ) {
      return fetcher();
    }
    throw error;
  }
}

/**
 * Invalidates a cache tag immediately after an admin mutation.
 */
export function invalidateCacheTag(tag: string): void {
  try {
    revalidateTag(tag, { expire: 0 });
  } catch {
    // Ignore when called outside Next.js request context (e.g. Vitest or CLI scripts).
  }
}

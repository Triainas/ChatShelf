import type { ChatItem, Platform } from '../core/models.ts';

export interface SearchFilters {
  platform?: Platform | 'all';
  projectId?: string | 'all';
}

export interface SearchMatch {
  item: ChatItem;
  score: number;
}

/**
 * Fast, 100% local weighted search across ChatItem metadata (`title`, `tags`, `summary`, `snippet`).
 * Multi-word queries require all terms to match somewhere on the item, ranked by relevance then recency.
 */
export function searchChats(
  chats: readonly ChatItem[],
  query: string,
  filters?: SearchFilters
): ChatItem[] {
  const filtered = chats.filter((chat) => {
    if (filters?.platform && filters.platform !== 'all' && chat.platform !== filters.platform) {
      return false;
    }
    if (filters?.projectId && filters.projectId !== 'all' && chat.projectId !== filters.projectId) {
      return false;
    }
    return true;
  });

  const terms = query
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter((t) => t.length > 0);

  if (terms.length === 0) {
    return [...filtered].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  const scored: SearchMatch[] = [];

  for (const item of filtered) {
    const title = item.title.toLowerCase();
    const summary = (item.summary ?? '').toLowerCase();
    const snippet = item.snippet.toLowerCase();
    const tags = item.tags.map((t) => t.toLowerCase());
    const platform = item.platform.toLowerCase();

    let totalScore = 0;
    let allTermsMatched = true;

    for (const term of terms) {
      let termScore = 0;
      if (title.includes(term)) {
        termScore += title.startsWith(term) ? 6 : 4;
      }
      if (tags.some((tag) => tag === term || tag.includes(term))) {
        termScore += 3;
      }
      if (summary.includes(term)) {
        termScore += 2;
      }
      if (snippet.includes(term)) {
        termScore += 1;
      }
      if (platform === term) {
        termScore += 2;
      }

      if (termScore === 0) {
        allTermsMatched = false;
        break;
      }
      totalScore += termScore;
    }

    if (allTermsMatched) {
      scored.push({ item, score: totalScore });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.item.createdAt.localeCompare(a.item.createdAt);
  });

  return scored.map((entry) => entry.item);
}

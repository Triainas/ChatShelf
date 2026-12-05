import { IndexedDBChatStore } from './indexeddb.ts';
import { MemoryChatStore } from './memory-store.ts';
import type { LocalChatStore } from './types.ts';

export type { LocalChatStore } from './types.ts';
export { IndexedDBChatStore, MemoryChatStore };

/**
 * Creates a browser-local IndexedDB store when available, falling back cleanly
 * to `MemoryChatStore` in headless/private environments.
 */
export function createLocalChatStore(): LocalChatStore {
  if (typeof indexedDB !== 'undefined') {
    return new IndexedDBChatStore();
  }
  return new MemoryChatStore();
}

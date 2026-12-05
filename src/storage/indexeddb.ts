import { applyClassificationToItems } from '../classifier/mock-classifier.ts';
import type { BatchClassificationResult, ChatItem, ProjectCluster } from '../core/models.ts';
import type { LocalChatStore } from './types.ts';

const DB_NAME = 'chatshelf-local-db';
const DB_VERSION = 1;
const STORE_CHATS = 'chats';
const STORE_PROJECTS = 'projects';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_CHATS)) {
        const chatStore = db.createObjectStore(STORE_CHATS, { keyPath: 'id' });
        chatStore.createIndex('createdAt', 'createdAt', { unique: false });
        chatStore.createIndex('platform', 'platform', { unique: false });
        chatStore.createIndex('projectId', 'projectId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'));
  });
}

function runTransaction<T>(
  db: IDBDatabase,
  storeNames: string | string[],
  mode: IDBTransactionMode,
  executor: (tx: IDBTransaction) => Promise<T> | T
): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, mode);
    let resultValue: T;

    tx.oncomplete = () => resolve(resultValue);
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed.'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted.'));

    Promise.resolve(executor(tx))
      .then((val) => {
        resultValue = val;
      })
      .catch((err) => {
        try {
          tx.abort();
        } catch {
          // Ignore abort error if tx already finished.
        }
        reject(err);
      });
  });
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

/**
 * Browser-local IndexedDB implementation of `LocalChatStore`.
 * Zero external servers or network I/O; all user conversations stay in the browser.
 */
export class IndexedDBChatStore implements LocalChatStore {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private getDb(): Promise<IDBDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = openDatabase();
    }
    return this.dbPromise;
  }

  async upsertChats(items: ChatItem[]): Promise<void> {
    if (items.length === 0) return;
    const db = await this.getDb();
    await runTransaction(db, STORE_CHATS, 'readwrite', (tx) => {
      const store = tx.objectStore(STORE_CHATS);
      for (const item of items) {
        store.put(item);
      }
    });
  }

  async getAllChats(): Promise<ChatItem[]> {
    const db = await this.getDb();
    const items = await runTransaction(db, STORE_CHATS, 'readonly', (tx) =>
      requestToPromise<ChatItem[]>(tx.objectStore(STORE_CHATS).getAll())
    );
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getChatById(id: string): Promise<ChatItem | undefined> {
    const db = await this.getDb();
    return runTransaction(db, STORE_CHATS, 'readonly', (tx) =>
      requestToPromise<ChatItem | undefined>(tx.objectStore(STORE_CHATS).get(id))
    );
  }

  async upsertProjects(projects: ProjectCluster[]): Promise<void> {
    if (projects.length === 0) return;
    const db = await this.getDb();
    await runTransaction(db, STORE_PROJECTS, 'readwrite', (tx) => {
      const store = tx.objectStore(STORE_PROJECTS);
      for (const project of projects) {
        store.put(project);
      }
    });
  }

  async getAllProjects(): Promise<ProjectCluster[]> {
    const db = await this.getDb();
    return runTransaction(db, STORE_PROJECTS, 'readonly', (tx) =>
      requestToPromise<ProjectCluster[]>(tx.objectStore(STORE_PROJECTS).getAll())
    );
  }

  async applyClassificationResult(result: BatchClassificationResult): Promise<void> {
    const existingChats = await this.getAllChats();
    const updatedChats = applyClassificationToItems(existingChats, result);

    const db = await this.getDb();
    await runTransaction(db, [STORE_CHATS, STORE_PROJECTS], 'readwrite', (tx) => {
      const projectStore = tx.objectStore(STORE_PROJECTS);
      projectStore.clear();
      for (const project of result.projects) {
        projectStore.put(project);
      }

      const chatStore = tx.objectStore(STORE_CHATS);
      for (const chat of updatedChats) {
        chatStore.put(chat);
      }
    });
  }

  async clearAll(): Promise<void> {
    const db = await this.getDb();
    await runTransaction(db, [STORE_CHATS, STORE_PROJECTS], 'readwrite', (tx) => {
      tx.objectStore(STORE_CHATS).clear();
      tx.objectStore(STORE_PROJECTS).clear();
    });
  }
}

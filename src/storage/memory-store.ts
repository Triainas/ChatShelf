import { applyClassificationToItems } from '../classifier/mock-classifier.ts';
import type { BatchClassificationResult, ChatItem, ProjectCluster } from '../core/models.ts';
import type { LocalChatStore } from './types.ts';

/**
 * In-memory implementation of `LocalChatStore` for unit tests and non-IndexedDB environments.
 */
export class MemoryChatStore implements LocalChatStore {
  private readonly chats = new Map<string, ChatItem>();
  private readonly projects = new Map<string, ProjectCluster>();

  async upsertChats(items: ChatItem[]): Promise<void> {
    for (const item of items) {
      this.chats.set(item.id, { ...item, tags: [...item.tags] });
    }
  }

  async getAllChats(): Promise<ChatItem[]> {
    return Array.from(this.chats.values())
      .map((item) => ({ ...item, tags: [...item.tags] }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getChatById(id: string): Promise<ChatItem | undefined> {
    const found = this.chats.get(id);
    return found ? { ...found, tags: [...found.tags] } : undefined;
  }

  async upsertProjects(projects: ProjectCluster[]): Promise<void> {
    for (const project of projects) {
      this.projects.set(project.id, { ...project });
    }
  }

  async getAllProjects(): Promise<ProjectCluster[]> {
    return Array.from(this.projects.values()).map((p) => ({ ...p }));
  }

  async applyClassificationResult(result: BatchClassificationResult): Promise<void> {
    this.projects.clear();
    for (const project of result.projects) {
      this.projects.set(project.id, { ...project });
    }

    const updated = applyClassificationToItems(Array.from(this.chats.values()), result);
    for (const chat of updated) {
      this.chats.set(chat.id, chat);
    }
  }

  async clearAll(): Promise<void> {
    this.chats.clear();
    this.projects.clear();
  }
}

import type { BatchClassificationResult, ChatItem, ProjectCluster } from '../core/models.ts';

/**
 * Local-only storage contract (implemented with IndexedDB in Phase 2).
 * Implementations MUST keep all data in browser-local storage with zero network I/O.
 */
export interface LocalChatStore {
  upsertChats(items: ChatItem[]): Promise<void>;
  updateChat(item: ChatItem): Promise<void>;
  getAllChats(): Promise<ChatItem[]>;
  getChatById(id: string): Promise<ChatItem | undefined>;
  upsertProjects(projects: ProjectCluster[]): Promise<void>;
  deleteProject(projectId: string): Promise<void>;
  getAllProjects(): Promise<ProjectCluster[]>;
  applyClassificationResult(result: BatchClassificationResult): Promise<void>;
  clearAll(): Promise<void>;
}

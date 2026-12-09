import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MockBatchClassifier } from '../classifier/mock-classifier.ts';
import type {
  BatchClassificationResult,
  ChatItem,
  Platform,
  ProjectCluster,
} from '../core/models.ts';
import { DEMO_CHATS } from '../data/demo-chats.ts';
import { parseChatExport } from '../importers/index.ts';
import { searchChats } from '../search/index.ts';
import { createLocalChatStore } from '../storage/index.ts';
import { AiClusteringModal } from './components/AiClusteringModal.tsx';
import { ChatPreviewModal } from './components/ChatPreviewModal.tsx';
import { CommandPalette } from './components/CommandPalette.tsx';
import { ExportGuideModal } from './components/ExportGuideModal.tsx';
import { InsightsPanel } from './components/InsightsPanel.tsx';
import { PrivacyPreviewModal } from './components/PrivacyPreviewModal.tsx';
import { ProjectExportModal } from './components/ProjectExportModal.tsx';
import { ProjectManagerModal } from './components/ProjectManagerModal.tsx';
import { QuickImportModal } from './components/QuickImportModal.tsx';

const PAGE_SIZE = 50;
const THEME_STORAGE_KEY = 'chatshelf-theme';
const BACKUP_STORAGE_KEY = 'chatshelf-last-backup';

type ThemeMode = 'light' | 'dark';
type ActiveView = 'chats' | 'pinned' | 'insights';

const PLATFORM_LABELS: Record<Platform, string> = {
  chatgpt: 'ChatGPT',
  claude: 'Claude',
  gemini: 'Gemini',
  other: 'Other',
};

const PLATFORM_OPTIONS: Array<Platform | 'all'> = ['all', 'chatgpt', 'claude', 'gemini', 'other'];

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function normalizeTag(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/^#+/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'light';
}

function getInitialLastBackup(): string | null {
  try {
    return localStorage.getItem(BACKUP_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function App() {
  const store = useMemo(() => createLocalChatStore(), []);
  const classifier = useMemo(() => new MockBatchClassifier(), []);

  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [chats, setChats] = useState<ChatItem[]>([]);
  const [projects, setProjects] = useState<ProjectCluster[]>([]);
  const [activeView, setActiveView] = useState<ActiveView>('chats');
  const [selectedProject, setSelectedProject] = useState<string>('all');
  const [selectedPlatform, setSelectedPlatform] = useState<Platform | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Modals & popovers
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectCluster | null>(null);
  const [previewChat, setPreviewChat] = useState<ChatItem | null>(null);
  const [exportProject, setExportProject] = useState<ProjectCluster | null>(null);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [quickImportOpen, setQuickImportOpen] = useState(false);
  const [pinnedExpanded, setPinnedExpanded] = useState(false);
  const [storageHelpOpen, setStorageHelpOpen] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(getInitialLastBackup);
  const [aiSortReport, setAiSortReport] = useState<{
    label: string;
    deltas: Array<{ projectId: string; name: string; color?: string; delta: number; total: number }>;
  } | null>(null);
  const [organizingChatId, setOrganizingChatId] = useState<string | null>(null);
  const [tagDraftByChat, setTagDraftByChat] = useState<Record<string, string>>({});

  const [isDragging, setIsDragging] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const refreshFromStore = useCallback(async () => {
    const [storedChats, storedProjects] = await Promise.all([
      store.getAllChats(),
      store.getAllProjects(),
    ]);
    setChats(storedChats);
    setProjects(storedProjects);
  }, [store]);

  useEffect(() => {
    void refreshFromStore();
  }, [refreshFromStore]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [activeView, selectedProject, selectedPlatform, searchQuery]);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const projectsById = useMemo(
    () => new Map(projects.map((project) => [project.id, project])),
    [projects]
  );

  const projectCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const chat of chats) {
      if (chat.projectId) {
        counts.set(chat.projectId, (counts.get(chat.projectId) ?? 0) + 1);
      }
    }
    return counts;
  }, [chats]);

  const pinnedChats = useMemo(() => chats.filter((c) => c.starred), [chats]);
  const pinnedCount = pinnedChats.length;

  const visibleChats = useMemo(() => {
    const base = activeView === 'pinned' ? pinnedChats : chats;
    return searchChats(base, searchQuery, {
      platform: selectedPlatform,
      projectId: activeView === 'pinned' ? 'all' : selectedProject,
    });
  }, [chats, pinnedChats, activeView, searchQuery, selectedPlatform, selectedProject]);

  const paginatedChats = useMemo(
    () => visibleChats.slice(0, visibleCount),
    [visibleChats, visibleCount]
  );

  const exportProjectChats = useMemo(() => {
    if (!exportProject) return [];
    return chats.filter((c) => c.projectId === exportProject.id);
  }, [chats, exportProject]);

  const runClustering = useCallback(
    async (itemsToCluster: readonly ChatItem[]) => {
      if (itemsToCluster.length === 0) return;
      const result = await classifier.classifyBatch(itemsToCluster);
      await store.applyClassificationResult(result);
      await refreshFromStore();
      setStatusMessage(
        `Organized ${itemsToCluster.length} conversations into ${result.projects.length} projects locally.`
      );
    },
    [classifier, store, refreshFromStore]
  );

  const buildProjectDeltas = (
    beforeCounts: ReadonlyMap<string, number>,
    updatedChats: readonly ChatItem[],
    updatedProjects: readonly ProjectCluster[]
  ) => {
    const afterCounts = new Map<string, number>();
    for (const chat of updatedChats) {
      if (chat.projectId) {
        afterCounts.set(chat.projectId, (afterCounts.get(chat.projectId) ?? 0) + 1);
      }
    }

    const allProjectMap = new Map(updatedProjects.map((p) => [p.id, p]));
    const allIds = new Set([...beforeCounts.keys(), ...afterCounts.keys()]);
    const deltas: Array<{
      projectId: string;
      name: string;
      color?: string;
      delta: number;
      total: number;
    }> = [];

    for (const id of allIds) {
      const before = beforeCounts.get(id) ?? 0;
      const after = afterCounts.get(id) ?? 0;
      const diff = after - before;
      if (diff !== 0) {
        const proj = allProjectMap.get(id);
        deltas.push({
          projectId: id,
          name: proj?.name ?? id,
          color: proj?.color,
          delta: diff,
          total: after,
        });
      }
    }

    deltas.sort((a, b) => b.delta - a.delta);
    return deltas;
  };

  const handleApplyAiResult = async (result: BatchClassificationResult, count: number) => {
    const beforeCounts = new Map(projectCounts);

    const mergedProjects = new Map<string, ProjectCluster>(projects.map((p) => [p.id, p]));
    for (const proj of result.projects) {
      mergedProjects.set(proj.id, proj);
    }
    await store.applyClassificationResult({
      projects: Array.from(mergedProjects.values()),
      assignments: result.assignments,
    });

    const [updatedChats, updatedProjects] = await Promise.all([
      store.getAllChats(),
      store.getAllProjects(),
    ]);
    setChats(updatedChats);
    setProjects(updatedProjects);

    const deltas = buildProjectDeltas(beforeCounts, updatedChats, updatedProjects);
    setAiSortReport({
      label: `✨ Smart AI Sort moved ${count} conversation${count === 1 ? '' : 's'}`,
      deltas,
    });
    setStatusMessage(null);
  };

  const handleSaveProject = async (project: ProjectCluster) => {
    await store.upsertProjects([project]);
    await refreshFromStore();
    setStatusMessage(`Saved project "${project.name}".`);
  };

  const handleDeleteProject = async (projectId: string) => {
    await store.deleteProject(projectId);
    if (selectedProject === projectId) {
      setSelectedProject('all');
    }
    await refreshFromStore();
    setStatusMessage('Deleted project. Its chats remain in All Conversations.');
  };

  const handleToggleStar = async (chat: ChatItem) => {
    await store.updateChat({ ...chat, starred: !chat.starred });
    await refreshFromStore();
  };

  const handleMoveChatToProject = async (chat: ChatItem, nextProjectId: string) => {
    const updated: ChatItem = {
      ...chat,
      projectId: nextProjectId.length > 0 ? nextProjectId : undefined,
      locked: true,
    };
    await store.updateChat(updated);
    await refreshFromStore();
  };

  const handleAddTag = async (chat: ChatItem, rawTag: string) => {
    const cleaned = normalizeTag(rawTag);
    if (cleaned.length < 2) return;
    const nextTags = Array.from(new Set([...chat.tags, cleaned])).slice(0, 6);
    await store.updateChat({ ...chat, tags: nextTags, locked: true });
    setTagDraftByChat((prev) => ({ ...prev, [chat.id]: '' }));
    await refreshFromStore();
  };

  const handleRemoveTag = async (chat: ChatItem, tagToRemove: string) => {
    const nextTags = chat.tags.filter((t) => t !== tagToRemove);
    await store.updateChat({ ...chat, tags: nextTags, locked: true });
    await refreshFromStore();
  };

  const handleLoadDemo = async () => {
    setBusy(true);
    setErrorMessage(null);
    try {
      await store.upsertChats(DEMO_CHATS.map((c) => ({ ...c, tags: [...c.tags] })));
      const allChats = await store.getAllChats();
      await runClustering(allChats);
      setActiveView('chats');
      setSelectedProject('all');
      setSelectedPlatform('all');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load demo chats.');
    } finally {
      setBusy(false);
    }
  };

  const handleImportFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      let importedCount = 0;
      for (const file of Array.from(files)) {
        const text = await file.text();
        const parsed = parseChatExport(text);
        await store.upsertChats(parsed);
        importedCount += parsed.length;
      }
      const allChats = await store.getAllChats();
      await runClustering(allChats);
      setActiveView('chats');
      setStatusMessage(`Added ${importedCount} conversation(s) locally into your browser.`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not read that file. Supported: ChatGPT JSON, Claude JSON, Gemini JSON, or Markdown.'
      );
    } finally {
      setBusy(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleClearAll = async () => {
    setBusy(true);
    setErrorMessage(null);
    setMoreMenuOpen(false);
    try {
      await store.clearAll();
      await refreshFromStore();
      setActiveView('chats');
      setSelectedProject('all');
      setSelectedPlatform('all');
      setSearchQuery('');
      setStatusMessage('Cleared all local browser data.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickImportItems = async (items: ChatItem[]) => {
    setBusy(true);
    setErrorMessage(null);
    const beforeCounts = new Map(projectCounts);
    try {
      await store.upsertChats(items);
      const allChats = await store.getAllChats();
      const result = await classifier.classifyBatch(allChats);
      await store.applyClassificationResult(result);

      const [updatedChats, updatedProjects] = await Promise.all([
        store.getAllChats(),
        store.getAllProjects(),
      ]);
      setChats(updatedChats);
      setProjects(updatedProjects);
      setActiveView('chats');

      const deltas = buildProjectDeltas(beforeCounts, updatedChats, updatedProjects);
      setAiSortReport({
        label: `⚡ Instant Grab added ${items.length} conversation${items.length === 1 ? '' : 's'} with direct links`,
        deltas,
      });
      setStatusMessage(null);
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadBackup = () => {
    setMoreMenuOpen(false);
    const nowIso = new Date().toISOString();
    const payload = {
      app: 'chatshelf-backup',
      version: 1,
      exportedAt: nowIso,
      projects,
      chats,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chatshelf-backup-${nowIso.slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setLastBackupAt(nowIso);
    try {
      localStorage.setItem(BACKUP_STORAGE_KEY, nowIso);
    } catch {
      // Ignore storage errors
    }
    setStatusMessage(`Downloaded local backup (${chats.length} chats, ${projects.length} projects).`);
  };

  const handleRestoreBackup = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      const text = await files[0]!.text();
      const parsed = JSON.parse(text) as {
        app?: string;
        chats?: ChatItem[];
        projects?: ProjectCluster[];
      };
      if (parsed.app !== 'chatshelf-backup' || !Array.isArray(parsed.chats)) {
        throw new Error('Selected file is not a valid ChatShelf backup JSON.');
      }
      if (Array.isArray(parsed.projects)) {
        await store.upsertProjects(parsed.projects);
      }
      await store.upsertChats(parsed.chats);
      await refreshFromStore();
      setStatusMessage(`Restored ${parsed.chats.length} chat(s) from backup.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to restore backup.');
    } finally {
      setBusy(false);
      if (backupInputRef.current) {
        backupInputRef.current.value = '';
      }
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    void handleImportFiles(e.dataTransfer.files);
  };

  const currentProjectObj =
    activeView === 'chats' && selectedProject !== 'all'
      ? projectsById.get(selectedProject)
      : undefined;

  return (
    <div
      className="app-shell"
      onClick={() => moreMenuOpen && setMoreMenuOpen(false)}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            📚
          </div>
          <div>
            <div className="brand-name">ChatShelf</div>
            <div className="brand-sub">Your local AI library</div>
          </div>
          <span className="privacy-pill" title="All data lives only in your browser IndexedDB">
            Private · Local-only
          </span>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="search-trigger"
            onClick={() => setPaletteOpen(true)}
            title="Quick search (Ctrl+K)"
          >
            <span>Search chats…</span>
            <kbd className="kbd">Ctrl+K</kbd>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.md,.markdown,.txt"
            multiple
            hidden
            onChange={(e) => void handleImportFiles(e.target.files)}
          />
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
          >
            + Add Chats
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={() => setQuickImportOpen(true)}
            title="Grab sidebar chats in 5 seconds without waiting for export emails"
          >
            ⚡ Instant Grab
          </button>

          <input
            ref={backupInputRef}
            type="file"
            accept=".json"
            hidden
            onChange={(e) => void handleRestoreBackup(e.target.files)}
          />

          <button
            type="button"
            className="btn btn-ghost icon-btn"
            onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
          >
            {theme === 'light' ? '🌙' : '☀️'}
          </button>

          <div className="menu-wrapper" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="btn btn-ghost icon-btn"
              aria-label="More options"
              onClick={() => setMoreMenuOpen((o) => !o)}
            >
              ⋯
            </button>
            {moreMenuOpen && (
              <div className="dropdown-menu">
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    setGuideOpen(true);
                  }}
                >
                  How to get your files
                </button>
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    backupInputRef.current?.click();
                  }}
                >
                  Restore backup (.json)
                </button>
                {chats.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={handleDownloadBackup}
                    >
                      Download backup (.json)
                    </button>
                    <button
                      type="button"
                      className="dropdown-item"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        setPrivacyOpen(true);
                      }}
                    >
                      Inspect AI privacy payload
                    </button>
                    <button
                      type="button"
                      className="dropdown-item dropdown-item-danger"
                      disabled={busy}
                      onClick={() => void handleClearAll()}
                    >
                      Clear local data
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {isDragging && (
        <div className="drop-overlay">
          <div className="drop-card">
            Drop your ChatGPT, Claude, Gemini JSON or Markdown files here — stays 100% on your
            device.
          </div>
        </div>
      )}

      <div className="workspace">
        <aside className="sidebar">
          <div className="sidebar-section">
            <div className="sidebar-label">Browse</div>
            <button
              type="button"
              className={`nav-item ${
                activeView === 'chats' && selectedProject === 'all' ? 'nav-item-active' : ''
              }`}
              onClick={() => {
                setActiveView('chats');
                setSelectedProject('all');
              }}
            >
              <span>All Conversations</span>
              <span className="nav-count">{chats.length}</span>
            </button>

            <div className="pinned-nav-group">
              <div className="nav-item-row">
                <button
                  type="button"
                  className="pinned-chevron-btn"
                  aria-label={pinnedExpanded ? 'Collapse pinned chats' : 'Expand pinned chats'}
                  aria-expanded={pinnedExpanded}
                  onClick={() => setPinnedExpanded((open) => !open)}
                >
                  {pinnedExpanded ? '▾' : '▸'}
                </button>
                <button
                  type="button"
                  className={`nav-item ${activeView === 'pinned' ? 'nav-item-active' : ''}`}
                  onClick={() => setActiveView('pinned')}
                >
                  <span>★ Pinned</span>
                  <span className="nav-count">{pinnedCount}</span>
                </button>
              </div>
              {pinnedExpanded && (
                <div className="pinned-sublist">
                  {pinnedChats.length === 0 ? (
                    <div className="pinned-empty-note">No pinned chats yet</div>
                  ) : (
                    pinnedChats.map((chat) => (
                      <button
                        key={chat.id}
                        type="button"
                        className="pinned-subitem"
                        title={chat.title}
                        onClick={() => setPreviewChat(chat)}
                      >
                        <span className="pinned-subitem-title">{chat.title}</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              className={`nav-item ${activeView === 'insights' ? 'nav-item-active' : ''}`}
              onClick={() => setActiveView('insights')}
            >
              <span>Insights &amp; Crossovers</span>
            </button>
          </div>

          <div className="sidebar-section">
            <div className="sidebar-label-row">
              <div className="sidebar-label">Projects ({projects.length})</div>
              <button
                type="button"
                className="mini-btn"
                onClick={() => {
                  setEditingProject(null);
                  setProjectModalOpen(true);
                }}
              >
                + New
              </button>
            </div>
            {projects.length === 0 ? (
              <p className="sidebar-empty">Add chats or click + New to start organizing.</p>
            ) : (
              projects.map((project) => (
                <div key={project.id} className="nav-item-row">
                  <button
                    type="button"
                    className={`nav-item ${
                      activeView === 'chats' && selectedProject === project.id
                        ? 'nav-item-active'
                        : ''
                    }`}
                    onClick={() => {
                      setActiveView('chats');
                      setSelectedProject(project.id);
                    }}
                    title={project.description}
                  >
                    <span className="nav-item-left">
                      <span
                        className="project-dot"
                        style={{ backgroundColor: project.color ?? '#64748B' }}
                      />
                      <span className="nav-item-text">{project.name}</span>
                    </span>
                    <span className="nav-count">{projectCounts.get(project.id) ?? 0}</span>
                  </button>
                  <button
                    type="button"
                    className="nav-edit-btn"
                    title={`Edit ${project.name}`}
                    aria-label={`Edit ${project.name}`}
                    onClick={() => {
                      setEditingProject(project);
                      setProjectModalOpen(true);
                    }}
                  >
                    ✎
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="sidebar-section">
            <div className="sidebar-label">Source</div>
            <div className="chip-row">
              {PLATFORM_OPTIONS.map((platform) => (
                <button
                  key={platform}
                  type="button"
                  className={`chip ${selectedPlatform === platform ? 'chip-active' : ''}`}
                  onClick={() => setSelectedPlatform(platform)}
                >
                  {platform === 'all' ? 'All' : PLATFORM_LABELS[platform]}
                </button>
              ))}
            </div>
          </div>
        </aside>

        <main className="main-pane">
          {aiSortReport && (
            <div className="ai-report-card">
              <div className="ai-report-head">
                <strong>{aiSortReport.label}</strong>
                <button
                  type="button"
                  className="banner-close"
                  aria-label="Dismiss AI sort report"
                  onClick={() => setAiSortReport(null)}
                >
                  ×
                </button>
              </div>
              {aiSortReport.deltas.length === 0 ? (
                <p className="muted">All selected chats stayed in their existing projects.</p>
              ) : (
                <div className="delta-pill-row">
                  {aiSortReport.deltas.map((item) => (
                    <button
                      key={item.projectId}
                      type="button"
                      className={`delta-pill ${
                        item.delta > 0 ? 'delta-pill-pos' : 'delta-pill-neg'
                      }`}
                      onClick={() => {
                        setSelectedProject(item.projectId);
                        setActiveView('chats');
                      }}
                      title={`Jump to ${item.name} (${item.total} total)`}
                    >
                      <span
                        className="project-dot"
                        style={{ backgroundColor: item.color ?? '#64748B' }}
                      />
                      <span>{item.name}</span>
                      <span className="delta-num">
                        {item.delta > 0 ? `+${item.delta}` : item.delta}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {statusMessage && (
            <div className="banner banner-info">
              <span>{statusMessage}</span>
              <button
                type="button"
                className="banner-close"
                aria-label="Dismiss message"
                onClick={() => setStatusMessage(null)}
              >
                ×
              </button>
            </div>
          )}
          {errorMessage && (
            <div className="banner banner-error">
              <span>{errorMessage}</span>
              <button
                type="button"
                className="banner-close"
                aria-label="Dismiss error"
                onClick={() => setErrorMessage(null)}
              >
                ×
              </button>
            </div>
          )}

          {chats.length === 0 ? (
            <section className="hero-empty">
              <div className="hero-badge">100% Private · Stored Only in Your Browser</div>
              <h1>A calmer home for your AI conversations</h1>
              <p className="hero-desc">
                Drop your ChatGPT, Claude, Gemini, or Markdown files here to organize them into
                clean projects, explore topic crossovers, and export ready-to-use packs back into
                your favorite LLM.
              </p>

              <div className="hero-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-lg"
                  disabled={busy}
                  onClick={() => setQuickImportOpen(true)}
                >
                  ⚡ 5-Second Instant Grab
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-lg"
                  disabled={busy}
                  onClick={() => fileInputRef.current?.click()}
                >
                  + Add Export Files
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-lg"
                  disabled={busy}
                  onClick={() => void handleLoadDemo()}
                >
                  Try 12 Sample Chats
                </button>
              </div>

              <div className="feature-grid">
                <div className="feature-card">
                  <h3>All your LLMs, one calm shelf</h3>
                  <p>Works with ChatGPT, Claude, Gemini Takeout JSON, and Markdown notes.</p>
                </div>
                <div className="feature-card">
                  <h3>Bring categories back to your LLM</h3>
                  <p>Export any project as a clean .md pack for ChatGPT/Claude Projects or NotebookLM.</p>
                </div>
                <div className="feature-card">
                  <h3>Zero servers, zero lock-in</h3>
                  <p>Everything stays in browser IndexedDB. Instant Ctrl+K recall anytime.</p>
                </div>
              </div>
            </section>
          ) : activeView === 'insights' ? (
            <InsightsPanel
              chats={chats}
              projects={projects}
              onSelectProject={(projectId) => {
                setSelectedProject(projectId);
                setActiveView('chats');
              }}
              onSelectTag={(tag) => {
                setSearchQuery(tag);
                setSelectedProject('all');
                setActiveView('chats');
              }}
            />
          ) : (
            <>
              <div className="toolbar">
                <input
                  type="search"
                  className="inline-search"
                  placeholder="Filter by title, topic, or #tag…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={() => void runClustering(chats)}
                >
                  Quick Sort ({chats.length})
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() => setAiModalOpen(true)}
                >
                  ✨ Smart AI Sort
                </button>
              </div>

              {activeView === 'pinned' && (
                <div className="project-header">
                  <h2>★ Pinned Conversations</h2>
                  <p className="muted">Your starred chats for fast everyday reference.</p>
                </div>
              )}

              {currentProjectObj && (
                <div className="project-header-row">
                  <div className="project-header">
                    <h2>{currentProjectObj.name}</h2>
                    <p className="muted">{currentProjectObj.description}</p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setExportProject(currentProjectObj)}
                  >
                    Use in Your LLM (.md) ↗
                  </button>
                </div>
              )}

              <div className="chat-list">
                {visibleChats.length === 0 ? (
                  <div className="empty-filter">
                    {activeView === 'pinned'
                      ? 'No pinned conversations yet. Click ☆ on any chat card to pin it here.'
                      : 'No conversations match your current filter.'}
                  </div>
                ) : (
                  <>
                    <div className="list-meta-bar">
                      <span>
                        Showing {paginatedChats.length} of {visibleChats.length} conversation
                        {visibleChats.length === 1 ? '' : 's'}
                      </span>
                      <div className="backup-inline-bar">
                        <button
                          type="button"
                          className="backup-inline-btn"
                          onClick={handleDownloadBackup}
                          title="Download a local JSON snapshot of all chats, custom projects, tags, and pins"
                        >
                          ⬇ Back up your library
                        </button>
                        <span className="backup-status-text">
                          {lastBackupAt
                            ? `Backed up ${formatDate(lastBackupAt)}`
                            : 'Not backed up yet'}
                        </span>
                        <button
                          type="button"
                          className="storage-help-link"
                          aria-expanded={storageHelpOpen}
                          onClick={() => setStorageHelpOpen((open) => !open)}
                        >
                          What survives clearing browser data?
                        </button>
                      </div>
                    </div>

                    {storageHelpOpen && (
                      <div className="storage-help-card">
                        <div className="storage-help-head">
                          <strong>How your local storage works</strong>
                          <button
                            type="button"
                            className="banner-close"
                            aria-label="Close storage info"
                            onClick={() => setStorageHelpOpen(false)}
                          >
                            ×
                          </button>
                        </div>
                        <ul className="storage-help-list">
                          <li>
                            <strong>Survives:</strong> Page refreshes, closing your browser, and
                            restarting your computer (stored in browser IndexedDB).
                          </li>
                          <li>
                            <strong>Does NOT survive:</strong> Clearing your browser&apos;s{' '}
                            <em>Site data / Cookies &amp; cache</em> or switching devices.
                          </li>
                          <li>
                            <strong>Keep it safe:</strong> Click{' '}
                            <strong>⬇ Back up your library</strong> anytime to save a single{' '}
                            <code>.json</code> file containing 100% of your chats, custom projects,
                            tags, and pinned items—restore it anytime via{' '}
                            <button
                              type="button"
                              className="jump-link-btn"
                              onClick={() => backupInputRef.current?.click()}
                            >
                              Restore backup (.json)
                            </button>
                            .
                          </li>
                        </ul>
                      </div>
                    )}
                    {paginatedChats.map((chat) => {
                      const project = chat.projectId ? projectsById.get(chat.projectId) : undefined;
                      const isOrganizing = organizingChatId === chat.id;
                      const tagDraft = tagDraftByChat[chat.id] ?? '';

                      return (
                        <article key={chat.id} className="chat-card">
                          <div className="chat-card-top">
                            <div className="chat-card-meta">
                              <span className={`platform-dot-label platform-${chat.platform}`}>
                                <span className="dot" />
                                {PLATFORM_LABELS[chat.platform]}
                              </span>
                              {project && (
                                <span className="project-pill">
                                  <span
                                    className="project-dot"
                                    style={{ backgroundColor: project.color ?? '#64748B' }}
                                  />
                                  {project.name}
                                </span>
                              )}
                              <span className="chat-date">{formatDate(chat.createdAt)}</span>
                            </div>

                            <div className="card-actions">
                              <button
                                type="button"
                                className={`star-btn ${chat.starred ? 'star-btn-active' : ''}`}
                                title={chat.starred ? 'Unpin conversation' : 'Pin conversation'}
                                aria-label={chat.starred ? 'Unpin conversation' : 'Pin conversation'}
                                onClick={() => void handleToggleStar(chat)}
                              >
                                {chat.starred ? '★' : '☆'}
                              </button>

                              <button
                                type="button"
                                className="card-action-link"
                                onClick={() =>
                                  setOrganizingChatId((prev) => (prev === chat.id ? null : chat.id))
                                }
                              >
                                {isOrganizing ? 'Done' : 'Organize'}
                              </button>

                              {chat.url ? (
                                <a
                                  href={chat.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="jump-link"
                                >
                                  Open chat ↗
                                </a>
                              ) : (
                                <button
                                  type="button"
                                  className="jump-link-btn"
                                  onClick={() => setPreviewChat(chat)}
                                >
                                  Read preview
                                </button>
                              )}
                            </div>
                          </div>

                          <h3
                            className="chat-title chat-title-clickable"
                            onClick={() => setPreviewChat(chat)}
                          >
                            {chat.title}
                          </h3>
                          <p className="chat-summary">{chat.summary ?? chat.snippet}</p>

                          {!isOrganizing && chat.tags.length > 0 && (
                            <div className="tag-row">
                              {chat.tags.map((tag) => (
                                <button
                                  key={tag}
                                  type="button"
                                  className="tag-quiet"
                                  onClick={() => setSearchQuery(tag)}
                                >
                                  #{tag}
                                </button>
                              ))}
                            </div>
                          )}

                          {isOrganizing && (
                            <div className="organize-drawer">
                              <div className="organize-row">
                                <label className="organize-label">
                                  Project
                                  <select
                                    className="project-select"
                                    value={chat.projectId ?? ''}
                                    onChange={(e) =>
                                      void handleMoveChatToProject(chat, e.target.value)
                                    }
                                  >
                                    <option value="">Unassigned</option>
                                    {projects.map((p) => (
                                      <option key={p.id} value={p.id}>
                                        {p.name}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                {chat.locked && (
                                  <span className="locked-badge">Protected from auto-sort</span>
                                )}
                              </div>

                              <div className="tag-row">
                                {chat.tags.map((tag) => (
                                  <span key={tag} className="tag-chip">
                                    <span>#{tag}</span>
                                    <button
                                      type="button"
                                      className="tag-remove-btn"
                                      aria-label={`Remove tag ${tag}`}
                                      onClick={() => void handleRemoveTag(chat, tag)}
                                    >
                                      ×
                                    </button>
                                  </span>
                                ))}
                                <form
                                  className="tag-add-form"
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    void handleAddTag(chat, tagDraft);
                                  }}
                                >
                                  <input
                                    type="text"
                                    className="tag-add-input"
                                    placeholder="+ add tag"
                                    value={tagDraft}
                                    onChange={(e) =>
                                      setTagDraftByChat((prev) => ({
                                        ...prev,
                                        [chat.id]: e.target.value,
                                      }))
                                    }
                                  />
                                </form>
                              </div>
                            </div>
                          )}
                        </article>
                      );
                    })}

                    {visibleCount < visibleChats.length && (
                      <div className="load-more-row">
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                        >
                          Show {Math.min(PAGE_SIZE, visibleChats.length - visibleCount)} more (
                          {visibleChats.length - visibleCount} remaining)
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </>
          )}
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onSelectChat={(chat) => setPreviewChat(chat)}
        chats={chats}
        projectsById={projectsById}
      />

      <PrivacyPreviewModal
        open={privacyOpen}
        onClose={() => setPrivacyOpen(false)}
        chats={chats}
      />

      <ExportGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />

      <ProjectManagerModal
        open={projectModalOpen}
        editingProject={editingProject}
        onClose={() => setProjectModalOpen(false)}
        onSave={handleSaveProject}
        onDelete={handleDeleteProject}
      />

      <ChatPreviewModal
        chat={previewChat}
        project={previewChat?.projectId ? projectsById.get(previewChat.projectId) : undefined}
        onClose={() => setPreviewChat(null)}
      />

      <ProjectExportModal
        project={exportProject}
        chats={exportProjectChats}
        onClose={() => setExportProject(null)}
      />

      <AiClusteringModal
        open={aiModalOpen}
        chats={chats}
        projects={projects}
        onClose={() => setAiModalOpen(false)}
        onApplyResult={handleApplyAiResult}
      />

      <QuickImportModal
        open={quickImportOpen}
        onClose={() => setQuickImportOpen(false)}
        onImportItems={handleQuickImportItems}
      />
    </div>
  );
}

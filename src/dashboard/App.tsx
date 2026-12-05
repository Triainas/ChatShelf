import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MockBatchClassifier } from '../classifier/mock-classifier.ts';
import type { ChatItem, Platform, ProjectCluster } from '../core/models.ts';
import { DEMO_CHATS } from '../data/demo-chats.ts';
import { parseChatExport } from '../importers/index.ts';
import { searchChats } from '../search/index.ts';
import { createLocalChatStore } from '../storage/index.ts';
import { CommandPalette } from './components/CommandPalette.tsx';
import { ExportGuideModal } from './components/ExportGuideModal.tsx';
import { PrivacyPreviewModal } from './components/PrivacyPreviewModal.tsx';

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

export function App() {
  const store = useMemo(() => createLocalChatStore(), []);
  const classifier = useMemo(() => new MockBatchClassifier(), []);

  const [chats, setChats] = useState<ChatItem[]>([]);
  const [projects, setProjects] = useState<ProjectCluster[]>([]);
  const [selectedProject, setSelectedProject] = useState<string>('all');
  const [selectedPlatform, setSelectedPlatform] = useState<Platform | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const visibleChats = useMemo(
    () =>
      searchChats(chats, searchQuery, {
        platform: selectedPlatform,
        projectId: selectedProject,
      }),
    [chats, searchQuery, selectedPlatform, selectedProject]
  );

  const runClustering = useCallback(
    async (itemsToCluster: readonly ChatItem[]) => {
      if (itemsToCluster.length === 0) return;
      const result = await classifier.classifyBatch(itemsToCluster);
      await store.applyClassificationResult(result);
      await refreshFromStore();
      setStatusMessage(
        `Clustered ${itemsToCluster.length} chats into ${result.projects.length} smart projects locally.`
      );
    },
    [classifier, store, refreshFromStore]
  );

  const handleLoadDemo = async () => {
    setBusy(true);
    setErrorMessage(null);
    try {
      await store.upsertChats(DEMO_CHATS.map((c) => ({ ...c, tags: [...c.tags] })));
      const allChats = await store.getAllChats();
      await runClustering(allChats);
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
      setStatusMessage(
        `Imported ${importedCount} chat(s) locally into IndexedDB and updated project clusters.`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not parse file. Supported formats: ChatGPT JSON, Claude JSON, Gemini JSON, or Markdown.'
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
    try {
      await store.clearAll();
      await refreshFromStore();
      setSelectedProject('all');
      setSelectedPlatform('all');
      setSearchQuery('');
      setStatusMessage('Cleared all local IndexedDB data.');
    } finally {
      setBusy(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    void handleImportFiles(e.dataTransfer.files);
  };

  return (
    <div
      className="app-shell"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      <header className="topbar">
        <div className="brand">
          <div className="brand-logo" aria-hidden="true">
            CS
          </div>
          <div>
            <div className="brand-name">ChatShelf</div>
            <div className="brand-sub">Local-First Cross-LLM Organizer</div>
          </div>
          <span className="privacy-pill">100% Local · IndexedDB</span>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="search-trigger"
            onClick={() => setPaletteOpen(true)}
            title="Open quick search (Ctrl+K)"
          >
            <span>Quick jump...</span>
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
            Import Export
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setGuideOpen(true)}
          >
            How to Export
          </button>

          {chats.length > 0 && (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setPrivacyOpen(true)}
              >
                Inspect AI Payload
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={busy}
                onClick={() => void handleClearAll()}
              >
                Clear Local Data
              </button>
            </>
          )}
        </div>
      </header>

      {isDragging && (
        <div className="drop-overlay">
          <div className="drop-card">
            Drop ChatGPT, Claude, Gemini JSON or Markdown exports here — processed 100% locally.
          </div>
        </div>
      )}

      <div className="workspace">
        <aside className="sidebar">
          <div className="sidebar-section">
            <div className="sidebar-label">Library</div>
            <button
              type="button"
              className={`nav-item ${selectedProject === 'all' ? 'nav-item-active' : ''}`}
              onClick={() => setSelectedProject('all')}
            >
              <span>All Conversations</span>
              <span className="nav-count">{chats.length}</span>
            </button>
          </div>

          <div className="sidebar-section">
            <div className="sidebar-label">Smart Projects ({projects.length})</div>
            {projects.length === 0 ? (
              <p className="sidebar-empty">Import chats or load demo data to generate clusters.</p>
            ) : (
              projects.map((project) => (
                <button
                  key={project.id}
                  type="button"
                  className={`nav-item ${selectedProject === project.id ? 'nav-item-active' : ''}`}
                  onClick={() => setSelectedProject(project.id)}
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
              ))
            )}
          </div>

          <div className="sidebar-section">
            <div className="sidebar-label">Platform</div>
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
          {statusMessage && <div className="banner banner-info">{statusMessage}</div>}
          {errorMessage && <div className="banner banner-error">{errorMessage}</div>}

          {chats.length === 0 ? (
            <section className="hero-empty">
              <div className="hero-badge">Zero Backend · Runs Entirely in Your Browser</div>
              <h1>Organize ChatGPT, Claude &amp; Gemini in Seconds</h1>
              <p className="hero-desc">
                Drop your exported <code>conversations.json</code> or Markdown files below.
                ChatShelf clusters them into smart projects with tags, 1-line summaries, and instant{' '}
                <kbd className="kbd">Ctrl+K</kbd> jump-back links—without uploading your chat
                history to any server.
              </p>

              <div className="hero-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-lg"
                  disabled={busy}
                  onClick={() => void handleLoadDemo()}
                >
                  Load 12 Demo Chats
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-lg"
                  disabled={busy}
                  onClick={() => fileInputRef.current?.click()}
                >
                  Import Your JSON / Markdown
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-lg"
                  onClick={() => setGuideOpen(true)}
                >
                  Where to Find My Files?
                </button>
              </div>

              <div className="feature-grid">
                <div className="feature-card">
                  <h3>1. Multi-Platform Adapters</h3>
                  <p>Auto-detects ChatGPT, Claude, Gemini JSON, and Markdown exports.</p>
                </div>
                <div className="feature-card">
                  <h3>2. Minimal-Metadata Clustering</h3>
                  <p>Only titles &amp; 280-char snippets are used for clustering—never full logs.</p>
                </div>
                <div className="feature-card">
                  <h3>3. Instant Ctrl+K Jump-Back</h3>
                  <p>Preserves original conversation URLs and timestamps for fast recall.</p>
                </div>
              </div>
            </section>
          ) : (
            <>
              <div className="toolbar">
                <input
                  type="search"
                  className="inline-search"
                  placeholder="Filter visible chats by title, tag, or summary..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={() => void runClustering(chats)}
                >
                  Re-Cluster ({chats.length})
                </button>
              </div>

              {selectedProject !== 'all' && projectsById.get(selectedProject) && (
                <div className="project-header">
                  <h2>{projectsById.get(selectedProject)?.name}</h2>
                  <p className="muted">{projectsById.get(selectedProject)?.description}</p>
                </div>
              )}

              <div className="chat-list">
                {visibleChats.length === 0 ? (
                  <div className="empty-filter">No conversations match your current filter.</div>
                ) : (
                  visibleChats.map((chat) => {
                    const project = chat.projectId ? projectsById.get(chat.projectId) : undefined;
                    return (
                      <article key={chat.id} className="chat-card">
                        <div className="chat-card-header">
                          <div className="chat-card-meta">
                            <span className={`platform-badge platform-${chat.platform}`}>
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

                          {chat.url && (
                            <a
                              href={chat.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="jump-link"
                            >
                              Jump back ↗
                            </a>
                          )}
                        </div>

                        <h3 className="chat-title">{chat.title}</h3>
                        <p className="chat-summary">{chat.summary ?? chat.snippet}</p>

                        {chat.tags.length > 0 && (
                          <div className="tag-row">
                            {chat.tags.map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                className="tag-pill"
                                onClick={() => setSearchQuery(tag)}
                                title={`Filter by #${tag}`}
                              >
                                #{tag}
                              </button>
                            ))}
                          </div>
                        )}
                      </article>
                    );
                  })
                )}
              </div>
            </>
          )}
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        chats={chats}
        projectsById={projectsById}
      />

      <PrivacyPreviewModal
        open={privacyOpen}
        onClose={() => setPrivacyOpen(false)}
        chats={chats}
      />

      <ExportGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
      />
    </div>
  );
}

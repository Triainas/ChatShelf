import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChatItem, ProjectCluster } from '../../core/models.ts';
import { searchChats } from '../../search/index.ts';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onSelectChat: (chat: ChatItem) => void;
  chats: readonly ChatItem[];
  projectsById: ReadonlyMap<string, ProjectCluster>;
}

const PLATFORM_LABELS: Record<ChatItem['platform'], string> = {
  chatgpt: 'ChatGPT',
  claude: 'Claude',
  gemini: 'Gemini',
  other: 'Other',
};

export function CommandPalette({
  open,
  onClose,
  onSelectChat,
  chats,
  projectsById,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const results = useMemo(() => searchChats(chats, query).slice(0, 10), [chats, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!open) return null;

  const handleOpenChat = (chat: ChatItem | undefined) => {
    if (!chat) return;
    onClose();
    onSelectChat(chat);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        results.length > 0 ? (prev - 1 + results.length) % results.length : 0
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      handleOpenChat(results[selectedIndex]);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="palette-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Quick search conversations"
      >
        <div className="palette-input-row">
          <span className="palette-icon" aria-hidden="true">
            ⌘
          </span>
          <input
            ref={inputRef}
            type="text"
            className="palette-input"
            placeholder="Jump to any chat by title, tag, summary, or platform..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
          />
          <kbd className="kbd">Esc</kbd>
        </div>

        <div className="palette-results">
          {results.length === 0 ? (
            <div className="palette-empty">No matching local conversations found.</div>
          ) : (
            results.map((chat, idx) => {
              const project = chat.projectId ? projectsById.get(chat.projectId) : undefined;
              const isSelected = idx === selectedIndex;

              return (
                <button
                  key={chat.id}
                  type="button"
                  className={`palette-item ${isSelected ? 'palette-item-active' : ''}`}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => handleOpenChat(chat)}
                >
                  <div className="palette-item-top">
                    <span className={`platform-badge platform-${chat.platform}`}>
                      {PLATFORM_LABELS[chat.platform]}
                    </span>
                    <span className="palette-item-title">{chat.title}</span>
                    {project && (
                      <span className="project-pill">
                        <span
                          className="project-dot"
                          style={{ backgroundColor: project.color ?? '#64748B' }}
                        />
                        {project.name}
                      </span>
                    )}
                  </div>
                  <div className="palette-item-sub">{chat.summary ?? chat.snippet}</div>
                </button>
              );
            })
          )}
        </div>

        <div className="palette-footer">
          <span>
            <kbd className="kbd">↑</kbd> <kbd className="kbd">↓</kbd> navigate
          </span>
          <span>
            <kbd className="kbd">Enter</kbd> jump back to chat
          </span>
          <span>100% local index</span>
        </div>
      </div>
    </div>
  );
}

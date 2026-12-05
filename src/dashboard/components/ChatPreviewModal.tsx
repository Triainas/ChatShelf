import { useState } from 'react';
import type { ChatItem, ProjectCluster } from '../../core/models.ts';

interface ChatPreviewModalProps {
  chat: ChatItem | null;
  project?: ProjectCluster;
  onClose: () => void;
}

const PLATFORM_LABELS: Record<ChatItem['platform'], string> = {
  chatgpt: 'ChatGPT',
  claude: 'Claude',
  gemini: 'Gemini',
  other: 'Other',
};

function getSearchPhrase(title: string): string {
  return title
    .replace(/…$/, '')
    .trim()
    .split(/\s+/)
    .slice(0, 7)
    .join(' ');
}

export function ChatPreviewModal({ chat, project, onClose }: ChatPreviewModalProps) {
  const [copied, setCopied] = useState(false);

  if (!chat) return null;

  const phrase = getSearchPhrase(chat.title);

  const handleCopyAndOpenGemini = async () => {
    try {
      await navigator.clipboard.writeText(phrase);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard may be blocked in some contexts; still open Gemini.
    }
    window.open('https://gemini.google.com/app', '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="guide-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={chat.title}
      >
        <div className="privacy-header">
          <div>
            <div className="chat-card-meta" style={{ marginBottom: 8 }}>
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
              <span className="chat-date">{chat.createdAt.slice(0, 10)}</span>
            </div>
            <h2>{chat.title}</h2>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="reader-body">
          <div className="reader-section">
            <div className="reader-label">Prompt / Summary</div>
            <p className="reader-text">{chat.snippet || chat.summary}</p>
          </div>

          {chat.previewText && (
            <div className="reader-section">
              <div className="reader-label">Saved Local Excerpt</div>
              <div className="reader-excerpt">{chat.previewText}</div>
            </div>
          )}

          {!chat.url && chat.platform === 'gemini' && (
            <div className="reader-note">
              <strong>Why isn&apos;t there a direct link?</strong> Google Takeout&apos;s{' '}
              <code>MyActivity.json</code> does not include Gemini&apos;s private conversation ID.
              Use the button below to copy the search phrase (<code>{phrase}</code>) and paste it
              into Gemini&apos;s search bar to jump straight to it.
            </div>
          )}
        </div>

        <div className="guide-actions" style={{ marginTop: 18 }}>
          {chat.url ? (
            <a
              href={chat.url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary"
              style={{ textDecoration: 'none' }}
            >
              Open Original Chat ↗
            </a>
          ) : chat.platform === 'gemini' ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void handleCopyAndOpenGemini()}
            >
              {copied ? 'Copied! Opening Gemini…' : 'Copy Search Phrase & Open Gemini ↗'}
            </button>
          ) : null}
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

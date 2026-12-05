import { useState } from 'react';
import type { ChatItem } from '../../core/models.ts';
import { parseChatExport } from '../../importers/index.ts';

interface QuickImportModalProps {
  open: boolean;
  onClose: () => void;
  onImportItems: (items: ChatItem[]) => Promise<void>;
}

type TabMode = 'sidebar' | 'single';

/**
 * Transparent, zero-network 10-line snippet that reads ONLY visible sidebar chat links
 * on chatgpt.com, claude.ai, or gemini.google.com and copies a clean JSON payload.
 */
const SIDEBAR_GRAB_SNIPPET = `(() => {
  const seen = new Set();
  const items = [...document.querySelectorAll('a[href]')].reduce((acc, a) => {
    const href = a.href || '';
    const ok = /(?:chatgpt\\.com|chat\\.openai\\.com)\\/(?:.*\\/)?c\\/[a-zA-Z0-9_-]+|claude\\.ai\\/chat\\/[a-zA-Z0-9_-]+|gemini\\.google\\.com\\/app\\/[a-zA-Z0-9_-]{6,}/.test(href);
    const title = (a.getAttribute('title') || a.innerText || a.getAttribute('aria-label') || a.textContent || '').replace(/\\s+/g, ' ').trim();
    if (ok && title.length > 1 && !seen.has(href)) {
      seen.add(href);
      acc.push({ title, url: href });
    }
    return acc;
  }, []);
  const out = JSON.stringify({ source: 'chatshelf-quick-capture', items }, null, 2);
  copy(out);
  console.log('ChatShelf: copied ' + items.length + ' chats to clipboard! Paste into ChatShelf.');
})();`;

export function QuickImportModal({ open, onClose, onImportItems }: QuickImportModalProps) {
  const [tab, setTab] = useState<TabMode>('sidebar');
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const [pastedJson, setPastedJson] = useState('');
  const [singleUrl, setSingleUrl] = useState('');
  const [singleTitle, setSingleTitle] = useState('');
  const [singleNote, setSingleNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(SIDEBAR_GRAB_SNIPPET);
      setCopiedSnippet(true);
      setTimeout(() => setCopiedSnippet(false), 2500);
    } catch {
      setError('Could not access clipboard—select and copy the snippet manually.');
    }
  };

  const handleImportPasted = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const items = parseChatExport(pastedJson);
      if (items.length === 0) {
        setError('No chats found in the pasted JSON. Make sure your sidebar was visible.');
        return;
      }
      await onImportItems(items);
      setPastedJson('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid JSON pasted.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddSingle = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        source: 'chatshelf-quick-capture',
        items: [
          {
            title: singleTitle.trim(),
            url: singleUrl.trim(),
            snippet: singleNote.trim() || singleTitle.trim(),
          },
        ],
      };
      const items = parseChatExport(payload);
      await onImportItems(items);
      setSingleUrl('');
      setSingleTitle('');
      setSingleNote('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add chat.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="guide-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Zero-Wait Instant Import"
      >
        <div className="privacy-header">
          <div>
            <h2>⚡ Instant Import (No Waiting for Export Emails)</h2>
            <p className="muted">
              ChatGPT and Google Takeout can take hours to email your full export. Use this
              zero-wait shortcut to grab your visible sidebar titles and{' '}
              <strong>real direct jump-back links</strong> (including Gemini!) in 5 seconds—zero
              login tokens, zero servers.
            </p>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="guide-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'sidebar'}
            className={`guide-tab ${tab === 'sidebar' ? 'guide-tab-active' : ''}`}
            onClick={() => {
              setTab('sidebar');
              setError(null);
            }}
          >
            5-Second Sidebar Grab
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'single'}
            className={`guide-tab ${tab === 'single' ? 'guide-tab-active' : ''}`}
            onClick={() => {
              setTab('single');
              setError(null);
            }}
          >
            Add Single Chat Link
          </button>
        </div>

        {tab === 'sidebar' ? (
          <div className="guide-body">
            <ol className="guide-steps">
              <li>
                Open <strong>ChatGPT</strong>, <strong>Claude</strong>, or <strong>Gemini</strong>{' '}
                and scroll your sidebar slightly to load recent chats.
              </li>
              <li>
                Open DevTools Console (<kbd className="kbd">F12</kbd> → <strong>Console</strong>),
                paste the transparent 10-line snippet below, and press <kbd className="kbd">Enter</kbd>.
                It copies only visible chat titles &amp; URLs to your clipboard.
              </li>
              <li>Paste the copied JSON into the box below and click <strong>Add to Shelf</strong>.</li>
            </ol>

            <div className="guide-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void handleCopySnippet()}
              >
                {copiedSnippet ? 'Copied Snippet ✓' : 'Copy 10-Line Sidebar Snippet'}
              </button>
            </div>

            <details className="guide-preview-details">
              <summary>Inspect the exact 10-line snippet (100% transparent, no network calls)</summary>
              <pre className="code-preview">{SIDEBAR_GRAB_SNIPPET}</pre>
            </details>

            <form className="project-form" onSubmit={(e) => void handleImportPasted(e)}>
              <label className="form-field">
                <span>Paste copied JSON here</span>
                <textarea
                  className="inline-search"
                  rows={4}
                  placeholder='{"source": "chatshelf-quick-capture", "items": [...]}'
                  value={pastedJson}
                  onChange={(e) => setPastedJson(e.target.value)}
                  required
                />
              </label>
              {error && <div className="banner banner-error">{error}</div>}
              <div className="project-form-footer">
                <span className="muted">Stored only in your browser IndexedDB</span>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={saving || pastedJson.trim().length < 10}
                >
                  {saving ? 'Adding…' : 'Add to Shelf'}
                </button>
              </div>
            </form>
          </div>
        ) : (
          <form className="project-form" onSubmit={(e) => void handleAddSingle(e)}>
            <label className="form-field">
              <span>Chat URL</span>
              <input
                type="url"
                className="inline-search"
                placeholder="https://chatgpt.com/c/... or https://gemini.google.com/app/..."
                value={singleUrl}
                onChange={(e) => setSingleUrl(e.target.value)}
                required
              />
            </label>
            <label className="form-field">
              <span>Title</span>
              <input
                type="text"
                className="inline-search"
                placeholder="e.g., Cold Brew Brand Naming Ideas"
                value={singleTitle}
                onChange={(e) => setSingleTitle(e.target.value)}
                required
              />
            </label>
            <label className="form-field">
              <span>Short Note (optional)</span>
              <input
                type="text"
                className="inline-search"
                placeholder="1-line reminder of what you decided in this chat"
                value={singleNote}
                onChange={(e) => setSingleNote(e.target.value)}
              />
            </label>
            {error && <div className="banner banner-error">{error}</div>}
            <div className="project-form-footer">
              <span className="muted">Platform is detected automatically from URL</span>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving || singleTitle.trim().length === 0 || singleUrl.trim().length === 0}
              >
                {saving ? 'Saving…' : 'Save Chat Link'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

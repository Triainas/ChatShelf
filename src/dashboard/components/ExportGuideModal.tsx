import { useState } from 'react';
import type { Platform } from '../../core/models.ts';

interface ExportGuideModalProps {
  open: boolean;
  onClose: () => void;
}

interface GuideEntry {
  id: Platform;
  label: string;
  fileHint: string;
  settingsUrl?: string;
  settingsLabel?: string;
  steps: string[];
  sampleFilename: string;
  sampleMime: string;
  sampleContent: string;
}

const GUIDES: readonly GuideEntry[] = [
  {
    id: 'chatgpt',
    label: 'ChatGPT',
    fileHint: 'conversations.json (inside the downloaded .zip)',
    settingsUrl: 'https://chatgpt.com/#settings/DataControls',
    settingsLabel: 'Open ChatGPT Data Controls ↗',
    steps: [
      'Open ChatGPT and click your profile icon (bottom-left) → Settings → Data Controls.',
      'Click "Export data" → "Confirm export". OpenAI will email you a download link (usually within a few minutes).',
      'Download and unzip the archive, then find the file named conversations.json.',
      'Drag and drop conversations.json directly into ChatShelf (or click "Import Export").',
    ],
    sampleFilename: 'sample-chatgpt-conversations.json',
    sampleMime: 'application/json',
    sampleContent: JSON.stringify(
      [
        {
          id: 'sample-gpt-1',
          title: 'React State Management Comparison',
          create_time: 1733356800,
          mapping: {
            n1: {
              message: {
                author: { role: 'user' },
                create_time: 1733356801,
                content: {
                  parts: [
                    'Compare React Context, Zustand, and local component state for a small browser dashboard.',
                  ],
                },
              },
            },
          },
        },
      ],
      null,
      2
    ),
  },
  {
    id: 'claude',
    label: 'Claude',
    fileHint: 'conversations.json (inside the downloaded .zip)',
    settingsUrl: 'https://claude.ai/settings/data-privacy-controls',
    settingsLabel: 'Open Claude Privacy Settings ↗',
    steps: [
      'Open Claude and click your initials/profile (bottom-left) → Settings → Privacy.',
      'Click "Export Data". Anthropic will email you a link to download your export archive.',
      'Unzip the archive and locate conversations.json.',
      'Drag and drop conversations.json into ChatShelf—it auto-detects Claude format and preserves jump-back links.',
    ],
    sampleFilename: 'sample-claude-conversations.json',
    sampleMime: 'application/json',
    sampleContent: JSON.stringify(
      [
        {
          uuid: 'sample-claude-1',
          name: 'SQLite vs IndexedDB for Local-First Apps',
          created_at: '2026-12-04T10:00:00Z',
          chat_messages: [
            {
              sender: 'human',
              text: 'When should a browser extension use IndexedDB directly vs SQLite WASM for storing 2,000 chat metadata records?',
            },
          ],
        },
      ],
      null,
      2
    ),
  },
  {
    id: 'gemini',
    label: 'Gemini',
    fileHint: 'MyActivity.json (inside Takeout/My Activity/Gemini Apps/)',
    settingsUrl: 'https://takeout.google.com/',
    settingsLabel: 'Open Google Takeout ↗',
    steps: [
      'Go to takeout.google.com and click "Deselect all" at the top.',
      'Scroll down to "My Activity" and check its box. (Skip the separate "Gemini" checkbox unless you also want your Gems.)',
      'Underneath "My Activity", click "All activity data included".',
      'In the pop-up menu, click "Deselect all", scroll down to select "Gemini Apps", and click OK.',
      'Click "Multiple formats" under "My Activity" and switch the format from HTML to JSON (required for ChatShelf to parse and search it).',
      'Click "Next step", choose your delivery method and file size (pick 50 GB so Google does not split your archive into multiple .zip parts), and click "Create export".',
      'Once downloaded and unzipped, drag and drop the exported .json file into ChatShelf.',
    ],
    sampleFilename: 'sample-gemini-export.json',
    sampleMime: 'application/json',
    sampleContent: JSON.stringify(
      {
        conversations: [
          {
            id: 'sample-gem-1',
            title: 'TypeScript Strict Mode Checklist',
            createTime: '2026-12-03T16:30:00Z',
            turns: [
              {
                role: 'user',
                parts: [
                  {
                    text: 'Give me a practical checklist for enabling strict and noUncheckedIndexedAccess in an existing TypeScript repo.',
                  },
                ],
              },
            ],
          },
        ],
      },
      null,
      2
    ),
  },
  {
    id: 'other',
    label: 'Markdown (.md)',
    fileHint: 'Any .md export (separate multiple chats with ===)',
    steps: [
      'Export any chat as Markdown from browser clippers, Obsidian, or custom tools.',
      'Optional: include YAML frontmatter (title, platform, url, createdAt, tags) at the top so jump-back links and dates stay intact.',
      'To import multiple chats in one .md file, separate each conversation with a line containing ===.',
      'Drag and drop the .md file into ChatShelf.',
    ],
    sampleFilename: 'sample-chats.md',
    sampleMime: 'text/markdown',
    sampleContent: `---
id: sample-md-1
title: Launching an Open-Source MVP on Reddit
platform: claude
url: https://claude.ai/chat/sample-md-1
createdAt: 2026-12-05T09:00:00Z
tags: [launch, product]
---

# Launching an Open-Source MVP on Reddit

**User**: What makes a "Show-and-Tell" post on r/SideProject or r/LocalLLaMA genuinely helpful instead of spammy?
`,
  },
];

function triggerSampleDownload(guide: GuideEntry): void {
  const blob = new Blob([guide.sampleContent], { type: guide.sampleMime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = guide.sampleFilename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function ExportGuideModal({ open, onClose }: ExportGuideModalProps) {
  const [activeTab, setActiveTab] = useState<Platform>('chatgpt');

  if (!open) return null;

  const activeGuide = GUIDES.find((g) => g.id === activeTab) ?? GUIDES[0]!;

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="guide-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="How to export chats from each LLM"
      >
        <div className="privacy-header">
          <div>
            <h2>How to Export Your Chats</h2>
            <p className="muted">
              Find your JSON or Markdown export in 30 seconds. Files are parsed 100% locally in your
              browser and never uploaded.
            </p>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="guide-tabs" role="tablist">
          {GUIDES.map((guide) => (
            <button
              key={guide.id}
              type="button"
              role="tab"
              aria-selected={activeGuide.id === guide.id}
              className={`guide-tab ${activeGuide.id === guide.id ? 'guide-tab-active' : ''}`}
              onClick={() => setActiveTab(guide.id)}
            >
              {guide.label}
            </button>
          ))}
        </div>

        <div className="guide-body">
          <div className="guide-file-hint">
            <span className="muted">File to drop into ChatShelf:</span>{' '}
            <code>{activeGuide.fileHint}</code>
          </div>

          <ol className="guide-steps">
            {activeGuide.steps.map((step, index) => (
              <li key={index}>{step}</li>
            ))}
          </ol>

          <div className="guide-actions">
            {activeGuide.settingsUrl && activeGuide.settingsLabel && (
              <a
                href={activeGuide.settingsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
                style={{ textDecoration: 'none' }}
              >
                {activeGuide.settingsLabel}
              </a>
            )}
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => triggerSampleDownload(activeGuide)}
            >
              Download Sample {activeGuide.label} File
            </button>
          </div>

          <details className="guide-preview-details">
            <summary>Preview expected {activeGuide.label} file format</summary>
            <pre className="code-preview">{activeGuide.sampleContent}</pre>
          </details>
        </div>
      </div>
    </div>
  );
}

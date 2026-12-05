import { useMemo, useState } from 'react';
import {
  buildProjectContextPrompt,
  buildProjectExportMarkdown,
} from '../../analytics/index.ts';
import type { ChatItem, ProjectCluster } from '../../core/models.ts';

interface ProjectExportModalProps {
  project: ProjectCluster | null;
  chats: readonly ChatItem[];
  onClose: () => void;
}

type TargetPlatform = 'chatgpt' | 'claude' | 'gemini' | 'notebooklm';

const TARGET_GUIDES: Record<
  TargetPlatform,
  { label: string; steps: string[]; url: string; urlLabel: string }
> = {
  chatgpt: {
    label: 'ChatGPT Projects',
    url: 'https://chatgpt.com/',
    urlLabel: 'Open ChatGPT ↗',
    steps: [
      'Click "Download Project Pack (.md)" below to save this category as one clean Markdown file.',
      'In ChatGPT, click "New project" in the left sidebar and give it the same name.',
      'Open "Project files" → upload the downloaded .md file (and optionally paste the copied Project Prompt into Instructions).',
    ],
  },
  claude: {
    label: 'Claude Projects',
    url: 'https://claude.ai/projects',
    urlLabel: 'Open Claude Projects ↗',
    steps: [
      'Click "Download Project Pack (.md)" below.',
      'In Claude, go to Projects → "+ New Project" and name it after this category.',
      'Drag the .md file into "Project Knowledge" — Claude can now reference all your organized chats.',
    ],
  },
  gemini: {
    label: 'Gemini Gems',
    url: 'https://gemini.google.com/gems/create',
    urlLabel: 'Create a Gemini Gem ↗',
    steps: [
      'Click "Download Project Pack (.md)" and "Copy Project Prompt" below.',
      'Open Gemini → Gem manager → New Gem.',
      'Paste the Project Prompt into Instructions and attach the .md file under Knowledge.',
    ],
  },
  notebooklm: {
    label: 'Google NotebookLM',
    url: 'https://notebooklm.google.com/',
    urlLabel: 'Open NotebookLM ↗',
    steps: [
      'Click "Download Project Pack (.md)" below.',
      'Open NotebookLM → Create new notebook → Upload source → pick the .md file.',
      'Instantly generate summaries, study guides, quizzes, or Audio Overviews from your past chats!',
    ],
  },
};

export function ProjectExportModal({ project, chats, onClose }: ProjectExportModalProps) {
  const [target, setTarget] = useState<TargetPlatform>('chatgpt');
  const [copied, setCopied] = useState(false);

  const markdown = useMemo(
    () => (project ? buildProjectExportMarkdown(project, chats) : ''),
    [project, chats]
  );

  const contextPrompt = useMemo(
    () => (project ? buildProjectContextPrompt(project, chats) : ''),
    [project, chats]
  );

  if (!project) return null;

  const activeGuide = TARGET_GUIDES[target];

  const handleDownload = () => {
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.id}-project-pack.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(contextPrompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="guide-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`Use ${project.name} in your LLM`}
      >
        <div className="privacy-header">
          <div>
            <h2>Use &ldquo;{project.name}&rdquo; in Your LLM</h2>
            <p className="muted">
              Bring these {chats.length} organized chat{chats.length === 1 ? '' : 's'} back into
              ChatGPT, Claude, Gemini, or NotebookLM as a reusable knowledge pack—no brittle
              automation required.
            </p>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="guide-actions" style={{ marginBottom: 16 }}>
          <button type="button" className="btn btn-primary" onClick={handleDownload}>
            Download Project Pack (.md)
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => void handleCopyPrompt()}>
            {copied ? 'Copied Project Prompt ✓' : 'Copy Project Prompt'}
          </button>
        </div>

        <div className="guide-tabs" role="tablist">
          {(Object.keys(TARGET_GUIDES) as TargetPlatform[]).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={target === key}
              className={`guide-tab ${target === key ? 'guide-tab-active' : ''}`}
              onClick={() => setTarget(key)}
            >
              {TARGET_GUIDES[key].label}
            </button>
          ))}
        </div>

        <div className="guide-body">
          <ol className="guide-steps">
            {activeGuide.steps.map((step, idx) => (
              <li key={idx}>{step}</li>
            ))}
          </ol>

          <div className="guide-actions">
            <a
              href={activeGuide.url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary"
              style={{ textDecoration: 'none' }}
            >
              {activeGuide.urlLabel}
            </a>
          </div>

          <details className="guide-preview-details">
            <summary>Preview generated Markdown pack</summary>
            <pre className="code-preview">{markdown.slice(0, 2000)}</pre>
          </details>
        </div>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  DEFAULT_MODELS,
  LiveLlmBatchClassifier,
  type LlmProvider,
} from '../../classifier/live-classifier.ts';
import type { BatchClassificationResult, ChatItem, ProjectCluster } from '../../core/models.ts';

interface AiClusteringModalProps {
  open: boolean;
  chats: readonly ChatItem[];
  projects: readonly ProjectCluster[];
  onClose: () => void;
  onApplyResult: (result: BatchClassificationResult, count: number) => Promise<void>;
}

type SortScope = 'general-40' | 'general-100' | 'all-40';

const KEY_STORAGE_PREFIX = 'chatshelf-byok-';

function loadSavedKey(provider: LlmProvider): string {
  try {
    return localStorage.getItem(`${KEY_STORAGE_PREFIX}${provider}`) ?? '';
  } catch {
    return '';
  }
}

export function AiClusteringModal({
  open,
  chats,
  projects,
  onClose,
  onApplyResult,
}: AiClusteringModalProps) {
  const [provider, setProvider] = useState<LlmProvider>('gemini');
  const [model, setModel] = useState<string>(DEFAULT_MODELS.gemini);
  const [apiKey, setApiKey] = useState<string>(() => loadSavedKey('gemini'));
  const [scope, setScope] = useState<SortScope>('general-40');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const generalChats = useMemo(
    () => chats.filter((c) => !c.locked && (!c.projectId || c.projectId === 'general-research')),
    [chats]
  );

  const targetChats = useMemo(() => {
    if (scope === 'general-40') return generalChats.slice(0, 40);
    if (scope === 'general-100') return generalChats.slice(0, 100);
    return chats.filter((c) => !c.locked).slice(0, 40);
  }, [scope, generalChats, chats]);

  if (!open) return null;

  const handleProviderChange = (next: LlmProvider) => {
    setProvider(next);
    setModel(DEFAULT_MODELS[next]);
    setApiKey(loadSavedKey(next));
    setError(null);
  };

  const handleRun = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedKey = apiKey.trim();
    if (!trimmedKey || targetChats.length === 0) return;

    setRunning(true);
    setError(null);
    setProgress(`Starting AI sort for ${targetChats.length} chats…`);

    try {
      try {
        localStorage.setItem(`${KEY_STORAGE_PREFIX}${provider}`, trimmedKey);
      } catch {
        // Ignore storage errors
      }

      const classifier = new LiveLlmBatchClassifier({
        provider,
        apiKey: trimmedKey,
        model: model.trim() || DEFAULT_MODELS[provider],
        batchSize: 20,
        onProgress: (done, total) => setProgress(`Sorting batch ${done} of ${total}…`),
      });

      const result = await classifier.classifyBatch(targetChats, {
        existingProjects: projects
          .filter((p) => p.id !== 'general-research')
          .map((p) => ({ id: p.id, name: p.name, description: p.description })),
      });

      await onApplyResult(result, targetChats.length);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI sorting failed. Check your API key.');
    } finally {
      setRunning(false);
      setProgress(null);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="guide-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Smart AI Sort (BYOK)"
      >
        <div className="privacy-header">
          <div>
            <h2>✨ Smart AI Sort (Greek &amp; English)</h2>
            <p className="muted">
              Connect your own Gemini or OpenAI key directly from your browser to accurately cluster
              multilingual chats out of General Research. Only titles &amp; 280-char snippets are
              sent—never full transcripts.
            </p>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={running}>
            Close
          </button>
        </div>

        <form className="project-form" onSubmit={(e) => void handleRun(e)}>
          <div className="form-field">
            <span>AI Provider</span>
            <div className="guide-tabs" style={{ marginBottom: 0, borderBottom: 'none', paddingBottom: 0 }}>
              <button
                type="button"
                className={`guide-tab ${provider === 'gemini' ? 'guide-tab-active' : ''}`}
                onClick={() => handleProviderChange('gemini')}
              >
                Google Gemini ({DEFAULT_MODELS.gemini})
              </button>
              <button
                type="button"
                className={`guide-tab ${provider === 'openai' ? 'guide-tab-active' : ''}`}
                onClick={() => handleProviderChange('openai')}
              >
                OpenAI ({DEFAULT_MODELS.openai})
              </button>
            </div>
          </div>

          <label className="form-field">
            <span>Model Name</span>
            <input
              type="text"
              className="inline-search"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder={DEFAULT_MODELS[provider]}
              required
            />
          </label>

          <label className="form-field">
            <span>{provider === 'gemini' ? 'Gemini API Key (AI Studio)' : 'OpenAI API Key'}</span>
            <input
              type="password"
              className="inline-search"
              placeholder={provider === 'gemini' ? 'AIza...' : 'sk-...'}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              required
            />
            <span className="muted" style={{ fontWeight: 400 }}>
              Saved only in your browser&apos;s localStorage (never on any server, never shared with
              other users). Sent directly to{' '}
              {provider === 'gemini' ? 'generativelanguage.googleapis.com' : 'api.openai.com'}.
              {apiKey.trim().length > 0 && (
                <>
                  {' '}
                  <button
                    type="button"
                    className="jump-link-btn"
                    onClick={() => {
                      setApiKey('');
                      try {
                        localStorage.removeItem(`${KEY_STORAGE_PREFIX}${provider}`);
                      } catch {
                        // Ignore storage errors
                      }
                    }}
                  >
                    Forget saved key
                  </button>
                </>
              )}
            </span>
          </label>

          <label className="form-field">
            <span>Which chats to organize</span>
            <select
              className="inline-search"
              value={scope}
              onChange={(e) => setScope(e.target.value as SortScope)}
            >
              <option value="general-40">
                Next 40 chats in General Research ({Math.min(40, generalChats.length)} ready)
              </option>
              <option value="general-100">
                Next 100 chats in General Research ({Math.min(100, generalChats.length)} ready)
              </option>
              <option value="all-40">
                Most recent 40 unlocked chats ({Math.min(40, chats.filter((c) => !c.locked).length)}{' '}
                ready)
              </option>
            </select>
          </label>

          {progress && <div className="banner banner-info">{progress}</div>}
          {error && <div className="banner banner-error">{error}</div>}

          <div className="project-form-footer">
            <span className="muted">{targetChats.length} chat(s) selected</span>
            <div className="project-form-actions">
              <button type="button" className="btn btn-ghost" onClick={onClose} disabled={running}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={running || apiKey.trim().length < 8 || targetChats.length === 0}
              >
                {running ? 'Sorting…' : `Run AI Sort (${targetChats.length})`}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

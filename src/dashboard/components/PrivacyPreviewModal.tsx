import { useMemo } from 'react';
import { toClassificationInput } from '../../classifier/prompt.ts';
import type { ChatItem } from '../../core/models.ts';

interface PrivacyPreviewModalProps {
  open: boolean;
  onClose: () => void;
  chats: readonly ChatItem[];
}

export function PrivacyPreviewModal({ open, onClose, chats }: PrivacyPreviewModalProps) {
  const samplePayload = useMemo(() => toClassificationInput(chats.slice(0, 3)), [chats]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="privacy-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Inspect minimal classification payload"
      >
        <div className="privacy-header">
          <div>
            <h2>Zero-Transcript Privacy Check</h2>
            <p className="muted">
              All chats stay in browser IndexedDB. When batch classification runs, only these 4
              minimal fields (snippet capped at 280 chars) are ever exposed — never full chat
              histories or URLs.
            </p>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>

        <pre className="code-preview">{JSON.stringify(samplePayload, null, 2)}</pre>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import type { ProjectCluster } from '../../core/models.ts';

interface ProjectManagerModalProps {
  open: boolean;
  editingProject: ProjectCluster | null;
  onClose: () => void;
  onSave: (project: ProjectCluster) => Promise<void>;
  onDelete?: (projectId: string) => Promise<void>;
}

const COLOR_SWATCHES = [
  '#3B82F6',
  '#10B981',
  '#8B5CF6',
  '#F59E0B',
  '#EC4899',
  '#06B6D4',
  '#84CC16',
  '#F97316',
  '#EF4444',
  '#64748B',
] as const;

function slugifyProjectName(name: string): string {
  const slug = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug.length >= 2 ? slug : `project-${Date.now().toString(36)}`;
}

export function ProjectManagerModal({
  open,
  editingProject,
  onClose,
  onSave,
  onDelete,
}: ProjectManagerModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState<string>(COLOR_SWATCHES[0]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingProject) {
      setName(editingProject.name);
      setDescription(editingProject.description);
      setColor(editingProject.color ?? COLOR_SWATCHES[0]);
    } else {
      setName('');
      setDescription('');
      setColor(COLOR_SWATCHES[0]);
    }
  }, [open, editingProject]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (trimmedName.length < 2) return;

    setSaving(true);
    try {
      const project: ProjectCluster = {
        id: editingProject ? editingProject.id : slugifyProjectName(trimmedName),
        name: trimmedName,
        description:
          description.trim().length >= 4
            ? description.trim()
            : `Custom project for ${trimmedName} conversations.`,
        color,
      };
      await onSave(project);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingProject || !onDelete) return;
    setSaving(true);
    try {
      await onDelete(editingProject.id);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="privacy-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={editingProject ? 'Edit project' : 'Create new project'}
      >
        <div className="privacy-header">
          <div>
            <h2>{editingProject ? 'Edit Project' : 'Create New Project'}</h2>
            <p className="muted">
              Organize conversations into your own custom categories. Manual assignments stay locked
              even if you re-cluster later.
            </p>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
        </div>

        <form className="project-form" onSubmit={(e) => void handleSubmit(e)}>
          <label className="form-field">
            <span>Project Name</span>
            <input
              type="text"
              className="inline-search"
              placeholder="e.g., Video Scripts & Marketing"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              required
              autoFocus
            />
          </label>

          <label className="form-field">
            <span>Short Description</span>
            <input
              type="text"
              className="inline-search"
              placeholder="e.g., Demo video scripts, launch posts, and landing page ideas"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={160}
            />
          </label>

          <div className="form-field">
            <span>Color</span>
            <div className="swatch-row">
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  className={`swatch-btn ${color === swatch ? 'swatch-btn-active' : ''}`}
                  style={{ backgroundColor: swatch }}
                  onClick={() => setColor(swatch)}
                  aria-label={`Select color ${swatch}`}
                />
              ))}
            </div>
          </div>

          <div className="project-form-footer">
            {editingProject && onDelete ? (
              <button
                type="button"
                className="btn btn-danger"
                disabled={saving}
                onClick={() => void handleDelete()}
              >
                Delete Project
              </button>
            ) : (
              <span />
            )}

            <div className="project-form-actions">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving || name.trim().length < 2}
              >
                {editingProject ? 'Save Changes' : 'Create Project'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

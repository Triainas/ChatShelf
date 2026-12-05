import { useMemo } from 'react';
import { computeLibraryInsights } from '../../analytics/index.ts';
import type { ChatItem, Platform, ProjectCluster } from '../../core/models.ts';

interface InsightsPanelProps {
  chats: readonly ChatItem[];
  projects: readonly ProjectCluster[];
  onSelectProject: (projectId: string) => void;
  onSelectTag: (tag: string) => void;
}

const PLATFORM_META: Array<{ id: Platform; label: string; color: string }> = [
  { id: 'chatgpt', label: 'ChatGPT', color: '#10B981' },
  { id: 'claude', label: 'Claude', color: '#D97706' },
  { id: 'gemini', label: 'Gemini', color: '#2563EB' },
  { id: 'other', label: 'Other', color: '#64748B' },
];

export function InsightsPanel({
  chats,
  projects,
  onSelectProject,
  onSelectTag,
}: InsightsPanelProps) {
  const insights = useMemo(() => computeLibraryInsights(chats, projects), [chats, projects]);
  const maxProjectCount = insights.mostExplored[0]?.count ?? 1;

  return (
    <section className="insights-view">
      <div className="project-header">
        <h2>Library Insights &amp; Subject Crossovers</h2>
        <p className="muted">
          Computed 100% locally from your browser database—see where your curiosity concentrates and
          which themes bridge multiple projects.
        </p>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-value">{insights.totalChats}</div>
          <div className="stat-label">Total Chats</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{projects.length}</div>
          <div className="stat-label">Projects</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{insights.pinnedCount}</div>
          <div className="stat-label">Pinned Chats</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{insights.crossovers.length}</div>
          <div className="stat-label">Subject Crossovers</div>
        </div>
      </div>

      <div className="insights-grid">
        <div className="insight-card">
          <h3>Most Explored Topics</h3>
          {insights.mostExplored.length === 0 ? (
            <p className="muted">Import chats to see your top topics.</p>
          ) : (
            <div className="bar-list">
              {insights.mostExplored.map(({ project, count, percentage }) => (
                <button
                  key={project.id}
                  type="button"
                  className="bar-row"
                  onClick={() => onSelectProject(project.id)}
                >
                  <div className="bar-row-head">
                    <span className="nav-item-left">
                      <span
                        className="project-dot"
                        style={{ backgroundColor: project.color ?? '#64748B' }}
                      />
                      <span>{project.name}</span>
                    </span>
                    <span className="muted">
                      {count} ({percentage}%)
                    </span>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{
                        width: `${Math.max(6, Math.round((count / maxProjectCount) * 100))}%`,
                        backgroundColor: project.color ?? '#2563EB',
                      }}
                    />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="insight-card">
          <h3>Least Explored Topics</h3>
          {insights.leastExplored.length === 0 ? (
            <p className="muted">Not enough topics yet.</p>
          ) : (
            <div className="bar-list">
              {insights.leastExplored.map(({ project, count, percentage }) => (
                <button
                  key={project.id}
                  type="button"
                  className="bar-row"
                  onClick={() => onSelectProject(project.id)}
                >
                  <div className="bar-row-head">
                    <span className="nav-item-left">
                      <span
                        className="project-dot"
                        style={{ backgroundColor: project.color ?? '#64748B' }}
                      />
                      <span>{project.name}</span>
                    </span>
                    <span className="muted">
                      {count} ({percentage}%)
                    </span>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{
                        width: `${Math.max(8, Math.round((count / maxProjectCount) * 100))}%`,
                        backgroundColor: project.color ?? '#64748B',
                      }}
                    />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="insights-grid">
        <div className="insight-card">
          <h3>Platform Mix</h3>
          <div className="platform-mix-bar">
            {PLATFORM_META.map((p) => {
              const count = insights.platformCounts[p.id];
              if (count === 0 || insights.totalChats === 0) return null;
              const pct = (count / insights.totalChats) * 100;
              return (
                <div
                  key={p.id}
                  style={{ width: `${pct}%`, backgroundColor: p.color }}
                  title={`${p.label}: ${count}`}
                />
              );
            })}
          </div>
          <div className="platform-legend">
            {PLATFORM_META.map((p) => (
              <span key={p.id} className="legend-item">
                <span className="project-dot" style={{ backgroundColor: p.color }} />
                {p.label}: <strong>{insights.platformCounts[p.id]}</strong>
              </span>
            ))}
          </div>
        </div>

        <div className="insight-card">
          <h3>Subject Crossovers</h3>
          <p className="muted" style={{ marginBottom: 10 }}>
            Tags that appear across 2+ different projects—great candidates for a shared notebook or
            cross-topic brief.
          </p>
          {insights.crossovers.length === 0 ? (
            <p className="muted">
              No cross-project tags yet. Add shared tags to related chats across projects to reveal
              connections!
            </p>
          ) : (
            <div className="crossover-list">
              {insights.crossovers.map((cross) => (
                <button
                  key={cross.tag}
                  type="button"
                  className="crossover-card"
                  onClick={() => onSelectTag(cross.tag)}
                >
                  <div className="crossover-tag">
                    #{cross.tag} <span className="muted">({cross.chatCount} chats)</span>
                  </div>
                  <div className="crossover-projects">{cross.projectNames.join(' ↔ ')}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

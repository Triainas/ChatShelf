import { useMemo, useState } from 'react';
import { computeLibraryInsights } from '../../analytics/index.ts';
import type { ChatItem, Platform, ProjectCluster } from '../../core/models.ts';

interface InsightsPanelProps {
  chats: readonly ChatItem[];
  projects: readonly ProjectCluster[];
  onSelectProject: (projectId: string) => void;
  onSelectTag: (tag: string) => void;
}

type ChartView = 'bars' | 'donut' | 'timeline';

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
  const [chartView, setChartView] = useState<ChartView>('bars');
  const insights = useMemo(() => computeLibraryInsights(chats, projects), [chats, projects]);

  const maxProjectCount = insights.mostExplored[0]?.count ?? 1;
  const maxMonthCount = Math.max(1, ...insights.monthlyTimeline.map((m) => m.count));

  // Precompute SVG donut segments (stroke-dasharray on a r=60 circle, circumference = 2*pi*60 ≈ 376.99)
  const donutSegments = useMemo(() => {
    const radius = 60;
    const circumference = 2 * Math.PI * radius;
    const totalShown = insights.mostExplored.reduce((sum, s) => sum + s.count, 0) || 1;
    let offset = 0;

    return insights.mostExplored.map((stat) => {
      const length = (stat.count / totalShown) * circumference;
      const seg = {
        stat,
        dashArray: `${length} ${circumference - length}`,
        dashOffset: -offset,
      };
      offset += length;
      return seg;
    });
  }, [insights.mostExplored]);

  return (
    <section className="insights-view">
      <div className="project-header-row">
        <div className="project-header">
          <h2>Library Insights &amp; Subject Crossovers</h2>
          <p className="muted">
            Computed 100% locally—see where your curiosity concentrates and which themes connect
            across projects.
          </p>
        </div>

        <div className="segmented-control" role="tablist" aria-label="Chart visual style">
          <button
            type="button"
            role="tab"
            aria-selected={chartView === 'bars'}
            className={`seg-btn ${chartView === 'bars' ? 'seg-btn-active' : ''}`}
            onClick={() => setChartView('bars')}
          >
            Bars
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={chartView === 'donut'}
            className={`seg-btn ${chartView === 'donut' ? 'seg-btn-active' : ''}`}
            onClick={() => setChartView('donut')}
          >
            Donut / Pie
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={chartView === 'timeline'}
            className={`seg-btn ${chartView === 'timeline' ? 'seg-btn-active' : ''}`}
            onClick={() => setChartView('timeline')}
          >
            Timeline
          </button>
        </div>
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

      {chartView === 'bars' && (
        <div className="insights-grid">
          <div className="insight-card">
            <h3>Most Explored Topics</h3>
            {insights.mostExplored.length === 0 ? (
              <p className="muted">Add chats to see your top topics.</p>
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
                          backgroundColor: project.color ?? '#0F766E',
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
      )}

      {chartView === 'donut' && (
        <div className="insight-card">
          <h3>Topic Share (Donut Chart)</h3>
          <div className="donut-layout">
            <svg viewBox="0 0 160 160" className="donut-svg" role="img" aria-label="Topic distribution chart">
              <circle
                cx="80"
                cy="80"
                r="60"
                fill="none"
                stroke="var(--surface-subtle)"
                strokeWidth="22"
              />
              {donutSegments.map(({ stat, dashArray, dashOffset }) => (
                <circle
                  key={stat.project.id}
                  cx="80"
                  cy="80"
                  r="60"
                  fill="none"
                  stroke={stat.project.color ?? '#64748B'}
                  strokeWidth="22"
                  strokeDasharray={dashArray}
                  strokeDashoffset={dashOffset}
                  transform="rotate(-90 80 80)"
                >
                  <title>
                    {stat.project.name}: {stat.count} ({stat.percentage}%)
                  </title>
                </circle>
              ))}
              <text x="80" y="77" textAnchor="middle" className="donut-center-value">
                {insights.totalChats}
              </text>
              <text x="80" y="94" textAnchor="middle" className="donut-center-label">
                chats
              </text>
            </svg>

            <div className="donut-legend">
              {insights.mostExplored.map(({ project, count, percentage }) => (
                <button
                  key={project.id}
                  type="button"
                  className="donut-legend-row"
                  onClick={() => onSelectProject(project.id)}
                >
                  <span className="nav-item-left">
                    <span
                      className="project-dot"
                      style={{ backgroundColor: project.color ?? '#64748B' }}
                    />
                    <span>{project.name}</span>
                  </span>
                  <span className="muted">
                    {count} · {percentage}%
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {chartView === 'timeline' && (
        <div className="insight-card">
          <h3>Monthly Chat Activity (Last 12 Active Months)</h3>
          {insights.monthlyTimeline.length === 0 ? (
            <p className="muted">No dated conversations yet.</p>
          ) : (
            <div className="timeline-chart">
              {insights.monthlyTimeline.map((entry) => (
                <div key={entry.month} className="timeline-col" title={`${entry.month}: ${entry.count} chats`}>
                  <div className="timeline-count">{entry.count}</div>
                  <div className="timeline-bar-wrap">
                    <div
                      className="timeline-bar"
                      style={{
                        height: `${Math.max(8, Math.round((entry.count / maxMonthCount) * 100))}%`,
                      }}
                    />
                  </div>
                  <div className="timeline-label">{entry.month.slice(2)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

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
            Tags and recurring concepts that bridge 2+ projects—click any crossover to filter all
            related chats.
          </p>
          {insights.crossovers.length === 0 ? (
            <p className="muted">
              No cross-project overlaps found yet. Add more chats or tags to reveal connections.
            </p>
          ) : (
            <ol className="crossover-list crossover-ranked">
              {insights.crossovers.map((cross, index) => (
                <li key={cross.tag}>
                  <button
                    type="button"
                    className="crossover-card"
                    onClick={() => onSelectTag(cross.tag)}
                  >
                    <div className="crossover-tag-row">
                      <span className="crossover-tag">
                        <span className="crossover-rank">{index + 1}.</span> #{cross.tag}
                      </span>
                      <span className="crossover-count-pill">
                        {cross.chatCount} chat{cross.chatCount === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="crossover-projects">{cross.projectNames.join(' ↔ ')}</div>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </section>
  );
}

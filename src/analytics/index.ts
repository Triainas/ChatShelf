import type { ChatItem, Platform, ProjectCluster } from '../core/models.ts';

export interface ProjectStat {
  project: ProjectCluster;
  count: number;
  percentage: number;
}

export interface SubjectCrossover {
  tag: string;
  projectIds: string[];
  projectNames: string[];
  chatCount: number;
}

export interface LibraryInsights {
  totalChats: number;
  pinnedCount: number;
  platformCounts: Record<Platform, number>;
  mostExplored: ProjectStat[];
  leastExplored: ProjectStat[];
  crossovers: SubjectCrossover[];
}

/**
 * Computes local-only topic insights (most/least explored projects, platform mix,
 * and subject crossovers where a tag bridges 2+ different projects).
 */
export function computeLibraryInsights(
  chats: readonly ChatItem[],
  projects: readonly ProjectCluster[]
): LibraryInsights {
  const platformCounts: Record<Platform, number> = {
    chatgpt: 0,
    claude: 0,
    gemini: 0,
    other: 0,
  };

  let pinnedCount = 0;
  const projectCounts = new Map<string, number>();
  const tagToProjects = new Map<string, Set<string>>();
  const tagToChatCount = new Map<string, number>();

  for (const chat of chats) {
    platformCounts[chat.platform] += 1;
    if (chat.starred) pinnedCount += 1;

    if (chat.projectId) {
      projectCounts.set(chat.projectId, (projectCounts.get(chat.projectId) ?? 0) + 1);
    }

    for (const tag of chat.tags) {
      tagToChatCount.set(tag, (tagToChatCount.get(tag) ?? 0) + 1);
      if (chat.projectId) {
        let projSet = tagToProjects.get(tag);
        if (!projSet) {
          projSet = new Set<string>();
          tagToProjects.set(tag, projSet);
        }
        projSet.add(chat.projectId);
      }
    }
  }

  const projectsById = new Map(projects.map((p) => [p.id, p]));
  const total = chats.length;

  const stats: ProjectStat[] = projects
    .map((project) => {
      const count = projectCounts.get(project.id) ?? 0;
      const percentage = total > 0 ? Math.round((count / total) * 100) : 0;
      return { project, count, percentage };
    })
    .filter((s) => s.count > 0)
    .sort((a, b) => b.count - a.count);

  const mostExplored = stats.slice(0, 6);
  const leastExplored = [...stats].reverse().slice(0, 4);

  const crossovers: SubjectCrossover[] = [];
  for (const [tag, projSet] of tagToProjects.entries()) {
    if (projSet.size >= 2) {
      const projectIds = Array.from(projSet);
      const projectNames = projectIds.map((id) => projectsById.get(id)?.name ?? id);
      crossovers.push({
        tag,
        projectIds,
        projectNames,
        chatCount: tagToChatCount.get(tag) ?? 0,
      });
    }
  }
  crossovers.sort((a, b) => b.projectIds.length - a.projectIds.length || b.chatCount - a.chatCount);

  return {
    totalChats: total,
    pinnedCount,
    platformCounts,
    mostExplored,
    leastExplored,
    crossovers: crossovers.slice(0, 8),
  };
}

/**
 * Generates a structured Markdown "Project Pack" file ready to upload directly into
 * ChatGPT Projects, Claude Projects, Gemini Gems, Google NotebookLM, or Obsidian.
 */
export function buildProjectExportMarkdown(
  project: ProjectCluster,
  projectChats: readonly ChatItem[]
): string {
  const sorted = [...projectChats].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const tagFreq = new Map<string, number>();
  for (const chat of sorted) {
    for (const tag of chat.tags) {
      tagFreq.set(tag, (tagFreq.get(tag) ?? 0) + 1);
    }
  }
  const topTags = Array.from(tagFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([tag]) => `\`#${tag}\``);

  const pinned = sorted.filter((c) => c.starred);
  const lines: string[] = [
    `# ${project.name} — ChatShelf Project Pack`,
    '',
    `> ${project.description}`,
    '',
    `- **Conversations included**: ${sorted.length}`,
    `- **Pinned highlights**: ${pinned.length}`,
    topTags.length > 0 ? `- **Key themes**: ${topTags.join(', ')}` : '- **Key themes**: (none tagged yet)',
    `- **Exported**: ${new Date().toISOString().slice(0, 10)} (100% local from ChatShelf)`,
    '',
  ];

  if (pinned.length > 0) {
    lines.push('## Pinned Highlights', '');
    for (const chat of pinned) {
      const link = chat.url ? ` ([Open](${chat.url}))` : '';
      lines.push(`- **${chat.title}**${link} — ${chat.summary ?? chat.snippet}`);
    }
    lines.push('');
  }

  lines.push('## Conversations Digest', '');
  for (const chat of sorted) {
    const date = chat.createdAt.slice(0, 10);
    lines.push(`### ${chat.title}`);
    lines.push(
      `- **Platform**: ${chat.platform} | **Date**: ${date}${
        chat.tags.length > 0 ? ` | **Tags**: ${chat.tags.map((t) => `#${t}`).join(' ')}` : ''
      }`
    );
    if (chat.url) {
      lines.push(`- **Original Link**: ${chat.url}`);
    }
    lines.push('');
    lines.push(chat.summary ?? chat.snippet);
    if (chat.previewText) {
      lines.push('', '> ' + chat.previewText.slice(0, 400).replace(/\n+/g, '\n> '));
    }
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * Generates a concise copy-pasteable Project Instruction block for ChatGPT/Claude Projects or Gemini Gems.
 */
export function buildProjectContextPrompt(
  project: ProjectCluster,
  projectChats: readonly ChatItem[]
): string {
  const recent = [...projectChats]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 15);

  const bullets = recent.map((c) => `- ${c.title}: ${c.summary ?? c.snippet}`);

  return [
    `You are assisting me with my "${project.name}" project (${project.description}).`,
    `Here are my ${recent.length} most recent related conversations for context:`,
    '',
    ...bullets,
    '',
    'Use this context to stay consistent with my past decisions, terminology, and goals.',
  ].join('\n');
}

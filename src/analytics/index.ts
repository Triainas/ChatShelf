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

export interface MonthlyVolume {
  month: string; // YYYY-MM
  count: number;
}

export interface LibraryInsights {
  totalChats: number;
  pinnedCount: number;
  platformCounts: Record<Platform, number>;
  mostExplored: ProjectStat[];
  leastExplored: ProjectStat[];
  crossovers: SubjectCrossover[];
  monthlyTimeline: MonthlyVolume[];
}

const CROSSOVER_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'what', 'how', 'can', 'you',
  'your', 'about', 'into', 'make', 'create', 'want', 'give', 'help', 'some', 'more', 'best',
  'good', 'using', 'used', 'should', 'would', 'could', 'there', 'their', 'which', 'when',
  'where', 'will', 'just', 'like', 'need', 'also', 'than', 'then', 'only', 'over', 'into',
  'general-research', 'canvas', 'untitled', 'conversation', 'short', 'prompt',
  'και', 'για', 'από', 'που', 'είναι', 'ένα', 'μια', 'μου', 'σου', 'στο', 'στη', 'στην',
  'στον', 'των', 'της', 'του', 'τους', 'με', 'να', 'θα', 'δεν', 'πως', 'τι', 'αυτό',
]);

function extractConceptTerms(text: string): string[] {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? [];
  const unique = new Set<string>();
  for (const w of words) {
    if (!CROSSOVER_STOPWORDS.has(w) && !/^\d+$/.test(w)) {
      unique.add(w);
    }
  }
  return Array.from(unique);
}

/**
 * Computes local-only topic insights (most/least explored projects, platform mix,
 * monthly timeline, and subject crossovers via shared tags + cross-project concepts).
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
  const monthCounts = new Map<string, number>();
  const tagToProjects = new Map<string, Set<string>>();
  const tagToChatCount = new Map<string, number>();
  const conceptToProjects = new Map<string, Set<string>>();
  const conceptToChatCount = new Map<string, number>();

  for (const chat of chats) {
    platformCounts[chat.platform] += 1;
    if (chat.starred) pinnedCount += 1;

    const month = chat.createdAt.slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(month)) {
      monthCounts.set(month, (monthCounts.get(month) ?? 0) + 1);
    }

    if (chat.projectId) {
      projectCounts.set(chat.projectId, (projectCounts.get(chat.projectId) ?? 0) + 1);
    }

    for (const tag of chat.tags) {
      if (CROSSOVER_STOPWORDS.has(tag)) continue;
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

    if (chat.projectId) {
      for (const concept of extractConceptTerms(chat.title)) {
        conceptToChatCount.set(concept, (conceptToChatCount.get(concept) ?? 0) + 1);
        let projSet = conceptToProjects.get(concept);
        if (!projSet) {
          projSet = new Set<string>();
          conceptToProjects.set(concept, projSet);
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

  const mostExplored = stats.slice(0, 8);
  const leastExplored = [...stats].reverse().slice(0, 4);

  const crossoverMap = new Map<string, SubjectCrossover>();

  for (const [tag, projSet] of tagToProjects.entries()) {
    if (projSet.size >= 2) {
      const projectIds = Array.from(projSet);
      crossoverMap.set(tag, {
        tag,
        projectIds,
        projectNames: projectIds.map((id) => projectsById.get(id)?.name ?? id),
        chatCount: tagToChatCount.get(tag) ?? 0,
      });
    }
  }

  // Supplement with cross-project title concepts if fewer than 6 tag crossovers exist
  if (crossoverMap.size < 6) {
    const conceptCrossovers: SubjectCrossover[] = [];
    for (const [concept, projSet] of conceptToProjects.entries()) {
      const count = conceptToChatCount.get(concept) ?? 0;
      if (projSet.size >= 2 && count >= 2 && !crossoverMap.has(concept)) {
        const projectIds = Array.from(projSet);
        conceptCrossovers.push({
          tag: concept,
          projectIds,
          projectNames: projectIds.map((id) => projectsById.get(id)?.name ?? id),
          chatCount: count,
        });
      }
    }
    conceptCrossovers.sort(
      (a, b) => b.chatCount - a.chatCount || b.projectIds.length - a.projectIds.length
    );
    for (const item of conceptCrossovers) {
      if (crossoverMap.size >= 10) break;
      crossoverMap.set(item.tag, item);
    }
  }

  const crossovers = Array.from(crossoverMap.values())
    .sort((a, b) => b.chatCount - a.chatCount || b.projectIds.length - a.projectIds.length)
    .slice(0, 10);

  const monthlyTimeline: MonthlyVolume[] = Array.from(monthCounts.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-12)
    .map(([month, count]) => ({ month, count }));

  return {
    totalChats: total,
    pinnedCount,
    platformCounts,
    mostExplored,
    leastExplored,
    crossovers,
    monthlyTimeline,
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

export const STORYBOARD_STATUSES = [
  'SCRIPT',
  'KEYFRAME_READY',
  'KEYFRAME_APPROVED',
  'CLIP_READY',
  'NEEDS_REVISION',
  'APPROVED',
] as const;

export type StoryboardStatus = (typeof STORYBOARD_STATUSES)[number];

export const STORYBOARD_ASPECT_RATIOS = ['9:16', '16:9', '4:5', '1:1'] as const;
export type StoryboardAspectRatio = (typeof STORYBOARD_ASPECT_RATIOS)[number];

export const STORYBOARD_STATUS_META: Record<
  StoryboardStatus,
  { label: string; shortLabel: string; badgeClass: string; dotClass: string }
> = {
  SCRIPT: {
    label: 'Senaryo',
    shortLabel: 'Senaryo',
    badgeClass: 'border-border bg-muted/60 text-muted-foreground',
    dotClass: 'bg-zinc-400',
  },
  KEYFRAME_READY: {
    label: 'Kare Hazır',
    shortLabel: 'Kare',
    badgeClass: 'border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-400',
    dotClass: 'bg-sky-500',
  },
  KEYFRAME_APPROVED: {
    label: 'Kare Onaylı',
    shortLabel: 'Kare OK',
    badgeClass: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
    dotClass: 'bg-indigo-500',
  },
  CLIP_READY: {
    label: 'Klip Hazır',
    shortLabel: 'Klip',
    badgeClass: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400',
    dotClass: 'bg-amber-500',
  },
  NEEDS_REVISION: {
    label: 'Revize',
    shortLabel: 'Revize',
    badgeClass: 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400',
    dotClass: 'bg-rose-500',
  },
  APPROVED: {
    label: 'Onaylandı',
    shortLabel: 'Onaylı',
    badgeClass: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
    dotClass: 'bg-emerald-500',
  },
};

export interface SerializedLinkedMedia {
  id: string;
  title: string;
  mediaType: 'VIDEO' | 'IMAGE';
  versionId: string | null;
  versionNumber: number;
  versionLabel: string | null;
  thumbnailUrl: string | null;
  videoUrl: string | null;
  duration: number | null;
  unresolvedComments: number;
  totalComments: number;
}

export interface SerializedStoryboardScene {
  id: string;
  projectId: string;
  episodeCode: string;
  episodeTitle: string | null;
  planCode: string;
  sceneOrder: number;
  title: string;
  durationSec: number;
  aspectRatio: StoryboardAspectRatio;
  location: string | null;
  cameraLighting: string | null;
  actionElara: string | null;
  dialogue: string | null;
  audioNotes: string | null;
  promptNotes: string | null;
  characters: string[];
  status: StoryboardStatus;
  keyframeVideoId: string | null;
  clipVideoId: string | null;
  keyframe: SerializedLinkedMedia | null;
  clip: SerializedLinkedMedia | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoryboardMediaOption {
  id: string;
  title: string;
  mediaType: 'VIDEO' | 'IMAGE';
  thumbnailUrl: string | null;
  versionNumber: number;
  folderName: string | null;
}

export interface StoryboardSceneDraft {
  episodeCode: string;
  episodeTitle?: string | null;
  planCode: string;
  sceneOrder?: number;
  title: string;
  durationSec?: number;
  aspectRatio?: StoryboardAspectRatio;
  location?: string | null;
  cameraLighting?: string | null;
  actionElara?: string | null;
  dialogue?: string | null;
  audioNotes?: string | null;
  promptNotes?: string | null;
  characters?: string[];
  status?: StoryboardStatus;
  keyframeVideoId?: string | null;
  clipVideoId?: string | null;
}

export function isStoryboardStatus(value: unknown): value is StoryboardStatus {
  return typeof value === 'string' && (STORYBOARD_STATUSES as readonly string[]).includes(value);
}

export function normalizeAspectRatio(value: unknown): StoryboardAspectRatio {
  if (
    typeof value === 'string' &&
    (STORYBOARD_ASPECT_RATIOS as readonly string[]).includes(value)
  ) {
    return value as StoryboardAspectRatio;
  }
  return '9:16';
}

export function formatSecondsCompact(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs} sn`;
  return `${mins} dk ${secs.toString().padStart(2, '0')} sn`;
}

function cleanMarkdownCell(cell: string): string {
  return cell
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/\*\*/g, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\s+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function parseDurationSeconds(durationCell: string): number {
  const parenMatch = durationCell.match(/(\d+)\s*(?:sn|s|sec)\b/i);
  if (parenMatch) {
    const parsed = Number(parenMatch[1]);
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= 600) return parsed;
  }
  const rangeMatch = durationCell.match(/(\d+)\s*[–-]\s*(\d+)/);
  if (rangeMatch) {
    const diff = Number(rangeMatch[2]) - Number(rangeMatch[1]);
    if (Number.isFinite(diff) && diff > 0 && diff <= 600) return diff;
  }
  return 8;
}

/**
 * Parses Markdown episode tables (such as SENARYO_V2.md) into storyboard scene drafts.
 * Supports headers like `### BÖLÜM 1 · Otobüste Tanışanlar` and 6-column plan rows:
 * `| Plan | Süre | Mekân | Kamera & Işık | Aksiyon, Elara Mikro-İfade & Ses | Diyalog / Ekran / İç Ses |`
 */
export function parseMarkdownStoryboard(
  markdown: string,
  defaultAspectRatio: StoryboardAspectRatio = '9:16'
): StoryboardSceneDraft[] {
  const lines = markdown.split(/\r?\n/);
  const scenes: StoryboardSceneDraft[] = [];

  let currentEpisodeCode = 'EP01';
  let currentEpisodeTitle: string | null = 'Bölüm 1';
  let orderInEpisode = 0;
  let insidePlanTable = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      insidePlanTable = false;
      continue;
    }

    const epMatch = line.match(
      /^#{2,4}\s*(?:BÖLÜM|BOLUM|EPISODE|EP)\s*(\d+)\s*(?:[·:\-–—]\s*(.+?))?(?:\s*\*?\([^)]*\)\*?)?$/i
    );
    if (epMatch) {
      const epNum = Number(epMatch[1]);
      currentEpisodeCode = `EP${String(epNum).padStart(2, '0')}`;
      const rawTitle = epMatch[2] ? cleanMarkdownCell(epMatch[2]) : `Bölüm ${epNum}`;
      currentEpisodeTitle = rawTitle.slice(0, 140);
      orderInEpisode = 0;
      insidePlanTable = false;
      continue;
    }

    if (!line.startsWith('|') || !line.endsWith('|')) {
      insidePlanTable = false;
      continue;
    }

    const cells = line
      .slice(1, -1)
      .split('|')
      .map((cell) => cell.trim());

    if (cells.length < 5) continue;
    if (cells.every((cell) => /^:?-+:?$/.test(cell))) continue;

    const firstCellClean = cleanMarkdownCell(cells[0]);
    const secondCellClean = cleanMarkdownCell(cells[1] ?? '');
    if (/^(plan|sahne|shot|#|no\.?)$/i.test(firstCellClean)) {
      insidePlanTable = /(süre|sure|duration|mekân|mekan|location|kamera|camera)/i.test(
        `${secondCellClean} ${cells[2] ?? ''} ${cells[3] ?? ''}`
      );
      continue;
    }
    if (!insidePlanTable) continue;
    if (!/^(?:P?\d+(?:\.\d+)?[a-z]?)$/i.test(firstCellClean)) continue;

    const planCode = firstCellClean.slice(0, 40);
    const durationSec = parseDurationSeconds(cells[1] ?? '');
    const location = cleanMarkdownCell(cells[2] ?? '').slice(0, 160) || null;
    const cameraLighting = cleanMarkdownCell(cells[3] ?? '') || null;
    const actionFull = cleanMarkdownCell(cells[4] ?? '');
    const dialogue = cleanMarkdownCell(cells[5] ?? '') || null;

    let actionElara: string | null = actionFull || null;
    let audioNotes: string | null = null;
    const soundSplit = actionFull.match(/([\s\S]*?)\n?Ses:\s*([\s\S]+)$/i);
    if (soundSplit) {
      actionElara = soundSplit[1].trim() || null;
      audioNotes = soundSplit[2].trim() || null;
    }

    const firstSentence = (actionElara ?? location ?? `Plan ${planCode}`)
      .split(/\n|\.(?:\s|$)/)[0]
      .replace(/^Şok açılış:\s*/i, '')
      .trim();
    const title = (firstSentence || `${location ?? 'Plan'} ${planCode}`).slice(0, 140);

    scenes.push({
      episodeCode: currentEpisodeCode,
      episodeTitle: currentEpisodeTitle,
      planCode,
      sceneOrder: orderInEpisode,
      title,
      durationSec,
      aspectRatio: defaultAspectRatio,
      location,
      cameraLighting,
      actionElara,
      dialogue,
      audioNotes,
      status: 'SCRIPT',
    });
    orderInEpisode += 1;
  }

  return scenes;
}

import { NextRequest } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getSession, withApiToken } from '@/lib/api-tokens';
import { checkProjectAccess } from '@/lib/auth';
import { db } from '@/lib/db';
import { apiErrors, successResponse, withCacheControl } from '@/lib/api-response';
import { rateLimit } from '@/lib/rate-limit';
import { logError } from '@/lib/logger';
import {
  isStoryboardStatus,
  normalizeAspectRatio,
  type StoryboardSceneDraft,
} from '@/lib/storyboard';
import {
  getProjectStoryboardPayload,
  serializeStoryboardScene,
  storyboardSceneInclude,
} from '@/lib/storyboard-server';

type RouteParams = { params: Promise<{ projectId: string }> };

const MAX_BULK_SCENES = 120;

function trimOptional(value: unknown, maxLength: number): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : null;
}

function normalizeCharacters(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim().slice(0, 60))
    .filter(Boolean)
    .slice(0, 20);
}

function normalizeDuration(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 8;
  return Math.max(1, Math.min(600, Math.round(num)));
}

function normalizeDraft(raw: unknown, fallbackOrder: number): StoryboardSceneDraft | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const episodeCode =
    typeof obj.episodeCode === 'string' && obj.episodeCode.trim()
      ? obj.episodeCode.trim().slice(0, 40)
      : 'EP01';
  const planCode =
    typeof obj.planCode === 'string' && obj.planCode.trim() ? obj.planCode.trim().slice(0, 40) : '';
  const title =
    typeof obj.title === 'string' && obj.title.trim()
      ? obj.title.trim().slice(0, 140)
      : planCode
        ? `Plan ${planCode}`
        : '';

  if (!planCode || !title) return null;

  const sceneOrderRaw = Number(obj.sceneOrder);
  const sceneOrder =
    Number.isFinite(sceneOrderRaw) && sceneOrderRaw >= 0
      ? Math.round(sceneOrderRaw)
      : fallbackOrder;

  return {
    episodeCode,
    episodeTitle: trimOptional(obj.episodeTitle, 140),
    planCode,
    sceneOrder,
    title,
    durationSec: normalizeDuration(obj.durationSec),
    aspectRatio: normalizeAspectRatio(obj.aspectRatio),
    location: trimOptional(obj.location, 160),
    cameraLighting: trimOptional(obj.cameraLighting, 4000),
    actionElara: trimOptional(obj.actionElara, 8000),
    dialogue: trimOptional(obj.dialogue, 8000),
    audioNotes: trimOptional(obj.audioNotes, 4000),
    promptNotes: trimOptional(obj.promptNotes, 8000),
    characters: normalizeCharacters(obj.characters),
    status: isStoryboardStatus(obj.status) ? obj.status : 'SCRIPT',
    keyframeVideoId: trimOptional(obj.keyframeVideoId, 128),
    clipVideoId: trimOptional(obj.clipVideoId, 128),
  };
}

// GET /api/projects/[projectId]/storyboard
async function handleGet(_request: NextRequest, { params }: RouteParams) {
  try {
    const session = await getSession();
    const { projectId } = await params;

    const project = await db.project.findUnique({
      where: { id: projectId },
      select: { id: true, ownerId: true, workspaceId: true, visibility: true },
    });

    if (!project) return apiErrors.notFound('Project');

    const access = await checkProjectAccess(project, session?.user?.id);
    if (!access.hasAccess) {
      return apiErrors.forbidden('Access denied');
    }

    const payload = await getProjectStoryboardPayload(projectId, session?.user?.id);
    return withCacheControl(successResponse(payload), 'private, no-store');
  } catch (error) {
    logError('Error fetching storyboard:', error);
    return apiErrors.internalError('Failed to fetch storyboard');
  }
}

// POST /api/projects/[projectId]/storyboard
// Creates a single scene or bulk-upserts `{ scenes: [...] }` (idempotent on episodeCode + planCode).
async function handlePost(request: NextRequest, { params }: RouteParams) {
  try {
    const limited = await rateLimit(request, 'mutate');
    if (limited) return limited;

    const session = await getSession();
    if (!session?.user?.id) return apiErrors.unauthorized();

    const { projectId } = await params;
    const project = await db.project.findUnique({
      where: { id: projectId },
      select: { id: true, ownerId: true, workspaceId: true, visibility: true },
    });
    if (!project) return apiErrors.notFound('Project');

    const access = await checkProjectAccess(project, session.user.id);
    if (!access.canEdit) return apiErrors.forbidden('Management access required');

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return apiErrors.badRequest('Invalid JSON body');
    }

    const rawItems: unknown[] = Array.isArray((body as { scenes?: unknown }).scenes)
      ? (body as { scenes: unknown[] }).scenes
      : [body];

    if (rawItems.length === 0 || rawItems.length > MAX_BULK_SCENES) {
      return apiErrors.badRequest(`Provide between 1 and ${MAX_BULK_SCENES} scenes`);
    }

    const existingCount = await db.storyboardScene.count({ where: { projectId } });
    const drafts: StoryboardSceneDraft[] = [];

    for (let index = 0; index < rawItems.length; index++) {
      const normalized = normalizeDraft(rawItems[index], existingCount + index);
      if (!normalized) {
        return apiErrors.badRequest(`Scene at index ${index} requires planCode and title`);
      }
      drafts.push(normalized);
    }

    // Verify all referenced videos belong to this project
    const referencedVideoIds = new Set<string>();
    for (const draft of drafts) {
      if (draft.keyframeVideoId) referencedVideoIds.add(draft.keyframeVideoId);
      if (draft.clipVideoId) referencedVideoIds.add(draft.clipVideoId);
    }
    if (referencedVideoIds.size > 0) {
      const validCount = await db.video.count({
        where: {
          projectId,
          id: { in: Array.from(referencedVideoIds) },
        },
      });
      if (validCount !== referencedVideoIds.size) {
        return apiErrors.badRequest('Linked media must belong to this project');
      }
    }

    const saved = await db.$transaction(
      drafts.map((draft) =>
        db.storyboardScene.upsert({
          where: {
            projectId_episodeCode_planCode: {
              projectId,
              episodeCode: draft.episodeCode,
              planCode: draft.planCode,
            },
          },
          create: {
            projectId,
            episodeCode: draft.episodeCode,
            episodeTitle: draft.episodeTitle ?? null,
            planCode: draft.planCode,
            sceneOrder: draft.sceneOrder ?? 0,
            title: draft.title,
            durationSec: draft.durationSec ?? 8,
            aspectRatio: draft.aspectRatio ?? '9:16',
            location: draft.location ?? null,
            cameraLighting: draft.cameraLighting ?? null,
            actionElara: draft.actionElara ?? null,
            dialogue: draft.dialogue ?? null,
            audioNotes: draft.audioNotes ?? null,
            promptNotes: draft.promptNotes ?? null,
            characters: draft.characters ?? [],
            status: draft.status ?? 'SCRIPT',
            keyframeVideoId: draft.keyframeVideoId ?? null,
            clipVideoId: draft.clipVideoId ?? null,
          },
          update: {
            episodeTitle: draft.episodeTitle ?? undefined,
            sceneOrder: draft.sceneOrder,
            title: draft.title,
            durationSec: draft.durationSec,
            aspectRatio: draft.aspectRatio,
            location: draft.location,
            cameraLighting: draft.cameraLighting,
            actionElara: draft.actionElara,
            dialogue: draft.dialogue,
            audioNotes: draft.audioNotes,
            promptNotes: draft.promptNotes,
            characters: draft.characters,
            ...(draft.status ? { status: draft.status } : {}),
            ...(draft.keyframeVideoId !== undefined
              ? { keyframeVideoId: draft.keyframeVideoId }
              : {}),
            ...(draft.clipVideoId !== undefined ? { clipVideoId: draft.clipVideoId } : {}),
          },
          include: storyboardSceneInclude,
        })
      )
    );

    revalidatePath(`/projects/${projectId}/storyboard`);
    revalidatePath(`/projects/${projectId}`);

    const serialized = saved.map((scene) => serializeStoryboardScene(scene));
    return withCacheControl(
      successResponse(
        Array.isArray((body as { scenes?: unknown }).scenes)
          ? { scenes: serialized, count: serialized.length }
          : { scene: serialized[0] },
        201
      ),
      'private, no-store'
    );
  } catch (error) {
    logError('Error creating storyboard scenes:', error);
    return apiErrors.internalError('Failed to save storyboard scenes');
  }
}

export const GET = withApiToken('read', handleGet);
export const POST = withApiToken('manage', handlePost);

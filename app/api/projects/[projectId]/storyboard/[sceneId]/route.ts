import { NextRequest } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getSession, withApiToken } from '@/lib/api-tokens';
import { checkProjectAccess } from '@/lib/auth';
import { db } from '@/lib/db';
import { apiErrors, successResponse, withCacheControl } from '@/lib/api-response';
import { rateLimit } from '@/lib/rate-limit';
import { logError } from '@/lib/logger';
import { isStoryboardStatus, normalizeAspectRatio } from '@/lib/storyboard';
import { serializeStoryboardScene, storyboardSceneInclude } from '@/lib/storyboard-server';

type RouteParams = { params: Promise<{ projectId: string; sceneId: string }> };

function trimNullable(value: unknown, maxLength: number): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : null;
}

// PATCH /api/projects/[projectId]/storyboard/[sceneId]
async function handlePatch(request: NextRequest, { params }: RouteParams) {
  try {
    const limited = await rateLimit(request, 'mutate');
    if (limited) return limited;

    const session = await getSession();
    if (!session?.user?.id) return apiErrors.unauthorized();

    const { projectId, sceneId } = await params;
    const project = await db.project.findUnique({
      where: { id: projectId },
      select: { id: true, ownerId: true, workspaceId: true, visibility: true },
    });
    if (!project) return apiErrors.notFound('Project');

    const access = await checkProjectAccess(project, session.user.id);
    if (!access.canEdit) return apiErrors.forbidden('Management access required');

    const existing = await db.storyboardScene.findFirst({
      where: { id: sceneId, projectId },
      select: { id: true },
    });
    if (!existing) return apiErrors.notFound('Storyboard scene');

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return apiErrors.badRequest('Invalid JSON body');
    }
    const obj = body as Record<string, unknown>;

    const data: Record<string, unknown> = {};

    if (typeof obj.episodeCode === 'string' && obj.episodeCode.trim()) {
      data.episodeCode = obj.episodeCode.trim().slice(0, 40);
    }
    const episodeTitle = trimNullable(obj.episodeTitle, 140);
    if (episodeTitle !== undefined) data.episodeTitle = episodeTitle;

    if (typeof obj.planCode === 'string' && obj.planCode.trim()) {
      data.planCode = obj.planCode.trim().slice(0, 40);
    }
    if (typeof obj.title === 'string' && obj.title.trim()) {
      data.title = obj.title.trim().slice(0, 140);
    }
    if (obj.sceneOrder !== undefined) {
      const order = Number(obj.sceneOrder);
      if (Number.isFinite(order) && order >= 0) data.sceneOrder = Math.round(order);
    }
    if (obj.durationSec !== undefined) {
      const dur = Number(obj.durationSec);
      if (Number.isFinite(dur) && dur >= 1 && dur <= 600) data.durationSec = Math.round(dur);
    }
    if (obj.aspectRatio !== undefined) {
      data.aspectRatio = normalizeAspectRatio(obj.aspectRatio);
    }

    const location = trimNullable(obj.location, 160);
    if (location !== undefined) data.location = location;

    const cameraLighting = trimNullable(obj.cameraLighting, 4000);
    if (cameraLighting !== undefined) data.cameraLighting = cameraLighting;

    const actionElara = trimNullable(obj.actionElara, 8000);
    if (actionElara !== undefined) data.actionElara = actionElara;

    const dialogue = trimNullable(obj.dialogue, 8000);
    if (dialogue !== undefined) data.dialogue = dialogue;

    const audioNotes = trimNullable(obj.audioNotes, 4000);
    if (audioNotes !== undefined) data.audioNotes = audioNotes;

    const promptNotes = trimNullable(obj.promptNotes, 8000);
    if (promptNotes !== undefined) data.promptNotes = promptNotes;

    if (Array.isArray(obj.characters)) {
      data.characters = obj.characters
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim().slice(0, 60))
        .filter(Boolean)
        .slice(0, 20);
    }

    if (obj.status !== undefined) {
      if (!isStoryboardStatus(obj.status)) {
        return apiErrors.badRequest('Invalid storyboard scene status');
      }
      data.status = obj.status;
    }

    const mediaToVerify: string[] = [];
    if (obj.keyframeVideoId !== undefined) {
      const keyframeVideoId = trimNullable(obj.keyframeVideoId, 128) ?? null;
      data.keyframeVideoId = keyframeVideoId;
      if (keyframeVideoId) mediaToVerify.push(keyframeVideoId);
    }
    if (obj.clipVideoId !== undefined) {
      const clipVideoId = trimNullable(obj.clipVideoId, 128) ?? null;
      data.clipVideoId = clipVideoId;
      if (clipVideoId) mediaToVerify.push(clipVideoId);
    }

    if (mediaToVerify.length > 0) {
      const uniqueIds = Array.from(new Set(mediaToVerify));
      const count = await db.video.count({
        where: { projectId, id: { in: uniqueIds } },
      });
      if (count !== uniqueIds.length) {
        return apiErrors.badRequest('Linked media must belong to this project');
      }
    }

    const updated = await db.storyboardScene.update({
      where: { id: sceneId },
      data,
      include: storyboardSceneInclude,
    });

    revalidatePath(`/projects/${projectId}/storyboard`);
    return withCacheControl(
      successResponse({ scene: serializeStoryboardScene(updated) }),
      'private, no-store'
    );
  } catch (error) {
    logError('Error updating storyboard scene:', error);
    return apiErrors.internalError('Failed to update storyboard scene');
  }
}

// DELETE /api/projects/[projectId]/storyboard/[sceneId]
async function handleDelete(request: NextRequest, { params }: RouteParams) {
  try {
    const limited = await rateLimit(request, 'mutate');
    if (limited) return limited;

    const session = await getSession();
    if (!session?.user?.id) return apiErrors.unauthorized();

    const { projectId, sceneId } = await params;
    const project = await db.project.findUnique({
      where: { id: projectId },
      select: { id: true, ownerId: true, workspaceId: true, visibility: true },
    });
    if (!project) return apiErrors.notFound('Project');

    const access = await checkProjectAccess(project, session.user.id);
    if (!access.canEdit) return apiErrors.forbidden('Management access required');

    const deleted = await db.storyboardScene.deleteMany({
      where: { id: sceneId, projectId },
    });
    if (deleted.count === 0) return apiErrors.notFound('Storyboard scene');

    revalidatePath(`/projects/${projectId}/storyboard`);
    revalidatePath(`/projects/${projectId}`);
    return withCacheControl(successResponse({ deleted: true, id: sceneId }), 'private, no-store');
  } catch (error) {
    logError('Error deleting storyboard scene:', error);
    return apiErrors.internalError('Failed to delete storyboard scene');
  }
}

export const PATCH = withApiToken('manage', handlePatch);
export const DELETE = withApiToken('delete', handleDelete);

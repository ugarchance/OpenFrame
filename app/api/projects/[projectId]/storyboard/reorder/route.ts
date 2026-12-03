import { NextRequest } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getSession, withApiToken } from '@/lib/api-tokens';
import { checkProjectAccess } from '@/lib/auth';
import { db } from '@/lib/db';
import { apiErrors, successResponse, withCacheControl } from '@/lib/api-response';
import { rateLimit } from '@/lib/rate-limit';
import { logError } from '@/lib/logger';

type RouteParams = { params: Promise<{ projectId: string }> };

// POST /api/projects/[projectId]/storyboard/reorder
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
    const orderedIds = Array.isArray((body as { orderedIds?: unknown })?.orderedIds)
      ? (body as { orderedIds: unknown[] }).orderedIds.filter(
          (id): id is string => typeof id === 'string' && id.trim().length > 0
        )
      : [];

    if (orderedIds.length === 0 || orderedIds.length > 200) {
      return apiErrors.badRequest('orderedIds must contain 1 to 200 scene IDs');
    }

    const uniqueIds = Array.from(new Set(orderedIds));
    const existingCount = await db.storyboardScene.count({
      where: { projectId, id: { in: uniqueIds } },
    });
    if (existingCount !== uniqueIds.length) {
      return apiErrors.badRequest('All scene IDs must belong to this project');
    }

    await db.$transaction(
      uniqueIds.map((sceneId, index) =>
        db.storyboardScene.update({
          where: { id: sceneId },
          data: { sceneOrder: index },
        })
      )
    );

    revalidatePath(`/projects/${projectId}/storyboard`);
    return withCacheControl(successResponse({ reordered: uniqueIds.length }), 'private, no-store');
  } catch (error) {
    logError('Error reordering storyboard scenes:', error);
    return apiErrors.internalError('Failed to reorder storyboard scenes');
  }
}

export const POST = withApiToken('manage', handlePost);

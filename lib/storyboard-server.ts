import { db } from '@/lib/db';
import { withSignedThumbnail } from '@/lib/bunny-cdn-token';
import { visibleVideoWhere } from '@/lib/content-access';
import {
  normalizeAspectRatio,
  type SerializedLinkedMedia,
  type SerializedStoryboardScene,
  type StoryboardMediaOption,
} from '@/lib/storyboard';
import type { Prisma } from '@prisma/client';

export const storyboardMediaInclude = {
  select: {
    id: true,
    title: true,
    mediaType: true,
    versions: {
      where: { isActive: true },
      orderBy: { versionNumber: 'desc' as const },
      take: 1,
      select: {
        id: true,
        versionNumber: true,
        versionLabel: true,
        thumbnailUrl: true,
        originalUrl: true,
        providerId: true,
        videoId: true,
        duration: true,
        _count: {
          select: {
            comments: true,
          },
        },
        comments: {
          where: { isResolved: false, parentId: null },
          select: { id: true },
        },
      },
    },
  },
} satisfies Prisma.VideoDefaultArgs;

export const storyboardSceneInclude = {
  keyframeVideo: storyboardMediaInclude,
  clipVideo: storyboardMediaInclude,
} satisfies Prisma.StoryboardSceneInclude;

type RawScene = Prisma.StoryboardSceneGetPayload<{
  include: typeof storyboardSceneInclude;
}>;

type RawMedia = NonNullable<RawScene['keyframeVideo']>;

function serializeLinkedMedia(
  media: RawMedia | null | undefined,
  visibleVideoIds?: Set<string>
): SerializedLinkedMedia | null {
  if (!media) return null;
  if (visibleVideoIds && !visibleVideoIds.has(media.id)) return null;

  const active = media.versions[0];
  const signed = active ? withSignedThumbnail(active) : null;

  return {
    id: media.id,
    title: media.title,
    mediaType: media.mediaType,
    versionId: active?.id ?? null,
    versionNumber: active?.versionNumber ?? 1,
    versionLabel: active?.versionLabel ?? null,
    thumbnailUrl: signed?.thumbnailUrl ?? null,
    videoUrl: active?.originalUrl ?? null,
    duration: active?.duration ?? null,
    unresolvedComments: active?.comments.length ?? 0,
    totalComments: active?._count.comments ?? 0,
  };
}

export function serializeStoryboardScene(
  scene: RawScene,
  visibleVideoIds?: Set<string>
): SerializedStoryboardScene {
  const keyframe = serializeLinkedMedia(scene.keyframeVideo, visibleVideoIds);
  const clip = serializeLinkedMedia(scene.clipVideo, visibleVideoIds);

  return {
    id: scene.id,
    projectId: scene.projectId,
    episodeCode: scene.episodeCode,
    episodeTitle: scene.episodeTitle,
    planCode: scene.planCode,
    sceneOrder: scene.sceneOrder,
    title: scene.title,
    durationSec: scene.durationSec,
    aspectRatio: normalizeAspectRatio(scene.aspectRatio),
    location: scene.location,
    cameraLighting: scene.cameraLighting,
    actionElara: scene.actionElara,
    dialogue: scene.dialogue,
    audioNotes: scene.audioNotes,
    promptNotes: scene.promptNotes,
    characters: scene.characters ?? [],
    status: scene.status,
    keyframeVideoId: keyframe ? scene.keyframeVideoId : null,
    clipVideoId: clip ? scene.clipVideoId : null,
    keyframe,
    clip,
    createdAt: scene.createdAt.toISOString(),
    updatedAt: scene.updatedAt.toISOString(),
  };
}

export async function getProjectStoryboardPayload(projectId: string, userId?: string) {
  const [rawScenes, rawVideos] = await Promise.all([
    db.storyboardScene.findMany({
      where: { projectId },
      orderBy: [{ episodeCode: 'asc' }, { sceneOrder: 'asc' }, { planCode: 'asc' }],
      include: storyboardSceneInclude,
    }),
    db.video.findMany({
      where: {
        projectId,
        AND: visibleVideoWhere(userId),
      },
      orderBy: [{ updatedAt: 'desc' }],
      select: {
        id: true,
        title: true,
        mediaType: true,
        folder: { select: { name: true } },
        versions: {
          where: { isActive: true },
          orderBy: { versionNumber: 'desc' },
          take: 1,
          select: {
            versionNumber: true,
            thumbnailUrl: true,
            providerId: true,
            videoId: true,
          },
        },
      },
    }),
  ]);

  const visibleIds = new Set(rawVideos.map((v) => v.id));
  const scenes = rawScenes.map((scene) => serializeStoryboardScene(scene, visibleIds));

  const availableMedia: StoryboardMediaOption[] = rawVideos.map((video) => {
    const active = video.versions[0];
    const signed = active ? withSignedThumbnail(active) : null;
    return {
      id: video.id,
      title: video.title,
      mediaType: video.mediaType,
      thumbnailUrl: signed?.thumbnailUrl ?? null,
      versionNumber: active?.versionNumber ?? 1,
      folderName: video.folder?.name ?? null,
    };
  });

  return { scenes, availableMedia };
}

'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import {
  Camera,
  Clock,
  Film,
  GripVertical,
  Image as ImageIcon,
  Link2,
  Loader2,
  MapPin,
  MessageSquare,
  Pencil,
  PenTool,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  STORYBOARD_STATUSES,
  STORYBOARD_STATUS_META,
  type SerializedStoryboardScene,
  type StoryboardAspectRatio,
  type StoryboardStatus,
} from '@/lib/storyboard';
import { uploadProjectImage } from '@/lib/client/project-image-upload';
import { cn } from '@/lib/utils';

interface StoryboardSceneCardProps {
  scene: SerializedStoryboardScene;
  projectId: string;
  index: number;
  displayAspectRatio: StoryboardAspectRatio;
  canEdit: boolean;
  imageUploadsEnabled: boolean;
  isDragging: boolean;
  isDropTarget: boolean;
  onDragStart: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDrop: () => void;
  onDragEnd: () => void;
  onStatusChange: (sceneId: string, status: StoryboardStatus) => Promise<void>;
  onMediaLinked: (
    sceneId: string,
    patch: {
      keyframeVideoId?: string | null;
      clipVideoId?: string | null;
      status?: StoryboardStatus;
    }
  ) => Promise<void>;
  onEdit: (scene: SerializedStoryboardScene) => void;
  onDelete: (scene: SerializedStoryboardScene) => void;
}

export function StoryboardSceneCard({
  scene,
  projectId,
  index,
  displayAspectRatio,
  canEdit,
  imageUploadsEnabled,
  isDragging,
  isDropTarget,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
  onStatusChange,
  onMediaLinked,
  onEdit,
  onDelete,
}: StoryboardSceneCardProps) {
  const hasKeyframe = Boolean(scene.keyframe);
  const hasClip = Boolean(scene.clip);
  const [mediaMode, setMediaMode] = useState<'keyframe' | 'clip'>(
    hasClip && !hasKeyframe ? 'clip' : 'keyframe'
  );
  const [uploadingKeyframe, setUploadingKeyframe] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeMedia =
    mediaMode === 'clip' ? (scene.clip ?? scene.keyframe) : (scene.keyframe ?? scene.clip);
  const showingClip = activeMedia?.id === scene.clip?.id && Boolean(scene.clip);
  const statusMeta = STORYBOARD_STATUS_META[scene.status];

  const aspectClass =
    displayAspectRatio === '9:16'
      ? 'aspect-[9/16]'
      : displayAspectRatio === '4:5'
        ? 'aspect-[4/5]'
        : displayAspectRatio === '1:1'
          ? 'aspect-square'
          : 'aspect-video';

  const handleKeyframeFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setUploadingKeyframe(true);
    setUploadProgress(0);
    try {
      const uploaded = await uploadProjectImage(projectId, file, {
        title: `${scene.episodeCode} · Plan ${scene.planCode} — ${scene.title}`.slice(0, 100),
        description: scene.actionElara ?? undefined,
        onProgress: setUploadProgress,
      });

      const nextStatus: StoryboardStatus =
        scene.status === 'SCRIPT' ? 'KEYFRAME_READY' : scene.status;
      await onMediaLinked(scene.id, {
        keyframeVideoId: uploaded.videoId,
        status: nextStatus,
      });
      setMediaMode('keyframe');
      toast.success(`Plan ${scene.planCode} karesi yüklendi ve bağlandı.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Kare yüklenemedi');
    } finally {
      setUploadingKeyframe(false);
      setUploadProgress(0);
    }
  };

  const handleStatusSelect = async (value: string) => {
    setUpdatingStatus(true);
    try {
      await onStatusChange(scene.id, value as StoryboardStatus);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const totalComments = (scene.keyframe?.totalComments ?? 0) + (scene.clip?.totalComments ?? 0);
  const unresolvedComments =
    (scene.keyframe?.unresolvedComments ?? 0) + (scene.clip?.unresolvedComments ?? 0);

  return (
    <article
      draggable={canEdit}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      className={cn(
        'group flex flex-col overflow-hidden border bg-card text-card-foreground transition-all',
        isDragging && 'opacity-45 ring-2 ring-primary/40',
        isDropTarget && 'ring-2 ring-primary border-primary'
      )}
    >
      {/* Top header strip */}
      <header className="flex items-center justify-between gap-2 border-b bg-muted/30 px-3 py-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {canEdit && (
            <span
              className="cursor-grab text-muted-foreground/70 hover:text-foreground active:cursor-grabbing"
              title="Sıralamak için sürükle"
            >
              <GripVertical className="h-4 w-4 shrink-0" />
            </span>
          )}
          <span className="inline-flex items-center bg-primary/15 px-1.5 py-0.5 font-mono text-xs font-semibold text-primary">
            {scene.planCode}
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="h-3 w-3" />
            {scene.durationSec} sn
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {canEdit ? (
            <Select
              value={scene.status}
              onValueChange={handleStatusSelect}
              disabled={updatingStatus}
            >
              <SelectTrigger
                className={cn(
                  'h-6 w-auto gap-1.5 border px-2 py-0 text-[11px] font-medium shadow-none',
                  statusMeta.badgeClass
                )}
              >
                <span className={cn('h-1.5 w-1.5 rounded-full', statusMeta.dotClass)} />
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                {STORYBOARD_STATUSES.map((statusKey) => (
                  <SelectItem key={statusKey} value={statusKey} className="text-xs">
                    <span className="flex items-center gap-2">
                      <span
                        className={cn(
                          'h-2 w-2 rounded-full',
                          STORYBOARD_STATUS_META[statusKey].dotClass
                        )}
                      />
                      {STORYBOARD_STATUS_META[statusKey].label}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <Badge
              variant="outline"
              className={cn('h-6 gap-1.5 text-[11px]', statusMeta.badgeClass)}
            >
              <span className={cn('h-1.5 w-1.5 rounded-full', statusMeta.dotClass)} />
              {statusMeta.label}
            </Badge>
          )}
        </div>
      </header>

      {/* Media Stage */}
      <div className={cn('relative w-full overflow-hidden bg-zinc-950', aspectClass)}>
        {activeMedia?.thumbnailUrl || (showingClip && activeMedia?.videoUrl) ? (
          showingClip && activeMedia.videoUrl?.startsWith('/api/upload/video/') ? (
            <video
              src={activeMedia.videoUrl}
              poster={activeMedia.thumbnailUrl ?? undefined}
              controls
              playsInline
              preload="metadata"
              className="h-full w-full object-cover"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={activeMedia.thumbnailUrl ?? ''}
              alt={`${scene.planCode} — ${scene.title}`}
              fetchPriority={index < 2 ? 'high' : undefined}
              loading={index < 2 ? undefined : 'lazy'}
              className="h-full w-full object-cover"
            />
          )
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 bg-gradient-to-b from-zinc-900 to-zinc-950 p-4 text-center text-zinc-400">
            <div className="flex h-11 w-11 items-center justify-center border border-zinc-800 bg-zinc-900/90">
              <ImageIcon className="h-5 w-5 text-zinc-500" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-zinc-300">Henüz kare / klip bağlı değil</p>
              <p className="text-[11px] text-zinc-500">
                Önce kare görselini yükleyip onaylayabilirsin
              </p>
            </div>
            {canEdit && (
              <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5">
                {imageUploadsEnabled && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-7 px-2.5 text-xs"
                    disabled={uploadingKeyframe}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {uploadingKeyframe ? (
                      <>
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        {uploadProgress}%
                      </>
                    ) : (
                      <>
                        <Upload className="mr-1.5 h-3.5 w-3.5" />
                        Kare Yükle
                      </>
                    )}
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 border-zinc-700 bg-zinc-900 px-2.5 text-xs text-zinc-200 hover:bg-zinc-800"
                  onClick={() => onEdit(scene)}
                >
                  <Link2 className="mr-1.5 h-3.5 w-3.5" />
                  Dosya Bağla
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Top-left Kare / Klip toggle when both exist */}
        {hasKeyframe && hasClip && (
          <div className="absolute left-2 top-2 z-10 inline-flex border border-white/15 bg-black/75 p-0.5 text-[11px] backdrop-blur-sm">
            <button
              type="button"
              onClick={() => setMediaMode('keyframe')}
              className={cn(
                'inline-flex items-center gap-1 px-2 py-0.5 transition-colors',
                mediaMode === 'keyframe'
                  ? 'bg-white text-black font-medium'
                  : 'text-zinc-300 hover:text-white'
              )}
            >
              <ImageIcon className="h-3 w-3" />
              Kare
            </button>
            <button
              type="button"
              onClick={() => setMediaMode('clip')}
              className={cn(
                'inline-flex items-center gap-1 px-2 py-0.5 transition-colors',
                mediaMode === 'clip'
                  ? 'bg-white text-black font-medium'
                  : 'text-zinc-300 hover:text-white'
              )}
            >
              <Film className="h-3 w-3" />
              Klip
            </button>
          </div>
        )}

        {/* Top-right version & comment badges */}
        {activeMedia && (
          <div className="absolute right-2 top-2 z-10 flex items-center gap-1">
            <span className="border border-white/15 bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-100 backdrop-blur-sm">
              {showingClip ? 'KLİP' : 'KARE'} v{activeMedia.versionNumber}
            </span>
            {totalComments > 0 && (
              <span
                className={cn(
                  'inline-flex items-center gap-1 border px-1.5 py-0.5 text-[10px] font-medium backdrop-blur-sm',
                  unresolvedComments > 0
                    ? 'border-amber-400/50 bg-amber-500/85 text-black'
                    : 'border-white/15 bg-black/75 text-zinc-100'
                )}
                title={`${unresolvedComments} açık / ${totalComments} toplam yorum`}
              >
                <MessageSquare className="h-2.5 w-2.5" />
                {unresolvedComments > 0 ? unresolvedComments : totalComments}
              </span>
            )}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={handleKeyframeFileChange}
        />
      </div>

      {/* Script & Direction Body */}
      <div className="flex flex-1 flex-col gap-2.5 p-3">
        <div className="space-y-1">
          <h3 className="line-clamp-2 text-sm font-semibold leading-snug">{scene.title}</h3>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
            {scene.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3 shrink-0" />
                <span className="line-clamp-1">{scene.location}</span>
              </span>
            )}
            {scene.cameraLighting && (
              <span className="inline-flex items-center gap-1">
                <Camera className="h-3 w-3 shrink-0" />
                <span className="line-clamp-1">{scene.cameraLighting}</span>
              </span>
            )}
          </div>
        </div>

        {scene.actionElara && (
          <div className="border-l-2 border-amber-500/60 bg-amber-500/5 px-2.5 py-1.5 text-xs leading-relaxed text-foreground/90">
            <div className="mb-0.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
              <Sparkles className="h-3 w-3" />
              Aksiyon &amp; Elara Mikro-İfade
            </div>
            <p className="line-clamp-4 whitespace-pre-line">{scene.actionElara}</p>
          </div>
        )}

        {scene.dialogue && (
          <div className="border bg-muted/40 px-2.5 py-2 text-xs leading-relaxed">
            <div className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              Diyalog / Ekran / İç Ses
            </div>
            <p className="line-clamp-5 whitespace-pre-line font-normal text-foreground">
              {scene.dialogue}
            </p>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <footer className="flex items-center justify-between gap-1.5 border-t bg-muted/20 px-3 py-2">
        <div className="flex items-center gap-1.5">
          {activeMedia ? (
            <Button variant="default" size="sm" className="h-7 px-2.5 text-xs" asChild>
              <Link href={`/projects/${projectId}/videos/${activeMedia.id}`}>
                <PenTool className="mr-1.5 h-3.5 w-3.5" />
                İncele &amp; Çiz
              </Link>
            </Button>
          ) : (
            canEdit &&
            imageUploadsEnabled && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-xs"
                disabled={uploadingKeyframe}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploadingKeyframe ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="mr-1.5 h-3.5 w-3.5" />
                )}
                Kare Yükle
              </Button>
            )
          )}
          {canEdit && activeMedia && imageUploadsEnabled && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-xs text-muted-foreground"
              disabled={uploadingKeyframe}
              onClick={() => fileInputRef.current?.click()}
              title="Yeni kare yükle ve bağla"
            >
              {uploadingKeyframe ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
            </Button>
          )}
        </div>

        {canEdit && (
          <div className="flex items-center gap-0.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-foreground"
              onClick={() => onEdit(scene)}
              title="Planı düzenle"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-destructive"
              onClick={() => onDelete(scene)}
              title="Planı sil"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
      </footer>
    </article>
  );
}

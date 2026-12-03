'use client';

import { useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Clapperboard,
  Clock,
  FileUp,
  Play,
  Plus,
  RectangleHorizontal,
  RectangleVertical,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  STORYBOARD_STATUSES,
  STORYBOARD_STATUS_META,
  formatSecondsCompact,
  type SerializedStoryboardScene,
  type StoryboardAspectRatio,
  type StoryboardMediaOption,
  type StoryboardSceneDraft,
  type StoryboardStatus,
} from '@/lib/storyboard';
import { StoryboardSceneCard } from '@/components/storyboard/storyboard-scene-card';
import { StoryboardAnimaticDialog } from '@/components/storyboard/storyboard-animatic-dialog';
import {
  SceneEditorDialog,
  StoryboardBulkImportDialog,
} from '@/components/storyboard/storyboard-editor-dialogs';
import { cn } from '@/lib/utils';

interface StoryboardClientProps {
  projectId: string;
  projectName: string;
  initialScenes: SerializedStoryboardScene[];
  initialMedia: StoryboardMediaOption[];
  canEdit: boolean;
  imageUploadsEnabled: boolean;
}

const ALL_EPISODES = '__ALL__';
const ALL_STATUSES = '__ALL__';

export function StoryboardClient({
  projectId,
  projectName,
  initialScenes,
  initialMedia,
  canEdit,
  imageUploadsEnabled,
}: StoryboardClientProps) {
  const [scenes, setScenes] = useState<SerializedStoryboardScene[]>(initialScenes);
  const [availableMedia, setAvailableMedia] = useState<StoryboardMediaOption[]>(initialMedia);
  const [selectedEpisode, setSelectedEpisode] = useState<string>(() => {
    const first = initialScenes[0]?.episodeCode;
    return first ?? ALL_EPISODES;
  });
  const [selectedStatus, setSelectedStatus] = useState<string>(ALL_STATUSES);
  const [displayAspect, setDisplayAspect] = useState<StoryboardAspectRatio>(
    initialScenes[0]?.aspectRatio ?? '9:16'
  );

  // Dialog states
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingScene, setEditingScene] = useState<SerializedStoryboardScene | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [animaticOpen, setAnimaticOpen] = useState(false);
  const [deletingScene, setDeletingScene] = useState<SerializedStoryboardScene | null>(null);

  // Drag reorder state
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);

  const refreshStoryboard = useCallback(async () => {
    const res = await fetch(`/api/projects/${projectId}/storyboard`, { cache: 'no-store' });
    if (!res.ok) return;
    const payload = (await res.json()) as {
      data?: { scenes: SerializedStoryboardScene[]; availableMedia: StoryboardMediaOption[] };
    };
    if (payload.data) {
      setScenes(payload.data.scenes);
      setAvailableMedia(payload.data.availableMedia);
    }
  }, [projectId]);

  const episodes = useMemo(() => {
    const map = new Map<
      string,
      { code: string; title: string | null; count: number; durationSec: number }
    >();
    for (const scene of scenes) {
      const existing = map.get(scene.episodeCode);
      if (existing) {
        existing.count += 1;
        existing.durationSec += scene.durationSec;
        if (!existing.title && scene.episodeTitle) existing.title = scene.episodeTitle;
      } else {
        map.set(scene.episodeCode, {
          code: scene.episodeCode,
          title: scene.episodeTitle,
          count: 1,
          durationSec: scene.durationSec,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code));
  }, [scenes]);

  const episodeScenes = useMemo(() => {
    if (selectedEpisode === ALL_EPISODES) return scenes;
    return scenes.filter((scene) => scene.episodeCode === selectedEpisode);
  }, [scenes, selectedEpisode]);

  const visibleScenes = useMemo(() => {
    if (selectedStatus === ALL_STATUSES) return episodeScenes;
    return episodeScenes.filter((scene) => scene.status === selectedStatus);
  }, [episodeScenes, selectedStatus]);

  const stats = useMemo(() => {
    const total = episodeScenes.length;
    const durationSec = episodeScenes.reduce((acc, s) => acc + s.durationSec, 0);
    const keyframeReady = episodeScenes.filter(
      (s) =>
        Boolean(s.keyframe) ||
        ['KEYFRAME_READY', 'KEYFRAME_APPROVED', 'CLIP_READY', 'APPROVED'].includes(s.status)
    ).length;
    const clipReady = episodeScenes.filter(
      (s) => Boolean(s.clip) || ['CLIP_READY', 'APPROVED'].includes(s.status)
    ).length;
    const approved = episodeScenes.filter((s) => s.status === 'APPROVED').length;
    const needsRevision = episodeScenes.filter((s) => s.status === 'NEEDS_REVISION').length;
    return { total, durationSec, keyframeReady, clipReady, approved, needsRevision };
  }, [episodeScenes]);

  const activeEpisodeMeta = useMemo(() => {
    if (selectedEpisode === ALL_EPISODES) {
      return { code: 'EP01', title: 'Tüm Bölümler', label: 'Tüm Bölümler' };
    }
    const found = episodes.find((e) => e.code === selectedEpisode);
    return {
      code: found?.code ?? selectedEpisode,
      title: found?.title ?? '',
      label: found?.title ? `${found.code} · ${found.title}` : selectedEpisode,
    };
  }, [episodes, selectedEpisode]);

  const nextPlanCode = useMemo(() => {
    const epNumMatch = activeEpisodeMeta.code.match(/(\d+)/);
    const epPrefix = epNumMatch ? String(Number(epNumMatch[1])) : '1';
    return `${epPrefix}.${episodeScenes.length + 1}`;
  }, [activeEpisodeMeta.code, episodeScenes.length]);

  const handleStatusChange = useCallback(
    async (sceneId: string, status: StoryboardStatus) => {
      setScenes((prev) => prev.map((s) => (s.id === sceneId ? { ...s, status } : s)));
      const res = await fetch(`/api/projects/${projectId}/storyboard/${sceneId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        toast.error('Durum güncellenemedi');
        await refreshStoryboard();
        return;
      }
      const payload = (await res.json()) as { data?: { scene: SerializedStoryboardScene } };
      if (payload.data?.scene) {
        setScenes((prev) => prev.map((s) => (s.id === sceneId ? payload.data!.scene : s)));
      }
    },
    [projectId, refreshStoryboard]
  );

  const handleMediaLinked = useCallback(
    async (
      sceneId: string,
      patch: {
        keyframeVideoId?: string | null;
        clipVideoId?: string | null;
        status?: StoryboardStatus;
      }
    ) => {
      const res = await fetch(`/api/projects/${projectId}/storyboard/${sceneId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        toast.error('Medya bağlanamadı');
        return;
      }
      await refreshStoryboard();
    },
    [projectId, refreshStoryboard]
  );

  const handleSaveScene = useCallback(
    async (draft: StoryboardSceneDraft, existingId?: string) => {
      const url = existingId
        ? `/api/projects/${projectId}/storyboard/${existingId}`
        : `/api/projects/${projectId}/storyboard`;
      const method = existingId ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as { error?: string } | null;
        toast.error(err?.error ?? 'Plan kaydedilemedi');
        throw new Error('Save failed');
      }
      await refreshStoryboard();
      if (selectedEpisode !== ALL_EPISODES && draft.episodeCode !== selectedEpisode) {
        setSelectedEpisode(draft.episodeCode);
      }
      toast.success(
        existingId ? `Plan ${draft.planCode} güncellendi.` : `Plan ${draft.planCode} eklendi.`
      );
    },
    [projectId, refreshStoryboard, selectedEpisode]
  );

  const handleBulkImport = useCallback(
    async (drafts: StoryboardSceneDraft[]) => {
      const res = await fetch(`/api/projects/${projectId}/storyboard`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scenes: drafts }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as { error?: string } | null;
        toast.error(err?.error ?? 'Toplu içe aktarma başarısız');
        throw new Error('Bulk import failed');
      }
      await refreshStoryboard();
      if (drafts[0]?.episodeCode) {
        setSelectedEpisode(drafts[0].episodeCode);
      }
      toast.success(`${drafts.length} plan storyboard tahtasına aktarıldı.`);
    },
    [projectId, refreshStoryboard]
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!deletingScene) return;
    const target = deletingScene;
    setDeletingScene(null);

    const res = await fetch(`/api/projects/${projectId}/storyboard/${target.id}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      toast.error('Plan silinemedi');
      return;
    }
    setScenes((prev) => prev.filter((s) => s.id !== target.id));
    toast.success(`Plan ${target.planCode} silindi.`);
  }, [deletingScene, projectId]);

  const handleDropReorder = useCallback(
    async (targetSceneId: string) => {
      if (!draggingId || draggingId === targetSceneId) {
        setDraggingId(null);
        setDropTargetId(null);
        return;
      }

      const sourceScene = scenes.find((s) => s.id === draggingId);
      const targetScene = scenes.find((s) => s.id === targetSceneId);
      if (!sourceScene || !targetScene || sourceScene.episodeCode !== targetScene.episodeCode) {
        setDraggingId(null);
        setDropTargetId(null);
        return;
      }

      const epList = scenes.filter((s) => s.episodeCode === sourceScene.episodeCode);
      const fromIdx = epList.findIndex((s) => s.id === draggingId);
      const toIdx = epList.findIndex((s) => s.id === targetSceneId);
      if (fromIdx === -1 || toIdx === -1) return;

      const reorderedEp = [...epList];
      const [moved] = reorderedEp.splice(fromIdx, 1);
      reorderedEp.splice(toIdx, 0, moved);
      const updatedEp = reorderedEp.map((s, idx) => ({ ...s, sceneOrder: idx }));
      const updatedMap = new Map(updatedEp.map((s) => [s.id, s]));

      setScenes((prev) => {
        const others = prev.filter((s) => s.episodeCode !== sourceScene.episodeCode);
        return [...others, ...updatedEp].sort((a, b) =>
          a.episodeCode === b.episodeCode
            ? a.sceneOrder - b.sceneOrder
            : a.episodeCode.localeCompare(b.episodeCode)
        );
      });
      setDraggingId(null);
      setDropTargetId(null);

      const res = await fetch(`/api/projects/${projectId}/storyboard/reorder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderedIds: updatedEp.map((s) => s.id) }),
      });
      if (!res.ok) {
        toast.error('Sıralama kaydedilemedi');
        await refreshStoryboard();
      } else {
        setScenes((prev) => prev.map((s) => updatedMap.get(s.id) ?? s));
      }
    },
    [draggingId, projectId, refreshStoryboard, scenes]
  );

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col gap-4 border-b pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5">
          <Link
            href={`/projects/${projectId}`}
            className="inline-flex items-center text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="mr-1 h-3.5 w-3.5" />
            {projectName} dosyalarına dön
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
              <Clapperboard className="h-6 w-6 text-primary" />
              Storyboard Stüdyosu
            </h1>
            <span className="border bg-muted/60 px-2 py-0.5 font-mono text-xs text-muted-foreground">
              {stats.total} plan · {formatSecondsCompact(stats.durationSec)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex border bg-muted/40 p-0.5">
            <button
              type="button"
              onClick={() => setDisplayAspect('9:16')}
              className={cn(
                'inline-flex items-center gap-1 px-2.5 py-1 text-xs transition-colors',
                displayAspect === '9:16'
                  ? 'bg-background font-medium text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
              title="Dikey 9:16 önizleme"
            >
              <RectangleVertical className="h-3.5 w-3.5" />
              9:16
            </button>
            <button
              type="button"
              onClick={() => setDisplayAspect('16:9')}
              className={cn(
                'inline-flex items-center gap-1 px-2.5 py-1 text-xs transition-colors',
                displayAspect === '16:9'
                  ? 'bg-background font-medium text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
              title="Yatay 16:9 önizleme"
            >
              <RectangleHorizontal className="h-3.5 w-3.5" />
              16:9
            </button>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={episodeScenes.length === 0}
            onClick={() => setAnimaticOpen(true)}
          >
            <Play className="mr-1.5 h-4 w-4" />
            Animatik Oynat
          </Button>

          {canEdit && (
            <>
              <Button type="button" variant="outline" size="sm" onClick={() => setImportOpen(true)}>
                <FileUp className="mr-1.5 h-4 w-4" />
                Senaryo İçe Aktar
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setEditingScene(null);
                  setEditorOpen(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Yeni Plan
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Episode Tabs + Production Stats */}
      {scenes.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedEpisode(ALL_EPISODES)}
                className={cn(
                  'border px-3 py-1.5 text-xs font-medium transition-colors',
                  selectedEpisode === ALL_EPISODES
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'bg-card text-muted-foreground hover:text-foreground'
                )}
              >
                Tümü ({scenes.length})
              </button>
              {episodes.map((ep) => (
                <button
                  key={ep.code}
                  type="button"
                  onClick={() => setSelectedEpisode(ep.code)}
                  className={cn(
                    'inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-medium transition-colors',
                    selectedEpisode === ep.code
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'bg-card text-muted-foreground hover:text-foreground'
                  )}
                >
                  <span className="font-mono">{ep.code}</span>
                  {ep.title && <span>· {ep.title}</span>}
                  <span className="opacity-75">({ep.count})</span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1 border bg-card px-2 py-1">
                <Clock className="h-3.5 w-3.5" />
                {formatSecondsCompact(stats.durationSec)}
              </span>
              <span className="border bg-card px-2 py-1">
                Kare:{' '}
                <strong className="text-foreground">
                  {stats.keyframeReady}/{stats.total}
                </strong>
              </span>
              <span className="border bg-card px-2 py-1">
                Klip:{' '}
                <strong className="text-foreground">
                  {stats.clipReady}/{stats.total}
                </strong>
              </span>
              <span className="border bg-card px-2 py-1">
                Onaylı:{' '}
                <strong className="text-emerald-600 dark:text-emerald-400">{stats.approved}</strong>
              </span>
              {stats.needsRevision > 0 && (
                <span className="border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-rose-600 dark:text-rose-400">
                  Revize: <strong>{stats.needsRevision}</strong>
                </span>
              )}
            </div>
          </div>

          {/* Status Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedStatus(ALL_STATUSES)}
              className={cn(
                'border px-2.5 py-1 text-[11px] transition-colors',
                selectedStatus === ALL_STATUSES
                  ? 'border-foreground bg-foreground text-background font-medium'
                  : 'bg-background text-muted-foreground hover:text-foreground'
              )}
            >
              Tüm durumlar ({episodeScenes.length})
            </button>
            {STORYBOARD_STATUSES.map((statusKey) => {
              const count = episodeScenes.filter((s) => s.status === statusKey).length;
              if (count === 0) return null;
              const meta = STORYBOARD_STATUS_META[statusKey];
              return (
                <button
                  key={statusKey}
                  type="button"
                  onClick={() =>
                    setSelectedStatus((prev) => (prev === statusKey ? ALL_STATUSES : statusKey))
                  }
                  className={cn(
                    'inline-flex items-center gap-1.5 border px-2.5 py-1 text-[11px] transition-colors',
                    selectedStatus === statusKey
                      ? 'border-primary bg-primary/15 font-medium text-foreground'
                      : 'bg-background text-muted-foreground hover:text-foreground'
                  )}
                >
                  <span className={cn('h-1.5 w-1.5 rounded-full', meta.dotClass)} />
                  {meta.label} ({count})
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Storyboard Grid or Empty State */}
      {visibleScenes.length > 0 ? (
        <div
          className={cn(
            'grid gap-4',
            displayAspect === '9:16'
              ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
              : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
          )}
        >
          {visibleScenes.map((scene, idx) => (
            <StoryboardSceneCard
              key={scene.id}
              scene={scene}
              projectId={projectId}
              index={idx}
              displayAspectRatio={displayAspect}
              canEdit={canEdit}
              imageUploadsEnabled={imageUploadsEnabled}
              isDragging={draggingId === scene.id}
              isDropTarget={dropTargetId === scene.id && draggingId !== scene.id}
              onDragStart={() => setDraggingId(scene.id)}
              onDragOver={(e) => {
                e.preventDefault();
                if (dropTargetId !== scene.id) setDropTargetId(scene.id);
              }}
              onDrop={() => {
                void handleDropReorder(scene.id);
              }}
              onDragEnd={() => {
                setDraggingId(null);
                setDropTargetId(null);
              }}
              onStatusChange={handleStatusChange}
              onMediaLinked={handleMediaLinked}
              onEdit={(target) => {
                setEditingScene(target);
                setEditorOpen(true);
              }}
              onDelete={(target) => setDeletingScene(target)}
            />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-3 border border-dashed bg-muted/20 px-6 py-16 text-center">
          <Clapperboard className="h-10 w-10 text-muted-foreground/60" />
          <div className="space-y-1">
            <h2 className="text-base font-semibold">
              {scenes.length === 0
                ? 'Bu projede henüz storyboard planı yok'
                : 'Seçilen filtreye uygun plan bulunamadı'}
            </h2>
            <p className="max-w-md text-sm text-muted-foreground">
              {scenes.length === 0
                ? 'Senaryo dosyanı (SENARYO_V2.md) tek tıkla içe aktararak tüm bölümleri sahne kartlarına dönüştürebilir veya yeni plan ekleyebilirsin.'
                : 'Farklı bir bölüm veya durum filtresi seç.'}
            </p>
          </div>
          {canEdit && scenes.length === 0 && (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
              <Button type="button" onClick={() => setImportOpen(true)}>
                <FileUp className="mr-1.5 h-4 w-4" />
                Senaryo İçe Aktar
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setEditingScene(null);
                  setEditorOpen(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                İlk Planı Ekle
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Dialogs */}
      <SceneEditorDialog
        open={editorOpen}
        onOpenChange={setEditorOpen}
        scene={editingScene}
        defaultEpisodeCode={activeEpisodeMeta.code}
        defaultEpisodeTitle={activeEpisodeMeta.title}
        defaultPlanCode={nextPlanCode}
        availableMedia={availableMedia}
        onSave={handleSaveScene}
      />

      <StoryboardBulkImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        defaultAspectRatio={displayAspect}
        onImport={handleBulkImport}
      />

      <StoryboardAnimaticDialog
        open={animaticOpen}
        onOpenChange={setAnimaticOpen}
        scenes={episodeScenes}
        projectId={projectId}
        episodeLabel={activeEpisodeMeta.label}
        aspectRatio={displayAspect}
      />

      <AlertDialog open={Boolean(deletingScene)} onOpenChange={(o) => !o && setDeletingScene(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Plan {deletingScene?.planCode} silinsin mi?</AlertDialogTitle>
            <AlertDialogDescription>
              Yalnızca storyboard kartı silinir; OpenFrame projesine yüklenmiş kare veya video
              dosyaları korunur.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Vazgeç</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleConfirmDelete()}>Sil</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

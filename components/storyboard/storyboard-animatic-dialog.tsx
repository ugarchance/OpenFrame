'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ChevronLeft,
  ChevronRight,
  Film,
  Image as ImageIcon,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  STORYBOARD_STATUS_META,
  formatSecondsCompact,
  type SerializedStoryboardScene,
  type StoryboardAspectRatio,
} from '@/lib/storyboard';
import { cn } from '@/lib/utils';

interface StoryboardAnimaticDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  scenes: SerializedStoryboardScene[];
  projectId: string;
  episodeLabel: string;
  aspectRatio: StoryboardAspectRatio;
}

export function StoryboardAnimaticDialog({
  open,
  onOpenChange,
  scenes,
  projectId,
  episodeLabel,
  aspectRatio,
}: StoryboardAnimaticDialogProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [elapsedInScene, setElapsedInScene] = useState(0);
  const [preferClip, setPreferClip] = useState(true);

  const safeIndex = Math.min(activeIndex, Math.max(0, scenes.length - 1));
  const currentScene = scenes[safeIndex] ?? null;

  const totalDuration = useMemo(
    () => scenes.reduce((sum, scene) => sum + Math.max(1, scene.durationSec), 0),
    [scenes]
  );

  const elapsedBeforeCurrent = useMemo(
    () =>
      scenes.slice(0, safeIndex).reduce((sum, scene) => sum + Math.max(1, scene.durationSec), 0),
    [scenes, safeIndex]
  );

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setActiveIndex(0);
      setElapsedInScene(0);
      setIsPlaying(true);
    }
    onOpenChange(nextOpen);
  };

  useEffect(() => {
    if (!open || !isPlaying || !currentScene) return;
    const duration = Math.max(1, currentScene.durationSec);
    const interval = window.setInterval(() => {
      setElapsedInScene((prev) => {
        const next = prev + 0.1;
        if (next >= duration) {
          if (safeIndex + 1 < scenes.length) {
            setActiveIndex((idx) => idx + 1);
            return 0;
          }
          setIsPlaying(false);
          return duration;
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(interval);
  }, [open, isPlaying, currentScene, safeIndex, scenes.length]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Space') {
        event.preventDefault();
        setIsPlaying((prev) => !prev);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        setActiveIndex((idx) => Math.min(scenes.length - 1, idx + 1));
        setElapsedInScene(0);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setActiveIndex((idx) => Math.max(0, idx - 1));
        setElapsedInScene(0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, scenes.length]);

  if (!currentScene) return null;

  const activeMedia = preferClip
    ? (currentScene.clip ?? currentScene.keyframe)
    : (currentScene.keyframe ?? currentScene.clip);
  const isVideoPlayback =
    Boolean(activeMedia?.videoUrl?.startsWith('/api/upload/video/')) &&
    activeMedia?.mediaType === 'VIDEO';
  const scenePct = Math.min(100, (elapsedInScene / Math.max(1, currentScene.durationSec)) * 100);
  const globalElapsed = elapsedBeforeCurrent + elapsedInScene;
  const statusMeta = STORYBOARD_STATUS_META[currentScene.status];

  return (
    <Dialog open={open} onOpenChange={handleDialogOpenChange}>
      <DialogContent className="max-w-5xl gap-0 overflow-hidden p-0">
        <DialogHeader className="border-b px-5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <div>
              <DialogTitle className="text-base">Animatik Oynatıcı · {episodeLabel}</DialogTitle>
              <DialogDescription className="text-xs">
                Plan {safeIndex + 1} / {scenes.length} · Toplam{' '}
                {formatSecondsCompact(totalDuration)} · Boşluk: Oynat/Duraklat · Ok tuşları: Plan
                değiştir
              </DialogDescription>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant={preferClip ? 'default' : 'outline'}
                className="h-7 px-2.5 text-xs"
                onClick={() => setPreferClip(true)}
              >
                <Film className="mr-1.5 h-3.5 w-3.5" />
                Klip Öncelikli
              </Button>
              <Button
                type="button"
                size="sm"
                variant={!preferClip ? 'default' : 'outline'}
                className="h-7 px-2.5 text-xs"
                onClick={() => setPreferClip(false)}
              >
                <ImageIcon className="mr-1.5 h-3.5 w-3.5" />
                Yalnız Kare
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="grid gap-0 md:grid-cols-[minmax(0,1fr)_340px]">
          {/* Visual Stage */}
          <div className="relative flex min-h-[440px] flex-col items-center justify-center bg-zinc-950 p-4">
            <div
              className={cn(
                'relative overflow-hidden border border-zinc-800 bg-black shadow-2xl',
                aspectRatio === '9:16'
                  ? 'h-[480px] aspect-[9/16]'
                  : aspectRatio === '4:5'
                    ? 'h-[460px] aspect-[4/5]'
                    : aspectRatio === '1:1'
                      ? 'h-[420px] aspect-square'
                      : 'w-full max-w-[600px] aspect-video'
              )}
            >
              {isVideoPlayback && activeMedia?.videoUrl ? (
                <video
                  key={activeMedia.videoUrl}
                  src={activeMedia.videoUrl}
                  poster={activeMedia.thumbnailUrl ?? undefined}
                  autoPlay={isPlaying}
                  playsInline
                  controls
                  className="h-full w-full object-cover"
                />
              ) : activeMedia?.thumbnailUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeMedia.thumbnailUrl}
                  alt={currentScene.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center text-zinc-400">
                  <span className="font-mono text-2xl font-bold text-zinc-200">
                    PLAN {currentScene.planCode}
                  </span>
                  <p className="text-sm font-medium text-zinc-300">{currentScene.title}</p>
                  {currentScene.location && (
                    <p className="text-xs text-zinc-500">{currentScene.location}</p>
                  )}
                </div>
              )}

              {/* Live Subtitle Overlay */}
              {currentScene.dialogue && (
                <div className="pointer-events-none absolute inset-x-2 bottom-3 bg-black/80 px-3 py-2 text-center text-xs leading-relaxed text-white backdrop-blur-sm">
                  <p className="line-clamp-4 whitespace-pre-line">{currentScene.dialogue}</p>
                </div>
              )}

              {/* Top HUD */}
              <div className="absolute left-2 top-2 flex items-center gap-1.5">
                <span className="bg-black/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                  {currentScene.planCode}
                </span>
                <span className="bg-black/80 px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                  {elapsedInScene.toFixed(1)}s / {currentScene.durationSec}s
                </span>
              </div>

              {/* Scene progress hairline */}
              <div className="absolute inset-x-0 bottom-0 h-1 bg-white/15">
                <div
                  className="h-full bg-primary transition-[width] duration-100"
                  style={{ width: `${scenePct}%` }}
                />
              </div>
            </div>

            {/* Episode multi-segment scrubber */}
            <div className="mt-4 flex w-full max-w-xl items-center gap-1">
              {scenes.map((scene, idx) => {
                const isDone = idx < safeIndex;
                const isCurrent = idx === safeIndex;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => {
                      setActiveIndex(idx);
                      setElapsedInScene(0);
                    }}
                    title={`Plan ${scene.planCode} (${scene.durationSec} sn)`}
                    className="group relative h-2 flex-1 overflow-hidden bg-zinc-800"
                    style={{ flexGrow: Math.max(1, scene.durationSec) }}
                  >
                    <div
                      className={cn(
                        'h-full transition-all',
                        isDone ? 'w-full bg-primary' : isCurrent ? 'bg-primary' : 'w-0'
                      )}
                      style={isCurrent ? { width: `${scenePct}%` } : undefined}
                    />
                  </button>
                );
              })}
            </div>

            {/* Playback controls */}
            <div className="mt-3 flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8 border-zinc-700 bg-zinc-900 text-zinc-100 hover:bg-zinc-800"
                onClick={() => {
                  setActiveIndex(0);
                  setElapsedInScene(0);
                  setIsPlaying(true);
                }}
                title="Başa sar"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8 border-zinc-700 bg-zinc-900 text-zinc-100 hover:bg-zinc-800"
                disabled={safeIndex === 0}
                onClick={() => {
                  setActiveIndex((idx) => Math.max(0, idx - 1));
                  setElapsedInScene(0);
                }}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-8 px-4"
                onClick={() => setIsPlaying((prev) => !prev)}
              >
                {isPlaying ? (
                  <>
                    <Pause className="mr-1.5 h-3.5 w-3.5" />
                    Duraklat
                  </>
                ) : (
                  <>
                    <Play className="mr-1.5 h-3.5 w-3.5" />
                    Oynat
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="h-8 w-8 border-zinc-700 bg-zinc-900 text-zinc-100 hover:bg-zinc-800"
                disabled={safeIndex >= scenes.length - 1}
                onClick={() => {
                  setActiveIndex((idx) => Math.min(scenes.length - 1, idx + 1));
                  setElapsedInScene(0);
                }}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
              <span className="ml-2 font-mono text-xs text-zinc-400">
                {Math.floor(globalElapsed)}s / {totalDuration}s
              </span>
            </div>
          </div>

          {/* Right Direction Inspector */}
          <aside className="flex max-h-[600px] flex-col gap-3 overflow-y-auto border-l bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-primary">
                {currentScene.episodeCode} · PLAN {currentScene.planCode}
              </span>
              <span
                className={cn('border px-2 py-0.5 text-[11px] font-medium', statusMeta.badgeClass)}
              >
                {statusMeta.label}
              </span>
            </div>

            <h3 className="text-sm font-semibold">{currentScene.title}</h3>

            {currentScene.location && (
              <div className="text-xs text-muted-foreground">
                <span className="font-medium text-foreground">Mekân:</span> {currentScene.location}
              </div>
            )}

            {currentScene.cameraLighting && (
              <div className="text-xs text-muted-foreground">
                <span className="font-medium text-foreground">Kamera &amp; Işık:</span>{' '}
                {currentScene.cameraLighting}
              </div>
            )}

            {currentScene.actionElara && (
              <div className="border-l-2 border-amber-500/70 bg-amber-500/5 p-2.5 text-xs leading-relaxed">
                <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase text-amber-600 dark:text-amber-400">
                  <Sparkles className="h-3 w-3" />
                  Elara Mikro-İfade &amp; Aksiyon
                </div>
                <p className="whitespace-pre-line">{currentScene.actionElara}</p>
              </div>
            )}

            {currentScene.dialogue && (
              <div className="border bg-muted/40 p-2.5 text-xs leading-relaxed">
                <div className="mb-1 text-[10px] font-semibold uppercase text-muted-foreground">
                  Diyalog / Ekran / İç Ses
                </div>
                <p className="whitespace-pre-line">{currentScene.dialogue}</p>
              </div>
            )}

            {currentScene.audioNotes && (
              <div className="text-xs text-muted-foreground">
                <span className="font-medium text-foreground">Ses:</span> {currentScene.audioNotes}
              </div>
            )}

            {activeMedia && (
              <Button variant="outline" size="sm" className="mt-auto" asChild>
                <Link href={`/projects/${projectId}/videos/${activeMedia.id}`}>
                  <PenTool className="mr-1.5 h-3.5 w-3.5" />
                  Bu Planı OpenFrame&apos;de Çiz &amp; Yorumla
                </Link>
              </Button>
            )}
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
}

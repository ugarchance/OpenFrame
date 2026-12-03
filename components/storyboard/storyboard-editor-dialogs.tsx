'use client';

import { useEffect, useMemo, useState } from 'react';
import { FileText, Loader2, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  STORYBOARD_ASPECT_RATIOS,
  STORYBOARD_STATUSES,
  STORYBOARD_STATUS_META,
  parseMarkdownStoryboard,
  type SerializedStoryboardScene,
  type StoryboardAspectRatio,
  type StoryboardMediaOption,
  type StoryboardSceneDraft,
  type StoryboardStatus,
} from '@/lib/storyboard';

interface SceneEditorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  scene: SerializedStoryboardScene | null;
  defaultEpisodeCode: string;
  defaultEpisodeTitle: string;
  defaultPlanCode: string;
  availableMedia: StoryboardMediaOption[];
  onSave: (payload: StoryboardSceneDraft, existingId?: string) => Promise<void>;
}

const NONE_MEDIA = '__none__';

export function SceneEditorDialog({
  open,
  onOpenChange,
  scene,
  defaultEpisodeCode,
  defaultEpisodeTitle,
  defaultPlanCode,
  availableMedia,
  onSave,
}: SceneEditorDialogProps) {
  const [episodeCode, setEpisodeCode] = useState(defaultEpisodeCode);
  const [episodeTitle, setEpisodeTitle] = useState(defaultEpisodeTitle);
  const [planCode, setPlanCode] = useState(defaultPlanCode);
  const [title, setTitle] = useState('');
  const [durationSec, setDurationSec] = useState('8');
  const [aspectRatio, setAspectRatio] = useState<StoryboardAspectRatio>('9:16');
  const [location, setLocation] = useState('');
  const [cameraLighting, setCameraLighting] = useState('');
  const [actionElara, setActionElara] = useState('');
  const [dialogue, setDialogue] = useState('');
  const [audioNotes, setAudioNotes] = useState('');
  const [promptNotes, setPromptNotes] = useState('');
  const [status, setStatus] = useState<StoryboardStatus>('SCRIPT');
  const [keyframeVideoId, setKeyframeVideoId] = useState<string>(NONE_MEDIA);
  const [clipVideoId, setClipVideoId] = useState<string>(NONE_MEDIA);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (scene) {
      setEpisodeCode(scene.episodeCode);
      setEpisodeTitle(scene.episodeTitle ?? '');
      setPlanCode(scene.planCode);
      setTitle(scene.title);
      setDurationSec(String(scene.durationSec));
      setAspectRatio(scene.aspectRatio);
      setLocation(scene.location ?? '');
      setCameraLighting(scene.cameraLighting ?? '');
      setActionElara(scene.actionElara ?? '');
      setDialogue(scene.dialogue ?? '');
      setAudioNotes(scene.audioNotes ?? '');
      setPromptNotes(scene.promptNotes ?? '');
      setStatus(scene.status);
      setKeyframeVideoId(scene.keyframeVideoId ?? NONE_MEDIA);
      setClipVideoId(scene.clipVideoId ?? NONE_MEDIA);
    } else {
      setEpisodeCode(defaultEpisodeCode);
      setEpisodeTitle(defaultEpisodeTitle);
      setPlanCode(defaultPlanCode);
      setTitle('');
      setDurationSec('8');
      setAspectRatio('9:16');
      setLocation('');
      setCameraLighting('');
      setActionElara('');
      setDialogue('');
      setAudioNotes('');
      setPromptNotes('');
      setStatus('SCRIPT');
      setKeyframeVideoId(NONE_MEDIA);
      setClipVideoId(NONE_MEDIA);
    }
  }, [open, scene, defaultEpisodeCode, defaultEpisodeTitle, defaultPlanCode]);

  const imageOptions = useMemo(
    () => availableMedia.filter((m) => m.mediaType === 'IMAGE'),
    [availableMedia]
  );
  const videoOptions = useMemo(
    () => availableMedia.filter((m) => m.mediaType === 'VIDEO'),
    [availableMedia]
  );

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!planCode.trim() || !title.trim()) {
      toast.error('Plan kodu ve başlık gerekli.');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          episodeCode: episodeCode.trim() || 'EP01',
          episodeTitle: episodeTitle.trim() || null,
          planCode: planCode.trim(),
          title: title.trim(),
          durationSec: Math.max(1, Math.min(600, Number(durationSec) || 8)),
          aspectRatio,
          location: location.trim() || null,
          cameraLighting: cameraLighting.trim() || null,
          actionElara: actionElara.trim() || null,
          dialogue: dialogue.trim() || null,
          audioNotes: audioNotes.trim() || null,
          promptNotes: promptNotes.trim() || null,
          status,
          keyframeVideoId: keyframeVideoId === NONE_MEDIA ? null : keyframeVideoId,
          clipVideoId: clipVideoId === NONE_MEDIA ? null : clipVideoId,
        },
        scene?.id
      );
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {scene ? `Plan ${scene.planCode} Düzenle` : 'Yeni Storyboard Planı'}
          </DialogTitle>
          <DialogDescription>
            Sahne notlarını, Elara mikro-ifadesini, diyaloğu ve bağlı OpenFrame kare/klip
            dosyalarını yönet.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="sb-ep-code">Bölüm Kodu</Label>
              <Input
                id="sb-ep-code"
                value={episodeCode}
                onChange={(e) => setEpisodeCode(e.target.value)}
                placeholder="EP01"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="sb-ep-title">Bölüm Adı</Label>
              <Input
                id="sb-ep-title"
                value={episodeTitle}
                onChange={(e) => setEpisodeTitle(e.target.value)}
                placeholder="Otobüste Tanışanlar"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="sb-plan-code">Plan Kodu *</Label>
              <Input
                id="sb-plan-code"
                value={planCode}
                onChange={(e) => setPlanCode(e.target.value)}
                placeholder="1.1"
                required
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="sb-title">Sahne Başlığı *</Label>
              <Input
                id="sb-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Film gecesi şok mesajı"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sb-duration">Süre (sn)</Label>
              <Input
                id="sb-duration"
                type="number"
                min={1}
                max={600}
                value={durationSec}
                onChange={(e) => setDurationSec(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Durum</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as StoryboardStatus)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STORYBOARD_STATUSES.map((st) => (
                    <SelectItem key={st} value={st}>
                      {STORYBOARD_STATUS_META[st].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>En-Boy Oranı</Label>
              <Select
                value={aspectRatio}
                onValueChange={(v) => setAspectRatio(v as StoryboardAspectRatio)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STORYBOARD_ASPECT_RATIOS.map((ratio) => (
                    <SelectItem key={ratio} value={ratio}>
                      {ratio}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sb-location">Mekân</Label>
              <Input
                id="sb-location"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Kampüs kafesi"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Bağlı Kare (Still Image)</Label>
              <Select value={keyframeVideoId} onValueChange={setKeyframeVideoId}>
                <SelectTrigger>
                  <SelectValue placeholder="Görsel seç" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE_MEDIA}>— Bağlı değil —</SelectItem>
                  {imageOptions.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.title} (v{item.versionNumber})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Bağlı Video Klip (MP4)</Label>
              <Select value={clipVideoId} onValueChange={setClipVideoId}>
                <SelectTrigger>
                  <SelectValue placeholder="Video seç" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE_MEDIA}>— Bağlı değil —</SelectItem>
                  {videoOptions.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.title} (v{item.versionNumber})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sb-camera">Kamera &amp; Işık (180° Eksen Notu)</Label>
            <Input
              id="sb-camera"
              value={cameraLighting}
              onChange={(e) => setCameraLighting(e.target.value)}
              placeholder="85 mm çok yakın plan, soldan sağa, sıcak kehribar ışık"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sb-action">Aksiyon &amp; Elara Mikro-İfade</Label>
            <Textarea
              id="sb-action"
              rows={3}
              value={actionElara}
              onChange={(e) => setActionElara(e.target.value)}
              placeholder="Çay bardağı dudağa iki santim kala havada donar, gülümseme gözlerden söner..."
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sb-dialogue">Diyalog / Ekran / İç Ses</Label>
            <Textarea
              id="sb-dialogue"
              rows={3}
              value={dialogue}
              onChange={(e) => setDialogue(e.target.value)}
              placeholder="MERT: ... / ECE: ..."
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sb-audio">Ses / SFX Notu</Label>
              <Textarea
                id="sb-audio"
                rows={2}
                value={audioNotes}
                onChange={(e) => setAudioNotes(e.target.value)}
                placeholder="Kafe uğultusu kesilir, tek bildirim sesi"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sb-prompt">Görsel / FastH3 Prompt Notu</Label>
              <Textarea
                id="sb-prompt"
                rows={2}
                value={promptNotes}
                onChange={(e) => setPromptNotes(e.target.value)}
                placeholder="İsteğe bağlı model promptu..."
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Vazgeç
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {scene ? 'Güncelle' : 'Planı Ekle'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface BulkImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultAspectRatio: StoryboardAspectRatio;
  onImport: (scenes: StoryboardSceneDraft[]) => Promise<void>;
}

export function StoryboardBulkImportDialog({
  open,
  onOpenChange,
  defaultAspectRatio,
  onImport,
}: BulkImportDialogProps) {
  const [rawText, setRawText] = useState('');
  const [importing, setImporting] = useState(false);

  const parsed = useMemo(() => {
    const trimmed = rawText.trim();
    if (!trimmed) return { scenes: [] as StoryboardSceneDraft[], mode: 'empty' as const };
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        const json = JSON.parse(trimmed);
        const list = Array.isArray(json) ? json : Array.isArray(json?.scenes) ? json.scenes : [];
        return { scenes: list as StoryboardSceneDraft[], mode: 'json' as const };
      } catch {
        return { scenes: [] as StoryboardSceneDraft[], mode: 'invalid-json' as const };
      }
    }
    return {
      scenes: parseMarkdownStoryboard(trimmed, defaultAspectRatio),
      mode: 'markdown' as const,
    };
  }, [rawText, defaultAspectRatio]);

  const episodeSummary = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of parsed.scenes) {
      const key = `${s.episodeCode}${s.episodeTitle ? ` · ${s.episodeTitle}` : ''}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries());
  }, [parsed.scenes]);

  const handleImport = async () => {
    if (parsed.scenes.length === 0) {
      toast.error('İçe aktarılacak geçerli plan bulunamadı.');
      return;
    }
    setImporting(true);
    try {
      await onImport(parsed.scenes);
      setRawText('');
      onOpenChange(false);
    } finally {
      setImporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-4 w-4" />
            Senaryodan Toplu Storyboard Aktar (Markdown veya JSON)
          </DialogTitle>
          <DialogDescription>
            SENARYO_V2.md içeriğini olduğu gibi yapıştır; bölüm başlıkları ve plan tabloları
            otomatik ayrıştırılıp mevcut planlar güncellenerek aktarılır.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <Textarea
            rows={12}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="### BÖLÜM 1 · Otobüste Tanışanlar&#10;| **1.1** | 00–08 *(8 sn)* | Salon | 85 mm | ... | ... |"
            className="font-mono text-xs"
          />

          <div className="border bg-muted/40 p-3 text-xs">
            {parsed.mode === 'invalid-json' ? (
              <p className="text-destructive">Geçersiz JSON biçimi.</p>
            ) : parsed.scenes.length === 0 ? (
              <p className="text-muted-foreground">
                Önizleme burada görünecek. Markdown plan tablosu veya JSON dizisi yapıştırabilirsin.
              </p>
            ) : (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 font-medium text-foreground">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  {parsed.scenes.length} plan algılandı ({parsed.mode.toUpperCase()})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {episodeSummary.map(([label, count]) => (
                    <span key={label} className="border bg-background px-2 py-0.5 text-[11px]">
                      {label}: <strong>{count} plan</strong>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Vazgeç
          </Button>
          <Button
            type="button"
            disabled={importing || parsed.scenes.length === 0}
            onClick={handleImport}
          >
            {importing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {parsed.scenes.length > 0 ? `${parsed.scenes.length} Planı Aktar` : 'İçe Aktar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

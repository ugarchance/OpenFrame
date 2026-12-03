import { describe, expect, it } from 'vitest';
import { formatSecondsCompact, parseMarkdownStoryboard } from '@/lib/storyboard';

describe('parseMarkdownStoryboard', () => {
  it('parses Turkish episode headings and 6-column plan tables', () => {
    const sample = `
### BÖLÜM 1 · Otobüste Tanışanlar *(88 sn · 10 plan)*

| Plan | Süre | Mekân | Kamera & Işık | Aksiyon, Elara Mikro-İfade & Ses | Diyalog / Ekran / İç Ses |
|---|---:|---|---|---|---|
| **1.1** | 00–08 *(8 sn)* | A · Salon *(gece)* | 85 mm ikili yakın plan | **Şok açılış:** Mert başını yaslamış.<br>**[Elara]** Mısır havada donar.<br>*Ses:* Film sesi kesilir. | **GÖKÇE:** *"Ne?!"* |
| **1.2** | 08–16 *(8 sn)* | B · Oda | 35 mm | Ders ekranı açılır. | **MERT:** *"Grup… Grup?"* |

### BÖLÜM 2 · Derleme Hatası *(89 sn · 10 plan)*

| Plan | Süre | Mekân | Kamera & Işık | Aksiyon, Elara Mikro-İfade & Ses | Diyalog / Ekran / İç Ses |
|---|---:|---|---|---|---|
| **2.1** | 00–09 *(9 sn)* | A · Kafe | Makro terminal | 40 hata satırı akar. | **ECE:** *"Kırk tane hata."* |
`;

    const scenes = parseMarkdownStoryboard(sample, '9:16');
    expect(scenes).toHaveLength(3);
    expect(scenes[0]).toMatchObject({
      episodeCode: 'EP01',
      episodeTitle: 'Otobüste Tanışanlar',
      planCode: '1.1',
      sceneOrder: 0,
      durationSec: 8,
      aspectRatio: '9:16',
      location: 'A · Salon (gece)',
      audioNotes: 'Film sesi kesilir.',
    });
    expect(scenes[1]?.planCode).toBe('1.2');
    expect(scenes[2]).toMatchObject({
      episodeCode: 'EP02',
      episodeTitle: 'Derleme Hatası',
      planCode: '2.1',
      sceneOrder: 0,
      durationSec: 9,
    });
  });

  it('formats durations compactly in Turkish', () => {
    expect(formatSecondsCompact(45)).toBe('45 sn');
    expect(formatSecondsCompact(88)).toBe('1 dk 28 sn');
  });
});

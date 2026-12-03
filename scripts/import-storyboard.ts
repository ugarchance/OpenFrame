#!/usr/bin/env bun
/**
 * Push a Markdown storyboard (e.g., SENARYO_V2.md) into an OpenFrame project via Personal API Token.
 *
 * Usage:
 *   OPENFRAME_URL=https://studio.ugarai.com OPENFRAME_TOKEN=of_pat_... \
 *     bun scripts/import-storyboard.ts <projectId> /path/to/SENARYO_V2.md [9:16|16:9]
 */
import fs from 'node:fs';
import { normalizeAspectRatio, parseMarkdownStoryboard } from '@/lib/storyboard';

const [, , projectId, mdPath, aspectArg] = process.argv;
const baseUrl = (process.env.OPENFRAME_URL ?? 'https://studio.ugarai.com').replace(/\/+$/, '');
const token = process.env.OPENFRAME_TOKEN;

if (!projectId || !mdPath) {
  console.error('Usage: bun scripts/import-storyboard.ts <projectId> <markdownPath> [9:16|16:9]');
  process.exit(1);
}
if (!token) {
  console.error('OPENFRAME_TOKEN environment variable is required (of_pat_...)');
  process.exit(1);
}

const markdown = fs.readFileSync(mdPath, 'utf8');
const scenes = parseMarkdownStoryboard(markdown, normalizeAspectRatio(aspectArg ?? '9:16'));
if (scenes.length === 0) {
  console.error('No storyboard scenes parsed from file:', mdPath);
  process.exit(1);
}

console.log(`Parsed ${scenes.length} scenes from ${mdPath}. Uploading to ${baseUrl}...`);
const res = await fetch(`${baseUrl}/api/projects/${encodeURIComponent(projectId)}/storyboard`, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({ scenes }),
});

const body = await res.json().catch(() => null);
if (!res.ok) {
  console.error('Upload failed:', res.status, JSON.stringify(body));
  process.exit(1);
}

console.log(`Imported ${body?.data?.count ?? scenes.length} scenes successfully.`);

-- CreateEnum
CREATE TYPE "StoryboardSceneStatus" AS ENUM (
  'SCRIPT',
  'KEYFRAME_READY',
  'KEYFRAME_APPROVED',
  'CLIP_READY',
  'NEEDS_REVISION',
  'APPROVED'
);

-- CreateTable
CREATE TABLE "storyboard_scenes" (
  "id" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "episodeCode" VARCHAR(40) NOT NULL DEFAULT 'EP01',
  "episodeTitle" VARCHAR(140),
  "planCode" VARCHAR(40) NOT NULL,
  "sceneOrder" INTEGER NOT NULL DEFAULT 0,
  "title" VARCHAR(140) NOT NULL,
  "durationSec" INTEGER NOT NULL DEFAULT 8,
  "aspectRatio" VARCHAR(16) NOT NULL DEFAULT '9:16',
  "location" VARCHAR(160),
  "cameraLighting" TEXT,
  "actionElara" TEXT,
  "dialogue" TEXT,
  "audioNotes" TEXT,
  "promptNotes" TEXT,
  "characters" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "status" "StoryboardSceneStatus" NOT NULL DEFAULT 'SCRIPT',
  "keyframeVideoId" TEXT,
  "clipVideoId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "storyboard_scenes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "storyboard_scenes_projectId_episodeCode_planCode_key"
  ON "storyboard_scenes"("projectId", "episodeCode", "planCode");

-- CreateIndex
CREATE INDEX "storyboard_scenes_projectId_episodeCode_sceneOrder_idx"
  ON "storyboard_scenes"("projectId", "episodeCode", "sceneOrder");

-- CreateIndex
CREATE INDEX "storyboard_scenes_keyframeVideoId_idx"
  ON "storyboard_scenes"("keyframeVideoId");

-- CreateIndex
CREATE INDEX "storyboard_scenes_clipVideoId_idx"
  ON "storyboard_scenes"("clipVideoId");

-- AddForeignKey
ALTER TABLE "storyboard_scenes"
  ADD CONSTRAINT "storyboard_scenes_projectId_fkey"
  FOREIGN KEY ("projectId") REFERENCES "projects"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "storyboard_scenes"
  ADD CONSTRAINT "storyboard_scenes_keyframeVideoId_fkey"
  FOREIGN KEY ("keyframeVideoId") REFERENCES "videos"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "storyboard_scenes"
  ADD CONSTRAINT "storyboard_scenes_clipVideoId_fkey"
  FOREIGN KEY ("clipVideoId") REFERENCES "videos"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

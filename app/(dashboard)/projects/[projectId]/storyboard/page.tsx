import { notFound, redirect } from 'next/navigation';
import { auth, checkProjectAccess } from '@/lib/auth';
import { db } from '@/lib/db';
import { hasR2Config } from '@/lib/feature-flags';
import { brandStyle, toProjectBranding } from '@/lib/project-branding';
import { getProjectStoryboardPayload } from '@/lib/storyboard-server';
import { GuestGate } from '@/components/guest-gate';
import { PoweredByOpenFrame, ProjectBrandBanner } from '@/components/project-branding';
import { StoryboardClient } from './storyboard-client';

interface StoryboardPageProps {
  params: Promise<{ projectId: string }>;
}

export default async function ProjectStoryboardPage({ params }: StoryboardPageProps) {
  const session = await auth();
  const { projectId } = await params;

  const project = await db.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      name: true,
      ownerId: true,
      workspaceId: true,
      visibility: true,
      brandColor: true,
      brandBannerKey: true,
      brandLogoKey: true,
    },
  });

  if (!project) {
    notFound();
  }

  const access = await checkProjectAccess(project, session?.user?.id);
  if (!access.hasAccess) {
    if (!session?.user?.id) {
      redirect('/login');
    }
    redirect('/dashboard');
  }

  const { scenes, availableMedia } = await getProjectStoryboardPayload(
    projectId,
    session?.user?.id
  );
  const branding = toProjectBranding(projectId, project);
  const imageUploadsEnabled = hasR2Config();
  const isAuthenticated = Boolean(session?.user?.id);

  const content = (
    <div className="w-full px-6 py-8 lg:px-8" style={brandStyle(branding?.color)}>
      {branding?.bannerUrl ? (
        <ProjectBrandBanner src={branding.bannerUrl} className="mb-6" />
      ) : null}
      <StoryboardClient
        projectId={projectId}
        projectName={project.name}
        initialScenes={scenes}
        initialMedia={availableMedia}
        canEdit={isAuthenticated && access.canEdit}
        imageUploadsEnabled={imageUploadsEnabled}
      />
      {branding ? <PoweredByOpenFrame className="mt-10 border-t pt-4" /> : null}
    </div>
  );

  if (!isAuthenticated) {
    return <GuestGate>{content}</GuestGate>;
  }

  return content;
}

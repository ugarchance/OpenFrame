import { Skeleton } from '@/components/ui/skeleton';

export default function StoryboardLoading() {
  return (
    <div className="w-full space-y-6 px-6 py-8 lg:px-8">
      <div className="flex items-center justify-between border-b pb-5">
        <div className="space-y-2">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-8 w-64" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-9 w-28" />
          <Skeleton className="h-9 w-32" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div key={idx} className="space-y-3 border p-3">
            <Skeleton className="h-5 w-full" />
            <Skeleton className="aspect-[9/16] w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-12 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

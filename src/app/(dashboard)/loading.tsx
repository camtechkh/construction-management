import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return <div role="status" className="space-y-4"><Skeleton className="h-9 w-56" /><Skeleton className="h-10 w-full max-w-sm" /><Skeleton className="h-96 w-full" /></div>;
}

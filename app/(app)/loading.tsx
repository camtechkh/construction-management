export default function Loading() {
  return (
    <div role="status" aria-label="កំពុងបើក" className="animate-pulse space-y-4">
      <div className="h-10 w-56 rounded bg-ink/10" />
      <div className="h-12 rounded bg-ink/8" />
      <div className="h-72 rounded-lg bg-ink/8" />
    </div>
  );
}

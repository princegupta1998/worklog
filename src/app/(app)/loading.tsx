export default function Loading() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-7 w-48 rounded bg-zinc-200" />
      <div className="h-4 w-72 rounded bg-zinc-100" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-20 rounded-lg bg-zinc-100" />
        ))}
      </div>
      <div className="h-80 rounded-lg bg-zinc-100" />
    </div>
  );
}

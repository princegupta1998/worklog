import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <p className="text-sm font-medium text-indigo-600">404</p>
      <h1 className="mt-2 text-xl font-semibold">Not found</h1>
      <p className="mt-1 text-sm text-zinc-500">This item doesn’t exist or was deleted.</p>
      <Link href="/dashboard" className="mt-4 text-sm font-medium text-indigo-600 hover:underline">
        Back to dashboard
      </Link>
    </main>
  );
}

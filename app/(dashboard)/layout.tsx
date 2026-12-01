import Link from "next/link";
import type { ReactNode } from "react";
import { requireUserId } from "@/lib/session";
import { signOutAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireUserId();

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-4 px-4 py-4 sm:flex-row sm:gap-8 sm:py-6">
      {/* Mobile navigation: the sidebar below is hidden under 640px. */}
      <header className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3 sm:hidden">
        <Link href="/dashboard" className="text-base font-semibold text-slate-900">
          RSVP App
        </Link>
        <nav className="flex items-center gap-3 text-sm">
          <Link href="/dashboard" className="text-slate-700 hover:text-slate-900">
            Dashboard
          </Link>
          <Link
            href="/events/new"
            className="rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white"
          >
            New event
          </Link>
          <form action={signOutAction}>
            <button className="text-xs text-slate-500 underline">Sign out</button>
          </form>
        </nav>
      </header>

      <aside className="hidden w-48 shrink-0 sm:block">
        <Link href="/dashboard" className="block text-lg font-semibold text-slate-900">
          RSVP App
        </Link>
        <nav className="mt-6 space-y-1 text-sm">
          <Link
            href="/dashboard"
            className="block rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-100"
          >
            Dashboard
          </Link>
          <Link
            href="/events/new"
            data-tour="nav-new-event"
            className="block rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-100"
          >
            New event
          </Link>
        </nav>
        <form action={signOutAction} className="mt-8">
          <button className="text-sm text-slate-500 underline">Sign out</button>
        </form>
      </aside>
      <main className="flex-1">{children}</main>
    </div>
  );
}

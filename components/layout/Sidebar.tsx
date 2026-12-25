"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { LayoutDashboard, Library, Shield } from "lucide-react";
import { useUiStore } from "@/store/useUiStore";
import type { NavYearItem } from "@/types/curriculum";

interface SidebarProps {
  years: NavYearItem[];
}

/**
 * Curriculum navigation: quick workspace links plus the year/semester tree.
 * Static column on desktop, slide-in drawer on mobile.
 */
export function Sidebar({ years }: SidebarProps) {
  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const setSidebarOpen = useUiStore((state) => state.setSidebarOpen);

  return (
    <>
      {sidebarOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-primary/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation menu"
        />
      )}
      <aside
        aria-label="Curriculum navigation"
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] overflow-y-auto border-r border-border bg-surface p-4 shadow-card scrollbar-thin transition-transform duration-200 lg:sticky lg:top-14 lg:z-auto lg:h-[calc(100vh-3.5rem)] lg:w-64 lg:max-w-none lg:translate-x-0 lg:bg-background lg:shadow-none ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <Suspense
          fallback={
            <p className="px-2 py-4 text-xs text-muted">Loading navigation…</p>
          }
        >
          <SidebarNav years={years} />
        </Suspense>
      </aside>
    </>
  );
}

function navLinkClass(active: boolean): string {
  return `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors ${
    active
      ? "bg-surface-muted font-medium text-primary"
      : "text-muted hover:bg-surface-muted/60 hover:text-foreground"
  }`;
}

function SidebarNav({ years }: { years: NavYearItem[] }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const setSidebarOpen = useUiStore((state) => state.setSidebarOpen);

  const activeYear = Number.parseInt(searchParams.get("year") ?? "", 10);
  const activeSemester = Number.parseInt(
    searchParams.get("semester") ?? "",
    10
  );
  const close = () => setSidebarOpen(false);

  return (
    <nav>
      <p className="px-2.5 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted">
        Workspace
      </p>
      <ul className="space-y-0.5">
        <li>
          <Link
            href="/dashboard"
            onClick={close}
            className={navLinkClass(
              pathname === "/dashboard" && !searchParams.get("year")
            )}
          >
            <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden />
            Dashboard
          </Link>
        </li>
        <li>
          <Link
            href="/library"
            onClick={close}
            className={navLinkClass(pathname === "/library")}
          >
            <Library className="h-4 w-4 shrink-0" aria-hidden />
            Library
          </Link>
        </li>
        <li>
          <Link
            href="/admin"
            onClick={close}
            className={navLinkClass(pathname.startsWith("/admin"))}
          >
            <Shield className="h-4 w-4 shrink-0" aria-hidden />
            Admin
          </Link>
        </li>
      </ul>

      <p className="px-2.5 pb-1 pt-5 text-[11px] font-semibold uppercase tracking-wider text-muted">
        Curriculum
      </p>
      <ul className="space-y-3">
        {years.map((year) => (
          <li key={year.slug}>
            <p className="px-2.5 text-xs font-semibold text-foreground" title={year.title}>
              Year {year.year}
            </p>
            <ul className="mt-1 space-y-0.5">
              {year.semesters.map((semester) => {
                const active =
                  activeYear === year.year && activeSemester === semester.semester;
                return (
                  <li key={semester.slug}>
                    <Link
                      href={`/dashboard?year=${year.year}&semester=${semester.semester}`}
                      onClick={close}
                      className={`block rounded-lg px-2.5 py-1.5 text-sm transition-colors ${
                        active
                          ? "bg-surface-muted font-medium text-primary"
                          : "text-muted hover:bg-surface-muted/60 hover:text-foreground"
                      }`}
                      aria-current={active ? "page" : undefined}
                    >
                      Semester {semester.semester}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
    </nav>
  );
}

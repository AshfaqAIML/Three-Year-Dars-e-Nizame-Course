"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, KeyRound, Loader2, ShieldCheck } from "lucide-react";
import { useStudyStore } from "@/store/useStudyStore";

function resolveSafeNextPath(raw: string | null): string {
  if (!raw) return "/admin";
  if (raw.startsWith("/") && !raw.startsWith("//")) {
    return raw;
  }
  return "/admin";
}

export function AdminLoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const setAuthenticated = useStudyStore((state) => state.setAuthenticated);

  const nextPath = resolveSafeNextPath(searchParams.get("next"));

  const [password, setPassword] = useState("");
  const [checkingSession, setCheckingSession] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function checkExistingSession(): Promise<void> {
      try {
        const res = await fetch("/api/admin/login", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as { authenticated?: boolean };
        if (json.authenticated === true && !cancelled) {
          setAuthenticated(true);
          router.replace(nextPath);
          return;
        }
      } catch {
        // Ignore network errors while checking session
      } finally {
        if (!cancelled) setCheckingSession(false);
      }
    }

    void checkExistingSession();
    return () => {
      cancelled = true;
    };
  }, [nextPath, router, setAuthenticated]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!password.trim() || submitting) return;

    setSubmitting(true);
    setErrorMessage(null);

    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });

      const json = (await res.json().catch(() => ({}))) as {
        authenticated?: boolean;
        error?: string;
      };

      if (!res.ok || !json.authenticated) {
        setErrorMessage(
          json.error || `Sign-in failed with status ${res.status}.`
        );
        return;
      }

      setAuthenticated(true);
      router.replace(nextPath);
      router.refresh();
    } catch {
      setErrorMessage(
        "Could not reach /api/admin/login. Verify the server is running and try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-content flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-border bg-surface p-6 shadow-card sm:p-8">
        <div className="space-y-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-sm">
            <ShieldCheck className="h-6 w-6" aria-hidden />
          </div>
          <p
            dir="rtl"
            lang="ar"
            className="font-arabic text-xl font-bold text-primary"
          >
            لوحة إدارة درس نظامی
          </p>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Admin Sign In
          </h1>
          <p className="text-xs leading-relaxed text-muted">
            Sign in with your configured <code className="rounded bg-surface-muted px-1 py-0.5 text-[11px] text-primary">ADMIN_PASSWORD</code> to upload PDFs to Cloudflare R2 and commit curriculum updates to GitHub.
          </p>
        </div>

        {checkingSession ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted">
            <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden />
            <span>Checking session...</span>
          </div>
        ) : (
          <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-password"
                className="block text-xs font-semibold text-foreground"
              >
                Administrator Password
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
                <input
                  id="admin-password"
                  type="password"
                  autoComplete="current-password"
                  autoFocus
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter admin password"
                  className="h-10 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted focus:border-primary/50 focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            {errorMessage ? (
              <div
                role="alert"
                className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-xs font-medium text-red-700 dark:text-red-300"
              >
                {errorMessage}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting || password.length === 0}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  <span>Signing in...</span>
                </>
              ) : (
                <span>Sign In to Admin Panel</span>
              )}
            </button>
          </form>
        )}

        <div className="border-t border-border pt-4 text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            <span>Return to Curriculum Dashboard</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useEffect } from "react";
import { AlertCircle, Cloud, CloudOff, Loader2 } from "lucide-react";
import { getSyncStatusLabel, useStudyStore } from "@/store/useStudyStore";

interface SyncStatusBadgeProps {
  /** Set true on one mounted instance (e.g., TopBar) to auto-hydrate on mount. */
  autoInit?: boolean;
  className?: string;
}

/**
 * Live study-progress sync indicator for the TopBar:
 * Synced · Saving… · Local Only · Sync Error.
 */
export function SyncStatusBadge({
  autoInit = false,
  className = "",
}: SyncStatusBadgeProps) {
  const {
    syncStatus,
    lastSyncedAt,
    lastError,
    hasHydrated,
    hydrate,
    fetchRemoteProgress,
  } = useStudyStore();

  useEffect(() => {
    if (!autoInit || hasHydrated) return;
    hydrate();
    void fetchRemoteProgress();
  }, [autoInit, hasHydrated, hydrate, fetchRemoteProgress]);

  const label = getSyncStatusLabel(syncStatus, lastSyncedAt);
  const titleText = lastError
    ? lastError
    : lastSyncedAt
    ? `Last synced: ${new Date(lastSyncedAt).toLocaleString()}`
    : "Changes are saved instantly in your browser.";

  return (
    <span
      title={titleText}
      aria-live="polite"
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
        syncStatus === "saved"
          ? "border-primary/25 bg-primary/10 text-primary"
          : syncStatus === "syncing"
          ? "border-gold/40 bg-gold/15 text-foreground"
          : syncStatus === "error"
          ? "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
          : syncStatus === "offline"
          ? "border-border bg-surface-muted text-muted"
          : "border-border bg-surface text-muted"
      } ${className}`}
    >
      {syncStatus === "syncing" ? (
        <Loader2 className="h-3 w-3 animate-spin text-gold" aria-hidden />
      ) : syncStatus === "saved" ? (
        <Cloud className="h-3 w-3" aria-hidden />
      ) : syncStatus === "error" ? (
        <AlertCircle className="h-3 w-3" aria-hidden />
      ) : (
        <CloudOff className="h-3 w-3" aria-hidden />
      )}
      <span>{label}</span>
    </span>
  );
}

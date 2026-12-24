"use client";

import { create } from "zustand";
import type { BookProgress } from "@/types/curriculum";

const PROGRESS_STORAGE_KEY = "dars-study-progress-v1";
const META_STORAGE_KEY = "dars-study-meta-v1";
const SYNC_DEBOUNCE_MS = 1500;
const KEEPALIVE_MAX_BYTES = 60 * 1024;

export type SyncStatus = "idle" | "syncing" | "saved" | "offline" | "error";

interface StoredMeta {
  lastSyncedAt: string | null;
  pendingBookIds: string[];
}

export const EMPTY_BOOK_PROGRESS: BookProgress = {
  status: "not_started",
  percent_complete: 0,
  current_page: 0,
  completed_lessons: 0,
  last_studied_at: null,
  notes: "",
};

interface StudyState {
  progressByBook: Record<string, BookProgress>;
  pendingBookIds: string[];
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  lastError: string | null;
  isAuthenticated: boolean | null;
  hasHydrated: boolean;

  /** Hydrates immediately from localStorage and optionally merges initial server progress. */
  hydrate: (serverProgress?: Record<string, BookProgress>) => void;
  /** Checks auth status and pulls latest progress from GET /api/progress. */
  fetchRemoteProgress: () => Promise<void>;
  /** Updates a book optimistically in state + localStorage and queues a debounced (1.5s) GitHub sync. */
  updateBookProgress: (
    bookId: string,
    patch: Partial<BookProgress>,
    baseFallback?: BookProgress
  ) => void;
  /** Immediately flushes any queued progress changes to PATCH /api/progress. */
  flushSync: (options?: { keepalive?: boolean }) => Promise<void>;
  /** Updates client auth awareness after login/logout and flushes queued edits on login. */
  setAuthenticated: (authenticated: boolean) => void;
  /** Resolves effective progress for a book using local store state or fallback syllabus defaults. */
  getBookProgress: (bookId: string, fallback?: BookProgress) => BookProgress;
  clearError: () => void;
}

let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let listenersRegistered = false;
let isFlushing = false;
let needsFollowUpFlush = false;

function readLocalProgress(): Record<string, BookProgress> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return {};
    }
    return parsed as Record<string, BookProgress>;
  } catch {
    return {};
  }
}

function readLocalMeta(): StoredMeta {
  if (typeof window === "undefined") {
    return { lastSyncedAt: null, pendingBookIds: [] };
  }
  try {
    const raw = window.localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return { lastSyncedAt: null, pendingBookIds: [] };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return { lastSyncedAt: null, pendingBookIds: [] };
    }
    const record = parsed as Record<string, unknown>;
    return {
      lastSyncedAt:
        typeof record.lastSyncedAt === "string" ? record.lastSyncedAt : null,
      pendingBookIds: Array.isArray(record.pendingBookIds)
        ? record.pendingBookIds.filter((id): id is string => typeof id === "string")
        : [],
    };
  } catch {
    return { lastSyncedAt: null, pendingBookIds: [] };
  }
}

function persistLocalState(
  progressByBook: Record<string, BookProgress>,
  meta: StoredMeta
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify(progressByBook)
    );
    window.localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // Ignore quota or private-browsing storage errors gracefully
  }
}

function parseTimestamp(value: string | null | undefined): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Merges remote GitHub progress into local state so newer offline edits are never clobbered.
 * A locally pending (unsynced) edit only loses to the remote copy if the remote timestamp
 * is strictly newer; otherwise remote wins ties so server state converges.
 */
function mergeProgressMaps(
  localMap: Record<string, BookProgress>,
  remoteMap: Record<string, BookProgress>,
  pendingIds: ReadonlySet<string>
): Record<string, BookProgress> {
  const merged: Record<string, BookProgress> = { ...localMap };

  for (const [bookId, remoteEntry] of Object.entries(remoteMap)) {
    const localEntry = merged[bookId];
    if (!localEntry) {
      merged[bookId] = remoteEntry;
      continue;
    }

    if (pendingIds.has(bookId)) {
      const localTs = parseTimestamp(localEntry.last_studied_at);
      const remoteTs = parseTimestamp(remoteEntry.last_studied_at);
      if (remoteTs > localTs) {
        merged[bookId] = remoteEntry;
      }
      continue;
    }

    const localTs = parseTimestamp(localEntry.last_studied_at);
    const remoteTs = parseTimestamp(remoteEntry.last_studied_at);
    if (remoteTs >= localTs) {
      merged[bookId] = remoteEntry;
    }
  }

  return merged;
}

function clearDebounceTimer(): void {
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
}

function scheduleDebouncedFlush(): void {
  clearDebounceTimer();
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void useStudyStore.getState().flushSync();
  }, SYNC_DEBOUNCE_MS);
}

function registerWindowListenersOnce(): void {
  if (typeof window === "undefined" || listenersRegistered) return;
  listenersRegistered = true;

  window.addEventListener("online", () => {
    const state = useStudyStore.getState();
    if (state.pendingBookIds.length > 0 && state.isAuthenticated !== false) {
      void state.flushSync();
    } else if (state.syncStatus === "offline" && state.isAuthenticated) {
      useStudyStore.setState({ syncStatus: state.lastSyncedAt ? "saved" : "idle" });
    }
  });

  window.addEventListener("offline", () => {
    useStudyStore.setState({ syncStatus: "offline" });
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      const state = useStudyStore.getState();
      if (state.pendingBookIds.length > 0 && state.isAuthenticated === true) {
        void state.flushSync({ keepalive: true });
      }
    }
  });
}

export function getSyncStatusLabel(
  status: SyncStatus,
  lastSyncedAt: string | null
): string {
  switch (status) {
    case "syncing":
      return "Saving…";
    case "saved":
      return "Synced";
    case "offline":
      return "Local Only";
    case "error":
      return "Sync Error";
    case "idle":
    default:
      return lastSyncedAt ? "Synced" : "Local Only";
  }
}

export const useStudyStore = create<StudyState>((set, get) => ({
  progressByBook: {},
  pendingBookIds: [],
  syncStatus: "idle",
  lastSyncedAt: null,
  lastError: null,
  isAuthenticated: null,
  hasHydrated: false,

  hydrate: (serverProgress) => {
    registerWindowListenersOnce();

    const localMap = readLocalProgress();
    const localMeta = readLocalMeta();
    const pendingSet = new Set(localMeta.pendingBookIds);

    const mergedMap = serverProgress
      ? mergeProgressMaps(localMap, serverProgress, pendingSet)
      : localMap;

    const isOnline = typeof navigator === "undefined" ? true : navigator.onLine;
    const initialStatus: SyncStatus = !isOnline
      ? "offline"
      : localMeta.lastSyncedAt && localMeta.pendingBookIds.length === 0
      ? "saved"
      : "idle";

    persistLocalState(mergedMap, localMeta);

    set({
      progressByBook: mergedMap,
      pendingBookIds: localMeta.pendingBookIds,
      lastSyncedAt: localMeta.lastSyncedAt,
      syncStatus: initialStatus,
      hasHydrated: true,
    });
  },

  fetchRemoteProgress: async () => {
    if (typeof window === "undefined") return;
    if (!navigator.onLine) {
      set({ syncStatus: "offline" });
      return;
    }

    try {
      const [authRes, progressRes] = await Promise.all([
        fetch("/api/admin/login", { cache: "no-store" }),
        fetch("/api/progress", { cache: "no-store" }),
      ]);

      let authenticated = false;
      if (authRes.ok) {
        const authJson: unknown = await authRes.json();
        authenticated =
          typeof authJson === "object" &&
          authJson !== null &&
          (authJson as Record<string, unknown>).authenticated === true;
      }

      if (!progressRes.ok) {
        set({
          isAuthenticated: authenticated,
          syncStatus: "offline",
        });
        return;
      }

      const progressJson: unknown = await progressRes.json();
      const record =
        typeof progressJson === "object" && progressJson !== null
          ? (progressJson as Record<string, unknown>)
          : {};

      const configured = record.configured !== false;
      const remoteBooks =
        typeof record.books === "object" && record.books !== null
          ? (record.books as Record<string, BookProgress>)
          : {};
      const remoteUpdatedAt =
        typeof record.updatedAt === "string" ? record.updatedAt : null;

      const currentState = get();
      const pendingSet = new Set(currentState.pendingBookIds);
      const mergedMap = mergeProgressMaps(
        currentState.progressByBook,
        remoteBooks,
        pendingSet
      );

      const nextSyncedAt = remoteUpdatedAt ?? currentState.lastSyncedAt;
      persistLocalState(mergedMap, {
        lastSyncedAt: nextSyncedAt,
        pendingBookIds: currentState.pendingBookIds,
      });

      set({
        progressByBook: mergedMap,
        isAuthenticated: authenticated,
        lastSyncedAt: nextSyncedAt,
        syncStatus:
          authenticated && configured
            ? currentState.pendingBookIds.length > 0
              ? "idle"
              : nextSyncedAt
              ? "saved"
              : "idle"
            : "offline",
      });

      if (
        authenticated &&
        configured &&
        currentState.pendingBookIds.length > 0
      ) {
        scheduleDebouncedFlush();
      }
    } catch {
      set({ syncStatus: "offline" });
    }
  },

  updateBookProgress: (bookId, patch, baseFallback) => {
    const state = get();
    const existing =
      state.progressByBook[bookId] ?? baseFallback ?? EMPTY_BOOK_PROGRESS;
    const nowIso = patch.last_studied_at ?? new Date().toISOString();

    const updated: BookProgress = {
      ...existing,
      ...patch,
      last_studied_at: nowIso,
    };

    const nextProgressMap: Record<string, BookProgress> = {
      ...state.progressByBook,
      [bookId]: updated,
    };

    const nextPending = state.pendingBookIds.includes(bookId)
      ? state.pendingBookIds
      : [...state.pendingBookIds, bookId];

    persistLocalState(nextProgressMap, {
      lastSyncedAt: state.lastSyncedAt,
      pendingBookIds: nextPending,
    });

    const canAttemptSync =
      typeof navigator !== "undefined" &&
      navigator.onLine &&
      state.isAuthenticated !== false;

    set({
      progressByBook: nextProgressMap,
      pendingBookIds: nextPending,
      lastError: null,
      syncStatus: canAttemptSync ? "syncing" : "offline",
    });

    if (canAttemptSync) {
      scheduleDebouncedFlush();
    }
  },

  flushSync: async (options) => {
    clearDebounceTimer();

    if (isFlushing) {
      needsFollowUpFlush = true;
      return;
    }

    const snapshot = get();
    const queuedIds = [...snapshot.pendingBookIds];
    if (queuedIds.length === 0) return;

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      set({ syncStatus: "offline" });
      return;
    }

    if (snapshot.isAuthenticated === false) {
      set({ syncStatus: "offline", lastError: "Sign in to sync to GitHub." });
      return;
    }

    const sentEntries: Array<{ bookId: string; progress: BookProgress }> = [];
    for (const bookId of queuedIds) {
      const entry = snapshot.progressByBook[bookId];
      if (entry) {
        sentEntries.push({ bookId, progress: entry });
      }
    }

    if (sentEntries.length === 0) {
      set({ pendingBookIds: [] });
      return;
    }

    const bodyPayload =
      sentEntries.length === 1 && sentEntries[0]
        ? {
            bookId: sentEntries[0].bookId,
            progress: sentEntries[0].progress,
          }
        : {
            updates: sentEntries.map((item) => ({
              bookId: item.bookId,
              progress: item.progress,
            })),
          };

    const serializedBody = JSON.stringify(bodyPayload);
    const useKeepalive =
      Boolean(options?.keepalive) &&
      new TextEncoder().encode(serializedBody).byteLength < KEEPALIVE_MAX_BYTES;

    isFlushing = true;
    set({ syncStatus: "syncing", lastError: null });

    try {
      const response = await fetch("/api/progress", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: serializedBody,
        keepalive: useKeepalive,
      });

      if (response.status === 401 || response.status === 403) {
        set({
          isAuthenticated: false,
          syncStatus: "offline",
          lastError: "Sign in to sync progress to GitHub.",
        });
        return;
      }

      if (response.status === 503) {
        set({
          syncStatus: "offline",
          lastError: "GitHub sync is not configured yet.",
        });
        return;
      }

      if (!response.ok) {
        let message = `Sync failed (${response.status}).`;
        try {
          const errJson: unknown = await response.json();
          if (
            typeof errJson === "object" &&
            errJson !== null &&
            typeof (errJson as Record<string, unknown>).error === "string"
          ) {
            message = (errJson as Record<string, string>).error ?? message;
          }
        } catch {
          // Keep default message
        }
        set({ syncStatus: "error", lastError: message });
        return;
      }

      const result: unknown = await response.json();
      const syncedAt =
        typeof result === "object" &&
        result !== null &&
        typeof (result as Record<string, unknown>).syncedAt === "string"
          ? ((result as Record<string, unknown>).syncedAt as string)
          : new Date().toISOString();

      // Keep any book IDs that were edited again *while* this PATCH was in flight
      const sentTimestampById = new Map<string, string | null>(
        sentEntries.map((item) => [item.bookId, item.progress.last_studied_at])
      );

      const latestState = get();
      const remainingPending = latestState.pendingBookIds.filter((bookId) => {
        if (!sentTimestampById.has(bookId)) return true;
        const sentTs = sentTimestampById.get(bookId);
        const currentTs = latestState.progressByBook[bookId]?.last_studied_at;
        return currentTs !== sentTs;
      });

      persistLocalState(latestState.progressByBook, {
        lastSyncedAt: syncedAt,
        pendingBookIds: remainingPending,
      });

      set({
        isAuthenticated: true,
        pendingBookIds: remainingPending,
        lastSyncedAt: syncedAt,
        lastError: null,
        syncStatus: remainingPending.length === 0 ? "saved" : "syncing",
      });
    } catch {
      set({
        syncStatus: "offline",
        lastError: "Saved locally while offline.",
      });
    } finally {
      isFlushing = false;
      if (needsFollowUpFlush || (get().pendingBookIds.length > 0 && get().syncStatus === "syncing")) {
        needsFollowUpFlush = false;
        scheduleDebouncedFlush();
      }
    }
  },

  setAuthenticated: (authenticated) => {
    set({ isAuthenticated: authenticated });
    if (authenticated && get().pendingBookIds.length > 0) {
      scheduleDebouncedFlush();
    } else if (!authenticated) {
      set({ syncStatus: "offline" });
    }
  },

  getBookProgress: (bookId, fallback) => {
    return get().progressByBook[bookId] ?? fallback ?? EMPTY_BOOK_PROGRESS;
  },

  clearError: () => set({ lastError: null }),
}));

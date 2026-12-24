"use client";

import { create } from "zustand";
import type { ReadingTheme } from "@/types/curriculum";

/** localStorage key for the persisted theme (shared with the pre-hydration
    bootstrap script in app/layout.tsx). */
export const THEME_STORAGE_KEY = "dars-theme";

interface UiState {
  /** Active reading theme, applied as `data-theme` on <html>. */
  theme: ReadingTheme;
  /** Mobile navigation drawer. */
  sidebarOpen: boolean;
  /** Global search modal (Ctrl+K / Cmd+K). */
  searchOpen: boolean;
  setTheme: (theme: ReadingTheme) => void;
  setSidebarOpen: (open: boolean) => void;
  setSearchOpen: (open: boolean) => void;
}

function applyThemeToDocument(theme: ReadingTheme): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme", theme);
}

export const useUiStore = create<UiState>((set) => ({
  theme: "light",
  sidebarOpen: false,
  searchOpen: false,

  setTheme: (theme) => {
    applyThemeToDocument(theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Storage can be unavailable in private/restricted contexts.
    }
    set({ theme });
  },

  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  setSearchOpen: (searchOpen) => set({ searchOpen }),
}));

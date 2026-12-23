import type { SourceDirectoryItem } from "@/types/curriculum";

export interface WeeklyScheduleDay {
  day: string;
  label: string;
  hours: string;
  focusType: "fann_maqsad" | "takrar";
  primaryBlock: string;
  secondaryBlock: string;
  tip: string;
}

/**
 * Validates that an external link uses http:// or https:// before rendering an anchor.
 */
export function isSafeHttpUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Extracts a clean display hostname (without leading "www.") for source badges.
 */
export function getUrlHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return url;
  }
}

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

/**
 * Matches a book's `recommended_sources` identifiers or names against `sources_directory`.
 * Falls back to the directory items when no explicit match is found so learners always
 * have quick links to verified Hanafi-Barelvi PDF libraries.
 */
export function resolveBookSources(
  recommendedSources: readonly string[],
  sourcesDirectory: readonly SourceDirectoryItem[]
): SourceDirectoryItem[] {
  const safeDirectory = sourcesDirectory.filter((item) => isSafeHttpUrl(item.url));
  if (safeDirectory.length === 0) return [];

  if (recommendedSources.length === 0) {
    return safeDirectory.slice(0, 4);
  }

  const matched: SourceDirectoryItem[] = [];
  const seenIds = new Set<string>();

  for (const rawRef of recommendedSources) {
    const normRef = normalizeToken(rawRef);
    if (!normRef) continue;

    for (const entry of safeDirectory) {
      if (seenIds.has(entry.id)) continue;

      const normId = normalizeToken(entry.id);
      const normName = normalizeToken(entry.name);

      const isMatch =
        normId === normRef ||
        normName === normRef ||
        (normRef.length >= 3 && (normId.includes(normRef) || normName.includes(normRef))) ||
        (normId.length >= 3 && normRef.includes(normId));

      if (isMatch) {
        matched.push(entry);
        seenIds.add(entry.id);
      }
    }
  }

  return matched.length > 0 ? matched : safeDirectory.slice(0, 4);
}

/**
 * Structured 15–18 hour weekly study cadence (6 study days + Day 7 Takrar & review).
 * Balances pre-study (Mutala'ah), lecture/text study (Dars), and peer/self revision (Takrar).
 */
export const WEEKLY_STUDY_SCHEDULE: readonly WeeklyScheduleDay[] = [
  {
    day: "Day 1",
    label: "Monday · Grammar & Foundations",
    hours: "2.5 hrs",
    focusType: "fann_maqsad",
    primaryBlock: "90 min Fann (Sarf / Nahw / Mantiq) — Dars lecture + Tarkib drill",
    secondaryBlock: "60 min Mutala'ah of next lesson & Urdu Sharh vocabulary notes",
    tip: "Write out verb paradigms (Gardaan) and I'rab rules by hand before opening the Sharh.",
  },
  {
    day: "Day 2",
    label: "Tuesday · Core Text (Fiqh / Usul)",
    hours: "2.5 hrs",
    focusType: "fann_maqsad",
    primaryBlock: "90 min Maqsad (Fiqh / Usul al-Fiqh) — Arabic Matn paired with Sharh",
    secondaryBlock: "60 min Note key Hanafi rulings (Masa'il) and proofs (Dala'il)",
    tip: "Read the Arabic ibarat aloud once unassisted before checking the Urdu translation.",
  },
  {
    day: "Day 3",
    label: "Wednesday · Instrumental Sciences",
    hours: "2.5 hrs",
    focusType: "fann_maqsad",
    primaryBlock: "90 min Fann (Balaghah / Arabic / Tajweed) — Dars & example analysis",
    secondaryBlock: "60 min Quick revision of Day 1–2 flashcards or Tarkib margins",
    tip: "Anchor every rhetorical or grammatical rule to one Qur'anic verse or Hadith example.",
  },
  {
    day: "Day 4",
    label: "Thursday · Hadith & Tafsir Focus",
    hours: "2.5 hrs",
    focusType: "fann_maqsad",
    primaryBlock: "90 min Maqsad (Hadith / Usul al-Hadith / Tafsir) — Sharh reading",
    secondaryBlock: "60 min Summarize chain notes, Asbab al-Nuzul, or Fiqh takeaways",
    tip: "Keep cross-references between Hadith chapters and your active Fiqh book.",
  },
  {
    day: "Day 5",
    label: "Friday · Aqeedah, Seerah & Light Drill",
    hours: "2.0 hrs",
    focusType: "fann_maqsad",
    primaryBlock: "75 min Aqeedah / Seerah — careful conceptual reading with annotations",
    secondaryBlock: "45 min Light Arabic reading fluency & Tajweed/Qira'at practice",
    tip: "Use Friday's lighter block to clear any half-finished lesson from earlier in the week.",
  },
  {
    day: "Day 6",
    label: "Saturday · Intensive Catch-Up & Text Study",
    hours: "2.5–3.0 hrs",
    focusType: "fann_maqsad",
    primaryBlock: "90 min Active primary book — finish weekly target pages & Dars",
    secondaryBlock: "60–90 min Written synthesis of difficult ibarat & open questions",
    tip: "Update each book's page number and status selector before closing your desk.",
  },
  {
    day: "Day 7",
    label: "Sunday · Takrar & Weekly Review",
    hours: "2.0–3.0 hrs",
    focusType: "takrar",
    primaryBlock: "90 min Full-week Takrar — explain key lessons aloud without looking",
    secondaryBlock: "30–90 min Review past papers, back up JSON notes, and set next week's pages",
    tip: "Never start new chapters on Day 7; consolidation turns reading into lasting knowledge.",
  },
];

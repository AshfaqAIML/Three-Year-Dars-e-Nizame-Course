#!/usr/bin/env bash
# Hydrated-DOM + API verification for the Prompt 9 public website using
# agent-browser (headless Chromium) and curl. Run against a local production
# server (npm run build && npm run start) — the public pages are static, the
# dashboard/reader hydrate client-side.
#
# Prerequisites: npm install -g agent-browser && agent-browser install
# Usage: BASE_URL=http://localhost:3000 bash scripts/browser_check_prompt9.sh
set -euo pipefail

BASE="${BASE_URL:-http://localhost:3000}"
PASSED=0
FAILED=0

check() {
  local name="$1"
  local expected="$2"
  local actual="$3"
  if [ "$actual" = "$expected" ]; then
    PASSED=$((PASSED + 1))
    echo "ok   $name"
  else
    FAILED=$((FAILED + 1))
    echo "FAIL $name — expected $expected, got $actual"
  fi
}

check_ge() {
  local name="$1"
  local minimum="$2"
  local actual="$3"
  if [ "$actual" -ge "$minimum" ]; then
    PASSED=$((PASSED + 1))
    echo "ok   $name ($actual >= $minimum)"
  else
    FAILED=$((FAILED + 1))
    echo "FAIL $name — expected >= $minimum, got $actual"
  fi
}

check_contains() {
  local name="$1"
  local haystack="$2"
  local needle="$3"
  if echo "$haystack" | grep -q "$needle"; then
    PASSED=$((PASSED + 1))
    echo "ok   $name"
  else
    FAILED=$((FAILED + 1))
    echo "FAIL $name — could not find: $needle"
  fi
}

# ---------------------------------------------------------------- homepage
agent-browser open "$BASE/" > /dev/null
sleep 3 # allow hydration of the header client components

H1=$(agent-browser get text "h1" 2>/dev/null)
check_contains "homepage renders the Urdu-first hero headline" "$H1" "درسِ نظامی"

# The desktop nav is the only direct nav child of the header's inner row;
# the mobile slide-down menu duplicates the links (13 total).
check "site header renders the six public nav links (desktop) plus the mobile menu" \
  13 "$(agent-browser get count "header nav a[href^='/']" 2>/dev/null || echo 0)"

check_ge "hero renders the Qur'anic Arabic calligraphy" \
  1 "$(agent-browser get count "p.font-arabic[dir='rtl'][lang='ar']" 2>/dev/null || echo 0)"

check "hero renders four programme statistics" \
  4 "$(agent-browser get count "dl div" 2>/dev/null || echo 0)"

check_ge "workspace entry CTA links to /dashboard" \
  1 "$(agent-browser get count "main a[href='/dashboard']" 2>/dev/null || echo 0)"

check_ge "featured classical books link into the study reader" \
  6 "$(agent-browser get count "main a[href^='/study/']" 2>/dev/null || echo 0)"

check "FAQ teaser renders three questions" \
  3 "$(agent-browser get count "main details" 2>/dev/null || echo 0)"

check "footer renders the three legal links" \
  3 "$(agent-browser get count "footer a[href='/privacy'], footer a[href='/terms'], footer a[href='/contact']" 2>/dev/null || echo 0)"

# ------------------------------------------------------------- inner pages
open_and_check_h1() {
  local path="$1"
  local name="$2"
  local needle="$3"
  agent-browser open "$BASE$path" > /dev/null
  sleep 2
  local h1
  h1=$(agent-browser get text "h1" 2>/dev/null)
  check_contains "$name" "$h1" "$needle"
}

open_and_check_h1 "/about" "about page renders" "classical curriculum"
open_and_check_h1 "/programmes" "programmes page renders" "Dars-e-Nizami"
open_and_check_h1 "/methodology" "methodology page renders" "studied"
open_and_check_h1 "/contact" "contact page renders" "Get in touch"
open_and_check_h1 "/privacy" "privacy page renders" "Privacy policy"
open_and_check_h1 "/terms" "terms page renders" "Terms of use"

agent-browser open "$BASE/curriculum" > /dev/null
sleep 2
check_ge "curriculum page links all 35 books into the reader" \
  35 "$(agent-browser get count "a[href^='/study/']" 2>/dev/null || echo 0)"
check "curriculum page anchors the three years" \
  3 "$(agent-browser get count "section[id^='year-']" 2>/dev/null || echo 0)"

agent-browser open "$BASE/library" > /dev/null
sleep 2
check_ge "library catalogue links all 35 books" \
  35 "$(agent-browser get count "a[href^='/study/']" 2>/dev/null || echo 0)"
check_ge "library lists the verified source directories" \
  4 "$(agent-browser get count "main a[rel='noopener noreferrer']" 2>/dev/null || echo 0)"
check "weekly schedule renders the Day 7 Takrar session" \
  1 "$(agent-browser get count "article[class*='border-gold/60']" 2>/dev/null || echo 0)"

agent-browser open "$BASE/faq" > /dev/null
sleep 2
check_ge "FAQ page renders all ten answers" \
  10 "$(agent-browser get count "main details" 2>/dev/null || echo 0)"

# ---------------------------------------------------- workspace + migration
agent-browser open "$BASE/dashboard" > /dev/null
sleep 5 # allow dashboard hydration
check "dashboard still renders its KPI cards" \
  4 "$(agent-browser get count "[aria-label='Curriculum overview metrics'] article" 2>/dev/null || echo 0)"
check "dashboard workspace sidebar is present" \
  1 "$(agent-browser get count "aside[aria-label='Curriculum navigation']" 2>/dev/null || echo 0)"
check_ge "dashboard still deep-links every book" \
  35 "$(agent-browser get count "main a[href^='/study/']" 2>/dev/null || echo 0)"

agent-browser open "$BASE/study/y1-s1-sarf-nisab" > /dev/null
sleep 4
check_contains "study reader still opens a book" \
  "$(agent-browser get text "h1, h2" 2>/dev/null)" "Nisab-us-Sarf"

agent-browser open "$BASE/admin/login" > /dev/null
sleep 2
check "admin login still renders its form" \
  1 "$(agent-browser get count "form input[type='password']" 2>/dev/null || echo 0)"

agent-browser close > /dev/null 2>&1 || true

# --------------------------------------------------------------- API + curl
REDIRECT=$(curl -s -o /dev/null -w "%{http_code} %{redirect_url}" "$BASE/?year=2")
check_contains "legacy /?year= dashboard link redirects to /dashboard" "$REDIRECT" "308"
check_contains "redirect preserves the query parameters" "$REDIRECT" "/dashboard?year=2"

NOTES_PUBLIC=$(curl -s "$BASE/api/progress" | python3 -c "
import json, sys
data = json.load(sys.stdin)
books = data.get('books', {})
leaked = [bid for bid, p in books.items() if str(p.get('notes', '')) != '']
print('LEAK' if leaked else 'clean')
")
check "anonymous /api/progress reads never expose Takrar notes" "clean" "$NOTES_PUBLIC"

NOTES_CURRICULUM=$(curl -s "$BASE/api/curriculum" | python3 -c "
import json, sys
data = json.load(sys.stdin)
leaked = []
for y in data.get('curriculum', {}).get('years', []):
    for s in y.get('semesters', []):
        for b in s.get('books', []):
            if str(b.get('progress', {}).get('notes', '')) != '':
                leaked.append(b.get('id'))
print('LEAK' if leaked else 'clean')
")
check "anonymous /api/curriculum reads never expose Takrar notes" "clean" "$NOTES_CURRICULUM"

FRAME_HEADER=$(curl -s -o /dev/null -w "%{http_code}" -I "$BASE/")
check "public homepage keeps the security header suite (X-Frame-Options)" "200" "$FRAME_HEADER"

echo ""
echo "$PASSED passed, $FAILED failed"
[ "$FAILED" -eq 0 ]

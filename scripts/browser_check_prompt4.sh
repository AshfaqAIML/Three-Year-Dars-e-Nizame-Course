#!/usr/bin/env bash
# Hydrated-DOM verification for the Prompt 4 dashboard using agent-browser
# (headless Chromium). The dashboard is a client component behind Suspense,
# so curl only sees the skeleton — this script asserts the real rendered UI.
#
# Prerequisites: npm install -g agent-browser && agent-browser install
# Usage: BASE_URL=http://localhost:3000 bash scripts/browser_check_prompt4.sh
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

agent-browser open "$BASE/dashboard" > /dev/null
sleep 5 # allow hydration to complete

check "four KPI overview cards render" \
  4 "$(agent-browser get count "[aria-label='Curriculum overview metrics'] article" 2>/dev/null)"
check "segmented year tabs render (All + Years 1-3)" \
  4 "$(agent-browser get count "[role='tablist'] [role='tab']" 2>/dev/null)"
check "35 book status selectors render" \
  35 "$(agent-browser get count "select[id^='status-']" 2>/dev/null)"
check_ge "deep links to /study/[bookId] render" \
  35 "$(agent-browser get count "a[href*='/study/']" 2>/dev/null)"
check_ge "deep links to /admin render (missing-PDF affordances)" \
  1 "$(agent-browser get count "a[href^='/admin']" 2>/dev/null)"
check "explorer search input renders" \
  1 "$(agent-browser get count "input[type='search']" 2>/dev/null)"
check_ge "progress bars render (KPI + book cards)" \
  36 "$(agent-browser get count "[role='progressbar']" 2>/dev/null)"
check_ge "filter dropdowns render" \
  4 "$(agent-browser get count "#__next select, main select" 2>/dev/null || true)"

H1=$(agent-browser get text "h1" 2>/dev/null)
if echo "$H1" | grep -q "3-Year Intensive Dars-e-Nizami"; then
  PASSED=$((PASSED + 1))
  echo "ok   program title is the dashboard h1"
else
  FAILED=$((FAILED + 1))
  echo "FAIL program title is the dashboard h1 — got: $H1"
fi

agent-browser open "$BASE/library" > /dev/null
sleep 2
LIB_H1=$(agent-browser get text "h1" 2>/dev/null)
if echo "$LIB_H1" | grep -q "The classical book collection"; then
  PASSED=$((PASSED + 1))
  echo "ok   library page h1 renders"
else
  FAILED=$((FAILED + 1))
  echo "FAIL library page h1 renders — got: $LIB_H1"
fi

agent-browser close > /dev/null 2>&1 || true

echo ""
echo "$PASSED passed, $FAILED failed"
[ "$FAILED" -eq 0 ]

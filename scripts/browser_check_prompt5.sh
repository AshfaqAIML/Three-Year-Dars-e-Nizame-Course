#!/usr/bin/env bash
# Hydrated-DOM verification for the Prompt 5 study studio using agent-browser
# (headless Chromium). The studio is a client component behind Suspense, so
# curl only sees the skeleton — this script asserts the real rendered reader.
#
# It runs against the canonical syllabus (no PDFs uploaded yet), so the reader
# shows its "missing PDF" fallback cards, the drawer tabs, the layout switcher
# and book navigation. A PDF-streaming end-to-end check with a local fixture
# PDF is documented in docs/PROMPT_5_VERIFICATION.md.
#
# Prerequisites: npm install -g agent-browser && agent-browser install
# Usage: BASE_URL=http://localhost:3000 bash scripts/browser_check_prompt5.sh
set -euo pipefail

BASE="${BASE_URL:-http://localhost:3000}"
PASSED=0
FAILED=0
BOOK="y1-s1-sarf-nisab"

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

snap_ref() {
  # Extract the first ref for a snapshot line matching $1
  agent-browser snapshot -i 2>/dev/null | grep "$1" | head -1 | grep -oE 'ref=e[0-9]+' | head -1 | sed 's/ref=/@/'
}

agent-browser open "$BASE/study/$BOOK" > /dev/null
sleep 5 # allow hydration

H1=$(agent-browser get text "h1" 2>/dev/null)
if echo "$H1" | grep -q "Nisab-us-Sarf"; then
  PASSED=$((PASSED + 1)); echo "ok   study page h1 shows the book title"
else
  FAILED=$((FAILED + 1)); echo "FAIL study page h1 shows the book title — got: $H1"
fi

# Missing-PDF fallback cards for both panes (canonical data has no uploads).
# agent-browser's count does not support the text= engine; each fallback card
# renders exactly one <h3> heading ("Arabic Matn / Urdu Sharh not uploaded yet").
check "both panes show the missing-PDF fallback" \
  2 "$(agent-browser get count "h3" 2>/dev/null)"
check_ge "Upload-to-R2 admin deep links render (matn + sharh)" \
  2 "$(agent-browser get count "a[href*='/admin?bookId=']" 2>/dev/null)"
check_ge "verified library links render in the fallback cards" \
  2 "$(agent-browser get count "a[target='_blank'][rel*='noopener']" 2>/dev/null)"

# Layout switcher + mobile pane toggle + status select
check "three layout modes render (Sharh/Split/Matn)" \
  3 "$(agent-browser get count "[aria-label='PDF reader layout mode'] button" 2>/dev/null)"
check_ge "status selector renders" \
  1 "$(agent-browser get count "select" 2>/dev/null)"

# Drawer interactions
NOTES_BTN=$(snap_ref '"Notes"')
agent-browser click "$NOTES_BTN" > /dev/null
sleep 1
check "Takrar notes textarea opens" \
  1 "$(agent-browser get count "textarea" 2>/dev/null)"
check "RTL/LTR + script controls render" \
  1 "$(agent-browser get count "select[aria-label='Notes script font']" 2>/dev/null)"
agent-browser fill "textarea" "## Key Takeaway
- test" > /dev/null
sleep 1
TEXT=$(agent-browser snapshot -c 2>/dev/null | grep -oE "Auto-saved|Saving\.\.\." | head -1)
if [ "$TEXT" = "Auto-saved" ]; then
  PASSED=$((PASSED + 1)); echo "ok   notes auto-save indicator settles to Auto-saved"
else
  FAILED=$((FAILED + 1)); echo "FAIL notes auto-save indicator — got: $TEXT"
fi

# Lectures tab with the syllabus fixture
LECTURES_TAB=$(snap_ref 'Lectures (')
agent-browser click "$LECTURES_TAB" > /dev/null
sleep 1
TEXT=$(agent-browser snapshot -c 2>/dev/null | grep -o "Nisab-us-Sarf Complete Dars Playlist" | head -1)
if [ -n "$TEXT" ]; then
  PASSED=$((PASSED + 1)); echo "ok   lecture fixture renders in the Dars tab"
else
  FAILED=$((FAILED + 1)); echo "FAIL lecture fixture renders in the Dars tab"
fi

# Book Info tab
INFO_TAB=$(snap_ref '"Book Info"')
agent-browser click "$INFO_TAB" > /dev/null
sleep 1
TEXT=$(agent-browser snapshot -c 2>/dev/null | grep -o "Manage PDFs & Lectures in Admin" | head -1)
if [ -n "$TEXT" ]; then
  PASSED=$((PASSED + 1)); echo "ok   book info tab shows admin shortcut and metadata"
else
  FAILED=$((FAILED + 1)); echo "FAIL book info tab shows admin shortcut"
fi

# Prev/next book navigation follows syllabus order
NEXT_LINK=$(agent-browser get count "a[href='/study/y1-s1-nahw-khulasat']" 2>/dev/null)
check "next-book link points to syllabus order #02" 1 "$NEXT_LINK"

# Notes persist across reload (store -> localStorage -> restore)
agent-browser open "$BASE/study/$BOOK" > /dev/null
sleep 5
NOTES_BTN=$(snap_ref '"Notes"')
agent-browser click "$NOTES_BTN" > /dev/null
sleep 1
NOTES_VALUE=$(agent-browser get value "textarea" 2>/dev/null | head -1)
if echo "$NOTES_VALUE" | grep -q "Key Takeaway"; then
  PASSED=$((PASSED + 1)); echo "ok   Takrar notes persist across reload"
else
  FAILED=$((FAILED + 1)); echo "FAIL Takrar notes persist across reload — got: $NOTES_VALUE"
fi

agent-browser close > /dev/null 2>&1 || true

echo ""
echo "$PASSED passed, $FAILED failed"
[ "$FAILED" -eq 0 ]

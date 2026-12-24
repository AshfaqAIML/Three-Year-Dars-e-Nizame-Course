#!/usr/bin/env bash
# Hydrated-DOM verification for the Prompt 6 admin portal using agent-browser
# (headless Chromium): the login gate, KPI dashboard, filter pills + search,
# the deep-linked Edit Book drawer with its 3 R2 dropzones, the bulk-upload
# modal, and sign-out.
#
# Prerequisites: npm install -g agent-browser && agent-browser install
# Usage: BASE_URL=http://localhost:3000 ADMIN_PASSWORD=... bash scripts/browser_check_prompt6.sh
set -euo pipefail

BASE="${BASE_URL:-http://localhost:3000}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-test-admin-password-2026}"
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

snap_ref() {
  agent-browser snapshot -i 2>/dev/null | grep "$1" | head -1 | grep -oE 'ref=e[0-9]+' | head -1 | sed 's/ref=/@/'
}

snap_has() {
  agent-browser snapshot -c 2>/dev/null | grep -q "$1"
}

# 1. Unauthenticated /admin redirects to the login gate
agent-browser cookies clear > /dev/null 2>&1 || true
agent-browser open "$BASE/admin" > /dev/null
sleep 4
URL=$(agent-browser get url 2>/dev/null)
if echo "$URL" | grep -q "/admin/login"; then
  PASSED=$((PASSED + 1)); echo "ok   unauthenticated /admin redirects to /admin/login"
else
  FAILED=$((FAILED + 1)); echo "FAIL unauthenticated /admin redirects — url: $URL"
fi
check "login form renders the password field" \
  1 "$(agent-browser get count "#admin-password" 2>/dev/null)"

# 2. Wrong password shows the error alert
agent-browser fill "#admin-password" "totally-wrong-password" > /dev/null
SUBMIT=$(snap_ref '"Sign In to Admin Panel"')
agent-browser click "$SUBMIT" > /dev/null
sleep 2
check "wrong password shows the role=alert error" \
  1 "$(agent-browser get count "[role='alert']" 2>/dev/null)"

# 3. Correct password signs in and lands on the dashboard
agent-browser fill "#admin-password" "$ADMIN_PASSWORD" > /dev/null
SUBMIT=$(snap_ref '"Sign In to Admin Panel"')
agent-browser click "$SUBMIT" > /dev/null
sleep 5
URL=$(agent-browser get url 2>/dev/null)
if echo "$URL" | grep -q "/admin"; then
  if echo "$URL" | grep -q "/admin/login"; then
    FAILED=$((FAILED + 1)); echo "FAIL correct password reaches the dashboard — still on login: $URL"
  else
    PASSED=$((PASSED + 1)); echo "ok   correct password reaches the dashboard"
  fi
else
  FAILED=$((FAILED + 1)); echo "FAIL correct password reaches the dashboard — url: $URL"
fi

# 4. KPI cards, filter pills, search, year filter, curriculum table
check_ge "four KPI cards render" 4 "$(agent-browser get count "section:first-of-type .grid > div" 2>/dev/null || echo 0)"
check "five filter pills render" \
  5 "$(agent-browser get count "[aria-label='Missing resource filters'] button" 2>/dev/null)"
check "search input renders" \
  1 "$(agent-browser get count "[aria-label='Filter admin curriculum table']" 2>/dev/null)"
check "year filter renders" \
  4 "$(agent-browser get count "select[aria-label='Filter by year'] option" 2>/dev/null)"
check "all 35 books render in the table" \
  35 "$(agent-browser get count "tbody tr" 2>/dev/null)"

# 5. KPI numbers reflect the canonical syllabus (0 PDFs, 2 lecture books)
if snap_has "0 / 35"; then
  PASSED=$((PASSED + 1)); echo "ok   KPI cards report 0/35 PDFs for the unconfigured bundle"
else
  FAILED=$((FAILED + 1)); echo "FAIL KPI cards report 0/35 PDFs"
fi

# 6. Filter pills work: Missing Lectures -> 33 books (2 have lectures)
PILL=$(snap_ref '"Missing Lectures (33)"')
agent-browser click "$PILL" > /dev/null
sleep 1
check "Missing Lectures pill filters to 33 books" \
  33 "$(agent-browser get count "tbody tr" 2>/dev/null)"
PILL=$(snap_ref '"All Books (35)"')
agent-browser click "$PILL" > /dev/null
sleep 1

# 7. Instant search works
agent-browser fill "[aria-label='Filter admin curriculum table']" "quduri" > /dev/null
sleep 1
check "instant search narrows to matching books" \
  1 "$(agent-browser get count "tbody tr" 2>/dev/null)"
agent-browser fill "[aria-label='Filter admin curriculum table']" "" > /dev/null
sleep 1

# 8. Deep link /admin?bookId=...&asset=matn auto-opens the drawer
agent-browser open "$BASE/admin?bookId=y1-s1-sarf-nisab&asset=matn" > /dev/null
sleep 5
check "deep link auto-opens the Edit Book drawer" \
  1 "$(agent-browser get count "[role='dialog']" 2>/dev/null)"
check_ge "drawer renders 3 PDF dropzones (matn / sharh / past papers)" \
  3 "$(agent-browser get count "input[type='file'][accept*='pdf']" 2>/dev/null)"
if snap_has "Schema filename"; then
  PASSED=$((PASSED + 1)); echo "ok   dropzones show expected schema filenames"
else
  FAILED=$((FAILED + 1)); echo "FAIL dropzones show expected schema filenames"
fi
if snap_has "Save & Commit to GitHub"; then
  PASSED=$((PASSED + 1)); echo "ok   drawer offers Save & Commit to GitHub"
else
  FAILED=$((FAILED + 1)); echo "FAIL drawer offers Save & Commit to GitHub"
fi
if snap_has "Sharh Title (Urdu / English Metadata)"; then
  PASSED=$((PASSED + 1)); echo "ok   RTL Nastaliq sharh_title editor renders"
else
  FAILED=$((FAILED + 1)); echo "FAIL sharh_title editor renders"
fi
if snap_has "Dars Lectures Manager (1)"; then
  PASSED=$((PASSED + 1)); echo "ok   Lectures Manager renders the existing fixture"
else
  FAILED=$((FAILED + 1)); echo "FAIL Lectures Manager renders the existing fixture"
fi

# 9. Bulk upload modal (close the drawer first — it overlays the toolbar)
agent-browser click "[aria-label='Close edit drawer']" > /dev/null
sleep 1
BULK=$(snap_ref '"Bulk Upload Mode"')
agent-browser click "$BULK" > /dev/null
sleep 1
if snap_has "Bulk Upload Checklist Mode"; then
  PASSED=$((PASSED + 1)); echo "ok   Bulk Upload Checklist modal opens"
else
  FAILED=$((FAILED + 1)); echo "FAIL Bulk Upload Checklist modal opens"
fi
if snap_has "Missing Schema Filenames Reference (70"; then
  PASSED=$((PASSED + 1)); echo "ok   70 missing filenames (35 matn + 35 sharh) are listed"
else
  FAILED=$((FAILED + 1)); echo "FAIL missing filenames reference (expected 70)"
fi
check "multi-file input renders in the bulk dropzone" \
  1 "$(agent-browser get count "input[type='file'][multiple]" 2>/dev/null)"

# 10. Sign out returns to the login gate (close the bulk modal first)
agent-browser click "[aria-label='Close bulk upload modal']" > /dev/null
sleep 1
SIGNOUT=$(snap_ref '"Sign Out"')
agent-browser click "$SIGNOUT" > /dev/null
sleep 4
URL=$(agent-browser get url 2>/dev/null)
if echo "$URL" | grep -q "/admin/login"; then
  PASSED=$((PASSED + 1)); echo "ok   Sign Out returns to /admin/login"
else
  FAILED=$((FAILED + 1)); echo "FAIL Sign Out returns to /admin/login — url: $URL"
fi

agent-browser close > /dev/null 2>&1 || true

echo ""
echo "$PASSED passed, $FAILED failed"
[ "$FAILED" -eq 0 ]

#!/usr/bin/env bash
# Monthly dependency upgrade, run by .github/workflows/monthly-upgrade.yml on a fresh
# branch created from the base branch (testing).
#
#   1. Checks that the base branch is green before touching anything.
#   2. Claude upgrades the dependencies, following .github/upgrade/playbook.md.
#   3. Scripted checks decide whether it works; Gemini reviews the change.
#   4. If either finds problems, Claude gets one fix round; then checks and review again.
#
# This script has no GitHub token and never pushes. It commits to the current branch and
# writes the outcome to .upgrade/outcome for publish-upgrade.sh:
#   ready            checks pass and the review approves: publish pushes to testing
#   needs_attention  still failing after the fix round: publish pushes the branch only
#   no_changes       nothing to upgrade
#   baseline_red     the base branch already fails its checks, so nothing was attempted
#   error            the run itself failed (see .upgrade/error.txt)
set -uo pipefail

BASE_BRANCH="${BASE_BRANCH:-testing}"
OUT=.upgrade
CLAUDE_CMD="${CLAUDE_CMD:-npx -y @anthropic-ai/claude-code@${CLAUDE_CODE_VERSION:?}}"
GEMINI_CMD="${GEMINI_CMD:-npx -y @google/gemini-cli@${GEMINI_CLI_VERSION:?}}"
CLAUDE_BUDGET_USD="${CLAUDE_BUDGET_USD:-15}"
read -ra CLAUDE_ARGV <<< "$CLAUDE_CMD"
read -ra GEMINI_ARGV <<< "$GEMINI_CMD"
export DISABLE_AUTOUPDATER=1

# Files only people may change: the checks, the security setup, and the agents' own
# configuration (an agent could otherwise loosen the reviewer or its own permissions).
PROTECTED='^(\.github/|tests/|playwright\.config\.ts$|vitest\.config\.mts$|\.nvmrc$|utils/csp\.ts$|next\.config\.js$|proxy\.ts$|\.claude/|\.gemini/|CLAUDE\.md$|GEMINI\.md$|AGENTS\.md$)'

# Read-only git, npm and file tools. No git commit/push, no curl, no arbitrary shell.
CLAUDE_TOOLS=(
  Read Edit Write Glob Grep WebFetch WebSearch
  "Bash(npm outdated:*)" "Bash(npm ls:*)" "Bash(npm view:*)" "Bash(npm explain:*)"
  "Bash(npm install:*)" "Bash(npm uninstall:*)" "Bash(npm ci:*)" "Bash(npm audit:*)"
  "Bash(npm run:*)" "Bash(npm test:*)" "Bash(npx tsc:*)" "Bash(npx next typegen:*)"
  "Bash(npx playwright test:*)"
  "Bash(git diff:*)" "Bash(git status:*)" "Bash(git log:*)" "Bash(git show:*)"
  "Bash(ls:*)" "Bash(cat:*)" "Bash(head:*)" "Bash(tail:*)" "Bash(grep:*)" "Bash(mkdir:*)"
)

mkdir -p "$OUT"
echo error > "$OUT/outcome"

finish() {
  echo "$1" > "$OUT/outcome"
  echo "Outcome: $1"
  exit 0
}

fail() {
  echo "$1" > "$OUT/error.txt"
  echo "::error::$1"
  finish error
}

changed_files() {
  { git diff --name-only "origin/$BASE_BRANCH"; git ls-files --others --exclude-standard; } | sort -u
}

guard_rails() {
  local protected
  protected=$(changed_files | grep -E "$PROTECTED" || true)
  if [ -n "$protected" ]; then
    echo "Protected files were changed (only people may change these):"
    echo "$protected"
    return 1
  fi
  git show "origin/$BASE_BRANCH:package.json" > "$OUT/base-package.json"
  node -e '
    const before = JSON.stringify(require(process.argv[1]).scripts);
    const after = JSON.stringify(require(process.cwd() + "/package.json").scripts);
    if (before !== after) { console.log("The scripts in package.json were changed."); process.exit(1); }
  ' "$PWD/$OUT/base-package.json"
}

run_checks() { # $1: name. Full output goes to .upgrade/checks-<name>.log
  echo "::group::Checks ($1)"
  (
    set -e
    guard_rails
    npm ci
    npx playwright install chromium
    npm run check
    npm run test:e2e
  ) 2>&1 | tee "$OUT/checks-$1.log"
  local status=${PIPESTATUS[0]}
  echo "::endgroup::"
  [ "$status" -eq 0 ] && echo "passed" > "$OUT/checks-$1.status" || echo "failed" > "$OUT/checks-$1.status"
  return "$status"
}

# Things a person should look at even when everything passes.
write_flags() {
  local config suppressions
  config=$(changed_files | grep -E '^(tsconfig\.json|eslint\.config\.mjs|postcss\.config\.js)$' || true)
  suppressions=$(git diff -U0 "origin/$BASE_BRANCH" -- '*.ts' '*.tsx' '*.js' '*.mjs' \
    | grep -E '^\+' | grep -E '@ts-ignore|@ts-expect-error|@ts-nocheck|eslint-disable|as any' || true)
  {
    if [ -n "$config" ]; then
      echo "- Config files changed: $(echo "$config" | tr '\n' ' ')"
    fi
    if [ -n "$suppressions" ]; then
      echo "- New suppressions in code:"
      echo '```'
      echo "$suppressions"
      echo '```'
    fi
  } > "$OUT/flags.md"
}

claude() { # $1: prompt file, $2: name, $3: time limit. Transcript: .upgrade/claude-<name>.jsonl
  echo "::group::Claude ($2)"
  # The agent gets its own API key only: no Gemini key, no GitHub token.
  env -u GEMINI_API_KEY timeout "$3" "${CLAUDE_ARGV[@]}" -p "$(cat "$1")" \
    --permission-mode acceptEdits \
    --setting-sources user \
    --strict-mcp-config \
    --max-budget-usd "$CLAUDE_BUDGET_USD" \
    ${CLAUDE_MODEL:+--model "$CLAUDE_MODEL"} \
    --output-format stream-json --verbose \
    --disallowedTools "Bash(git commit:*)" "Bash(git push:*)" "Bash(git checkout:*)" "Bash(git reset:*)" \
    --allowedTools "${CLAUDE_TOOLS[@]}" \
    > "$OUT/claude-$2.jsonl" 2> "$OUT/claude-$2.stderr"
  local status=$?
  tail -c 2000 "$OUT/claude-$2.stderr"
  echo "::endgroup::"
  return "$status"
}

gemini_review() { # $1: name. Review goes to .upgrade/review-<name>.md; returns 0 if approved
  local input="$OUT/review-input-$1.md"
  {
    cat .github/upgrade/review.md
    echo
    echo "## Report from the upgrading agent"
    cat "$OUT/report.md" 2>/dev/null || echo "(The agent wrote no report.)"
    echo
    echo "## Scripted checks: $(cat "$OUT/checks-$1.status")"
    if [ "$(cat "$OUT/checks-$1.status")" = failed ]; then
      echo '```'
      tail -n 80 "$OUT/checks-$1.log"
      echo '```'
    fi
    echo
    echo "## Flags"
    cat "$OUT/flags.md"
    echo
    echo "## Diff against $BASE_BRANCH (package-lock.json omitted)"
    echo '```diff'
    git diff "origin/$BASE_BRANCH" -- . ':(exclude)package-lock.json'
    echo '```'
  } > "$input"

  echo "::group::Gemini review ($1)"
  # Plan mode is read-only. --skip-trust: Gemini CLI won't run headless in an untrusted
  # folder (and silently drops plan mode there). No MCP servers: the repo's
  # .gemini/settings.json has one for local use.
  env -u ANTHROPIC_API_KEY timeout 15m "${GEMINI_ARGV[@]}" \
    --skip-trust \
    --approval-mode plan \
    --allowed-mcp-server-names none \
    ${GEMINI_MODEL:+--model "$GEMINI_MODEL"} \
    -p "Review the change described above, following the instructions at the top." \
    < "$input" > "$OUT/review-$1.md" 2> "$OUT/gemini-$1.stderr"
  local status=$?
  tail -c 2000 "$OUT/gemini-$1.stderr"
  echo "::endgroup::"

  local verdict
  verdict=$(grep -oE 'VERDICT: (APPROVE|CHANGES_REQUESTED)' "$OUT/review-$1.md" | tail -n 1)
  echo "Gemini (exit $status): ${verdict:-no verdict}"
  # No verdict (Gemini failed or answered off-format) counts as not approved.
  [ "$status" -eq 0 ] && [ "$verdict" = "VERDICT: APPROVE" ]
}

commit() {
  git add -A
  git diff --cached --quiet && return 0
  git commit -q -m "$1" -m "Automated by .github/workflows/monthly-upgrade.yml (Claude Code, reviewed by Gemini)."
}

if [ -z "${ANTHROPIC_API_KEY:-}" ] && [[ "$CLAUDE_CMD" == npx* ]]; then
  fail "The ANTHROPIC_API_KEY repository secret is missing."
fi
if [ -z "${GEMINI_API_KEY:-}" ] && [[ "$GEMINI_CMD" == npx* ]]; then
  fail "The GEMINI_API_KEY repository secret is missing."
fi

git config user.name "dossier-upgrade-bot"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git rev-parse "origin/$BASE_BRANCH" > "$OUT/base-sha"

# 1. The base branch must be green, otherwise failures can't be blamed on the upgrade.
run_checks baseline || finish baseline_red

# 2. Upgrade.
{
  cat .github/upgrade/playbook.md
  echo
  echo "## This run"
  echo "- Date: $(date -u +%Y-%m-%d)"
  echo "- Base branch: $BASE_BRANCH ($(cat "$OUT/base-sha"))"
  echo "- Node.js: $(node --version) (from .nvmrc)"
} > "$OUT/prompt-upgrade.md"

# Time limits keep the worst case (75 + 40 + 2 × 15 minutes, plus checks) inside the
# workflow step's 170 minutes, so the issue still gets written.
claude "$OUT/prompt-upgrade.md" upgrade 75m
claude_status=$?
if [ -z "$(changed_files)" ]; then
  [ "$claude_status" -eq 0 ] || fail "Claude exited with status $claude_status before changing anything. See claude-upgrade.stderr in the run's artifacts."
  finish no_changes
fi
commit "Upgrade dependencies ($(date -u +%Y-%m))"

# 3./4. Check and review; at most one fix round.
for round in 1 2; do
  run_checks "round$round"
  write_flags
  if ! guard_rails > /dev/null; then
    # Don't start the reviewer in a checkout whose protected files (including its own
    # configuration) were changed. The checks log says which files.
    verdict=skipped
  elif gemini_review "round$round"; then
    verdict=approve
  else
    verdict=changes
  fi
  echo "$verdict" > "$OUT/review-round$round.status"

  if [ "$(cat "$OUT/checks-round$round.status")" = passed ] && [ "$verdict" = approve ]; then
    finish ready
  fi
  [ "$round" -eq 2 ] && finish needs_attention

  {
    cat .github/upgrade/playbook.md
    echo
    cat .github/upgrade/fix.md
    if [ "$(cat "$OUT/checks-round1.status")" = failed ]; then
      echo
      echo "## Failed checks (last 200 lines of output)"
      echo '```'
      tail -n 200 "$OUT/checks-round1.log"
      echo '```'
    fi
    echo
    echo "## Review"
    cat "$OUT/review-round1.md" 2>/dev/null || echo "(No review.)"
  } > "$OUT/prompt-fix.md"

  claude "$OUT/prompt-fix.md" fix 40m
  commit "Fix problems found by the upgrade checks and review"
done

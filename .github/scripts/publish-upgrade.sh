#!/usr/bin/env bash
# Publishes the result of monthly-upgrade.sh: pushes when the outcome allows it and opens
# this month's issue. Runs with the workflow's GitHub token and runs no AI agents.
# Every run opens an issue, even when there was nothing to do, so a month without one
# means the workflow itself is broken.
set -uo pipefail

OUT=.upgrade
BASE_BRANCH="${BASE_BRANCH:-testing}"
DRY_RUN="${DRY_RUN:-false}"
outcome=$(cat "$OUT/outcome" 2>/dev/null || echo error)
branch=$(git rev-parse --abbrev-ref HEAD)
base_sha=$(cat "$OUT/base-sha" 2>/dev/null || git rev-parse "origin/$BASE_BRANCH")
server="${GITHUB_SERVER_URL:-https://github.com}"
repo="${GITHUB_REPOSITORY:-owner/repo}"
run_url="$server/$repo/actions/runs/${GITHUB_RUN_ID:-0}"
month=$(date -u +%Y-%m)
note=""

push() {
  git push -q "https://x-access-token:${GH_TOKEN}@github.com/${repo}.git" "$@"
}

if [ "$DRY_RUN" != true ]; then
  case "$outcome" in
    ready)
      push "HEAD:refs/heads/$branch"
      # Fast-forward only: if someone pushed to testing during the run, this is rejected.
      if ! push "HEAD:refs/heads/$BASE_BRANCH"; then
        outcome=needs_attention
        note="Everything passed, but \`$BASE_BRANCH\` changed during the run, so the upgrade wasn't pushed there. Merge \`$branch\` into \`$BASE_BRANCH\` yourself (and re-run the checks)."
      fi
      ;;
    needs_attention)
      push "HEAD:refs/heads/$branch"
      ;;
  esac
fi

section() { # $1: heading, $2: file, $3: max characters
  [ -s "$2" ] || return 0
  echo
  echo "## $1"
  echo
  head -c "${3:-15000}" "$2"
  echo
}

check_line() { # $1: round name
  local checks review
  checks=$(cat "$OUT/checks-$1.status" 2>/dev/null || echo "not run")
  review=$(cat "$OUT/review-$1.status" 2>/dev/null || echo "not run")
  [ "$review" = approve ] && review=approved
  [ "$review" = changes ] && review="changes requested"
  [ "$review" = skipped ] && review="skipped (protected files were changed)"
  echo "- $1: checks $checks, Gemini review $review"
}

case "$outcome" in
  ready)
    title="Dependency upgrade $month: ready to test on $BASE_BRANCH"
    status="✅ The upgrade passed all checks and Gemini's review, and is pushed to \`$BASE_BRANCH\`."
    ;;
  needs_attention)
    title="Dependency upgrade $month: needs attention"
    status="⚠️ The upgrade still had problems after the fix round, so nothing was pushed to \`$BASE_BRANCH\`. The attempt is on the branch \`$branch\`."
    ;;
  no_changes)
    title="Dependency upgrade $month: nothing to upgrade"
    status="All dependencies are already on their latest compatible versions. Nothing was changed."
    ;;
  baseline_red)
    title="Dependency upgrade $month: $BASE_BRANCH is failing its checks"
    status="⚠️ \`$BASE_BRANCH\` already fails its checks, so no upgrade was attempted (failures couldn't be told apart from upgrade problems). Fix \`$BASE_BRANCH\`, then run the workflow again from the Actions tab."
    ;;
  *)
    title="Dependency upgrade $month: the run failed"
    status="❌ The workflow run failed. $(cat "$OUT/error.txt" 2>/dev/null)"
    ;;
esac

body="$OUT/issue.md"
{
  echo "$status"
  [ -n "$note" ] && echo && echo "$note"
  echo
  echo "[Run logs]($run_url) · [Changes]($server/$repo/compare/$base_sha...$branch) · Full reports are in the run's artifacts."
  if [ "$outcome" = ready ]; then
    echo
    echo "### Before releasing"
    echo
    [ -n "${PREVIEW_URL:-}" ] && echo "Preview: $PREVIEW_URL" && echo
    echo "- [ ] Test the points under \"What to test on the preview\" below"
    echo "- [ ] Log in with the SMS code and open a dossier: candidate details, CV, PDF download"
    echo "- [ ] Invite to an interview (location, availability slots), reject, contact"
    echo "- [ ] Merge \`$BASE_BRANCH\` into \`main\`"
  fi
  echo
  echo "### Checks"
  echo
  for round in baseline round1 round2; do
    [ -f "$OUT/checks-$round.status" ] && check_line "$round"
  done
  if [ "$outcome" != ready ]; then
    for round in round2 round1 baseline; do
      if [ "$(cat "$OUT/checks-$round.status" 2>/dev/null)" = failed ]; then
        echo
        echo "<details><summary>Why the checks failed ($round, last 60 lines)</summary>"
        echo
        echo '```'
        tail -n 60 "$OUT/checks-$round.log"
        echo '```'
        echo
        echo "</details>"
        break
      fi
    done
  fi
  if [ -s "$OUT/flags.md" ]; then
    echo
    echo "### Look at these even though the checks passed"
    echo
    cat "$OUT/flags.md"
  fi
  section "Report (Claude)" "$OUT/report.md" 20000
  for round in round2 round1; do
    if [ -s "$OUT/review-$round.md" ]; then
      echo
      echo "<details><summary>Gemini's review ($round)</summary>"
      echo
      head -c 15000 "$OUT/review-$round.md"
      echo
      echo "</details>"
      break
    fi
  done
} > "$body"

[ -n "${GITHUB_STEP_SUMMARY:-}" ] && { echo "# $title"; cat "$body"; } >> "$GITHUB_STEP_SUMMARY"

if [ "$DRY_RUN" = true ]; then
  echo "Dry run: not pushing and not opening an issue. It would be:"
  echo "# $title"
  cat "$body"
  exit 0
fi

labels=(--label dependencies)
gh label create dependencies --color 0366d6 --description "Dependency upgrades" 2>/dev/null || true
if [ "$outcome" != ready ] && [ "$outcome" != no_changes ]; then
  gh label create "needs attention" --color d93f0b --description "Needs a person" 2>/dev/null || true
  labels+=(--label "needs attention")
fi

gh issue create --title "$title" --body-file "$body" "${labels[@]}" --assignee "${ISSUE_ASSIGNEE:?}" \
  || gh issue create --title "$title" --body-file "$body" "${labels[@]}"

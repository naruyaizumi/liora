#!/usr/bin/env bash
# =====================================================================
# bump-version.sh NEW_VERSION
#
# Maintainer helper: after editing the version in apps/bot/Cargo.toml, run this
# to synchronize every other authoritative version reference to NEW_VERSION:
#   - Cargo.lock           (liora package entry)
#   - README.md            (bot crate version sentence)
#   - CHANGELOG.md         (new "# NEW_VERSION" section above Unreleased)
#
# CI never changes the version; pushing the result to main triggers
# .github/workflows/version.yml, which tags and releases vNEW_VERSION.
# =====================================================================
set -Eeuo pipefail

if [ "$#" -ne 1 ]; then
    echo "usage: $0 <new-version>  (e.g. $0 0.0.3)" >&2
    exit 1
fi
NEW="$1"
case "$NEW" in
    [0-9]*.[0-9]*.[0-9]*) ;;
    *) echo "invalid version '$NEW' (expected X.Y.Z)" >&2; exit 1 ;;
esac

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
CARGO_TOML="$ROOT/apps/bot/Cargo.toml"
LOCK="$ROOT/Cargo.lock"
README="$ROOT/README.md"
CHANGELOG="$ROOT/CHANGELOG.md"

for f in "$CARGO_TOML" "$LOCK" "$README" "$CHANGELOG"; do
    [ -f "$f" ] || { echo "missing $f" >&2; exit 1; }
done

# [package] version in the bot crate manifest (first `version =` line).
sed -i "0,/^version = /s/^version = \".*\"/version = \"$NEW\"/" "$CARGO_TOML"

# liora's own entry in Cargo.lock.
awk -v new="$NEW" '
    $0 == "name = \"liora\"" { inliora = 1 }
    inliora && /^version = / {
        sub(/^version = ".*"/, "version = \"" new "\"")
        inliora = 0
    }
    { print }
' "$LOCK" > "$LOCK.tmp" && mv "$LOCK.tmp" "$LOCK"

# README bot-crate version sentence.
sed -i "s/The bot crate version is \`[0-9][0-9.]*\`/The bot crate version is \`$NEW\`/" "$README"

# CHANGELOG: insert a new release section directly above "# Unreleased".
awk -v new="$NEW" '
    !done && /^# Unreleased/ {
        print "# " new ""
        print "**Bot Version:** " new "  "
        print "**Tag:** `v" new "`  "
        print "**Scope:** automated release."
        print ""
        print "## Changed"
        print ""
        print "- Automated version bump to `" new "` (CI: .github/workflows/version.yml)."
        print ""
        done = 1
    }
    { print }
' "$CHANGELOG" > "$CHANGELOG.tmp" && mv "$CHANGELOG.tmp" "$CHANGELOG"

echo "version synchronized to $NEW:"
grep -m1 '^version = ' "$CARGO_TOML"
grep -A1 '^name = "liora"' "$LOCK" | grep '^version'
grep -m1 'bot crate version' "$README"
grep -m1 "^# $NEW" "$CHANGELOG"

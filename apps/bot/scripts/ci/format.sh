#!/usr/bin/env bash
set -euo pipefail

base="${1:-}"
if [ -z "$base" ] || ! git cat-file -e "${base}^{commit}" 2>/dev/null; then
    echo "No base commit to compare against, skipping format check"
    exit 0
fi

prettier=(bun node_modules/prettier/bin/prettier.cjs)
failed=0

while IFS= read -r -d '' file; do
    previous="$(git show "${base}:${file}" 2>/dev/null || true)"
    if [ -n "$previous" ] && ! printf '%s\n' "$previous" | "${prettier[@]}" --stdin-filepath "$file" --check >/dev/null 2>&1; then
        continue
    fi
    "${prettier[@]}" --check --ignore-unknown -- "$file" || failed=1
done < <(git diff -z --name-only --diff-filter=AMR "$base" -- '*.js' '*.mjs' '*.cjs' '*.ts' '*.json' '*.yml')

exit "$failed"

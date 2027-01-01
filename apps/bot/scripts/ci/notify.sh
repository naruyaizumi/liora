#!/usr/bin/env bash
set -euo pipefail

api="repos/$GITHUB_REPOSITORY"
before=$(jq -r '.before' "$GITHUB_EVENT_PATH")
gh api "$api/actions/runs/$GITHUB_RUN_ID/jobs?per_page=50" > jobs.json || echo '{"jobs":[]}' > jobs.json
gh api "$api/compare/$before...$GITHUB_SHA" > diff.json || echo '{}' > diff.json
echo '{}' > release.json
if [ "$KIND" = release ]; then
    gh release view "v$VERSION" -R "$GITHUB_REPOSITORY" --json url,body > release.json || echo '{}' > release.json
fi
jq -c -n --arg kind "$KIND" --arg version "$VERSION" --argjson needs "$NEEDS" \
    --slurpfile event "$GITHUB_EVENT_PATH" --slurpfile jobs jobs.json --slurpfile diff diff.json --slurpfile release release.json '{
    kind: $kind,
    version: $version,
    repo: env.GITHUB_REPOSITORY,
    branch: env.GITHUB_REF_NAME,
    sha: env.GITHUB_SHA[0:7],
    actor: env.GITHUB_ACTOR,
    attempt: env.GITHUB_RUN_ATTEMPT,
    number: env.GITHUB_RUN_NUMBER,
    time: $event[0].head_commit.timestamp,
    forced: $event[0].forced,
    run: "\(env.GITHUB_SERVER_URL)/\(env.GITHUB_REPOSITORY)/actions/runs/\(env.GITHUB_RUN_ID)",
    compare: $event[0].compare,
    commits: [$event[0].commits[] | {id: .id[0:7], author: .author.name, message: .message[0:600]}],
    files: [($diff[0].files // [])[] | {name: .filename, status, add: .additions, del: .deletions}],
    jobs: ($needs | map_values({result, outputs})),
    timing: [$jobs[0].jobs[] | select(.conclusion != null) | {name, seconds: ((.completed_at | fromdate) - (.started_at | fromdate)), failed: [.steps[]? | select(.conclusion == "failure") | .name]}],
    release: $release[0]
}' > payload.json
dispatch=$(jq -c -n --arg event_type "liora_notification" --slurpfile client_payload payload.json \
    '{event_type: $event_type, client_payload: {notification: $client_payload[0]}}')
dispatch_size=$(printf '%s' "$dispatch" | wc -c)
if [ "$dispatch_size" -ge 65536 ]; then
    echo "Notification payload exceeds GitHub's 64KB repository_dispatch limit" >&2
    exit 1
fi
printf '%s' "$dispatch" | gh api --method POST "repos/$GITHUB_REPOSITORY/dispatches" --input -

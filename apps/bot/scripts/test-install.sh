#!/usr/bin/env bash
# =====================================================================
# Clean-environment installation test for the Liora Rust installer.
#
# Simulates a first-time VPS user as far as this environment allows:
#   - fresh temp install dir (no Liora dirs, no .env, no databases)
#   - native backend (no systemd in containers/CI)
#   - LIORA_FAKE_BIN=1 stub binary so the test does not require a full
#     Rust release build (the real build path is covered by cargo CI)
#
# NOT covered here (needs a real VM with systemd): systemd unit install,
# service enable/start, journalctl logs. See docs/INSTALLATION-RUST.md.
# =====================================================================
set -Eeuo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
INSTALLER="$HERE/../../../install.sh"
CTL="$HERE/liora-ctl.sh"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

pass() { printf 'PASS: %s\n' "$*"; }
fail() { printf 'FAIL: %s\n' "$*" >&2; exit 1; }

REPO_ROOT="$(cd "$HERE/../../.." && pwd)"

run_installer() {
    LIORA_YES=1 LIORA_SKIP_DEPS=1 LIORA_BACKEND=native LIORA_FAKE_BIN=1 \
        LIORA_SRC_DIR="$REPO_ROOT" LIORA_DIR="$WORK/liora" bash "$INSTALLER" "$@"
}

cd "$WORK"

echo "== 1. first-time install =="
run_installer >/dev/null
D="$WORK/liora"
[ -x "$D/bin/liora" ] || fail "binary missing"
[ -f "$D/.env" ] || fail ".env not created"
[ -d "$D/data" ] || fail "data dir missing"
[ -d "$D/backups" ] || fail "backups dir missing"
perm_env="$(stat -c '%a' "$D/.env")"
[ "$perm_env" = "600" ] || fail ".env permissions are $perm_env, expected 600"
perm_data="$(stat -c '%a' "$D/data")"
[ "$perm_data" = "700" ] || fail "data dir permissions are $perm_data, expected 700"
grep -q '^OWNERS=' "$D/.env" || fail ".env missing OWNERS key"
pass "first install: binary, .env (0600), data (0700), backups, OWNERS key"

echo "== 2. idempotent re-run preserves .env =="
printf 'OWNERS=628111111111\n' >> "$D/.env"
run_installer >/dev/null
grep -q 'OWNERS=628111111111' "$D/.env" || fail "re-run overwrote .env"
pass "re-run is idempotent and never overwrites .env"

echo "== 3. management CLI: doctor / status / backup / stop =="
export LIORA_DIR="$D" LIORA_BACKEND=native
out="$(bash "$CTL" doctor)"; printf "%s" "$out" | grep -qE "binary.*OK" || fail "doctor: binary check"
bash "$CTL" status >/dev/null 2>&1 && fail "status should report inactive" || true
bash "$CTL" backup >/dev/null
ls "$D"/backups/liora-backup-*.tar.gz >/dev/null || fail "backup not created"
tar -tzf "$D"/backups/liora-backup-*.tar.gz > "$WORK/tarlist"; grep -q "\.env" "$WORK/tarlist" || fail "backup missing .env"
grep -q "data/" "$WORK/tarlist" || fail "backup missing data/"
pass "doctor, status(inactive), backup contains .env + data/"

echo "== 4. native start/stop with PID file (stub binary) =="
bash "$CTL" start >/dev/null
sleep 1
bash "$CTL" status >/dev/null || fail "status should report active after start"
bash "$CTL" stop >/dev/null
bash "$CTL" status >/dev/null 2>&1 && fail "status should report inactive after stop" || true
pass "native start/status/stop via PID file"

echo "== 5. uninstall keeps data by default =="
LIORA_YES=1 bash "$CTL" uninstall >/dev/null
[ ! -d "$D/bin" ] || fail "uninstall left bin/"
[ -f "$D/.env" ] || fail "uninstall deleted .env (must be preserved)"
[ -d "$D/data" ] || fail "uninstall deleted data/ (must be preserved)"
pass "uninstall removes binary/scripts, preserves .env and data/"

echo "== ALL INSTALLER TESTS PASSED =="

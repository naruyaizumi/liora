#!/usr/bin/env bash
# =====================================================================
# Tests for the prebuilt-release installation path of install.sh.
# Fully offline: uses a fake release directory via file:// URLs and a
# stub cargo that FAILS if the production path ever tries to compile.
# =====================================================================
set -Eeuo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$HERE/../../.." && pwd)"
INSTALLER="$REPO_ROOT/install.sh"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

pass() { printf 'PASS: %s\n' "$*"; }
fail() { printf 'FAIL: %s\n' "$*" >&2; exit 1; }

# Load installer functions without running main.
INSTALL_LIB="$WORK/install-lib.sh"
sed 's/^main "\$@"$//' "$INSTALLER" > "$INSTALL_LIB"

# Stub cargo that must never be invoked in prod mode.
mkdir -p "$WORK/stubbin"
printf '#!/usr/bin/env bash\necho "cargo must not run in prod mode" >&2\nexit 99\n' > "$WORK/stubbin/cargo"
chmod +x "$WORK/stubbin/cargo"
export PATH="$WORK/stubbin:$PATH"

# ---- fake release ----
REL="$WORK/release"
mkdir -p "$REL/pkg"
printf '#!/usr/bin/env bash\necho "liora stub v-test dry-run ok"\n' > "$REL/pkg/liora"
chmod +x "$REL/pkg/liora"
for a in liora-linux-x86_64.tar.gz liora-linux-aarch64.tar.gz liora-macos-x86_64.tar.gz liora-macos-aarch64.tar.gz; do
    tar -czf "$REL/$a" -C "$REL/pkg" liora
done
(cd "$REL" && sha256sum liora-*.tar.gz > SHA256SUMS)
BASE="file://$REL"

echo "== 1. artifact mapping =="
source "$INSTALL_LIB"
[ "$(artifact_name Linux x86_64)" = "liora-linux-x86_64.tar.gz" ] || fail "linux x86_64 mapping"
pass "linux x86_64 -> liora-linux-x86_64.tar.gz"
[ "$(artifact_name Linux aarch64)" = "liora-linux-aarch64.tar.gz" ] || fail "linux aarch64 mapping"
pass "linux aarch64 -> liora-linux-aarch64.tar.gz"
[ "$(artifact_name Darwin x86_64)" = "liora-macos-x86_64.tar.gz" ] || fail "macos x86_64 mapping"
pass "macos x86_64 -> liora-macos-x86_64.tar.gz"
[ "$(artifact_name Darwin arm64)" = "liora-macos-aarch64.tar.gz" ] || fail "macos arm64 mapping"
pass "macos arm64 -> liora-macos-aarch64.tar.gz"
artifact_name Windows x86_64 2>/dev/null && fail "windows must be rejected" || pass "Windows rejected"
artifact_name Linux riscv64 2>/dev/null && fail "riscv64 must be rejected" || pass "unsupported arch rejected"

echo "== 2. prod install from fake release (linux x86_64) =="
D="$WORK/liora"
LIORA_KERNEL_OVERRIDE=Linux LIORA_ARCH_OVERRIDE=x86_64 \
LIORA_RELEASE_BASE="$BASE" LIORA_DIR="$D" LIORA_MODE=prod LIORA_SKIP_DEPS=1 LIORA_BACKEND=native \
    bash -c 'source "'"$INSTALL_LIB"'"; detect_os; install_deps; setup_dirs; install_binary' >/dev/null 2>&1 \
    || { LIORA_KERNEL_OVERRIDE=Linux LIORA_ARCH_OVERRIDE=x86_64 LIORA_RELEASE_BASE="$BASE" LIORA_DIR="$D" LIORA_MODE=prod LIORA_SKIP_DEPS=1 LIORA_BACKEND=native bash -c 'source "'"$INSTALL_LIB"'"; detect_os; install_deps; setup_dirs; install_binary'; }
[ -x "$D/bin/liora" ] || fail "binary not installed"
pass "verified prebuilt binary installed to $D/bin/liora"

echo "== 3. prod mode never invokes cargo =="
if grep -q "cargo build" /dev/null 2>/dev/null; then :; fi
out="$(LIORA_KERNEL_OVERRIDE=Linux LIORA_ARCH_OVERRIDE=x86_64 LIORA_RELEASE_BASE="$BASE" LIORA_DIR="$WORK/liora2" LIORA_MODE=prod LIORA_SKIP_DEPS=1 LIORA_BACKEND=native bash -c 'source "'"$INSTALL_LIB"'"; detect_os; install_deps; setup_dirs; install_binary' 2>&1)" && pass "prod install completed without cargo (exit 0)" || fail "prod install failed: $out"

echo "== 4. corrupted artifact is rejected =="
REL2="$WORK/release-bad"; cp -a "$REL" "$REL2"
printf 'tampered' >> "$REL2/liora-linux-x86_64.tar.gz"
if LIORA_KERNEL_OVERRIDE=Linux LIORA_ARCH_OVERRIDE=x86_64 LIORA_RELEASE_BASE="file://$REL2" LIORA_DIR="$WORK/liora3" LIORA_MODE=prod LIORA_SKIP_DEPS=1 LIORA_BACKEND=native bash -c 'source "'"$INSTALL_LIB"'"; detect_os; install_deps; setup_dirs; install_binary' >/dev/null 2>&1; then
    fail "tampered artifact was installed"
else
    pass "tampered artifact rejected (checksum mismatch)"
fi
[ ! -e "$WORK/liora3/bin/liora" ] || fail "binary must not exist after failed verification"
pass "no binary installed after checksum failure"

echo "== 5. missing artifact fails clearly in prod mode =="
REL3="$WORK/release-missing"; mkdir -p "$REL3"; (cd "$REL" && sha256sum liora-linux-x86_64.tar.gz > "$REL3/SHA256SUMS")
if LIORA_KERNEL_OVERRIDE=Linux LIORA_ARCH_OVERRIDE=x86_64 LIORA_RELEASE_BASE="file://$REL3" LIORA_DIR="$WORK/liora4" LIORA_MODE=prod LIORA_SKIP_DEPS=1 LIORA_BACKEND=native bash -c 'source "'"$INSTALL_LIB"'"; detect_os; install_deps; setup_dirs; install_binary' >/dev/null 2>&1; then
    fail "missing artifact should fail"
else
    pass "missing release artifact fails the prod install"
fi

echo "== 6. missing SHA256SUMS fails clearly =="
REL4="$WORK/release-nosums"; mkdir -p "$REL4"; cp "$REL"/liora-linux-x86_64.tar.gz "$REL4/"
if LIORA_KERNEL_OVERRIDE=Linux LIORA_ARCH_OVERRIDE=x86_64 LIORA_RELEASE_BASE="file://$REL4" LIORA_DIR="$WORK/liora5" LIORA_MODE=prod LIORA_SKIP_DEPS=1 LIORA_BACKEND=native bash -c 'source "'"$INSTALL_LIB"'"; detect_os; install_deps; setup_dirs; install_binary' >/dev/null 2>&1; then
    fail "missing manifest should fail"
else
    pass "missing SHA256SUMS manifest rejected"
fi

echo "== 7. existing .env is preserved on reinstall =="
D7="$WORK/liora6"; mkdir -p "$D7"
echo "OWNERS=111" > "$D7/.env"; chmod 600 "$D7/.env"
LIORA_KERNEL_OVERRIDE=Linux LIORA_ARCH_OVERRIDE=x86_64 LIORA_RELEASE_BASE="$BASE" LIORA_DIR="$D7" LIORA_MODE=prod LIORA_SKIP_DEPS=1 LIORA_BACKEND=native LIORA_YES=1 \
    bash "$INSTALLER" >/dev/null 2>&1 || true
[ "$(cat "$D7/.env")" = "OWNERS=111" ] || fail ".env was overwritten"
pass "existing .env preserved"

echo "== ALL RELEASE-INSTALL TESTS PASSED =="

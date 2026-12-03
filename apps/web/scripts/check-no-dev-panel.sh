#!/usr/bin/env bash
# ตรวจว่าหน้าทดสอบในเครื่อง (/dev) ไม่หลุดเข้าไฟล์ build ที่จะขึ้น staging หรือ production
# CI รันหลัง `pnpm build` และ deploy รันก่อนส่งขึ้น Cloudflare ถ้าเจอ งานหยุดทันที
#
# ใช้:  bash apps/web/scripts/check-no-dev-panel.sh .next        (หลัง next build)
#       bash apps/web/scripts/check-no-dev-panel.sh .open-next   (หลัง opennextjs-cloudflare build)
set -euo pipefail
cd "$(dirname "$0")/.."
BUILD="${1:?ใส่โฟลเดอร์ build: .next หรือ .open-next}"

fail() { echo "::error::$1"; exit 1; }

[ -d "$BUILD" ] || fail "ไม่มีโฟลเดอร์ apps/web/$BUILD ให้ build ก่อน"

# ---------- 1. ไม่มีหน้าจากไฟล์ *.dev.ts / *.dev.tsx ----------
ROUTES=$(find src/app \( -name '*.dev.ts' -o -name '*.dev.tsx' \) | sed -E 's#^src/app##; s#\.dev\.tsx?$##' | sort)
[ -n "$ROUTES" ] || fail "ไม่พบไฟล์ *.dev.ts(x) ใน src/app ถ้าลบหน้าทดสอบแล้ว ให้ลบการตรวจนี้ด้วย"

MANIFESTS=$(find "$BUILD" -name app-paths-manifest.json -not -path '*/node_modules/*' -not -path '*/cache/*')
[ -n "$MANIFESTS" ] || fail "ไม่พบ app-paths-manifest.json ใน $BUILD จึงตรวจรายการหน้าไม่ได้"
while IFS= read -r manifest; do
  # หน้า login ต้องอยู่ในรายการเสมอ ถ้าไม่เจอแปลว่าอ่านรายการผิดรูปแบบ
  grep -qF '"/login/page"' "$manifest" || fail "อ่านรายการหน้าใน $manifest ไม่ได้ (ไม่พบ /login)"
  while IFS= read -r route; do
    if grep -qF "\"$route\"" "$manifest"; then fail "หน้าทดสอบในเครื่องอยู่ใน build: $route ($manifest)"; fi
  done <<< "$ROUTES"
done <<< "$MANIFESTS"

# ---------- 2. ไม่มีโค้ด ข้อความ หรือรหัสผ่านทดสอบของหน้านี้ ----------
MARKERS=(dev_setup dev_nightly DEV_LOGIN_PASSWORD @demo.test registerweb-dev-results หน้าทดสอบในเครื่อง)
PATTERNS=()
for marker in "${MARKERS[@]}"; do
  # คำที่ใช้ตรวจต้องยังอยู่ในโค้ดของหน้าทดสอบ ไม่อย่างนั้นการตรวจจะผ่านทั้งที่ไม่ได้ตรวจอะไร
  grep -rqF -e "$marker" src/features/devtools src/app/dev || fail "ไม่พบ \"$marker\" ในโค้ดของหน้าทดสอบแล้ว ให้แก้ MARKERS ในสคริปต์นี้"
  PATTERNS+=(-e "$marker")
done

# .next/cache และ .next/types ไม่ถูก deploy
if [ -d "$BUILD/server" ]; then DIRS=("$BUILD/server" "$BUILD/static"); else DIRS=("$BUILD"); fi
set +e
FOUND=$(grep -rlF --exclude-dir=node_modules "${PATTERNS[@]}" "${DIRS[@]}")
STATUS=$?
set -e
[ "$STATUS" -le 1 ] || fail "ค้นไฟล์ใน $BUILD ไม่สำเร็จ"
if [ -n "$FOUND" ]; then
  echo "$FOUND"
  fail "พบโค้ด ข้อความ หรือรหัสผ่านของหน้าทดสอบในไฟล์ build ข้างบน (ถ้า build ในเครื่อง ไฟล์ .env.local ถูกคัดลอกเข้าไปด้วย ห้าม deploy จากเครื่อง)"
fi

echo "ไม่มีหน้าทดสอบใน $BUILD ($(echo "$ROUTES" | wc -l | tr -d ' ') หน้า, ${#MARKERS[@]} คำ)"

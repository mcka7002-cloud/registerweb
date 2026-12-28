# คำสั่งที่ใช้บ่อยของ RegisterWeb · พิมพ์ `make` เพื่อดูรายการ
# pnpm ไม่ได้อยู่บน PATH ของทุกเครื่อง จึงเรียกผ่าน npx
PNPM ?= npx -y pnpm@9.15.0
PORT ?= 3000

.DEFAULT_GOAL := help
.PHONY: help install dev dev-all db-start db-test db-types db-reset test typecheck lint build check canvas capture draft

help: ## แสดงรายการคำสั่ง
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*## "} {printf "  make %-12s %s\n", $$1, $$2}'

install: ## ติดตั้งแพ็กเกจ
	$(PNPM) install

dev: ## รันเว็บที่ PORT (ค่าเริ่มต้น 3000) · หน้าทดสอบอยู่ที่ /dev
	$(PNPM) --filter @registerweb/web exec next dev -p $(PORT)

dev-all: ## รันทั้ง web และ site
	$(PNPM) dev

db-start: ## เปิด Supabase ในเครื่อง (ต้องมี Docker/Colima)
	$(PNPM) db:start

db-test: ## ทดสอบ migrations และกฎ SQL (ตั้ง DATABASE_URL)
	$(PNPM) db:test

db-types: ## สร้าง database.types.ts จากฐานข้อมูลในเครื่อง
	$(PNPM) db:types

db-reset: ## ล้างฐานข้อมูลในเครื่องแล้วใส่ seed ใหม่ (ต้องใส่ CONFIRM=1)
	@test "$(CONFIRM)" = 1 || { echo "คำสั่งนี้ลบข้อมูลในเครื่องทั้งหมด ใช้: make db-reset CONFIRM=1"; exit 1; }
	$(PNPM) db:reset

test: ## unit test
	$(PNPM) test

typecheck: ## ตรวจ type
	$(PNPM) typecheck

lint: ## ตรวจ lint
	$(PNPM) lint

build: ## build ทั้ง repo
	$(PNPM) build

check: test typecheck lint build ## ตรวจทั้งหมดก่อนเปิด PR

canvas: ## เปิด canvas หน้าจอ (ไม่ต้องรันเซิร์ฟเวอร์)
	open docs/project-doc/index.html

capture: ## ดึงจอใหม่จากแอปที่รันอยู่: เปิด `make dev` จาก checkout เดียวกันก่อน
	node docs/project-doc/tools/capture.mjs $(PORT)

draft: ## คัดลอกจอมาเป็นแบบร่าง: make draft SCREEN=owner-home NAME=owner-home-v2 TITLE="ลองแบบใหม่"
	node docs/project-doc/tools/draft.mjs "$(SCREEN)" "$(NAME)" "$(TITLE)"

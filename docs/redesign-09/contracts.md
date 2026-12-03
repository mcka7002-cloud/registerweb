# Redesign 09 contracts (Figma page 09 → code)

Every sub-agent builds against this file. Change it only through the lead, never inside a part.
Task card: Figma page 06, **#76** (after #71). Integration branch: `task/redesign-09`.
Each sub-agent first runs `git merge --no-edit task/redesign-09` in its worktree.

Architecture rules from [ADR 0001](../adr/0001-stack-and-architecture.md) and the
[MVP1](../mvp1/contracts.md) / [MVP2](../mvp2/contracts.md) conventions still apply: actions → zod → `requireRole`
→ `callRpc`; reads with the session client in `features/<name>/queries.ts`; Thai text only through next-intl;
no business rule re-implemented in TypeScript.

## Scope

**Screens only. No database changes:** no migrations, no new RPCs, no edits to `packages/**`,
`lib/database.types.ts` or `supabase/**`. If a screen needs data that no query returns yet, add a **read** in your
own feature folder. If it needs data the database does not have, leave that part out and list it in your report.

Left out on purpose (need backend; the lead will add Figma cards):
- Kiosk teacher mode: K4, K4b–K4h, K5, K5b, K5c, K6 (teacher PIN, 30 s lock, class picker, kiosk check-in on
  behalf with 5 s undo) and the "สำหรับครู" button on K1.
- Kiosk list of failed scans today: K4c and the "ไม่ผ่าน N คน" chip on K1.
- Duplicate-slip warning in D1c (the confirmed state in D1c is in scope).

## Figma

File `oY12YnecLV5ObKXacDqP3D`, page **09 Redesign UX/UI** (`184:2`). Figma session id for MCP calls:
`2292dca6-a492-44a5-bd39-ef94d1a52cde`.
Load the `figma:figma-design-to-code` skill before `get_design_context`. Call `get_design_context` on each screen
(or on its child frames when the response is sparse) and treat the code as a reference to adapt, not to paste.

Rules from the design board (`185:284`):
1. **แดงคือคำสั่ง** — red marks the one main action per page or an error. Everything else is Secondary/Quiet.
2. **ตัวเลขก่อนคำอธิบาย** — the number a parent or teacher needs (sessions left, amount, count) comes first, big.
3. **หนึ่งหน้า หนึ่งงาน** — long work is split into steps; the next button stays in the same place every step.
4. **ภาษาไทยทั้งจอ** — no leftover English on screen. Use the vocabulary table (`222:806`):

| Use | When | Not on screen |
|---|---|---|
| ทดลองเรียน | a new student's first class only | package names containing ทดลอง |
| แพ็กเกจ 8 ครั้ง / 30 วัน | every package name (`common` → `package.label`) | "8 ครั้ง", "แพ็กเกจ 8 ครั้ง" |
| ครั้งที่เหลือ | sessions still usable | สิทธิ์, เครดิต |
| ผู้ดูแลระบบ | the admin role | admin, แอดมิน |
| ผู้จัดการสาขา | the branch_manager role | ผู้จัดการ, หัวหน้าสาขา |
| เช็คชื่อแทน | a teacher checks a student in with a reason | key-in, เช็คชื่อด้วยมือ |
| ยืนยันรับเงิน / ปฏิเสธ | reviewing a parent's slip | อนุมัติสลิป |
| ขอยกเลิกใบเสร็จ / ยกเลิกแล้ว | a wrong receipt (admin approves) | ลบใบเสร็จ, void |
| ภาษีมูลค่าเพิ่ม | parent and student pages | VAT (allowed on receipts and back office) |
| สมาชิกภาพ / ต่ออายุสมาชิก | สมาชิกภาพ = the status that expires; ต่ออายุสมาชิก = paying the yearly fee | ต่อสมาชิก, สมาชิกยังไม่หมดอายุ, สมาชิกอยู่ |
| วิธีชำระเงิน | the label above พร้อมเพย์ / โอนเข้าบัญชี / เงินสด | ชำระโดย |
| QR | every page that mentions the code to scan | คิวอาร์, คิวอาร์โค้ด |
| เวลา 17:00 น. | a time inside a sentence ends with น. (`formatThaiDateTimeText`); status pills and table cells skip it | 17:00 in a sentence without น. |
| ข้อมูลนักเรียน | the parent's home page | นักเรียนของฉัน |

## What the lead already built (use it, don't edit it)

- **Tokens** (`app/globals.css`): colours `bg-background` (#FBF7F5 paper), `bg-card` (white), `bg-muted` (sunken),
  `border-border` (line), `text-foreground` (ink), `text-muted-foreground` (ink-2), `text-subtle-foreground` (ink-3),
  `primary` / `primary-press` / `primary-soft`, `warning(-foreground)` (warn), `success(-foreground)` (ok),
  `gold` / `gold-soft` / `gold-foreground`, `dojang` (#1A1617 kiosk background). No raw hex in feature code.
- **Type scale**: `text-display` (Mitr 40 key numbers; add `font-heading`), `text-title` / `text-title-sm` (page
  titles; `h1` is Mitr already), `text-card-title` (17, card titles — never `text-card`, which is the white card colour), `text-body` (16), `text-label` (15), `text-meta`
  (14), `text-help` (13, the minimum). `cn()` knows these are sizes.
- **Radius**: `rounded-sm` 10 (button M), `rounded-md` 12 (field), `rounded-lg` 14 (button L), `rounded-xl` 20 (card).
- **Components** (`components/**`):
  `Button` (default = Primary, `outline` = Secondary, `secondary` = Quiet, `danger` = red outline; `size="lg"` = L 52 px,
  default = M 40 px) · `Card` (radius 20, padding 20, no shadow) · `Input`, `Select` (48 px, radius 12) ·
  `Field` (label above, hint, error in red SemiBold 15) · `StatusPill` (`tone` warn/ok/danger/neutral/gold) ·
  `CountBadge` · `Segmented` / `SegmentedLinks` (M4, M6, D1 tabs) · `ChoiceChip` (T1, T1b, T2, D6b) ·
  `PageHeader` (Mitr 26/28 + 15 px description) · `FocusHeader` (`components/focus-header.tsx`, server) + `StickyActionBar` (`components/sticky-action-bar.tsx`, client-safe) ·
  `EmptyState` · `BrandLogo` / `Mascot` · belt icons and chips in `features/belts/**`.
- **App shell** (`app/(app)/layout.tsx`, `components/app-shell/**`): desktop sidebar (D1/D5) with count badges,
  phone app bar, parent tab bar (M2) and teacher tab bar (T1), staff menu sheet on phones.
  A page that renders `<FocusHeader>` hides the phone app bar and tab bar (M3–M5, T2, T3).
  Staff pages pass `desktopHidden` and keep their `PageHeader` for desktop.
  `StickyActionBar` goes last in the page and sticks to the bottom edge (M3–M5 "Bottom bar", T3, D1e).
- **Layout widths**: parent pages live in a 576 px column (`max-w-xl`) at every width, padding 20/16. Staff pages:
  sidebar 264 px + content padding 40/32 on desktop, 20/16 on phones.
- **Messages**: `common.json` has `nav.*`, `package.*` (label, labelUnlimited, sessionsLeft, vat, baht), `actions.*`,
  `errors.*`. Staff payment review text moved to `cashier.json` (namespace `cashier`); receipt text moved to
  `receipt.json` (namespace `receipt`).
- `/portal/card` index route (redirects to the only student's card, or lists students).

## Parts and file ownership

A part edits **only** the paths it owns. Anything else goes in its final report as a request.
"Read-only" paths may be imported but not changed.

| Part | Figma screens | Owns |
|---|---|---|
| **A · Parent mobile** | M1 `186:146`, M1b `219:728`, M2 `186:307`, M2b `213:765`, M3 `186:388`, M3b `219:747`, M4 `187:199`, M4b `219:828`, M5 `187:262`, M5b `213:688`, M5c `213:689`, M6 `187:364`, M6b `219:918` | `app/login/**`, `app/privacy/**`, `app/(app)/portal/**`, `app/(app)/register/**`, `features/portal/**`, `features/register/**`, `features/card/**`, `features/payments/components/{purchase-form,pending-order-notice}.tsx`, new `features/payments/purchase-*.ts(x)`, `messages/th/{portal,register,card,payments,privacy}.json` |
| **B · Kiosk** | K1 `188:284`, K1b `244:1121`, K1c `244:1221`, K2 `188:305`, K2b `218:739`, K3 `188:328`, K3b `213:436`, K3c `213:455`, K3d `213:470`, K3e `213:495`, K3f `232:785` | `app/kiosk/**`, `features/checkin/**`, `messages/th/checkin.json` |
| **C · Staff desktop + teacher mobile** | D1 `189:403`, D1b `207:393`, D1c `207:604` (confirmed state only), D1d `207:816`, D1e `221:743`, D2 `189:779`, D3 `190:572`, D4 `190:739`, T1 `214:735`, T1b `214:736`, T2 `214:943`, T3 `214:944` | `app/(app)/staff/**`, `features/{students,attendance,trial,sales,booking}/**`, `features/payments/components/{review-actions,slip-image}.tsx`, new `features/payments/review-*.ts(x)`, `messages/th/{cashier,students,attendance,trial,sales,booking}.json` |
| **D · Admin + receipts** | D5 `191:629`, D5b `221:979`, D6 `191:771`, D6b `210:409`, D6c `210:582`, D6d `210:859`, D7 `210:1125` | `app/(app)/admin/**`, `app/(app)/receipts/**`, `features/{admin,control,import}/**`, `messages/th/{admin,control,import,receipt}.json` |
| **Lead** | design board, components, vocabulary | everything else: `components/**`, `lib/**`, `i18n/**`, `app/globals.css`, `app/(app)/layout.tsx`, `app/page.tsx`, `features/{belts,shell}/**`, `features/payments/{queries,actions,shared,qr}.ts`, `features/payments/components/use-error-text.ts`, `messages/th/common.json`, `public/**`, `packages/**`, `docs/**`, `.claude/**` |

Notes:
- C owns `app/(app)/staff/students/[id]/card/page.tsx` but `features/card/**` is A's (read-only for C).
- A may import `features/students/components/student-photo.tsx` (C's), read-only.
- A new shared-looking piece (progress steps, slip preview, roster row…) goes in your own feature folder. The lead
  may promote it to `components/` after the merge.
- Belt icons/chips: use `features/belts/**` as is.

## Behaviour to keep

The redesign changes layout, hierarchy and wording. It must not drop a capability that exists today: every action
and link on today's page must still be reachable (it may move). Server actions, RPC calls, zod schemas and
`requireRole` checks stay as they are unless a screen needs a different **read**.
Client-only behaviour drawn in Figma is in scope, for example: purchase split into 3 steps with a progress bar
(M3–M5), the 3-item checklist that enables "ยืนยันรับ" (D1), the confirm dialog before saving a price (D5b),
kiosk results that close on tap or after a few seconds, offline/slow states from `navigator.onLine` and request
timing (K1b, K3d, K3e, K3f).

## Done criteria (each part)

1. Each screen in your row matches its Figma frame at its size: phones 390 × 844, kiosk 1180 × 820, desktop
   1440 × 900 (plus D1e at 1366 × 768). Spacing, type scale, colours, radii and icons as in `get_design_context`.
   Icons: use `lucide-react` only when the Figma SVG path is the same glyph; otherwise save the Figma SVG under
   `public/icons/` (ask the lead in your report; `public/**` is lead-owned) and draw it like the parent home tab
   (`components/app-shell/bottom-tabs.tsx`, CSS mask).
2. No English left on screen; vocabulary table followed in your message files.
3. Touch targets ≥ 44 px on phone screens.
4. `npx -y pnpm@9.15.0 --filter @registerweb/web typecheck`, `lint` and `test` pass in your worktree.
5. Pages compile and render for each role that uses them. Use the `smoke-test-supabase-ssr-pages` skill against
   local Supabase (`127.0.0.1:54321`, already running; copy `apps/web/.env.local` from the main checkout
   `/Users/kantawee/Documents/registerweb/apps/web/.env.local`). Seed accounts: `admin|manager|teacher|parent|kiosk@demo.test`,
   local password at the top of `packages/db/supabase/seed.sql`. The database is shared by all parts: read freely,
   but don't approve, reject, void or check in seed records unless you must, and say so in your report.
6. If you check in a browser, run your own dev server on your own port and host so cookies don't clash with other
   parts: A `http://a.localhost:3101`, B `http://b.localhost:3102`, C `http://c.localhost:3103`,
   D `http://d.localhost:3104`. The lead does the final side-by-side check with Figma.
7. Commit on your worktree branch (no push). Do not touch files you don't own.

## Report (each part, final message)

- Screens done, and any screen or element left out, with the reason.
- Every deviation from Figma, with the reason.
- Requests for lead-owned files (exact change), message keys other parts own, seed data needed for a state
  (e.g. "a rejected slip for parent@demo.test").
- Demo-script steps whose wording or flow changed (`docs/mvp1/demo-th.md`, `docs/mvp2/demo-th.md`).
- Commands run and their results (typecheck, lint, test, smoke test), and your branch name + last commit.

## Lead review after merge

Merge the four branches into `task/redesign-09` (expect conflicts only in `pnpm-lock.yaml` if a part asked for a
dependency — none should). Then: typecheck, lint, test, build, ADR 0001 data-access check on new reads,
side-by-side browser check of every screen against Figma at the sizes above, and the demo scripts end to end on a
freshly reset local database.

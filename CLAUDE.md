# CLAUDE.md

**Start here:** [docs/AI-INDEX.md](docs/AI-INDEX.md) maps the repo, names the source of truth for each kind of fact,
and lists what does not exist yet.

**Commands:** the root `Makefile` holds them (`make` lists them). Use it, and add a new recurring command there.

## Always plan before doing

Before any change, show a plan and **wait for the user's OK**. A change means editing, creating or deleting
files, running commands that modify anything (installs, migrations, git commits/pushes, DB writes), or
publishing anything.

- The plan lists the steps, the files or systems each step touches, and how the result will be verified.
- Reading files, searching, and running read-only checks (tests, typecheck, `git status`) are allowed before
  the plan, to make it accurate.
- Approval covers only the plan that was shown. If the work turns out to need something the plan didn't
  include, stop and show the updated plan first.
- When the user's message already approves a specific action ("commit this", "apply the fix"), that counts
  as approval for that action only.

## Work in local files, not Figma

Do not read or write Figma unless the user asks. `README.md` is background information.

- [docs/project-doc/index.html](docs/project-doc/index.html) is a view-only, Figma-like canvas of the screens (each in
  mobile 390 and desktop 1440, Kiosk on tablet). The text of the former Figma file (spec, flows, infra, images of the
  screens and task board) is one page each in `docs/project-doc/pages/`; keep those current when the facts change.
- Each built screen is its own file in `docs/project-doc/screens/`, generated from the running app by
  `make capture PORT=<port>` (local Supabase test data only: the repo is public). Add a screen
  to the `SCREENS` list in that script. A run rewrites the whole folder, so never hand-edit it.
- To design or change a screen, work in `docs/project-doc/drafts/`: `make draft SCREEN=<screen> NAME=<name>
  TITLE="<title>"` copies it there and adds it to the canvas, then edit that HTML (inline styles with the `var(--…)` tokens for
  anything `screens/app.css` has no class for).
- Task status lives in [docs/tasks.md](docs/tasks.md): one row per task with `#<number>`, title, status
  (ยังไม่เริ่ม / กำลังทำ / เสร็จแล้ว), owner and dependencies ("หลัง #…"), under its category heading.
- A new task takes the "เลขถัดไป" number at the top of that file; raise it and the totals in the same edit.
  The image `docs/project-doc/assets/06-tasks.webp` is only an old snapshot.
- When work on a task starts: add or update its row with the owner and กำลังทำ. When it's merged: เสร็จแล้ว.

## Stories and questions live in the RegisterWeb sheet

Release notes, bugs and new stories go in the
[RegisterWeb sheet](https://claude.ai/artifact/GN2xLJ3zUq46Ttyr7ooyQM) (tabs Release notes, Review / Bug,
เพิ่ม Story-Feature).

- Questions about a story (grilling, clarifications) are always written in the sheet's **คำถาม Story** tab,
  never asked one by one in chat and never in a separate doc. Stories come from other people, who answer
  in the sheet.
- One row per question: ข้อ, Story, คำถาม, คำแนะนำ ★, ตัวเลือกอื่น, ตกลง (dropdown ตามแนะนำ / ไม่ใช่),
  คำตอบ, ผู้ตอบ. A blank answer means the recommendation stands.
- A new round goes under the last one with a yellow fill and a note in row 4. Read the answers from the
  sheet before writing the next round or changing a story row.
- Sheet writes follow the plan-first rule; a request to grill or to write questions approves that write.

## Every MVP ships with

- Thai UI text (next-intl `messages/th`), no leftover English on screen.
- Screen designs in both mobile (390 wide) and desktop (1440 wide) for every role, drawn in the same round.
  Kiosk is the only exception (tablet only).
- A Thai test flow and demo script: `docs/mvp<N>/demo-th.md` (steps, who, what to do, what to see).
- Mock data for testing: local `supabase/seed.sql` and a cloud-safe script (no passwords) like
  `supabase/demo/cloud_demo.sql`, both updated for every new flow.
- The "done" check runs that demo script end to end.

## Big tasks: split to sub-agents, then review the whole

- When a task is too big for one pass, write the contract first (files each part owns, interfaces, done
  criteria; see `docs/mvp1/contracts.md`), then give each part to a sub-agent in its own git worktree.
  Parts that touch the same files never run at the same time.
- Gotcha: sub-agent worktrees start from `main`, not from the integration branch. Tell each sub-agent to run
  `git merge --no-edit <integration branch>` first, and expect add/add conflicts on files two parts both
  created (e.g. `pnpm-lock.yaml`, `database.types.ts`).
- The lead merges the branches and runs one overall review: tests, typecheck, lint, build, the ADR 0001 data
  access rules, and an end-to-end run of the demo script. Sub-agent reports are not proof; check the result.

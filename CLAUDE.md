# CLAUDE.md

**Start here:** [docs/AI-INDEX.md](docs/AI-INDEX.md) maps the repo, names the source of truth for each kind of fact,
and lists what does not exist yet.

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

## Track work in Figma

`README.md` is background information. Task status lives on page **06 Tasks** of
[Figma RegisterWeb](https://www.figma.com/design/oY12YnecLV5ObKXacDqP3D/RegisterWeb) (one card per task, `#<number>`).

- When work on a task starts: set the card's owner and change its badge to **กำลังทำ** (in progress).
- When it's merged: change the badge to **เสร็จแล้ว** (done).
- Work that has no card gets a new card in the matching column (next free number, "หลัง #…" dependencies).
- Badge colours use the file's library variables: Secondary for ยังไม่เริ่ม, Warning (Background/Warning/Tertiary
  + Text/Warning/Default) for กำลังทำ, Positive (Background/Positive/Tertiary + Text/Positive/Default) for เสร็จแล้ว.
  Card text uses IBM Plex Sans Thai (column titles are SemiBold; load it before editing them).
- Figma changes follow the plan-first rule like any other change.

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

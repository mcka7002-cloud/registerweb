// ดึงจอจริงจากแอปในเครื่องมาเป็น HTML ใน ../screens/ แล้วเขียนรายการจอให้หน้า canvas (screens/screens.js)
// ต้องมี Supabase ในเครื่องที่ใส่ข้อมูลทดสอบ และ `next dev` ที่มีหน้า /dev เปิดอยู่
//   node docs/project-doc/tools/capture.mjs [port]     (ค่าเริ่มต้น 3000)
// ห้ามชี้ไปที่ staging หรือ production: repo นี้เป็นสาธารณะ
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch, sleep } from "./cdp.mjs";

const PORT = process.argv[2] ?? "3000";
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "screens");
const PHONE = [390, 844];
const DESKTOP = [1440, 900];
const TABLET = [1024, 768];

// เพิ่มจอใหม่ที่นี่: user คือ key ใน apps/web/src/features/devtools/roles.ts
// ตอนนี้มีทุกหน้าในเมนูของแต่ละโรล; หน้ารายละเอียด (มี [id]) ยังไม่ได้ดึง
const SCREENS = [
  { id: "parent-home", group: "ผู้ปกครอง", title: "หน้าหลัก", user: "parent", path: "/portal", sizes: [PHONE, DESKTOP] },
  { id: "parent-card", group: "ผู้ปกครอง", title: "บัตรนักเรียน", user: "parent", path: "/portal/card", sizes: [PHONE, DESKTOP] },
  { id: "parent-notices", group: "ผู้ปกครอง", title: "แจ้งเตือน", user: "parent", path: "/portal/notices", sizes: [PHONE, DESKTOP] },
  { id: "parent-register", group: "ผู้ปกครอง", title: "ลงทะเบียน", user: "parent", path: "/register", sizes: [PHONE, DESKTOP] },
  { id: "teacher-sessions", group: "ครู", title: "คลาสและเช็คชื่อ", user: "teacher", path: "/staff/sessions", sizes: [PHONE, DESKTOP] },
  { id: "teacher-trials", group: "ครู", title: "ทดลองเรียน", user: "teacher", path: "/staff/trials", sizes: [PHONE, DESKTOP] },
  { id: "teacher-registrations", group: "ครู", title: "ใบสมัคร", user: "teacher", path: "/staff/registrations", sizes: [PHONE, DESKTOP] },
  { id: "teacher-students", group: "ครู", title: "นักเรียน", user: "teacher", path: "/staff/students", sizes: [PHONE, DESKTOP] },
  { id: "teacher-payments", group: "ครู", title: "ตรวจการชำระเงิน", user: "teacher", path: "/staff/payments", sizes: [PHONE, DESKTOP] },
  { id: "teacher-follow-up", group: "ครู", title: "ติดตาม", user: "teacher", path: "/staff/follow-up", sizes: [PHONE, DESKTOP] },
  { id: "teacher-notices", group: "ครู", title: "ประกาศ", user: "teacher", path: "/staff/notices", sizes: [PHONE, DESKTOP] },
  { id: "owner-home", group: "เจ้าของ", title: "หน้าหลัก", user: "admin", path: "/admin", sizes: [PHONE, DESKTOP] },
  { id: "owner-branches", group: "เจ้าของ", title: "สาขา", user: "admin", path: "/admin/branches", sizes: [PHONE, DESKTOP] },
  { id: "owner-schedule", group: "เจ้าของ", title: "ตารางเรียน", user: "admin", path: "/admin/schedule", sizes: [PHONE, DESKTOP] },
  { id: "owner-holidays", group: "เจ้าของ", title: "วันหยุด", user: "admin", path: "/admin/holidays", sizes: [PHONE, DESKTOP] },
  { id: "owner-packages", group: "เจ้าของ", title: "แพ็กเกจ", user: "admin", path: "/admin/packages", sizes: [PHONE, DESKTOP] },
  { id: "owner-users", group: "เจ้าของ", title: "ผู้ใช้", user: "admin", path: "/admin/users", sizes: [PHONE, DESKTOP] },
  { id: "owner-queue", group: "เจ้าของ", title: "คิวตรวจ", user: "admin", path: "/admin/queue", sizes: [PHONE, DESKTOP] },
  { id: "owner-sales", group: "เจ้าของ", title: "ยอดขายรายเดือน", user: "admin", path: "/admin/sales", sizes: [PHONE, DESKTOP] },
  { id: "owner-import", group: "เจ้าของ", title: "นำเข้านักเรียน", user: "admin", path: "/admin/import", sizes: [PHONE, DESKTOP] },
  { id: "owner-audit", group: "เจ้าของ", title: "ประวัติการแก้ไข", user: "admin", path: "/admin/audit", sizes: [PHONE, DESKTOP] },
  { id: "kiosk-home", group: "Kiosk", title: "เช็คชื่อ", user: "kiosk", path: "/kiosk", sizes: [TABLET] },
  { id: "kiosk-students", group: "Kiosk", title: "รายชื่อนักเรียน", user: "kiosk", path: "/kiosk/students", sizes: [TABLET] },
];

/** ไฟล์ที่จอและ CSS อ้างถึง: url บนเซิร์ฟเวอร์ → path ใน screens/ */
const files = new Map();
const local = (url) => {
  const u = new URL(url);
  if (!files.has(url)) {
    const inner = u.searchParams.get("url") ?? u.pathname;
    const font = /\.woff2?$/.test(inner);
    files.set(url, `${font ? "fonts" : "img"}/${path.basename(inner)}`);
  }
  return files.get(url);
};

// รูปที่ผู้ใช้อัปโหลด (สลิป รูปถ่าย) ไม่เก็บลง repo: แทนด้วยรูปตัวอย่างก่อนวัดความสูงของจอ
const PLACEHOLDER = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="340"><rect width="100%" height="100%" fill="#eadfdd"/><text x="50%" y="50%" text-anchor="middle" font-size="24" fill="#6b6263" font-family="sans-serif">รูปตัวอย่าง</text></svg>').toString("base64")}`;
const HIDE_UPLOADS = `Promise.all([...document.images].filter((i) => {
  const u = new URL(i.src, location.href);
  return u.protocol !== "data:" && !/\\.(png|jpe?g|svg|webp|gif)$/i.test(u.searchParams.get("url") ?? u.pathname);
}).map((i) => { i.removeAttribute("srcset"); i.src = ${JSON.stringify(PLACEHOLDER)}; return i.decode(); })).then(() => 1)`;

// รันในหน้าเว็บ: ตัดสคริปต์ ฟอร์ม และลิงก์ออก เหลือแต่สิ่งที่เห็น
const SNAPSHOT = `(() => {
  const root = document.documentElement.cloneNode(true);
  root.querySelectorAll("script, noscript, style, link, nextjs-portal, input[type=hidden]").forEach((e) => e.remove());
  root.querySelectorAll("form").forEach((e) => ["action", "method", "enctype"].forEach((a) => e.removeAttribute(a)));
  root.querySelectorAll("a[href]").forEach((e) => e.setAttribute("href", "#"));
  root.querySelectorAll("img").forEach((e) => { e.removeAttribute("srcset"); e.removeAttribute("loading"); });
  const images = [...root.querySelectorAll("img[src]")].map((e) => e.getAttribute("src")).filter((s) => !s.startsWith("data:"));
  const css = [...document.styleSheets].map((s) => [...s.cssRules].map((r) => r.cssText).join("\\n")).join("\\n");
  const attrs = [...root.attributes].map((a) => ' ' + a.name + '="' + a.value.replace(/"/g, "&quot;") + '"').join("");
  return { attrs, inner: root.innerHTML, images, css };
})()`;

const work = mkdtempSync(path.join(tmpdir(), "capture-"));
const chrome = await launch({ outDir: work });
const manifest = [];
const tabs = new Map();
const sheets = new Set();
let base = "";
try {
  rmSync(OUT, { recursive: true, force: true });
  for (const dir of ["", "fonts", "img"]) mkdirSync(path.join(OUT, dir), { recursive: true });

  for (const screen of SCREENS) {
    const origin = `http://${screen.user}.localhost:${PORT}`;
    let tab = tabs.get(screen.user);
    if (!tab) {
      tabs.set(screen.user, (tab = await chrome.open("about:blank")));
      await tab.size(...screen.sizes[0]);
      await tab.goto(`${origin}/dev/open?as=${screen.user}`);
    }
    tab.errors.length = 0;
    const frames = [];
    let snap;
    for (const [width, height] of screen.sizes) {
      await tab.size(width, height);
      await tab.goto(origin + screen.path);
      await tab.until(`location.pathname === ${JSON.stringify(screen.path)} && !!document.querySelector("main, h1") && !document.querySelector(".animate-pulse")`, 60000);
      await sleep(2000);
      const at = await tab.ev("location.pathname");
      if (at !== screen.path) throw new Error(`${screen.id}: เปิด ${screen.path} แต่ได้ ${at}`);
      await tab.ev(HIDE_UPLOADS);
      // รวมส่วนที่ซ่อนอยู่ในแถบเมนูที่เลื่อนได้ เพราะบน canvas เลื่อนในจอไม่ได้
      const tall = await tab.ev(`document.documentElement.scrollHeight + Math.max(0, ...[...document.querySelectorAll("aside, aside *")].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY)).map((e) => e.scrollHeight - e.clientHeight))`);
      frames.push({ width, height: Math.max(height, tall) });
      snap ??= await tab.ev(SNAPSHOT);
      await tab.shot(`${screen.id}-${width}`);
    }
    let html = snap.inner;
    for (const src of snap.images) html = html.replaceAll(`src="${src.replaceAll("&", "&amp;")}"`, `src="${local(new URL(src, origin).href)}"`);
    // ไอคอนแบบ mask ใน style="…": เบราว์เซอร์ไม่โหลด mask จาก file:// จึงฝังเป็น data URI
    for (const [match, url] of html.matchAll(/url\((\/[^)&"']+\.svg)\)/g)) {
      const svg = await (await fetch(`http://localhost:${PORT}${url}`)).text();
      html = html.replaceAll(match, `url(data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")})`);
    }
    html = html.replace("</head>", '<link rel="stylesheet" href="app.css"></head>');
    writeFileSync(path.join(OUT, `${screen.id}.html`), `<!doctype html>\n<html${snap.attrs}>${html}</html>\n`);
    base = origin;
    sheets.add(snap.css);
    manifest.push({ id: screen.id, group: screen.group, title: screen.title, path: screen.path, frames });
    console.log("ok", screen.id, frames.map((f) => `${f.width}×${f.height}`).join(" "), tab.errors.length ? `errors: ${tab.errors[0]}` : "");
  }

  // CSS ของทุกจอรวมกัน ไม่ซ้ำ; เอาเฉพาะฟอนต์ woff2
  const rules = new Set([...sheets].join("\n").split(/\n(?=[@.:\[*a-z#])/));
  const css = [...rules].join("\n")
    .replace(/@font-face\s*\{[^}]*geist[^}]*\}\n?/gi, "") // ฟอนต์ของแถบ dev ของ Next ไม่ใช่ของแอป
    .replace(/,\s*url\("[^"]+\.woff"\)\s*format\("woff"\)/g, "")
    .replace(/url\("(?!data:)([^"]+)"\)/g, (_, url) => `url("${local(new URL(url, `${base}/_next/static/css/app/x.css`).href)}")`);
  writeFileSync(path.join(OUT, "app.css"), css);

  for (const [url, to] of files) {
    const response = await fetch(url.replace(/\/\/[a-z0-9]+\.localhost/, "//localhost"));
    // ได้หน้าเว็บกลับมา (เช่น หน้าล็อกอิน) ต้องไม่บันทึก: หยุดเลย
    const type = response.headers.get("content-type") ?? "";
    if (!response.ok || !(to.startsWith("fonts/") || type.startsWith("image/"))) throw new Error(`${response.status} ${type} ${url}`);
    writeFileSync(path.join(OUT, to), Buffer.from(await response.arrayBuffer()));
  }
  writeFileSync(path.join(OUT, "screens.js"), `// สร้างโดย tools/capture.mjs\nwindow.SCREENS = ${JSON.stringify(manifest, null, 2)};\n`);
  console.log(`files: ${files.size}, screenshots: ${work}`);
} finally {
  await chrome.close();
}

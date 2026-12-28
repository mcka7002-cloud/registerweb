// คัดลอกจอที่ดึงมาเป็นแบบร่างใน ../drafts/ แล้วเพิ่มลง canvas
//   node docs/project-doc/tools/draft.mjs <id จอใน screens/> <ชื่อแบบร่าง-อังกฤษ> "<หัวข้อภาษาไทย>"
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const [from, id, title] = process.argv.slice(2);
const load = (file, name) => new Function("window", `${readFileSync(path.join(root, file), "utf8")}; return window.${name};`)({});
const screen = load("screens/screens.js", "SCREENS").find((s) => s.id === from);
if (!screen || !/^[a-z0-9-]+$/.test(id ?? "") || !title) throw new Error("ใช้: draft.mjs <id จอ> <ชื่อ a-z0-9-> <หัวข้อ>");
const target = path.join(root, "drafts", `${id}.html`);

const html = readFileSync(path.join(root, "screens", `${from}.html`), "utf8")
  .replaceAll('href="app.css"', 'href="../screens/app.css"')
  .replaceAll('src="img/', 'src="../screens/img/');
// "wx": ไม่เขียนทับแบบร่างที่มีอยู่แล้ว
try {
  writeFileSync(target, html, { flag: "wx" });
} catch (error) {
  if (error.code === "EEXIST") throw new Error(`มี drafts/${id}.html อยู่แล้ว`);
  throw error;
}

const drafts = load("drafts/drafts.js", "DRAFTS");
drafts.push({ id, group: screen.group, title, frames: screen.frames });
const header = readFileSync(path.join(root, "drafts/drafts.js"), "utf8").split("window.DRAFTS")[0];
writeFileSync(path.join(root, "drafts/drafts.js"), `${header}window.DRAFTS = ${JSON.stringify(drafts, null, 2)};\n`);
console.log(`drafts/${id}.html`);

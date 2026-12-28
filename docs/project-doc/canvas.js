// Canvas แบบ Figma ดูอย่างเดียว: วางทุกจอจาก screens/screens.js (สร้างโดย tools/capture.mjs)
// และแบบร่างจาก drafts/drafts.js (เพิ่มด้วย tools/draft.mjs)
const view = document.getElementById("view");
const world = document.getElementById("world");
const level = document.getElementById("level");
const PAD = 80;
let x = 0, y = 0, z = 1;

function paint() {
  world.style.transform = `translate(${x}px, ${y}px) scale(${z})`;
  world.style.setProperty("--unzoom", 1 / z);
  level.textContent = `${Math.round(z * 100)}%`;
}

/** ซูมโดยให้จุด (cx, cy) บนหน้าจออยู่กับที่ */
function zoom(to, cx = view.clientWidth / 2, cy = view.clientHeight / 2) {
  const next = Math.min(2, Math.max(0.02, to));
  x = cx - ((cx - x) / z) * next;
  y = cy - ((cy - y) / z) * next;
  z = next;
  paint();
}

/** จัดกล่อง (พิกัดบน canvas) ให้พอดีจอ; max จำกัดไม่ให้ขยายเกินขนาดจริง */
function fit({ left, top, width, height }) {
  z = Math.min(1, Math.max(0.02, Math.min((view.clientWidth - PAD) / width, (view.clientHeight - PAD * 2) / height)));
  x = (view.clientWidth - width * z) / 2 - left * z;
  y = PAD / 2 - top * z;
  paint();
}

const boxes = [];
const fitAll = () => fit({ left: 0, top: -90, width: Math.max(...boxes.map((b) => b.left + b.width)), height: Math.max(...boxes.map((b) => b.top + b.height)) + 90 });

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const all = [
  ...(window.SCREENS ?? []).map((s) => ({ ...s, dir: "screens" })),
  ...(window.DRAFTS ?? []).map((s) => ({ ...s, dir: "drafts", title: `แบบร่าง: ${s.title}` })),
];
// หนึ่งคอลัมน์ต่อหนึ่งโรล เรียงจอในโรลจากบนลงล่าง
const columns = new Map();
let right = 0;
for (const screen of all) {
  const width = screen.frames.reduce((sum, f) => sum + f.width + 80, -80);
  let column = columns.get(screen.group);
  if (!column) {
    // แบบร่างอยู่คอลัมน์ของโรลเดิม จึงอยู่ใต้จอที่สร้างแล้ว
    const widest = Math.max(...all.filter((s) => s.group === screen.group).map((s) => s.frames.reduce((sum, f) => sum + f.width + 80, -80)));
    columns.set(screen.group, (column = { left: right, height: 0 }));
    right += widest + 320;
    document.getElementById("screens").append(el("h3", { textContent: screen.group }));
  }
  const name = `${screen.group} · ${screen.title}`;
  const src = `${screen.dir}/${screen.id}.html`;
  const frames = el("div", { className: "frames" });
  for (const { width: w, height } of screen.frames) {
    const kind = w < 600 ? "มือถือ" : w < 1200 ? "แท็บเล็ต" : "เดสก์ท็อป";
    const iframe = el("iframe", { loading: "lazy", src, title: `${name} ${kind}`, width: w, height, tabIndex: -1 });
    const caption = el("figcaption", {}, el("span", { textContent: `${kind} ${w}` }), el("a", { href: src, target: "_blank", textContent: "เปิดจอ" }));
    caption.style.width = `${w}px`;
    frames.append(el("figure", {}, caption, iframe));
  }
  const section = el("section", { className: "screen" }, el("h3", { textContent: name }), frames);
  section.style.left = `${column.left}px`;
  section.style.top = `${column.height}px`;
  world.append(section);
  const box = { left: column.left, top: column.height - 90, width, height: Math.max(...screen.frames.map((f) => f.height)) + 56 + 90 };
  boxes.push(box);
  column.height += box.height + 160;
  // ปุ่มของโรลเดียวกันอยู่ติดกัน เพราะรายการจอเรียงตามโรลอยู่แล้ว ยกเว้นแบบร่างที่ต้องแทรกกลับเข้ากลุ่ม
  const button = el("button", { type: "button", textContent: screen.title, title: name, onclick: () => fit(box) });
  const heading = [...document.querySelectorAll("#screens h3")].find((h) => h.textContent === screen.group);
  let last = heading;
  while (last.nextElementSibling?.tagName === "BUTTON") last = last.nextElementSibling;
  last.after(button);
}

view.addEventListener("wheel", (e) => {
  e.preventDefault();
  if (e.ctrlKey || e.metaKey) {
    const r = view.getBoundingClientRect();
    // เมาส์ล้อส่ง deltaY ครั้งละราว 100 จึงจำกัดไว้ ไม่ให้ซูมกระโดด
    zoom(z * Math.exp(-Math.max(-25, Math.min(25, e.deltaY)) * 0.01), e.clientX - r.left, e.clientY - r.top);
  } else {
    x -= e.deltaX;
    y -= e.deltaY;
    paint();
  }
}, { passive: false });

view.addEventListener("pointerdown", (e) => {
  if (e.target.closest("a, button")) return;
  view.setPointerCapture(e.pointerId);
  view.classList.add("dragging");
});
view.addEventListener("pointermove", (e) => {
  if (!view.hasPointerCapture(e.pointerId)) return;
  x += e.movementX;
  y += e.movementY;
  paint();
});
view.addEventListener("lostpointercapture", () => view.classList.remove("dragging"));

view.addEventListener("keydown", (e) => {
  const step = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] }[e.key];
  if (step) { e.preventDefault(); x += step[0]; y += step[1]; paint(); }
  else if (e.key === "+" || e.key === "=") zoom(z * 1.25);
  else if (e.key === "-") zoom(z / 1.25);
  else if (e.key === "0") fitAll();
});

document.querySelector(".tools").addEventListener("click", (e) => {
  const action = e.target.dataset.zoom;
  if (action === "in") zoom(z * 1.25);
  if (action === "out") zoom(z / 1.25);
  if (action === "fit") fitAll();
});

if (boxes.length) fit(boxes[0]);
else world.append(el("p", { className: "empty", textContent: "ยังไม่มีจอ · รัน tools/capture.mjs ก่อน" }));

// Minimal CDP driver for system Chrome (no Playwright needed). Node 22+ (global WebSocket and fetch).
//   import { launch, byText } from ".../cdp.mjs";
//   const chrome = await launch({ outDir: "<scratchpad>" });
//   const tab = await chrome.open("http://localhost:3000/login");
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const BIN = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** JS expression for the first element of `sel` whose trimmed text is exactly `text`; pass it to click(). */
export const byText = (sel, text) =>
  `[...document.querySelectorAll(${JSON.stringify(sel)})].find(e => e.textContent.trim() === ${JSON.stringify(text)})`;

async function connect(target, outDir) {
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const wait = new Map(); const errors = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) {
      const done = wait.get(d.id);
      if (typeof done === "function") done(d);
      wait.delete(d.id);
    }
    if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errors.push(d.params.args.map((a) => a.value ?? a.description).join(" "));
  };
  const send = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send("Runtime.enable"); await send("Page.enable");
  // Every tab counts as visible: pages that poll only while visible would stop in all tabs but the front one.
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  const ev = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? "eval failed");
    return r.result?.result?.value;
  };
  /** Polls until the expression is truthy; null on timeout. Survives navigations. An element comes back as `true`:
   *  React elements cannot be sent by value, so returning one used to look like "not found". */
  const until = async (expression, ms = 12000) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(150)) { try { const v = await ev(`Promise.resolve(${expression}).then((v) => v instanceof Node ? true : v)`); if (v) return v; } catch {} }
    return null;
  };
  /** Real mouse click (radix controls ignore el.click()). `finder` is a JS expression for the element. */
  const click = async (finder) => {
    const p = await until(`(() => { const e = ${finder}; if (!e) return null; e.scrollIntoView({block:"center"}); const r = e.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`);
    if (!p) throw new Error(`not found: ${finder}`);
    for (const type of ["mouseMoved", "mousePressed", "mouseReleased"])
      await send("Input.dispatchMouseEvent", { type, ...p, button: type === "mouseMoved" ? "none" : "left", clickCount: type === "mouseMoved" ? 0 : 1, buttons: type === "mousePressed" ? 1 : 0 });
  };
  return {
    send, ev, until, click, errors,
    goto: async (url) => { await send("Page.navigate", { url }); await sleep(300); await until(`document.readyState === "complete"`); },
    type: (text) => send("Input.insertText", { text }),
    size: (width, height, mobile = false) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }),
    shot: async (name) => {
      const r = await send("Page.captureScreenshot", { format: "png" });
      const file = path.join(outDir, `${name}.png`); writeFileSync(file, Buffer.from(r.result.data, "base64")); return file;
    },
  };
}

export async function launch({ outDir, port = 9337, width = 1280, height = 900 }) {
  const profile = mkdtempSync(path.join(outDir, "chrome-profile-"));
  const proc = spawn(BIN, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--no-first-run", `--window-size=${width},${height}`, "about:blank"], { stdio: "ignore" });
  const targets = async () => (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).filter((t) => t.type === "page");
  for (let i = 0; i < 60; i++) { try { if ((await targets()).length) break; } catch {} await sleep(200); }
  return {
    targets,
    /** Opens a url in a new tab. */
    open: async (url) => {
      const t = await (await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent("about:blank")}`, { method: "PUT" })).json();
      const tab = await connect(t, outDir); await tab.goto(url); return tab;
    },
    /** Waits for a tab a link opened, by host (`parent.localhost:3000`). */
    tabOn: async (host, ms = 15000) => {
      for (const end = Date.now() + ms; Date.now() < end; await sleep(200)) {
        const t = (await targets()).find((x) => URL.canParse(x.url) && new URL(x.url).host === host);
        if (t) return connect(t, outDir);
      }
      return null;
    },
    close: async () => { proc.kill(); await sleep(800); rmSync(profile, { recursive: true, force: true }); },
  };
}

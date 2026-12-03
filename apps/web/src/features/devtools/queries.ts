import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { parseDemoScript, type DemoScript } from "./steps";

/** Every `docs/mvp<N>/demo-th.md`, in order. Read on each load, so an edited script shows after a refresh. */
export async function loadDemoScripts(): Promise<DemoScript[]> {
  const docs = path.join(process.cwd(), "../../docs");
  const folders = (await readdir(docs)).filter((name) => /^mvp\d+$/.test(name));
  folders.sort((a, b) => Number(a.slice(3)) - Number(b.slice(3)));
  const scripts = await Promise.all(
    folders.map(async (doc) => {
      try {
        return parseDemoScript(doc, await readFile(path.join(docs, doc, "demo-th.md"), "utf8"));
      } catch (err) {
        console.error(`[loadDemoScripts] ${doc}`, err);
        return null;
      }
    }),
  );
  return scripts.filter((s) => s !== null && s.steps.length > 0) as DemoScript[];
}

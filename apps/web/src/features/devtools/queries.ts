import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { demoFolders, parseDemoScript, type DemoScript } from "./steps";

/** Every `docs/mvp<N>/demo-th.md`, in order. Read on each load, so an edited script shows after a refresh. */
export async function loadDemoScripts(): Promise<DemoScript[]> {
  const docs = path.join(process.cwd(), "../../docs");
  const folders = demoFolders(await readdir(docs));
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

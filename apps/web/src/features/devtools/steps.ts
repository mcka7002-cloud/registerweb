import { SIGNED_IN_USERS, type DevUserKey } from "./roles";

export interface DemoStep {
  /** `<doc>-<number>`, e.g. `mvp2-7.1`: the key of its result and of its page. */
  id: string;
  number: string;
  who: string;
  todo: string;
  expect: string;
  /** Users the step opens as. Empty when it cannot be done on this machine (cloud only). */
  users: DevUserKey[];
}

export interface DemoScript {
  doc: string;
  title: string;
  steps: DemoStep[];
}

/** The "ใคร" column → test users. The text after the role (a device, a note) does not matter. */
export function usersFor(who: string): DevUserKey[] {
  if (who.includes("cloud")) return [];
  if (who.includes("ยังไม่เข้าสู่ระบบ")) return ["guest"];
  if (who.startsWith("ทุก role")) return SIGNED_IN_USERS;
  if (who.startsWith("admin คนที่ 2")) return ["admin2"];
  if (who.startsWith("admin")) return ["admin"];
  if (who.startsWith("ผู้จัดการ")) return ["manager"];
  if (who.startsWith("ครูสาขาสอง")) return ["teacher2"];
  if (who.startsWith("ครู")) return ["teacher"];
  if (who.startsWith("ผู้ปกครองใหม่")) return ["newparent"];
  if (who.startsWith("ผู้ปกครอง")) return ["parent"];
  if (who.startsWith("kiosk")) return ["kiosk"];
  return [];
}

/** Folder names that hold a demo script (`mvp1`, `mvp2`, `mvp2.2`, `mvp3a`, …), oldest round first. */
export function demoFolders(names: string[]): string[] {
  return names
    .filter((name) => /^mvp\d+(\.\d+|[a-z])?$/.test(name))
    .sort((a, b) => Number.parseFloat(a.slice(3)) - Number.parseFloat(b.slice(3)) || a.localeCompare(b));
}

/** Reads a demo script: the first heading and the rows of its step table (`| 7.1 | ใคร | ทำอะไร | ต้องเห็น |`). */
export function parseDemoScript(doc: string, markdown: string): DemoScript {
  const title = /^# (.+)$/m.exec(markdown)?.[1].trim() ?? doc;
  const steps: DemoStep[] = [];
  for (const line of markdown.split("\n")) {
    if (!/^\| *\d+(\.\d+)? *\|/.test(line)) continue;
    const [number, who, todo, expect] = line.split("|").slice(1, -1).map((cell) => cell.trim());
    steps.push({ id: `${doc}-${number}`, number, who, todo, expect: expect ?? "", users: usersFor(who) });
  }
  return { doc, title, steps };
}

export interface TextPart {
  text: string;
  style?: "bold" | "code";
}

/** The little markdown the scripts use inside a cell: **bold**, `code` and [links](…), which become plain text. */
export function inlineParts(cell: string): TextPart[] {
  return cell
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/)
    .filter((part) => part !== "")
    .map((part) => {
      if (part.startsWith("**")) return { text: part.slice(2, -2), style: "bold" };
      if (part.startsWith("`")) return { text: part.slice(1, -1), style: "code" };
      return { text: part };
    });
}

import { getRequestConfig } from "next-intl/server";

/** Feature namespaces; each is loaded from messages/th/<feature>.json under its own key. */
export const FEATURE_NAMESPACES = ["admin", "students", "sales", "booking", "checkin", "portal", "register", "payments", "attendance", "trial", "control", "card", "import", "privacy", "cashier", "receipt", "accounting", "claim", "move", "notices", "followup", "contact", "kioskStudents", "makeup"] as const;

/**
 * Texts of the local test panel (/dev). They live outside `messages/`, because every file there goes into the server
 * build; a production build drops this import together with the branch.
 */
async function devMessages() {
  if (process.env.NODE_ENV === "development") {
    return { devtools: (await import("../features/devtools/messages.th.json")).default };
  }
  return {};
}

// Thai only, no locale in the URL.
export default getRequestConfig(async () => {
  const locale = "th";
  const common = (await import(`../../messages/${locale}/common.json`)).default;
  const features = await Promise.all(
    FEATURE_NAMESPACES.map(
      async (ns) => [ns, (await import(`../../messages/${locale}/${ns}.json`)).default] as const,
    ),
  );

  return {
    locale,
    timeZone: "Asia/Bangkok",
    messages: { ...common, ...Object.fromEntries(features), ...(await devMessages()) },
  };
});

import type { Instrumentation } from "next";
import { reportError } from "@/lib/report-error";

/**
 * Next calls this for every error thrown while it renders a page, runs a server action or answers a route.
 * `routePath` is the file route (`/students/[id]`), so no id of a person reaches the log.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const digest = typeof error === "object" && error !== null && "digest" in error ? String(error.digest) : undefined;
  await reportError(context.routePath || request.path, context.routeType.toUpperCase(), digest);
};

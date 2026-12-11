import type { Instrumentation } from "next";

/**
 * Observabilidad estructurada en servidor para errores no controlados de Next.js.
 */
export const onRequestError: Instrumentation.onRequestError = (err, request, context) => {
  const message = err instanceof Error ? err.message : String(err);
  const entry = {
    level: "error",
    event: "next_request_error",
    timestamp: new Date().toISOString(),
    method: request.method,
    path: request.path,
    routePath: context.routePath,
    routeType: context.routeType,
    routerKind: context.routerKind,
    message,
  };
  console.error(JSON.stringify(entry));
};

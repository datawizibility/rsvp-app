import { headers } from "next/headers";

/**
 * Absolute origin for links we hand out to guests (invitation links, RSVP
 * links, CSV exports, WhatsApp messages).
 *
 * Behind a TLS-terminating proxy (Vercel, nginx, Cloudflare) the app itself
 * sees plain http, so we must trust `x-forwarded-proto` instead of assuming
 * `http`. Falling back to https in production keeps generated links secure
 * even if the header is missing.
 */
export async function getRequestOrigin(): Promise<string> {
  const headerList = await headers();

  const host =
    headerList.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    headerList.get("host") ||
    "localhost:3000";

  const forwardedProto = headerList
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();

  const proto =
    forwardedProto === "http" || forwardedProto === "https"
      ? forwardedProto
      : process.env.NODE_ENV === "production"
        ? "https"
        : "http";

  return `${proto}://${host}`;
}

import type { NextConfig } from "next";

const securityHeaders = [
  // Stop browsers from MIME-sniffing user uploads into an executable type.
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  { key: "X-DNS-Prefetch-Control", value: "on" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
];

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // RSVP travel-ticket uploads arrive inside the RSVP server action's
      // FormData; leave room above the 4 MB file cap for multipart overhead.
      bodySizeLimit: "5mb",
    },
  },
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default nextConfig;

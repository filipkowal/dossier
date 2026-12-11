/** @type {import('next').NextConfig} */
const nextConfig = {
  allowedDevOrigins: ['digitalent.cloud'],
  images: {
    minimumCacheTTL: 86400, // 1 day
    // No remotePatterns: every next/image src is a static import or a data: URI
    // (see ImageWithPlaceholder), so the optimizer never needs to fetch remote hosts.
  },
  poweredByHeader: false,
  async headers() {
    // The nonce-based Content-Security-Policy is set per request in proxy.ts.
    // HSTS is left to the hosting platform (Vercel sends it by default).
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig;

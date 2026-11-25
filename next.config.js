/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    minimumCacheTTL: 86400, // 1 day
    // No remotePatterns: every next/image src is a static import or a data: URI
    // (see ImageWithPlaceholder), so the optimizer never needs to fetch remote hosts.
  },
};

module.exports = nextConfig;

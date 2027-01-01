import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // "Tyler, The Creator" used to be split at the comma into two artist pages.
  async redirects() {
    return ['tyler', 'the-creator'].map(slug => ({
      source: `/explore/artist/${slug}`,
      destination: '/explore/artist/tyler-the-creator',
      permanent: true,
    }));
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
};

export default nextConfig;
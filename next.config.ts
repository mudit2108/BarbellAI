import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      // Body metrics moved under Progress → Body; keep old links and bookmarks working.
      { source: "/body-metrics", destination: "/progress?view=body", permanent: true },
    ];
  },
};

export default nextConfig;

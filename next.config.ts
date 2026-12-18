import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  agentRules: false,
};

export default nextConfig;

initOpenNextCloudflareForDev();

import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['pg'],
  // Don't let `next dev` write AGENTS.md / upgrade notes into the repo.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;

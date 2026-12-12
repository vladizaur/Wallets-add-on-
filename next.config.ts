import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['pg', '@resvg/resvg-js'],
  // Apple pass strip images are drawn with these bundled fonts at request time.
  outputFileTracingIncludes: {
    '/wallet/apple/**': ['./lib/wallet/apple/assets/fonts/**'],
    '/api/wallet/apple/**': ['./lib/wallet/apple/assets/fonts/**'],
  },
  // Don't let `next dev` write AGENTS.md / upgrade notes into the repo.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;

import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['pg', '@resvg/resvg-js'],
  // Pass strips, the Google hero/logo and the lulu.z web card are drawn at request time
  // with these bundled fonts and brand images (fonts/ and luluz/).
  outputFileTracingIncludes: {
    '/wallet/apple/**': ['./lib/wallet/apple/assets/**'],
    '/api/wallet/apple/**': ['./lib/wallet/apple/assets/**'],
    '/api/wallet/google/**': ['./lib/wallet/apple/assets/**'],
    '/c/**': ['./lib/wallet/apple/assets/**'],
  },
  // Don't let `next dev` write AGENTS.md / upgrade notes into the repo.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;

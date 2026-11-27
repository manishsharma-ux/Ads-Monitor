import type { NextConfig } from 'next';

// Static export: the whole app is plain HTML/JS in `out/`.
// No server, no API — host it anywhere for free or run it locally.
const nextConfig: NextConfig = {
  output: 'export',
  images: { unoptimized: true },
  reactStrictMode: true,
};

export default nextConfig;

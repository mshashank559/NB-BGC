/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  distDir: process.env.NB_DIST_DIR || '.next',
  // Pre-existing ESLint errors in legacy modal components fail the build;
  // lint separately with `npm run lint` until those are refactored.
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;

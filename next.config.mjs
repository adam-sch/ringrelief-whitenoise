/** @type {import('next').NextConfig} */
const nextConfig = {
  // `next dev` is opened from other devices by these names; without them the page stays empty.
  allowedDevOrigins: ["hamhub", "*.taileaf539.ts.net"],
  reactCompiler: true,
};

export default nextConfig;

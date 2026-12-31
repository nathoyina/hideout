/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg", "@vercel/blob"],
  outputFileTracingIncludes: {
    "/api/rooms": ["./migrations/**/*"],
    "/api/rooms/[code]": ["./migrations/**/*"],
    "/api/rooms/[code]/action": ["./migrations/**/*"],
  },
};

export default nextConfig;

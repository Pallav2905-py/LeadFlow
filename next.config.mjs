/** @type {import('next').NextConfig} */
const nextConfig = {
  // Cache Components is intentionally NOT enabled: every LeadFlow page is
  // per-user and session-dependent, so plain dynamic rendering is simpler.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Keep these Node-only libraries out of the server bundle.
  serverExternalPackages: ["exceljs", "@prisma/client"],
  poweredByHeader: false,
};

export default nextConfig;

/** @type {import('next').NextConfig} */
const BACKEND = process.env.LS_BACKEND_URL || "http://127.0.0.1:8000";

const nextConfig = {
  // Proxy API calls to the FastAPI backend so the browser only ever talks to
  // the Next origin. This keeps the session/CSRF cookies first-party and
  // avoids cross-origin cookie problems during local development.
  async redirects() {
    return [{ source: "/scan", destination: "/check", permanent: true }];
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${BACKEND}/:path*`,
      },
    ];
  },
};

export default nextConfig;

/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    // Production nginx routes /api directly. Local browsers also need same-origin cookies.
    if (process.env.NODE_ENV === 'production' && !process.env.E2E_API_URL) return [];
    const api = process.env.E2E_API_URL || process.env.INTERNAL_API_URL || 'http://localhost:4000/api';
    return [{ source: '/api/:path*', destination: api + '/:path*' }];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [{ key: 'Content-Security-Policy', value: "frame-ancestors 'none'" }],
      },
      {
        // Self-hosted font slices never change under the same name
        source: '/fonts/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ]
  },
}

module.exports = nextConfig

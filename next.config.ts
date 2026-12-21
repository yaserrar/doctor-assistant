import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // The dev badge would cover the sidebar's logout button
  devIndicators: { position: 'bottom-right' },
  // Node-only packages stay out of the server bundle
  serverExternalPackages: ['pino'],
  experimental: {
    optimizePackageImports: ['iconsax-react'],
    // Prescription PDFs are uploaded through a Server Action: 10 MB per file, plus the multipart overhead
    serverActions: { bodySizeLimit: '11mb' },
  },
  // Tailwind CSS v4 through Turbopack (what create-next-app sets up)
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  async headers() {
    return [
      {
        // Every page; the PDFs under /fichiers may be framed by our own pages (prescription preview)
        source: '/((?!fichiers/).*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
      {
        source: '/fichiers/:path*',
        headers: [
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;

import type { NextConfig } from 'next';

/** Origin of the Supabase project (signed uploads and signed media links), when configured. */
function supabaseOrigin(): string | null {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

const storageOrigin = supabaseOrigin();
const withStorage = (base: string) => (storageOrigin ? `${base} ${storageOrigin}` : base);

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Next.js dev blocks requests that carry an Origin it does not recognize.
  // Chrome sends Origin for some same-host script loads on 127.0.0.1.
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
  images: {
    unoptimized: true,
  },
  transpilePackages: [
    '@memorialvideo/contracts',
    '@memorialvideo/domain',
    '@memorialvideo/config',
    '@memorialvideo/video',
    '@remotion/player',
    'remotion',
  ],
  // Remotion bundler pulls esbuild native binaries; keep them external so
  // Turbopack/Next does not try to parse README.md / bin/esbuild during build.
  serverExternalPackages: [
    '@remotion/renderer',
    '@remotion/bundler',
    'esbuild',
    '@esbuild/linux-x64',
    '@esbuild/darwin-arm64',
    '@esbuild/darwin-x64',
    '@esbuild/win32-x64',
    'heic-convert',
    'heic-decode',
    'libheif-js',
  ],
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Cross-Origin-Resource-Policy', value: 'same-site' },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
              "style-src 'self' 'unsafe-inline'",
              // Song search: Apple Music cover art and 30-second previews.
              withStorage("img-src 'self' data: blob: https://*.mzstatic.com"),
              withStorage("media-src 'self' blob: data: https://*.itunes.apple.com https://*.mzstatic.com"),
              "font-src 'self' data:",
              withStorage("connect-src 'self'"),
              "frame-ancestors 'none'",
              "base-uri 'self'",
              "form-action 'self'",
            ].join('; '),
          },
        ],
      },
    ];
  },
};

export default nextConfig;

if (typeof (globalThis as any).__dirname === 'string' && (globalThis as any).__dirname === '.') {
  (globalThis as any).__dirname = process.cwd();
}

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getGitBuildCommit(): string | null {
  try {
    const sha = execSync('git rev-parse --short HEAD', {
      cwd: __dirname,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
    return sha || null;
  } catch {
    return null;
  }
}

function precompressAssetsPlugin(): Plugin {
  return {
    name: 'pf-precompress-assets',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      const walk = (dir: string) => {
        if (!fs.existsSync(dir)) return;
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(full);
          } else if (/\.(js|css|svg|html|json)$/i.test(entry.name)) {
            const raw = fs.readFileSync(full);
            if (raw.length < 1024) continue;
            const br = zlib.brotliCompressSync(raw, {
              params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 },
            });
            const gz = zlib.gzipSync(raw, { level: 6 });
            fs.writeFileSync(`${full}.br`, br);
            fs.writeFileSync(`${full}.gz`, gz);
          }
        }
      };
      walk(distDir);
    },
  };
}

export default defineConfig(() => {
  return {
    define: {
      __APP_COMMIT__: JSON.stringify(getGitBuildCommit()),
    },
    plugins: [
      react(),
      tailwindcss(),
      precompressAssetsPlugin(),
      VitePWA({
        registerType: 'autoUpdate',
        manifestFilename: 'manifest.json',
        includeAssets: [
          'boot.js',
          'favicon.svg',
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-192x192.png',
          'pwa-maskable-512x512.png',
          'screenshots/mobile-overview.png',
          'screenshots/desktop-overview.png',
        ],
        manifest: {
          id: '/',
          name: 'Personal Finance Dashboard',
          short_name: 'Finance',
          description: 'Comprehensive personal finance dashboard with real estate rental property tracking, cash flow, investments, and net worth management.',
          theme_color: '#16181A',
          background_color: '#16181A',
          display: 'standalone',
          display_override: ['standalone', 'minimal-ui'],
          orientation: 'any',
          prefer_related_applications: false,
          categories: ['finance', 'productivity'],
          lang: 'en',
          dir: 'ltr',
          start_url: '/?source=pwa',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          screenshots: [
            {
              src: '/screenshots/mobile-overview.png',
              sizes: '540x960',
              type: 'image/png',
              form_factor: 'narrow',
              label: 'Mobile Overview Dashboard',
            },
            {
              src: '/screenshots/desktop-overview.png',
              sizes: '1280x720',
              type: 'image/png',
              form_factor: 'wide',
              label: 'Desktop Overview Dashboard',
            },
          ],
          shortcuts: [
            {
              name: 'Overview',
              short_name: 'Overview',
              url: '/#tab=overview',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Net Worth',
              short_name: 'Net Worth',
              url: '/#tab=networth',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Spending',
              short_name: 'Spending',
              url: '/#tab=spending',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'Cash Flow',
              short_name: 'Cash',
              url: '/#tab=cash',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api(\/|$)/i],
          runtimeCaching: [
            {
              urlPattern: ({ url }) => /^\/api(\/|$)/i.test(url.pathname),
              handler: 'NetworkOnly',
            },
          ],
          clientsClaim: true,
          skipWaiting: true,
        },
        devOptions: {
          enabled: false,
        },
      })
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-charts': ['recharts'],
            'vendor-motion': ['framer-motion'],
            'vendor-ui': ['lucide-react', 'date-fns', 'clsx', 'tailwind-merge'],
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify - file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

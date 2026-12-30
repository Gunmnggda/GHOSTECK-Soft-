import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'map-ghosteck-preview-assets',
        configureServer(server) {
          const urlMap: Record<string, string> = {
            '/assets/aistudio/ghosteck-banner_8279b7b8.mp4': '/assets/aistudio/ghosteck-banner_8279b7b8_f4f3f092.mp4',
            '/assets/aistudio/blankspace_e7249685.mp3': '/assets/aistudio/blankspace_e7249685_8f69138e.mp3',
            '/assets/aistudio/Icon_Ghosteck_Soft_acfcf422.png': '/assets/aistudio/Icon_Ghosteck_Soft_acfcf422_acfcf422.png',
            '/icon-192.png': '/assets/aistudio/icon-192_b506a28a.png',
            '/icon-512.png': '/assets/aistudio/icon-512_8a348e7f.png',
            '/apple-touch-icon.png': '/assets/aistudio/apple-touch-icon_de0488ce.png',
            '/manifest.json': '/assets/aistudio/manifest_aec7e921.json',
            '/style.css': '/assets/aistudio/style_1c12a844.css',
            '/qrcode.min.js': '/assets/aistudio/qrcode.min_c541ef06.js',
            '/app.js': '/assets/aistudio/app_e41da875.js',
            '/sw.js': '/assets/aistudio/sw_7d6b91db.js',
          };
          server.middlewares.use((req, _res, next) => {
            if (req.url) {
              const qIdx = req.url.indexOf('?');
              const pathname = qIdx >= 0 ? req.url.slice(0, qIdx) : req.url;
              const search = qIdx >= 0 ? req.url.slice(qIdx) : '';
              const mapped = urlMap[pathname];
              if (mapped) {
                req.url = mapped + search;
              }
            }
            next();
          });
        },
        apply: undefined,
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const fileMap: Record<string, string> = {
            'assets/aistudio/ghosteck-banner_8279b7b8.mp4': 'public/assets/aistudio/ghosteck-banner_8279b7b8_f4f3f092.mp4',
            'assets/aistudio/blankspace_e7249685.mp3': 'public/assets/aistudio/blankspace_e7249685_8f69138e.mp3',
            'assets/aistudio/Icon_Ghosteck_Soft_acfcf422.png': 'public/assets/aistudio/Icon_Ghosteck_Soft_acfcf422_acfcf422.png',
            'icon-192.png': 'public/assets/aistudio/icon-192_b506a28a.png',
            'icon-512.png': 'public/assets/aistudio/icon-512_8a348e7f.png',
            'apple-touch-icon.png': 'public/assets/aistudio/apple-touch-icon_de0488ce.png',
            'manifest.json': 'public/assets/aistudio/manifest_aec7e921.json',
            'style.css': 'public/assets/aistudio/style_1c12a844.css',
            'qrcode.min.js': 'public/assets/aistudio/qrcode.min_c541ef06.js',
            'app.js': 'public/assets/aistudio/app_e41da875.js',
            'sw.js': 'public/assets/aistudio/sw_7d6b91db.js',
          };
          for (const [targetRel, srcRel] of Object.entries(fileMap)) {
            const srcFile = path.resolve(__dirname, srcRel);
            const destFile = path.resolve(distDir, targetRel);
            if (fs.existsSync(srcFile)) {
              fs.mkdirSync(path.dirname(destFile), {recursive: true});
              fs.copyFileSync(srcFile, destFile);
            }
          }
        },
      },
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

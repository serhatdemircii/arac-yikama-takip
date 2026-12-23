/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const embed = process.env.VITE_EMBED === '1';
const local = process.env.VITE_LOCAL === '1' || process.env.VITE_NATIVE === '1'; // Android derlemeleri (tablet / telefon)

export default defineConfig({
  base: embed ? './' : (process.env.VITE_BASE ?? '/'),
  plugins: [
    react(),
    VitePWA({
      disable: embed || local, // gömülü demo ve tablet uygulamasında servis çalışanı yok
      registerType: 'autoUpdate',
      manifest: {
        name: 'FiloWash', short_name: 'FiloWash', description: 'Dijital Araç Yıkama ve Operasyon Yönetim Sistemi', lang: 'tr', display: 'standalone',
        start_url: '.', theme_color: '#174f93', background_color: '#f4f6f9',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: { navigateFallbackDenylist: [/^\/__/], maximumFileSizeToCacheInBytes: 4_000_000,
        // demo plaka okuyucu dosyaları gerçek uygulamada kullanılmaz; telefonlara indirilmez
        globIgnores: ['ocr/**'] },
    }),
  ],
  test: { name: 'web', environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'], setupFiles: ['src/test-setup.ts'] },
});

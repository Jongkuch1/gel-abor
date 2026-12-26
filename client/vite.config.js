import process from 'node:process';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// The .env file lives at the repository root, shared with the server.
/** Link previews (WhatsApp, Facebook) show the title and description, so those must say demo too. */
function demoPage() {
  return {
    name: 'gel-abor-demo-page',
    transformIndexHtml: (html) =>
      html
        .replace('<title>Gel Abor</title>', '<title>Gel Abor (demo)</title>')
        .replace(
          /(<meta name="description" content=")[^"]*/,
          '$1Demonstration of the Gel Abor flood reporting app. Sample data only: nobody receives reports sent here.'
        ),
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '..', 'VITE_');
  // One setting, DEMO_MODE, marks both the server and the built site as a demo.
  const demo = (process.env.DEMO_MODE || loadEnv(mode, '..', 'DEMO_').DEMO_MODE) === 'true';
  return {
    envDir: '..',
    define: { __DEMO_MODE__: JSON.stringify(demo) },
    plugins: [react(), demo && demoPage()],
    server: {
      port: 5173,
      proxy: {
        '/api': { target: env.VITE_API_PROXY_TARGET || 'http://localhost:4000', changeOrigin: true },
      },
    },
    build: { outDir: 'dist', sourcemap: true },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/test/setup.js'],
      css: false,
    },
  };
});

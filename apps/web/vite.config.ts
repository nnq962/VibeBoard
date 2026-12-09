import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    rolldownOptions: {
      output: {
        strictExecutionOrder: true,
        codeSplitting: {
          groups: [
            { name: 'react', test: /\/node_modules\/(react|react-dom|scheduler)\//, priority: 3 },
            {
              name: 'react-aria',
              test: /\/node_modules\/(?:@react-aria|react-aria(?:-components)?|@react-stately|react-stately)\//,
              priority: 2,
            },
            { name: 'drag-drop', test: /\/node_modules\/@dnd-kit\//, priority: 1 },
          ],
        },
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://127.0.0.1:' + (process.env.VIBEBOARD_PORT ?? 4317), changeOrigin: true },
    },
  },
})

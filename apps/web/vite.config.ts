import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        strictExecutionOrder: true,
        codeSplitting: {
          groups: [
            { name: 'react', test: /\/node_modules\/(react|react-dom|scheduler)\//, priority: 3 },
            {
              name: 'astryx',
              test: /\/node_modules\/@astryxdesign\//,
              tags: ['$initial'],
              maxSize: 900_000,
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

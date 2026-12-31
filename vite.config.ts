import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    // 시연 모드에서는 운영 GA4로 방문 기록을 보내지 않는다.
    mode === 'demo' && {
      name: 'strip-analytics',
      transformIndexHtml: (html: string) =>
        html.replace(/<script async src="https:\/\/www\.googletagmanager[\s\S]*?<\/script>\s*<script>[\s\S]*?<\/script>/, ''),
    },
  ],
  server: {
    proxy: { '/api': { target: 'http://127.0.0.1:5001', rewrite: (path) => path.replace(/^\/api/, '') } },
  },
}))

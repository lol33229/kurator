import { Agent } from 'node:https'
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// Бэкенд по умолчанию; можно поменять в .env.local: API_TARGET=https://...
const DEFAULT_API = 'https://1e3r-thkp-aqjg.gw-1a.dockhost.net'

// Держим соединения с бэкендом открытыми: новое соединение (TLS) стоит секунды
const apiAgent = new Agent({ keepAlive: true, maxSockets: 6, keepAliveMsecs: 30_000 })

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      // Бэкенд пока не разрешает запросы с localhost (CORS),
      // поэтому сайт ходит в /api к себе, а dev-сервер пересылает запрос на бэкенд
      proxy: {
        '/api': { target: env.API_TARGET || DEFAULT_API, changeOrigin: true, secure: true, agent: apiAgent },
      },
    },
  }
})

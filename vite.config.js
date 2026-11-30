import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),

    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'CRM TI - Grupo Aurica',
        short_name: 'CRM TI',
        description: 'Gestión de tickets, activos y servicios de tecnología para Grupo Aurica',
        theme_color: '#345D9D',
        background_color: '#345D9D',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/TICKET_AURICA2026.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: '/TICKET_AURICA2026.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: '/TICKET_AURICA2026.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          }
        ]
      }
    })
  ]
})
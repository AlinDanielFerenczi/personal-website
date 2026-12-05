import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  build: {
    rollupOptions: {
      input: {
        home: fileURLToPath(new URL('index.html', import.meta.url)),
        ssrSoft404: fileURLToPath(new URL('guides/ssr-soft-404-prerendering/index.html', import.meta.url)),
        automatedGrowth: fileURLToPath(new URL('guides/fully-automated-growth-processes/index.html', import.meta.url)),
        linkedinCredibility: fileURLToPath(new URL('guides/linkedin-inferred-credibility-scores/index.html', import.meta.url)),
      },
    },
  },
})

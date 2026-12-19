import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'
import { fileURLToPath, URL } from 'node:url'


export default defineConfig({
  envDir: 'src/frontend',
  plugins: [react()],
  resolve: {
    alias: {
      'src/components': fileURLToPath(new URL('./src/frontend/admin/components', import.meta.url)),
      'src/frontend': fileURLToPath(new URL('./src/frontend', import.meta.url)),
    },
  },
})

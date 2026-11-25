import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Port is fixed because the API's CORS allow-list (appsettings.Development.json) expects it.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true },
})

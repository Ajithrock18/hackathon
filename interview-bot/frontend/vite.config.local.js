// Local Vite config helper: run with `node -r dotenv/config ./node_modules/vite/bin/vite.js --config ./vite.config.local.js`
import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8001',
        changeOrigin: true,
        secure: false,
      }
    }
  }
});

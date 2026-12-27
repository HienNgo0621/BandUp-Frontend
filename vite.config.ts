import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    proxy: { "/api": {target:"https://bandup-be.onrender.com",changeOrigin:true} },
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    strictPort: true,
    proxy: { '/api': {target:'https://bandup-be.onrender.com',changeOrigin:true} },
  },
  build: {
    rollupOptions: {
      output: {
        // Keep React and the router together. Do not change application loading,
        // dynamic ExcelJS import, or feature stylesheet ordering.
        manualChunks(id) {
          const modulePath = id.replace(/\\/g, '/');
          if (/\/node_modules\/(?:react|react-dom|scheduler|react-router|react-router-dom|@remix-run\/router)\//.test(modulePath)) {
            return 'react-runtime';
          }
        },
      },
    },
  },
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 使用相对路径 './'，确保部署到 GitHub Pages 子路径 (https://user.github.io/repo/) 时资源不 404
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
  },
});

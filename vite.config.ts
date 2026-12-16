import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // GitHub Pages(아이디.github.io/저장소이름/)처럼 하위 경로에 올릴 때 VITE_BASE로 경로를 지정한다.
  base: process.env.VITE_BASE || '/',
  plugins: [react()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
});

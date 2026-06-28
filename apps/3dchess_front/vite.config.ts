import react from '@vitejs/plugin-react';
import restart from 'vite-plugin-restart';
import glsl from 'vite-plugin-glsl';
import { resolve } from 'path';

export default {
  resolve: {
    alias: {
      '@3dchess/shared': resolve(__dirname, '../../libs/shared/src/index.ts'),
    },
  },
  root: 'src/',
  publicDir: '../public/',
  plugins: [
    // Restart server on static/public file change
    restart({ restart: ['../public/**'] }),

    // React support (includes TS/TSX)
    react(),

    // GLSL shader support
    glsl(),
  ],
  server: {
    host: true, // Open to local network and display URL
    open: !('SANDBOX_URL' in process.env || 'CODESANDBOX_HOST' in process.env), // Open if it's not a CodeSandbox
  },
  build: {
    outDir: '../dist', // Output in the dist/ folder
    emptyOutDir: true, // Empty the folder first
    sourcemap: true, // Add sourcemap
  },
};

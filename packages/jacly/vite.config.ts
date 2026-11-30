import path from 'node:path';
import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';
import { libInjectCss } from 'vite-plugin-lib-inject-css';

export default defineConfig({
  plugins: [
    libInjectCss(),
    dts({
      tsconfigPath: path.resolve(import.meta.dirname, './tsconfig.json'),
      outDir: 'dist',
      entryRoot: 'src',
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
    cssCodeSplit: true,
    lib: {
      entry: {
        'editor/index': path.resolve(import.meta.dirname, './src/editor/index.tsx'),
        'project/index': path.resolve(import.meta.dirname, './src/project/index.ts'),
        'schema/index': path.resolve(import.meta.dirname, './src/schema/index.ts'),
        'blocks/index': path.resolve(import.meta.dirname, './src/blocks/index.ts'),
        'toolbox/index': path.resolve(import.meta.dirname, './src/toolbox/index.ts'),
        'codegen/index': path.resolve(import.meta.dirname, './src/codegen/index.ts'),
        'workspace/index': path.resolve(import.meta.dirname, './src/workspace/index.ts'),
        'engine/index': path.resolve(import.meta.dirname, './src/engine/index.ts'),
        'utils/index': path.resolve(import.meta.dirname, './src/utils/index.ts'),
      },
      formats: ['es'],
    },
    rolldownOptions: {
      external: [
        /^fs($|\/)/,
        /^path($|\/)/,
        /^react($|\/)/,
        /^react-dom($|\/)/,
        /^@jaculus\/device($|\/)/,
        /^@jaculus\/project($|\/)/,
        /^@kuband\/react-blockly($|\/)/,
        /^blockly($|\/)/,
        /^@blockly\//,
        /^lucide-react($|\/)/,
        /^lucide-static($|\/)/,
        /^zod($|\/)/,
      ],
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: (assetInfo) => {
          if (assetInfo.names?.some((name) => name.endsWith('.css'))) {
            return 'editor/styles/toolbox[extname]';
          }
          return 'assets/[name]-[hash][extname]';
        },
      },
    },
  },
});

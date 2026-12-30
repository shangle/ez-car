import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';

export default defineConfig({
  plugins: [
    dts({
      include: ['src/core'],
      outDir: 'dist/lib',
      rollupTypes: true,
      tsconfigPath: './tsconfig.json',
    }),
  ],
  build: {
    outDir: 'dist/lib',
    emptyOutDir: true,
    target: 'es2022',
    lib: {
      entry: resolve(__dirname, 'src/core/index.ts'),
      name: 'EzCar',
      formats: ['es'],
      fileName: () => 'ez-car.js',
    },
    rollupOptions: {
      external: ['three'],
    },
  },
});

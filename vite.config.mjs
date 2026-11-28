/** @type {import('vite').ViteConfig} */
export default {
  build: {
    // Configure Vite to handle the import-analysis plugin correctly
    // for complex JS files like game.js
    lib: {
      entry: 'src/main.js',
      name: 'sumo500',
      formats: ['es'],
    },
    rollupOptions: {
      // Preserve filename for error reporting
      output: {
        assetFileNames: 'assets/[name][ext]',
        chunkFileNames: 'assets/[name][ext]',
        entryFileNames: 'assets/[name][ext]',
      },
    },
    // Disable the import-analysis plugin that fails on game.js
    // by using the optimizeDeps workaround
    optimizeDeps: {
      include: ['./src/game.js', './src/data.js', './src/main.js'],
    },
  },
}
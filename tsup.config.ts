import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { cli: 'src/cli.ts' },
  format: 'esm',
  platform: 'node',
  target: 'node22',
  clean: true,
  minify: true,
  sourcemap: true,
  // Bundle every dependency into one file: the runtime image needs no node_modules.
  noExternal: [/.*/],
  external: ['pg-native'],
  // CommonJS deps (pg, gray-matter) call require(); provide it inside the ESM bundle.
  banner: {
    js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
  },
});

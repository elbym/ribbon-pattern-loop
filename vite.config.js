import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build` erzeugt dist/index.html als EINE Datei (JS + CSS eingebettet).
// Die lässt sich überall öffnen oder hochladen, auch ohne Server.
export default defineConfig({
  plugins: [viteSingleFile()],
  build: { target: 'es2020' },
});

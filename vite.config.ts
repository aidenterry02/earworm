import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** Adds the service worker that keeps every built file on the device, so the app opens without a connection. */
function offline(): Plugin {
  let root = '';
  let out = '';
  return {
    name: 'earworm-offline',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      out = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const files = readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && f.name !== 'sw.js')
        .map((f) => join(f.parentPath, f.name))
        .sort();
      const template = readFileSync(join(root, 'sw.js'), 'utf8');
      const hash = createHash('sha256').update(template);
      const paths = files.map((f) => `./${relative(out, f).split(sep).join('/')}`);
      files.forEach((file, i) => hash.update(paths[i]).update(readFileSync(file)));
      const urls = paths.map((url) => (url === './index.html' ? './' : url));
      writeFileSync(join(out, 'sw.js'), template.replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(urls)));
    },
  };
}

export default defineConfig({
  // Relative paths, so the build works from any folder on a host.
  base: './',
  plugins: [react(), tailwindcss(), offline()],
});

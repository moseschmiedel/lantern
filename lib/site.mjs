// Astro configuration. `lantern-docs build` passes this file to Astro; project
// settings come from lantern.config.mjs through project.mjs.
import { defineConfig, passthroughImageService } from 'astro/config';
import starlight from '@astrojs/starlight';
import { resolve } from 'node:path';
import { lanternIntegration } from './integration.mjs';
import { base, cache, config, packageDir, rendered, root } from './project.mjs';

const deployment = new URL(base);
// The cache links Lantern in at `lantern/`; see commands.mjs.
const lantern = resolve(cache, 'lantern');
const component = (name) => resolve(lantern, 'src/components', `${name}.astro`);

export default defineConfig({
  // Astro's state lives in the project; pages and components come from Lantern.
  root: cache,
  srcDir: resolve(lantern, 'src'),
  publicDir: resolve(root, config.static),
  outDir: rendered,
  cacheDir: resolve(cache, 'cache'),
  site: deployment.origin,
  base: deployment.pathname,
  trailingSlash: 'always',
  // Images are served as written, so the build needs no native image library.
  image: { service: passthroughImageService() },
  markdown: { shikiConfig: { defaultColor: 'light' } },
  vite: { resolve: { preserveSymlinks: true }, server: { fs: { allow: [packageDir, root] } } },
  integrations: [starlight({
    title: config.title,
    description: config.description,
    disable404Route: true,
    ...(config.logo ? { logo: config.logo } : {}),
    favicon: config.favicon || '/favicon.svg',
    social: [{ icon: 'github', label: 'GitHub', href: config.repository }, ...(config.social || [])],
    editLink: config.editLink ? { baseUrl: config.editLink } : undefined,
    components: {
      SiteTitle: component('SiteTitle'),
      Banner: component('Banner'),
      PageSidebar: component('PageSidebar'),
      Sidebar: component('Sidebar'),
    },
    customCss: [resolve(lantern, 'src/styles/api.css'), ...(config.customCss || []).map((path) => resolve(root, path))],
    sidebar: config.sidebar,
    ...(config.starlight || {}),
  }), lanternIntegration()],
});

// Generic site setup. Project settings live in docs.config.mjs.
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import { mojoDocumentation } from './src/pipeline/integration.mjs';
import { base, config } from './src/pipeline/project.mjs';

const deployment = new URL(base);

export default defineConfig({
  site: deployment.origin,
  base: deployment.pathname,
  trailingSlash: 'always',
  outDir: './public',
  publicDir: './static',
  markdown: { shikiConfig: { defaultColor: 'light' } },
  integrations: [starlight({
    title: config.title,
    description: config.description,
    disable404Route: true,
    ...(config.logo ? { logo: config.logo } : {}),
    favicon: config.favicon || '/favicon.svg',
    social: [{ icon: 'github', label: 'GitHub', href: config.repository }, ...(config.social || [])],
    editLink: config.editLink ? { baseUrl: config.editLink } : undefined,
    components: {
      SiteTitle: './src/components/SiteTitle.astro',
      Banner: './src/components/Banner.astro',
      PageSidebar: './src/components/PageSidebar.astro',
      Sidebar: './src/components/Sidebar.astro',
    },
    customCss: ['./src/styles/api.css', ...(config.customCss || [])],
    sidebar: config.sidebar,
    ...(config.starlight || {}),
  }), mojoDocumentation()],
});

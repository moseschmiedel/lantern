// Project settings for the documentation site. Every other file under
// docs/site/ comes from the template and is replaced on update.
import { section, apiSection } from './src/pipeline/sidebar.mjs';

export default {
  title: '{{TITLE}}',
  description: '{{DESCRIPTION}}',
  repository: '{{REPOSITORY}}',
  // Production URL; DOCS_BASE_URL overrides it for PR previews.
  baseUrl: '{{BASE_URL}}',
  // A string, or a function receiving { read, root } that returns one.
  version: '',
  versionLabel: 'Development',
  // Authored pages (TOML front matter) and runnable example programs.
  content: 'docs/src',
  examples: 'examples',
  // Command prefix for `mojo doc`, run from the repository root.
  mojo: ['pixi', 'run', 'mojo'],
  // Reject ```mojo fences without a doctest="label" attribute.
  requireDoctestLabels: false,
  api: {
    package: '{{PACKAGE}}',
    route: 'api',
    label: 'API',
    requireDocs: true,
    strictLinks: true,
    failOnWarnings: true,
  },
  // Commands run from the repository root around `build` and `verify`.
  checks: { beforeBuild: [], afterBuild: [] },
  sidebar: [
    section('Start', 'start'),
    apiSection('API', 'api'),
  ],
};

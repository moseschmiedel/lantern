// Project settings for the documentation site. Every other file under
// docs/site/ comes from the template and is replaced on update.
import { section, apiSection } from './src/pipeline/sidebar.mjs';

export default {
  title: '{{TITLE}}',
  description: '{{DESCRIPTION}}',
  repository: '{{REPOSITORY}}',
  // GitHub Pages root. The workflow builds main into dev/, releases into
  // v<version>/, and PRs into pr-preview/pr-<number>/ via DOCS_BASE_URL.
  baseUrl: '{{BASE_URL}}',
  // Text for {{< version >}}: a string, or a function receiving { read, root }.
  version: '',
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

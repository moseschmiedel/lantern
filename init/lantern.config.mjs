// Lantern🏮 settings. Paths are relative to this file's directory.
export default ({ section, apiSection }) => ({
  title: '{{TITLE}}',
  description: '{{DESCRIPTION}}',
  repository: '{{REPOSITORY}}',
  // GitHub Pages root. The workflow builds main into dev/, releases into
  // v<version>/, and PRs into pr-preview/pr-<number>/ via DOCS_BASE_URL.
  baseUrl: '{{BASE_URL}}',
  // Text for {{< version >}}: a string, or a function receiving { read, root }.
  version: '',
  // Authored pages (TOML front matter), static files, and runnable examples.
  content: 'docs/src',
  static: 'docs/static',
  examples: 'examples',
  // Command prefix for `mojo doc`, run from the project root.
  mojo: ['pixi', 'run', 'mojo'],
  api: {
    package: '{{PACKAGE}}',
    route: 'api',
    label: 'API',
  },
  // Commands run from the project root around `build` and `verify`.
  checks: { beforeBuild: [], afterBuild: [] },
  sidebar: [
    section('Start', 'start'),
    apiSection('API', 'api'),
  ],
});

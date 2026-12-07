// Example project, built by `pixi run example` and in CI.
export default ({ section, apiSection }) => ({
  title: 'Greet',
  description: 'A tiny Mojo package documented with Lantern.',
  repository: 'https://github.com/example/greet',
  baseUrl: 'https://example.invalid/greet/',
  version: '0.1.0',
  mojo: ['mojo'],
  api: { package: 'src/greet' },
  // Runs the program the guide excerpts, so the page shows code that works.
  checks: { beforeBuild: [['mojo', 'run', '-I', 'src', 'examples/hello.mojo']] },
  sidebar: [
    section('Start', 'start', ['start/installation']),
    section('Guide', 'guide', []),
    apiSection('API', 'api'),
  ],
});

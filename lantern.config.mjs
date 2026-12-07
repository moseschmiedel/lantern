export default ({ section }) => ({
  title: 'Lantern',
  description: 'Build and publish documentation for Mojo projects.',
  repository: 'https://github.com/moseschmiedel/lantern',
  baseUrl: 'https://moseschmiedel.github.io/lantern/',
  sidebar: [
    { slug: 'getting-started' },
    section('Guides', 'guides', ['guides/write-pages', 'guides/publish', 'guides/versioned-builds']),
    section('Reference', 'reference', ['reference/commands', 'reference/configuration']),
  ],
});

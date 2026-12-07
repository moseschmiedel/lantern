+++
title = "Configuration"
weight = 20
+++

`lantern.config.mjs` exports the settings, or a function that receives the
sidebar helpers and returns them:

```js
export default ({ section, apiSection }) => ({
  title: 'My Project',
  repository: 'https://github.com/me/my-project',
  baseUrl: 'https://me.github.io/my-project/',
  api: { package: 'src/my_project' },
  sidebar: [
    // The label opens docs/src/start/_index.md, followed by the entries listed here.
    section('Start', 'start', ['start/installation', 'start/first_run']),
    // Entries generated from the directory, ordered by `weight`.
    section('Guides', 'guide'),
    apiSection('API', 'api'),
  ],
});
```

Paths are relative to the project root, which is the config file's directory
unless `root` says otherwise.

| Key | Default | Meaning |
| --- | --- | --- |
| `title` | required | Site title. |
| `description` | `''` | Site meta description. |
| `repository` | required | GitHub URL for the header link, source links, and unbuilt releases. |
| `baseUrl` | required | Deployment URL with a trailing slash. `DOCS_BASE_URL` overrides it. The versioned workflow sets it per deployment. |
| `version` | `''` | String, or `({ read, root }) => string`, for `{{< /*version*/ >}}`. |
| `content` | `docs/src` | Guide pages. |
| `static` | `docs/static` | Files copied to the site as is, such as images. |
| `examples` | `examples` | Root for `{{< /*example*/ >}}` files. |
| `outDir` | `.lantern/site` | Where `build` leaves the site. |
| `cacheDir` | `.lantern` | Lantern's working files. |
| `root` | `.` | Project root, relative to the config file. |
| `mojo` | `['pixi', 'run', 'mojo']` | Command prefix for `mojo doc`. |
| `requireDoctestLabels` | `false` | Reject ` ```mojo ` fences without `doctest="label"`. |
| `api` | — | Omit or set `null` for a site without an API reference. |
| `api.package` | required | Package directory, such as `src/my_project`. |
| `api.route` | `api` | URL prefix of the reference. |
| `api.label` | `API` | Title of the reference. |
| `api.requireDocs` | `true` | Fail on declarations without a docstring summary. |
| `api.strictLinks` | `true` | Fail on `[Symbol]` references in docstrings that resolve to nothing. |
| `api.failOnWarnings` | `true` | Fail when `mojo doc` prints warnings. |
| `api.reexports` | `true` | Make names imported in the root `__init__.mojo` resolve as links. |
| `checks.beforeBuild`, `checks.afterBuild` | `[]` | Shell commands, or argv arrays, run from the project root by `build` and `verify`. |
| `sidebar` | — | Starlight sidebar, usually built with `section` and `apiSection`. |
| `logo`, `favicon`, `social`, `editLink`, `customCss`, `starlight` | — | Site appearance and navigation settings. `starlight` overrides the assembled Starlight options. |

# mojo-docs-template

A documentation site for Mojo projects, built with Astro and Starlight. It
renders authored Markdown pages and an API reference generated from
`mojo doc`, includes runnable example files by region, and checks every
internal link on each build. It is extracted from the Larecs documentation.

## What you get

- Authored pages under `docs/src/` with TOML front matter, loaded directly
  into Astro's content store; no intermediate Markdown tree.
- An API reference for a package and its subpackages: a page per package,
  module, struct, trait, and function, with formatted declarations, linked
  types, overload anchors, and source links pinned to the commit.
- Sidebar groups whose label opens the group's overview page.
- `{{< example >}}` includes from runnable programs, so the code on a page is
  the code your checks run.
- A link and anchor check over the built HTML, a byte-identical rebuild check,
  and hooks for project checks such as running examples.
- Versioned docs: a version menu beside the site title, like the Mojo docs.
  `main` deploys to `dev/`, each GitHub release to `v<version>/`, and each
  pull request to a preview under `pr-preview/pr-<number>/`.

## Add it to a project

```sh
node init.mjs ../my-project \
  --title "My Project" \
  --description "One sentence about the project." \
  --repository https://github.com/me/my-project \
  --base-url https://me.github.io/my-project/ \
  --package src/my_project
```

This copies `template/` into the project, skipping files that exist, and
prints the Pixi environment to add:

```toml
[feature.docs.dependencies]
nodejs = ">=22.12,<27"

[feature.docs.tasks]
docs-build = "node docs/site/run.mjs build"
docs-verify = "node docs/site/run.mjs verify"
docs-serve = "node docs/site/run.mjs serve"

[environments]
docs = ["docs"]
```

Then run `pixi run docs-serve` and open the printed URL. To publish, set the
repository's Pages source to the `gh-pages` branch.

## Update a project

```sh
node init.mjs ../my-project --update
```

This replaces the generic files under `docs/site/` and keeps
`docs/site/docs.config.mjs`, `docs/site/static/`, `docs/src/`, and the
workflow.

## Configure

`docs/site/docs.config.mjs` holds every project setting:

| Key | Default | Meaning |
| --- | --- | --- |
| `title`, `description` | required, `''` | Site title and meta description. |
| `repository` | required | GitHub URL for the header link and source links. |
| `baseUrl` | required | GitHub Pages root. `DOCS_BASE_URL` overrides it; the workflow sets it per deployment. |
| `version` | `''` | String, or `({ read, root }) => string`, for `{{< version >}}`. |
| `content` | `docs/src` | Authored pages. |
| `examples` | `examples` | Root for `{{< example >}}` files. |
| `mojo` | `['pixi', 'run', 'mojo']` | Command prefix for `mojo doc`. |
| `requireDoctestLabels` | `false` | Reject ` ```mojo ` fences without `doctest="label"`. |
| `api` | — | Omit or set `null` for a site without an API reference. |
| `api.package` | required | Package directory, such as `src/my_project`. |
| `api.route`, `api.label` | `api`, `API` | URL prefix and title of the reference. |
| `api.requireDocs` | `true` | Fail on declarations without a docstring summary. |
| `api.strictLinks` | `true` | Fail on `[Symbol]` references in docstrings that resolve to nothing. |
| `api.failOnWarnings` | `true` | Fail when `mojo doc` prints warnings. |
| `api.reexports` | `true` | Make names imported in the root `__init__.mojo` resolve as links. |
| `checks.beforeBuild`, `checks.afterBuild` | `[]` | Shell commands, or argv arrays, run from the repository root by `build` and `verify`. |
| `sidebar` | — | Starlight sidebar. See below. |
| `logo`, `favicon`, `social`, `editLink`, `customCss`, `starlight` | — | Passed to Starlight; `starlight` is merged last. |

`src/pipeline/sidebar.mjs` provides the sidebar helpers:

```js
import { section, apiSection } from './src/pipeline/sidebar.mjs';

sidebar: [
  // Label opens docs/src/start/_index.md; entries listed explicitly.
  section('Start', 'start', ['start/installation', 'start/first_run']),
  // Entries generated from the directory, ordered by `weight`.
  section('Guides', 'guide'),
  apiSection('API', 'api'),
],
```

## Write pages

Every page starts with TOML front matter:

```markdown
+++
title = "Pass build arguments"
weight = 20             # order within its sidebar group
description = "…"       # optional
aliases = ["/old/url"]  # optional; writes redirect pages
draft = true            # optional; skips the page
+++
```

`docs/src/guide/_index.md` becomes `/guide/`, and `guide/build.md` becomes
`/guide/build/`. Relative links such as `[build](../build)` and
`[options](../../reference/cli#environment)` resolve against the page's URL
and are checked after the build.

Shortcodes:

| Shortcode | Output |
| --- | --- |
| `{{< example file="dir/prog.mojo" region="name" >}}` | The lines between `# region name` and `# endregion name`, dedented. |
| `{{< example file="dir/prog.mojo" full=true >}}` | The whole file in a collapsed block with a source link. |
| `{{< example file="dir/prog.mojo" full=inline >}}` | The whole file as a code block. |
| `{{< api cli.args.Config >}}`, `{{< api Config "label" >}}` | A link to the symbol's reference page. |
| `{{< repo path/in/repo "label" >}}` | A link to the file at the built commit. |
| `{{< version >}}`, `{{< revision >}}` | The configured version, or the short commit. |

Mojo fences may carry Modo doctest attributes (`{doctest="name"}`); the site
drops them and omits blocks marked `hide=true`. Run the doctests with a
`checks.beforeBuild` command such as `mogo-tester --doctests docs/src`.

In docstrings, `[Name]` or `[module.Name label]` links to the symbol's
reference page.

## Versions

The workflow lays out the `gh-pages` branch like this:

| Path | Content |
| --- | --- |
| `dev/` | The latest build of `main`. |
| `v<version>/` | A published GitHub release, written once and never replaced. |
| `pr-preview/pr-<number>/` | A pull request preview, removed when the PR closes. |
| `versions.json` | Every version readers can open. |
| `index.html` | A redirect to the newest release, or to `dev/` before the first one. |

Release tags must look like `v1.2.0`, `v1.2.0rc1`, or `v1.2.0-beta.2`; the
build fails for other tags. After each `main` or release deployment,
`node docs/site/publish-versions.mjs` rewrites `versions.json` and the root
redirect, retrying when another deployment pushes first.

The button beside the site title shows the build being read: *Development*,
*PR #n*, or the release. Its menu reads `versions.json` at runtime, so older
releases list newer ones without a rebuild. Choosing a version keeps the
current page when it exists there and otherwise opens that version's home.
Tags without a site build appear under *Earlier releases* and link to the
tag on GitHub. Development docs, previews, and older releases show a notice
linking to the same page in the latest release.

`init.mjs --update` keeps the project's workflow, so a project installed
before versioning must copy `template/.github/workflows/docs.yml` by hand.
Files its earlier `main` deployments wrote at the Pages root stay there until
removed from `gh-pages`.

## Commands

| Command | Effect |
| --- | --- |
| `node docs/site/run.mjs build` | `checks.beforeBuild`, a strict Astro build into `docs/site/public/`, then `checks.afterBuild`. Astro warnings fail the build. |
| `node docs/site/run.mjs verify` | `build`, the pipeline tests, and a rebuild that must be byte-identical. |
| `node docs/site/run.mjs render` | The Astro build without project checks. |
| `node docs/site/run.mjs serve` | Astro's dev server. Page, example, and Mojo source edits reload; source edits re-run `mojo doc`. |

Each command runs `npm ci` first. Generated files live in
`docs/site/.generated/`, `docs/site/.astro/`, and `docs/site/public/`, which
the copied `.gitignore` excludes.

## Layout

```text
template/
  .github/workflows/docs.yml   build, dev and release deploys, PR previews
  docs/src/                    starter pages
  docs/site/
    docs.config.mjs            project settings (project-owned)
    astro.config.mjs           Starlight setup from the config
    run.mjs                    build, verify, render, serve
    publish-versions.mjs       release folders, versions.json, root redirect
    src/pipeline/
      project.mjs              config defaults, paths, git revision
      api.mjs                  package tree, symbol table, source lines
      content.mjs              authored pages, shortcodes, API pages
      declaration-layout.mjs   wraps long declarations
      loader.mjs               mojo doc and the Astro content loader
      integration.mjs          redirects and link check after the build
      check-links.mjs          internal link and anchor check
      sidebar.mjs              sidebar helpers
      versions.mjs             release order, deployment prefixes, manifest
    src/components/            linked group labels, version menu and notice, source link
    src/styles/api.css         API reference styles
    test/pipeline.test.mjs     pipeline unit tests
```

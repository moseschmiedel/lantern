+++
title = "Commands"
weight = 10
+++

Run `lantern-docs` from your project directory. With Node.js 22.12 or later,
you can run the npm package with `npx lantern-docs`. For API generation,
make the configured `mojo` command available.

| Command | Effect |
| --- | --- |
| `lantern-docs init` | Writes `lantern.config.mjs`, `docs/src/` starter pages, and `.github/workflows/docs.yml`. |
| `lantern-docs build` | Runs `checks.beforeBuild`, builds the site with Astro warnings as errors, checks links, then runs `checks.afterBuild`. |
| `lantern-docs verify` | `build`, then a second build whose output must be byte-identical. |
| `lantern-docs render` | The site build without project checks. |
| `lantern-docs serve` | Astro's development server with live reload. |
| `lantern-docs publish-versions` | Updates `versions.json` and the root redirect on `gh-pages`; with `--build DIR --version TAG`, first adds that release. |

Site commands and `publish-versions` read `lantern.config.mjs` from the
working directory. Pass `--config PATH` to use another file. The site is written to `.lantern/site/`.

+++
title = "Versioned documentation"
weight = 30
+++

The workflow that `lantern-docs init` generates stages different builds on
`gh-pages`. It expects a Pixi `docs` environment with Lantern installed and
a `docs-verify` task. Fork pull requests run the build check with a read-only
token. The workflow stages previews for pull requests from the same
repository.

The workflow lays out the `gh-pages` branch like this:

| Path | Content |
| --- | --- |
| `dev/` | The latest build of `main`. |
| `v<version>/` | A published GitHub release, written once and never replaced. |
| `pr-preview/pr-<number>/` | A pull request preview, removed when the PR closes. |
| `versions.json` | Every version readers can open. |
| `index.html` | A redirect to the newest release, or to `dev/` before the first one. |

Release tags must look like `v1.2.0`, `v1.2.0rc1`, or `v1.2.0-beta.2`. The
build fails for other tags. Pushes to `gh-pages` retry when another
deployment lands first.

The button beside the site title shows the build being read: *Development*,
*PR #n*, or the release. Its menu reads `versions.json` at runtime, so older
releases list newer ones without a rebuild. Choosing a version keeps the
current page when it exists there and otherwise opens that version's home.
Tags without a site build appear under *Earlier releases* and link to the tag
on GitHub. Development docs, previews, and older releases show a notice
linking to the same page in the latest release.

To serve this layout, publish the entire branch as one Pages site. GitHub
Pages skips branch builds for pushes made with the workflow's
`GITHUB_TOKEN`. An Actions-based Pages deployment can package the branch
contents as a Pages artifact. See [GitHub's publishing source
documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

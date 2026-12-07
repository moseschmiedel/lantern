+++
title = "Publish to GitHub Pages"
weight = 20
+++

Publish the latest build of your site whenever you push to `main`.

1. Set `baseUrl` in [`lantern.config.mjs`](../../reference/configuration/) to
   your public Pages URL, including its trailing slash. For a project site,
   use `https://OWNER.github.io/REPOSITORY/`.
2. In your GitHub repository's **Settings → Pages**, select **GitHub Actions**
   as the source.
3. Use {{< repo .github/workflows/docs.yml "Lantern's own Pages workflow" >}}
   as a starting point. Its build job installs npm dependencies and verifies
   the site. In your project, install Lantern, make the configured Mojo
   command available if you generate an API reference, and replace the
   verification command with `npx lantern-docs verify` or your Pixi docs task.
   If you changed `outDir`, set the artifact path to that directory.
4. Push the workflow and site sources to `main`. Once the **Docs** workflow
   succeeds, open the URL listed by the deployment job.

For release snapshots and pull request previews, see
[versioned documentation](../versioned-builds/).

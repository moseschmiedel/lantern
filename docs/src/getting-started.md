+++
title = "Build your first site"
+++

Build and preview a documentation site for a Mojo package. You need Node.js
22.12 or later and a [Pixi workspace](https://pixi.sh/latest/) where
`pixi run mojo --version` succeeds. Lantern reads docstrings from your
package to generate its API reference.

1. From the workspace root, run the following command with your repository
   URL, Pages URL, and Mojo package directory.

   ```sh
   npx lantern-docs init \
     --title "My Project" \
     --description "One sentence about the project." \
     --repository https://github.com/me/my-project \
     --base-url https://me.github.io/my-project/ \
     --package src/my_project
   ```

   Lantern writes `lantern.config.mjs`, starter pages under `docs/src/`,
   and a GitHub Actions workflow. It keeps existing files unless you pass
   `--force`.

2. Start the development server.

   ```sh
   npx lantern-docs serve
   ```

   Open the printed URL. The sidebar links to the starter pages and the
   generated API reference. Edit `docs/src/_index.md` and watch the page
   reload.

3. Stop the server with Ctrl+C, then build and check the site.

   ```sh
   npx lantern-docs verify
   ```

   Lantern checks the internal links and compares two builds. The static
   site is in `.lantern/site/`.

To put the site online, [publish it to GitHub Pages](../guides/publish/).

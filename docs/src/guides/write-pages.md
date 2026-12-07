+++
title = "Write pages"
weight = 10
+++

To add a guide, save a Markdown file under `docs/src/` with TOML front matter.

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
`/guide/build/`. Relative links such as `[build](../build)` resolve against
the page's URL and are checked after the build.

| Shortcode | Output |
| --- | --- |
| `{{< /*example file="dir/prog.mojo" region="name"*/ >}}` | The lines between `# region name` and `# endregion name`, dedented. |
| `{{< /*example file="dir/prog.mojo" full=true*/ >}}` | The whole file in a collapsed block with a source link. |
| `{{< /*example file="dir/prog.mojo" full=inline*/ >}}` | The whole file as a code block. |
| `{{< /*api Config*/ >}}`, `{{< /*api cli.args.Config "label"*/ >}}` | A link to the symbol's reference page. |
| `{{< /*repo path/in/repo "label"*/ >}}` | A link to the file at the built commit. |
| `{{< /*version*/ >}}`, `{{< /*revision*/ >}}` | The configured version, or the short commit. |

Mojo fences may carry doctest attributes (`{doctest="name"}`); the site drops
them and omits blocks marked `hide=true`. Run doctests and example programs
from `checks.beforeBuild`.

In docstrings, `[Name]` or `[module.Name label]` links to the symbol's
reference page.

Add the new page to your [sidebar configuration](../../reference/configuration/)
if the sidebar lists entries explicitly. Run `lantern-docs verify` to check
links and confirm that a second build produces the same files.

# MultiAsian.Church (static mirror)

A static HTML mirror of [multiasian.church](https://multiasian.church), the companion
site for DJ Chuang's book *MultiAsian.Church: A Future for Asian Americans in a
Multiethnic World*.

## What this is

The live site runs on WordPress (GeneratePress theme, hosted on Hostinger). This repo
is a flat, dependency-free snapshot of the rendered pages — plain HTML, CSS, and images
with no PHP, no database, and no build step. It's meant to be served as-is by any static
host.

## Hosting

Served via **GitHub Pages** from the `main` branch root.

- `.nojekyll` is present so GitHub Pages serves the `wp-content/` and `wp-includes/`
  folders verbatim instead of running Jekyll over them.
- All internal links are relative, so the site works under a project-pages path
  (e.g. `username.github.io/multiasian/`) or a custom domain.

## Local preview

```bash
python3 -m http.server 8099
# then open http://127.0.0.1:8099/
```

## Re-generating the mirror

The snapshot was produced with `wget` and then post-processed to make it static-host
friendly (renamed asset files that had `?ver=` query strings baked into their names, and
rewrote WordPress `?p=NNN` short-links to their pretty-permalink paths):

```bash
wget --mirror --page-requisites --convert-links --adjust-extension \
     --no-parent --no-host-directories \
     --reject-regex '.*(wp-json|feed|xmlrpc|wp-login|wp-admin).*' \
     https://multiasian.church/
```

## Notes

- External links (Amazon, Facebook embeds, the NotebookLM QA bot) point to their live
  destinations and are unaffected by the mirror.
- Comment forms and search are non-functional (no WordPress backend); this is a
  read-only archive of the content.

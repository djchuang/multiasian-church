# MultiAsian.Church site

Static site built with Astro 5, hosted on Cloudflare Pages. Every push to `main` deploys.

## Where things live
- `src/content/posts/*.md` – blog posts and book chapters. URL comes from the `permalink` front matter field, or from the file name when there is none.
- `src/content/pages/*.md` – pages. Keep them in this one folder, since the editor doesn't list subfolders. `home.md` is the home page body; `blog.md` is the blog intro.
- `draft: true` in front matter keeps an entry out of the build.
- `public/admin/` – the editor at /admin/ (Sveltia CMS). `config.yml` lists what it can edit; `index.html` pins the version, so change the version and `integrity` hash together. Sign-in is a GitHub token with write access to this repo; never put one in the code. A new front matter field, category or data file needs adding to `config.yml` too. Church listings stay out of it.
- `src/data/site.json` – home page headings, tagline and footer text.
- `src/plugins/remark-embeds.mjs` – turns a YouTube, Spotify, SoundCloud, Facebook video or Airtable embed address alone on its own line into a player. Use that in Markdown instead of iframe HTML.
- `src/data/nav.json` – main menu. `src/data/book.json` – chapter order for the home page contents list and previous/next links.
- `src/pages/directory.astro` – church directory at /directory/. Its text is in `src/content/pages/directory.md`, search rules in `src/lib/directory.ts`.
- `src/pages/immigrant.astro` – ethnic Asian churches at /immigrant/ (formerly /asian/), with languages. Its text is in `src/content/pages/immigrant.md`. Both directories share `src/components/Directory.astro` and `src/lib/directory-page.ts`. Searches here are not logged.
- `src/pages/add.astro` – the form at /add/. It adds a row to the church spreadsheet through `scripts/search-log.gs`: to the "church-data" tab when English is the only language ticked, otherwise to "Asian-language". The time goes in Notes and "Needs review" in Flag, and the script emails a daily list of new churches. The "public" and "Asian-public" tabs leave out rows flagged "Needs review", so clearing that cell is what approves a church. Its intro text is in `src/content/pages/add.md`.
- `src/pages/contact.astro` – the form at /contact/. `scripts/search-log.gs` emails each message to the address set in that script and saves no copy in the spreadsheet. Its intro text is in `src/content/pages/contact.md`.
- `src/lib/sheet-script.ts` – the web app address of `scripts/search-log.gs`, shared by search logging, /add/ and /contact/.
- `src/components/SearchBar.astro` – the Find / Near bar on the home page, /directory/ and /immigrant/.
- `src/data/churches.json` and `src/data/immigrant-churches.json` – the lists for /directory/ and /immigrant/. `.github/workflows/import-churches.yml` rebuilds them from the church spreadsheet's "public" and "Asian-public" tabs every day with `scripts/import-churches.py`, so edit the sheet, not these files. Pastor (found), Phone, Email, Flag and Notes must stay out, since this repo is public.
- `src/data/areas.json` – named areas for the location box (Bay Area, Orange County). Add new California, New York and New Jersey cities here.
- `src/lib/places.ts` – finds a typed city or ZIP code so the directory can list churches by distance. Its data is in `public/geo/`, written by `scripts/build-places.mjs`; don't edit by hand. If a build warns "No location for" a church's city, add the city to `src/data/extra-places.json`.
- `src/styles/global.css` – all styling. Colors and fonts are tokens at the top of the file; keep the dark mode block in sync.
- `src/layouts/Base.astro` – head, header, footer. `src/components/Header.astro` – menu.
- `public/_redirects` – Cloudflare Pages redirects (short links like /book/, /kindle/).
- `public/wp-content/uploads/` – images from the old WordPress site, same paths as before. New uploads from the editor go here too.
- `src/lib/search-log.ts` – sends each /directory/ search to the "search log" tab of the church spreadsheet, through the Google Apps Script in `scripts/search-log.gs`. Record only the search itself, never anything about the visitor.

## Rules
- Keep existing permalinks unchanged so old links and search results still work. If a URL must change, add a 301 in `public/_redirects`.
- New posts: copy an existing post's front matter, set a new `permalink`, `date`, and `draft: false`.
- Run `npm run build` before committing; it fails if two entries share a URL.
- Don't re-run `npm run convert` after hand edits: it overwrites everything in `src/content`.

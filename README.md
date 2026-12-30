# MultiAsian.Church

The multiasian.church site, converted from WordPress to Astro and hosted on Cloudflare Pages.

## First-time setup (on your Mac)

    npm install
    npm run fetch-images   # do this while the WordPress site is still live
    npm run dev            # http://localhost:4321

## Deploy
1. Create a GitHub repo and push this folder to it.
2. Cloudflare dashboard > Workers & Pages > Create > Pages > Connect to Git, pick the repo.
3. Framework preset: Astro. Build command `npm run build`. Output directory `dist`.
4. Check the `*.pages.dev` preview, then add multiasian.church under Custom domains.

## Editing
Go to https://multiasian.church/admin/, choose **Sign In Using Access Token** and paste a GitHub token. Saving commits the change to `main`, and the site updates a minute or two later.

To make a token, open GitHub > Settings > Developer settings > Fine-grained tokens. Pick only this repository and give it **Contents: Read and write**. Treat it like a password. Only people with write access to this repository can sign in.

For anything the editor doesn't cover, open this folder in Claude Code and ask for changes. `CLAUDE.md` explains the layout to it.

## Re-converting
`npm run convert path/to/export.xml` regenerates `src/content` from a WordPress export. It replaces hand edits, so only use it before you start editing.

# Agent notes

- Adding or editing recipes, or finding and adding photos: follow [docs/adding-recipes.md](docs/adding-recipes.md).
- Static site in `site/` with no build step; tests live in `scripts/` (see the guide's "Verify" section).
- Recipe comments live in `comments-api/` (Cloudflare Worker) and `site/comments.mjs`; design in [the spec](docs/superpowers/specs/2026-12-09-recipe-comments-design.md), moving the data to another host in [docs/comments-export.md](docs/comments-export.md).
- Commit and push only when the owner asks. Pushing to `main` deploys to GitHub Pages.

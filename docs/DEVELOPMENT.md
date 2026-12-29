# Development and deployment

## Commands

Node.js 22+ is recommended. No npm install is needed; Python 3 supplies the optional local static preview server.

| Command | Purpose |
| --- | --- |
| `npm test` | Run offline catalog, inventory/API and deployment layout checks. |
| `npm run build` | Recreate `dist/` with production HTML, JavaScript, CSS, definition data and the empty `.nojekyll` marker. |
| `npm start` | Serve the built `dist/` folder locally on port 8000. Run build first. |
| `npm run data:catalog` | Fetch public manifest components and regenerate the current drop catalog. |
| `npm run data:owned` | Regenerate owned definition and shiny indexes. |
| `npm run data:refresh` | Run both generators in sequence. |

For an offline raw manifest cache, run `node scripts/generate.mjs --local` with `/tmp/bungie-current.json` containing Bungie's manifest response and `/tmp/<component-name>.json` containing each English manifest component listed in `src/catalog/manifest.mjs`. Outputs always resolve relative to the repository, not the current working directory.

## Working on the code

1. Use a branch for a new feature or fix; keep changes focused. Update the relevant function comments and docs when behavior changes.
2. Preserve `index.html` and `inventory.html` paths because saved URLs and OAuth depend on them.
3. Add regression assertions to the corresponding test file. Tests use synthetic APIs and never perform a real game write.
4. Run `npm test` and `npm run build`. Check the built page before publishing. Verify private account interactions manually with a trusted browser in-game when appropriate.
5. Commit only source, docs and intentional updates to public JSON snapshots. Never commit `dist/`, account tokens or confidential credentials.
6. When changing browser-loaded JS/CSS at an existing path, increment its query version in the importing module or HTML and the entry module version as needed, so browsers fetch the updated code.

The historical app was separated into `legacy/` to preserve past work without exposing an unauthenticated weapon catalog. Do not wire it back to the root route.

## Deployment

The workflow `.github/workflows/static.yml` runs on main pushes and manual dispatch. It sets up Node, runs offline tests, builds and uploads `dist/` as the Pages artifact; documentation, development tools, tests and legacy UI remain in GitHub, not in the deployed site. GitHub Pages deployment uses the existing `github-pages` environment and does not require a confidential Bungie credential.

After merging, confirm the workflow completed successfully, then open the live root and inventory pages. Check that JS, CSS and JSON asset URLs return 200, and hard-refresh if an old HTML cache references moved files. A version query on the inventory HTML URL can bypass cached HTML.

## Testing limitations

Tests cover API request ordering, exact 64-bit IDs, OAuth state and token expiry, ownership/compatibility, rate hints, transfer and equip failures, cache lag, verified state reconciliation, and deployment path integrity. They use mock responses and cannot certify Bungie's live account state, game restrictions, network latency or actual gameplay.

# Architecture and file reference

Make Your Roll uses native browser ES modules, HTML and CSS. Node is only used for offline tests, data generation and deployment staging. There is no framework or server-side user state.

## Runtime flow

1. `index.html` loads `src/home.mjs`, which redirects to `inventory.html` preserving the query and fragment.
2. The account module validates OAuth state, exchanges an authorization code, and returns a short-lived bearer token. Session storage retains it until expiry; local storage is opt-in.
3. The arsenal UI loads three public definition snapshots and the signed-in player's membership and private inventory. **Definition data is never ownership data.**
4. The UI joins actual instance hashes to definitions, groups compatible copies, displays one icon per group, and presents actual selectable socket plugs.
5. Selecting perks finds a coherent physical copy. God-roll scoring also operates on each physical copy separately.
6. A Guardian button triggers an exact-item preflight, necessary transfer/perk/equip calls, and verification. The verified copy patches the current view; uncertain results trigger a full inventory refresh.

## File-by-file reference

| File | Responsibility |
| --- | --- |
| `index.html` | Root URL, accessible fallback link and redirect module. |
| `inventory.html` | Sign-in, library, filters, hero, perk matrix, recommendations and Guardian action panel; stable OAuth callback. |
| `src/home.mjs` | Preserve query/fragment while redirecting to My Arsenal. |
| `src/account/bungie-account.mjs` | OAuth validation, API wrapper, safe string IDs, profile normalization, owned plugs, preflight, serial writes, polling and verified local reconciliation. |
| `src/account/auth-store.mjs` | Session/opt-in browser token persistence, expiration and identity/config cleanup. |
| `src/account/public-app-config.mjs` | Public OAuth client ID and public API key; no confidential secret. |
| `src/arsenal/inventory-ui.mjs` | State and event orchestration; reads definitions and profile, renders groups, handles explicit Guardian action and errors. |
| `src/arsenal/arsenal-view.mjs` | Search tokens, filters, sort keys, group statistics and definition fallback normalization. |
| `src/arsenal/owned-groups.mjs` | Per-copy socket pools, exact combination matching, deduplicated BigInt counts, valid roll completion and destination copy selection. |
| `src/arsenal/owned-matrix.mjs` | Escaped markup for visible selectable perk icons, labels and active/selected indicators. |
| `src/arsenal/weapon-tiles.mjs` | Icon-only weapon library, official damage glyphs, accessible labels and extra-copy badge. |
| `src/arsenal/god-rolls.mjs` | Local PvE/PvP heuristic, context weighting, trait synergies and bounded search over real copies. |
| `src/catalog/availability.mjs` | Positive drop-source evidence, release ranking, tier/craft classification, latest obtainable version per name/type. |
| `src/catalog/manifest.mjs` | Public manifest metadata/download and compact current catalog generation. |
| `src/catalog/rolls.mjs` | Theoretical catalog permutation math and pool filters; never grants owned permissions. |
| `src/catalog/shiny-variants.mjs` | Explicit manifest holofoil detection and owned-version display policy. |
| `styles/style.css` | Base dark theme, common controls, layout and responsive styles. |
| `styles/inventory.css` | Arsenal-specific overrides, compact matrix, mobile workbench, badges and recommendation cards. |
| `data/data.json` | Versioned current-drop definitions with source evidence and potential perk pools. |
| `data/owned-index.json` | Broad definition lookup for all real owned weapon hashes, including old versions. |
| `data/shiny-index.json` | Manifest-derived shiny hash list. |
| `scripts/generate.mjs` | Generate current catalog from public definitions or a local raw manifest cache. |
| `scripts/generate-owned.mjs` | Generate owned and shiny indexes together. |
| `scripts/build.mjs` | Copy only public application assets to `dist/` without compiling. |
| `tests/catalog.test.mjs` | Offline source evidence, regression weapon hashes and theoretical roll tests. |
| `tests/inventory.test.mjs` | Synthetic account/gear responses, OAuth, ownership, exact-copy selection, equip, verification, UI markup and rate limiting tests. |
| `tests/layout.test.mjs` | Check production build paths, imports, static fetches, required HTML IDs, index data and excluded development files. |
| `legacy/app.mjs` | Historical public catalog browser module; no live entry point. |
| `legacy/refresh.mjs` | Historical worker for manifest checks and refresh; not used by My Arsenal. |
| `package.json` | Npm command shortcuts without third-party dependencies. |
| `.gitignore` | Excludes generated build output, dependencies and local secrets. |
| `.nojekyll` | Intentionally empty marker so static assets are served as-is. |
| `.github/workflows/static.yml` | Test and build before publishing the production artifact to Pages. |
| `README.md`, `docs/*.md`, `legacy/README.md` | Project overview, technical documentation, maintenance guides and historical context. |

## Data model and invariants

- A definition hash is a 32-bit numeric identifier for a weapon version. An item instance ID and character/membership IDs are 64-bit values retained as strings.
- A copy carries its definition, exact instance ID, current location, character, equipped state, gear tier, power, sockets and reusable plugs.
- Each visible, enabled socket is an indexed column. Its allowed values are the currently active plug and reusable plugs marked both `canInsert` and `enabled`.
- A group has the same definition hash and socket-index layout. Its visible options are the union of the columns, but possible complete rolls are the **union of each copy's Cartesian product**. Taking the Cartesian product of the merged columns would invent impossible rolls.
- `uniqueRollCount` deduplicates identical pools and memoizes compatible subsets. It uses BigInt because theoretical counts may exceed JavaScript's safe integer range.
- Recommendations are scored independently on each real copy; only a complete selection that passes exact-copy matching may be sent.
- A successful equip replaces a weapon in the same slot. The UI updates only the positively verified copy and same-slot displaced weapon; Refresh inventory reconciles changes made elsewhere.

## Dependency boundaries

Catalog helpers and data generators never use private Bungie credentials. Account services own authentication and writes, and do not depend on DOM functions. Arsenal helpers are pure where practical; the UI is the only live DOM orchestrator. Historical code is preserved separately and is not loaded by the production site.

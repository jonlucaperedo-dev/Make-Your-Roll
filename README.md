# Make Your Roll

[Open My Arsenal](https://jonlucaperedo-dev.github.io/Make-Your-Roll/)

An unofficial Destiny 2 companion that finds the rolls you can actually use on weapons you own. Sign in with Bungie to inspect your Vault and Guardians, compare duplicate copies, select perks, view owned PvE/PvP recommendations, and send and equip a roll on a chosen character.

## Features

- **Owned inventory only.** Current weapon versions and owned holofoil/shiny copies appear by default; older ordinary copies require the archive toggle.
- **Accurate roll matrix.** Similar copies share a matrix, but a selected combination must be available on one physical copy.
- **PvE/PvP suggestions.** Local, explainable scoring of owned combinations, not community popularity rankings.
- **One-click equip.** The Guardian button previews the exact copy. The app transfers it where needed, changes only the selected available perks, equips it, and verifies the result with Bungie.
- **Privacy.** No application backend, database, confidential client secret or analytics. OAuth and inventory requests go directly to Bungie. Optional remembered sign-in retains a short-lived token only on the trusted browser.

## Repository layout

```text
Make-Your-Roll/
├── index.html              # Stable root redirect, preserving OAuth and shared links
├── inventory.html          # My Arsenal page and OAuth return location
├── src/
│   ├── home.mjs            # Browser redirect
│   ├── account/            # OAuth, sessions, exact-item API operations
│   ├── arsenal/            # Owned UI, matrix, grouping, search, recommendations
│   └── catalog/            # Public manifest normalization and version policy
├── styles/                 # Base theme and responsive arsenal styling
├── data/                   # Generated, public Bungie definition snapshots
├── scripts/                # Data generation and static build
├── tests/                  # Offline regression and production layout tests
├── docs/                   # Architecture, development and Bungie setup
├── legacy/                 # Historical catalog UI (not deployed)
├── .github/workflows/      # Test, build and GitHub Pages deployment
└── package.json            # Dependency-free development commands
```

## Local development

Requires Node.js 22 or newer. There are no npm package dependencies.

```sh
git clone https://github.com/jonlucaperedo-dev/Make-Your-Roll.git
cd Make-Your-Roll
npm test
npm run build
npm start
```

Open <http://localhost:8000/> to preview the production layout. The configured production Bungie OAuth callback/origin remain on GitHub Pages; signing in from a different origin requires a separately configured public app and matching callback and origin. Never use a confidential app or add a client secret.

To regenerate the public definition data (requires outbound HTTPS):

```sh
npm run data:refresh
npm test
```

Inspect changes to the generated snapshots before committing. The current availability rules are conservative and manifest-based, not a guarantee of a drop for an individual player today.

## Documentation

- [Architecture and every source file](docs/ARCHITECTURE.md)
- [Bungie OAuth, permissions, equip flow and troubleshooting](docs/BUNGIE.md)
- [Development, testing, data refresh and deployment](docs/DEVELOPMENT.md)
- [Generated data schemas](docs/DATA.md)
- [Historical catalog files](legacy/README.md)

GitHub Actions runs offline tests, stages the static files in `dist/`, and deploys only the production assets to GitHub Pages on pushes to `main`. The root and inventory URLs remain unchanged.

Destiny 2, its names and artwork belong to Bungie. Make Your Roll is unofficial and is not affiliated with Bungie.

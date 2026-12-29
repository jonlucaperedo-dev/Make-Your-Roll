# Historical public catalog UI

These files preserve the earlier public manifest explorer for reference, not production use.

- `app.mjs`: original theoretical weapon/perk explorer, filters, share links and IndexedDB cache.
- `refresh.mjs`: module worker for public manifest version checks and downloads.

No current HTML entry imports them. They use shared catalog modules, but the old HTML controls are no longer present, so do not run the historical UI as if it were My Arsenal. The live homepage only shows signed-in owned weapons. The static build intentionally excludes this folder.

# Regression Prevention

- Add a test or reproduction for every fixed bug when safe and feasible.
- Re-run earlier reproductions after touching the same area.
- After renaming or moving files, search for old paths and run the relevant checks. Boot the bot only for runtime changes or when explicitly needed.
- After removing a plugin, check for leftover references.
- After changing documentation links, validate every relative path and heading anchor you changed.

## Known traps

| Trap | Guard |
| --- | --- |
| Upload given a path where bytes were expected | Accept both, and test both. |
| Deleted message resent from the retry cache | Purge the cache and tombstone. |
| Un-awaited reply crashing the process | Await or return. |
| Desktop browser identity with pairing code | Use QR for desktop. |
| Database files staged by `git add` | Review `git status`. |
| Documented API missing from the installed version | Check `node_modules`. |
| Documentation moved without updating references | Search old paths and run the link checker. |

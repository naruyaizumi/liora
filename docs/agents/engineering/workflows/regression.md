# Regression Prevention

- Add a test or reproduction for every fixed bug.
- Re-run earlier reproductions after touching the same area.
- After renaming or moving files, search for old paths and boot the bot.
- After removing a plugin, check for leftover references.

## Known Traps

| Trap | Guard |
| --- | --- |
| Upload given a path where bytes were expected | accept both, test both |
| Deleted message resent from the retry cache | purge the cache and tombstone |
| Un-awaited reply crashing the process | await or return |
| Desktop browser identity with pairing code | use QR for desktop |
| Database files staged by `git add` | review `git status` |
| Documented API missing from the installed version | check `node_modules` |

# Regression Prevention

- Add a test or reproduction for every fixed bug when safe and feasible, in the affected component.
- Re-run earlier reproductions after touching the same area.
- After renaming or moving files, search for old paths and run the relevant component checks. Boot the bot only for runtime changes or when explicitly needed.
- After removing a plugin, check for leftover references.
- After changing documentation links, validate every relative path and heading anchor you changed.
- After changing documentation positioning, search for outdated descriptions that contradict the ecosystem identity or current implementation status.
- After changing a shared interface, identify every genuinely affected component and document the integration impact.

## Known traps

| Trap | Guard |
| --- | --- |
| Upload given a path where bytes were expected | Accept both, and test both. |
| Deleted message resent from the retry cache | Purge the cache and tombstone. |
| Un-awaited reply crashing the process | Await or return. |
| Desktop browser identity with pairing code | Use QR for desktop. |
| Database files staged by `git add` | Review `git status`. |
| Documented API missing from the installed version | Check the installed crate source (`~/.cargo/registry`) or `node_modules` for the website. |
| Documentation moved without updating references | Search old paths and run the link checker. |
| Documentation describing Liora as only a WhatsApp bot | Verify ecosystem-wide terminology is used consistently. |
| Experimental or planned feature presented as production-ready | Check maturity level is accurately labeled. |
| Bun treated as a mandatory bot runtime | Bun applies to the website workspace only; the bot is Rust-only. Verify the statement is scoped to the correct component. |
| Unrelated component validation claimed | Report only checks actually executed. |

# Performance Guidelines

- Stream to disk. Use `saveTo` instead of holding large media in memory, unless the owner asks for a buffer.
- Keep buffered media under 100 MB.
- Every cache and queue needs a size or age limit.
- `node:sqlite` is synchronous. Batch writes in one transaction and index queried columns.
- Load heavy optional modules on demand.
- Clear timers and use `unref()` for background ones.
- Measure before optimizing, and report the numbers.

# Performance Guidelines

Performance requirements and measurements are component-specific.

- In the bot, stream to disk. Use `saveTo` instead of holding large media in memory, unless the owner asks for a buffer.
- Keep buffered bot media under 100 MB.
- Every cache and queue needs a size or age limit.
- `bun:sqlite` is synchronous in the bot. Batch writes in one transaction and index queried columns.
- Load heavy optional modules on demand.
- Clear timers and use `unref()` for background ones where supported by the component runtime.
- Measure before optimizing, and report the command, environment, and numbers.
- Do not invent benchmarks or transfer bot-specific performance claims to unrelated components.

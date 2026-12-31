# Error Handling and Logging

## Errors

- Handle an error where you can add context or recover. Otherwise let it propagate.
- Do not add empty `catch` blocks. If ignoring an error is intentional, use a comment and log at `debug` where appropriate.
- User-facing messages say what to do. They do not include stack traces or internal paths.
- `apps/bot/src/main.ts` uses exit code 78 for selected terminal disconnects. Verify the service manager's restart policy before changing that behavior; do not assume a particular systemd directive is present.

## Logging

Use `global.logger`.

| Level | Use |
| --- | --- |
| `fatal` | The process cannot continue. |
| `error` | An operation failed. |
| `warn` | Degraded but running. |
| `info` | Lifecycle milestones. |
| `debug`, `trace` | Diagnosis only. |

Log structured fields (`{ id, error }`) rather than concatenated strings, and never log credentials or private message content at `info` level.

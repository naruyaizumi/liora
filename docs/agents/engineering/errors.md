# Error Handling and Logging

## Errors

- Handle an error where you can add context or recover. Otherwise let it propagate.
- Do not add empty `catch` blocks. If ignoring an error is intentional, use a comment and log at `debug` where appropriate.
- User-facing messages say what to do. They do not include stack traces or internal paths.
- `apps/bot-rs/src/main.rs` defines the process exit behavior for terminal disconnects and shutdown. Verify the service manager's restart policy before changing that behavior; do not assume a particular systemd directive is present.
- Follow the error and logging conventions of the component you are changing; do not impose bot-specific behavior on unrelated components.

## Logging

Use the component's configured logger. The bot uses `global.logger`.

| Level | Use |
| --- | --- |
| `fatal` | The process cannot continue. |
| `error` | An operation failed. |
| `warn` | Degraded but running. |
| `info` | Lifecycle milestones. |
| `debug`, `trace` | Diagnosis only. |

Log structured fields (`{ id, error }`) rather than concatenated strings where supported, and never log credentials or private message content at `info` level.

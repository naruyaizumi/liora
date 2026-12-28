# Error Handling and Logging

## Errors

- Handle an error where you can add context or recover. Otherwise let it propagate.
- No empty `catch`. If ignoring is correct, log at `debug`.
- User-facing messages say what to do. They do not include stack traces or internal paths.
- Terminal disconnects exit with code 78. The systemd unit needs `RestartPreventExitStatus=78`.

## Logging

Use `global.logger`.

| Level | Use |
| --- | --- |
| `fatal` | the process cannot continue |
| `error` | an operation failed |
| `warn` | degraded but running |
| `info` | lifecycle milestones |
| `debug`, `trace` | diagnosis only |

Log structured fields (`{ id, error }`), not concatenated strings.

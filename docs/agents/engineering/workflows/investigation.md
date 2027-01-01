# Issue Investigation

1. **Collect** the exact error, command, versions, time, component, and what changed recently. Remove secrets and personal data.
2. **Locate** the code path from the error text. Search the relevant component and its dependencies too.
3. **Reproduce** in an isolated, component-scoped setup.
4. **Explain** the root cause and state confidence: confirmed, likely or unknown.
5. **Check** for the same mistake elsewhere, including related integration boundaries.

## Rules

- An audit finding or a user's theory is a hypothesis until reproduced.
- Server-side WhatsApp errors (for example `bad-request`, `412`) often cannot be reproduced offline. Say so.
- Do not change code while still guessing, except to add temporary diagnostics.
- Respect component boundaries. The root cause may be in a different application within the monorepo, but do not modify unrelated components without evidence and authorization.
- Distinguish an external platform limitation from a defect in Liora's own implementation.

# Code Review Expectations

Review in this order: correctness, security, data safety, lifecycle, resources, readability, and component boundaries.

## Checklist

- Does it solve the stated problem, with evidence?
- Is the change limited to the relevant component or documented integration boundary?
- Any unrelated change?
- Floating promises, missing timeouts, unbounded memory or queues where applicable?
- Listeners or timers that survive a reload?
- Permission checks changed?
- APIs verified in the installed version?
- Breaking change and integration impact documented?
- Technology adoption evaluated for architectural value and compatibility?
- Documentation accurately represents implementation status and maturity level?
- Validation claims match the component and checks actually run?

## Comments

Label each finding **blocker**, **should fix** or **suggestion**. State the failure it causes. Separate proven problems from suspicions.

An agent's review never replaces human approval.

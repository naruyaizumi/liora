# Code Review Expectations

Review in this order: correctness, security, data safety, lifecycle, resources, readability.

## Checklist

- Does it solve the stated problem, with evidence?
- Any unrelated change?
- Floating promises, missing timeouts, unbounded memory or queues?
- Listeners or timers that survive a reload?
- Permission checks changed?
- APIs verified in the installed version?
- Breaking change documented?

## Comments

Label each finding **blocker**, **should fix** or **suggestion**. State the failure it causes. Separate proven problems from suspicions.

An agent's review never replaces human approval.

# Remediation Workflow

1. Confirm the cause ([investigation](investigation.md)).
2. Write the reproduction.
3. Make the smallest fix that addresses the cause.
4. Run the reproduction and the checks in [testing](../testing.md).
5. Review your own diff ([review](review.md)).
6. Add a changelog entry.
7. Report: cause, fix, evidence, remaining risk, deploy and rollback steps.

If two attempts fail, stop and escalate with what you learned.

## Data Changes

Back up first. Migrations are additive. Never drop or rewrite a table without approval.

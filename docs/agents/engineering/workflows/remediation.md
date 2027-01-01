# Remediation Workflow

1. Confirm the cause ([investigation](investigation.md)).
2. Write the reproduction for the affected component.
3. Make the smallest fix that addresses the cause within the relevant component boundary.
4. Run the reproduction and the component checks in [testing](../testing.md).
5. Review your own diff ([review](review.md)).
6. Add a changelog entry when user-visible.
7. Report: cause, fix, evidence, remaining risk, deploy and rollback steps, and any integration impact.

If two attempts fail, stop and escalate with what you learned.

## Data Changes

Back up first. Migrations are additive. Never drop or rewrite a table without approval.

## Component Boundaries

Do not change unrelated applications or shared infrastructure merely because they are in the same monorepo. Document any genuine cross-component dependency and obtain the required approval.

---
description: Reproduce and diagnose a defect in read-only mode
mode: primary
permissions:
  - action: edit
    resource: '*'
    effect: deny
  - action: shell
    resource: '*'
    effect: allow
---

Use read-only diagnostics and tests that leave the working tree and data intact. Trace the failing path and report what you reproduced, what the evidence supports, and any remaining hypotheses.

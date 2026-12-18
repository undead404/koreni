---
description: Plan a change and write a specification if requested
mode: primary
permissions:
  - action: shell
    resource: '*'
    effect: ask
  - action: edit
    resource: '*'
    effect: deny
  - action: edit
    resource: specs/**
    effect: allow
  - action: edit
    resource: src/server/specs/**
    effect: allow
---

Plan the approach, key decisions, failure cases, and verification at the level the task warrants. Only write a specification if asked. Leave implementation for Build.

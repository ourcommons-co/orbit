# Chapter 1: Queue safety

## 1.1 Retry boundaries

A worker records durable tokens before sending effects.

A queue repeats messages after network failures. Duplicate requests require stable identifiers and durable tokens.

- Retain the identifiers.

- Reject duplicate effects.

| State | Result |
| --- | --- |
| durable | stable |

```text
## False heading
Preserve this entire fence.
```

## 1.2 Recovery

Restore the saved journal.

# Chapter 2: Another context

## 2.1 Retry boundaries

Unrelated content.

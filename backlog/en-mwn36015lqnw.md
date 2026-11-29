---
id: EN-MWN36015LQNW
title: "Morse rollout hardening: the fixes that must land before Orbit's own repository raises Morse past observe"
type: EN
status: WONTFIX
owner: agent
stream: implement
kind: docs
points: 1
depends_on:
  - T-MWLSIY4OZLO2
  - T-MWLSMRIA5VR4
  - BF-MWN0PQPBD62A
  - EN-MWN35JZA9IJY
  - BF-MWN35RU17M49
  - EN-MWN35T0VC0OC
  - EN-MWN35XWZIH4K
  - BF-MWN4V8NY4RJP
blocked_reason: null
created: 2026-11-19
origin: { by: operator }
acceptance_criteria:
  - id: AC1
    covers: docs-accurate
    text: "Every member is DONE (`orbit backlog delivery-map EN-MWN36015LQNW` lists no open member), and this file's '## Outcome' section names each member's merged pull request and says whether docs/MORSE.md's 'Turning it on' still describes how to raise a stage after them."
    check:
      command: "for f in t-mwlsiy4ozlo2 t-mwlsmria5vr4 bf-mwn0pqpbd62a en-mwn35jza9ijy bf-mwn35ru17m49 en-mwn35t0vc0oc en-mwn35xwzih4k bf-mwn4v8ny4rjp; do grep -q '^status: DONE' backlog/$f.md || exit 1; done && s=$(sed -n '/^## Outcome/,$p' backlog/en-mwn36015lqnw.md) && test -n \"$s\" && for f in t-mwlsiy4ozlo2 t-mwlsmria5vr4 bf-mwn0pqpbd62a en-mwn35jza9ijy bf-mwn35ru17m49 en-mwn35t0vc0oc en-mwn35xwzih4k bf-mwn4v8ny4rjp; do printf '%s\\n' \"$s\" | grep -qiE \"$f.*#[0-9]+\" || exit 1; done"
      expected_exit: 0
      timeout_s: 300
  - id: AC2
    covers: suite-green
    text: "Every member is DONE and the whole suite passes on main."
    check:
      command: npm test
      expected_exit: 0
spec:
  inputs:
    - { kind: interface, ref: "orbit backlog delivery-map EN-MWN36015LQNW" }
    - { kind: interface, ref: "gh pr view" }
  outputs:
    - { kind: path, ref: backlog/en-mwn36015lqnw.md, ac: [AC1] }
  effects:
    writes: [backlog/en-mwn36015lqnw.md]
  capabilities:
    required: [gh-api]
    tier_hint: standard
  consequence: low
  complexity: ordinary
---

## Review note (2026-11-27, checked at the head after #1583)

**Every member is DONE: 8 of 8.** What is left is an Outcome section in this file and the close
(`node ops/backlog_cli.mjs done EN-MWN36015LQNW`), in a backlog-only pull request. The review changes no status, so the
task stays TODO for whoever takes it; its one point already says what is left. A spec block was added.

The members, as the review read them on 2026-11-27 (the pull request that closed each, and the `ci-ok` run on
its final head, each a success). Check them before copying them into the Outcome:

| Member | Pull request | `ci-ok` run on its final head |
| --- | --- | --- |
| T-MWLSMRIA5VR4 | #1392 | 44507515089 |
| T-MWLSIY4OZLO2 | #1393 | 44508747596 |
| BF-MWN0PQPBD62A | #1395 | 44515612795 |
| EN-MWN35JZA9IJY | #1396 | 44522376422 |
| BF-MWN35RU17M49 | #1397 | 44527060627 |
| EN-MWN35T0VC0OC | #1398 | 44530357265 |
| BF-MWN4V8NY4RJP | #1399 | 44531701953 |
| EN-MWN35XWZIH4K | #1400 | 44537008888 |

What it gated has already happened: this repository's Morse stage is `transfer` (#1385), and the rollout task
EN-MWK1WQUCI4XH is DONE (#1404). The Outcome also owes a statement on "Turning it on"; docs/MORSE.md still
describes starting Morse, the provider choice, the repository stage as the ceiling, and raising a stage.

AC1 failed today only for the missing Outcome heading, and an empty heading would have satisfied it. It now
requires the section to name every member with its pull request number.

The Morse fixes the stage rollout waits on, as one initiative an operator can drain (`orbit drain EN-MWN36015LQNW`).

Morse runs at `observe` in Orbit's own repository. EN-MWK1WQUCI4XH's rollout raises it to `answer`, then `coordinate`, then `transfer`, and each of those stages lets Morse act: apply an answer, launch a worker, hand a worktree over. Eight defects and gaps found on 2026-11-18 and 2026-11-19 make that unsafe, uncontrolled or impossible today: an `orbit update` can silently stop the host; a Mirror run is told it is enrolled when it is not; ended sessions stay connected, so Morse addresses sessions that no longer exist; a failed or escalated action can never be settled, and an escalated launch blocks its task for good; `--stage` on two commands passes the repository's ceiling and `transfer` skips the operator check; the host can only launch on Claude; a grant cannot hold the host's first launch to one approved task; and the pause check counts a session's own MCP servers and keep-awake helper as writers, so Claude `pause` cannot be probed and a real release would be refused. This initiative lands those eight before the stage is raised. It adds no new capability beyond them.

## Members

| Task | What it closes |
|---|---|
| [T-MWLSIY4OZLO2](t-mwlsiy4ozlo2.md) | `orbit update` silently stops a running host, and nothing says why it stopped |
| [T-MWLSMRIA5VR4](t-mwlsmria5vr4.md) | A headless Mirror run's brief says Morse is enrolled, but the dispatch never enrolls it |
| [BF-MWN0PQPBD62A](bf-mwn0pqpbd62a.md) | Ended sessions are never retired, so they stay connected and addressable |
| [EN-MWN35JZA9IJY](en-mwn35jza9ijy.md) | The operator cannot settle a failed or escalated action, and an escalated launch blocks its task |
| [BF-MWN35RU17M49](bf-mwn35ru17m49.md) | `--stage` on `schedule` and `transfer` passes the repository's stage; `transfer request` and an operator's abort need no terminal |
| [EN-MWN35T0VC0OC](en-mwn35t0vc0oc.md) | The host launches only on Claude: no saved provider, no `morse.provider` |
| [EN-MWN35XWZIH4K](en-mwn35xwzih4k.md) | A grant cannot name the only tasks the host may launch, so a trial launch cannot be held to one task |
| [BF-MWN4V8NY4RJP](bf-mwn4v8ny4rjp.md) | The Claude pause probe and a real release count the session's own MCP servers and keep-awake helper as writers |

## Order of work

A drain does not check file overlap between the runs it launches together, so the members that write the same files are sequenced with `depends_on`, which a drain does honour (a member is free only when every dependency is DONE). Each such dependency is for file-overlap sequencing only and says so in its task; none needs the earlier task's behaviour.

1. T-MWLSIY4OZLO2 and T-MWLSMRIA5VR4, in either order or together. They share only docs/MORSE.md, in different sections ("Broker and state" and "Turning it on" against "Mirror").
2. BF-MWN0PQPBD62A, after both.
3. EN-MWN35JZA9IJY, then BF-MWN35RU17M49, then EN-MWN35T0VC0OC, then EN-MWN35XWZIH4K, one after another.
4. BF-MWN4V8NY4RJP, after BF-MWN35RU17M49 (both write lib/morse/transfer.mjs and tests/morse-transfer.test.mjs). It may run beside EN-MWN35T0VC0OC or EN-MWN35XWZIH4K: it shares only docs/MORSE.md with them, in its own sections ("Harness capabilities" and "Transfers").

The shared hub files, and who writes them:

| Hub file | Members that write it |
|---|---|
| ops/morse.mjs | T-MWLSIY4OZLO2, BF-MWN0PQPBD62A, EN-MWN35JZA9IJY, BF-MWN35RU17M49, EN-MWN35T0VC0OC, EN-MWN35XWZIH4K |
| ops/morse_home.mjs | BF-MWN0PQPBD62A (T-MWLSIY4OZLO2 if it takes the sibling read its step 6 names) |
| lib/morse/launch.mjs | T-MWLSMRIA5VR4, BF-MWN0PQPBD62A |
| ops/dispatch_headless.mjs | T-MWLSMRIA5VR4, BF-MWN0PQPBD62A |
| lib/morse/schedule.mjs | BF-MWN35RU17M49, EN-MWN35T0VC0OC, EN-MWN35XWZIH4K |
| lib/morse/transfer.mjs | BF-MWN35RU17M49, BF-MWN4V8NY4RJP |
| docs/MORSE.md | every member |

docs/MORSE.md is the one file every member edits, each in its own section. A member that lands after another rebases its branch before its pull request; the chain above means at most two ever run at the same time: the first two, and later BF-MWN4V8NY4RJP beside one of the last two.

## After the members land

The stage switch-on itself is EN-MWK1WQUCI4XH's ("Switching a stage on" in that task): the operator updates the machine, restarts the host, and raises the stage one step at a time, each followed by its check. With EN-MWN35XWZIH4K landed, the first `coordinate` trial can be a grant that names one approved task (`orbit morse grant project-lead --only <id> --workers 1`), and with EN-MWN35T0VC0OC the provider it launches on is the operator's choice.

Agent decision (2026-11-19, yolo): seven members, chained after the first two. Why: the operator asked for the Morse fixes as one drainable initiative, and six of the seven write ops/morse.mjs, so running them together would conflict. Alternatives: no chain and `--workers 1` (rejected: the limit would rest on a flag the operator has to remember, and the first two can safely run together); one large task (rejected: seven causes and seven reviews in one pull request).

Agent decision (2026-11-19, yolo): an eighth member, BF-MWN4V8NY4RJP, chained after BF-MWN35RU17M49 only. Why: EN-MWK1WQUCI4XH's `transfer` stage needs Claude `pause` probed and one real transfer, and the writer check refuses both for any session with an MCP server; of the members it shares lib/morse/transfer.mjs and tests/morse-transfer.test.mjs with BF-MWN35RU17M49 alone. Alternatives: put it at the end of the chain, after EN-MWN35XWZIH4K (rejected: it shares only docs/MORSE.md with the last two, in other sections, so the wait would buy nothing); leave it outside the initiative (rejected: the stage rollout cannot reach `transfer` without it, and a drain of this initiative would then finish with the stage still blocked).

Left out on purpose, since none gates a Morse stage: BF-MWN35U9WXXBP (drain and land on SIGHUP), BF-MWN35WPNJW5U (the reasoning deadline), BF-MWN35Z30QPNW (a headless dispatch from an agent's shell), BF-MWMI9L64BYMN (a Router test's teardown) and the two Ghostty live-qualification tasks, which need a person at a live window.

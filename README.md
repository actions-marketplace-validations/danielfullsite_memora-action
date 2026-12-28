# Memora release gate

[![retrieval regressions](https://img.shields.io/github/actions/workflow/status/danielfullsite/memora-action/ranked.yml?label=retrieval%20regressions)](https://github.com/danielfullsite/memora-action/actions/workflows/ranked.yml)

> **Looking for a comment on each pull request?** Use the newer Action, [Memora Checks](https://github.com/danielfullsite/memora-checks/blob/main/docs/guides/github-action.md). This one compares two files that you already have. Its versions keep working as they are.

> **Part of [Memora Checks](https://github.com/danielfullsite/memora-checks)**, the canonical repository: README, examples, benchmark replay, issues and discussions live there. This repository holds the GitHub Action that runs the checks on pull requests. Star and file issues on memora-checks so everything stays in one place.

Catch regressions in the first memory retrieved by an AI agent. Compare fresh predictions with a reviewed baseline on each pull request. A single critical miss fails the check even if overall accuracy improved.

[Memora Checks quickstart](https://github.com/danielfullsite/memora-checks) · Open an issue in this repository for feedback.

## RAG Regression Checker · ranked retrieval

**Already tried [First Check](https://github.com/danielfullsite/memora-checks/raw/refs/heads/main/docs/first-check.html) in Claude or Dify?** [Convert your three anonymous IDs into a ranked test](examples/first-check.ipynb). Start with a known-good first result and replay one change before adding a workflow.

Did your RAG get worse after reindexing even though recall stayed flat? If the only supporting passage moves from rank 1 to rank 2, recall@2 stays at 100% but the first hit gets worse. This action blocks that change. It also fails when any previously retrieved relevant ID leaves the top k, even if another ID replaces it.

1. [Save a baseline from one query](https://memora.services/rag-regression-checker#first-run) or write the baseline below. Review and protect the reference separately from candidate code. Use opaque aliases in public repositories.
2. Replay the same queries against the rebuilt index. Write fresh ranked IDs to candidate.json, keeping duplicates in order. Use stable evidence IDs across chunking changes.
3. Add this step after retrieval, before deployment, with Bash and Node.js 22+ available. The runner reads local files without a Memora account, token, dependency installation or telemetry.

```yaml
- name: Check RAG regressions
  uses: danielfullsite/memora-action@ef93b8cb28e38bd07fa810df0ab670f9913dd9f2
  with:
    baseline: baseline.json
    candidate: candidate.json
```

**Baseline** (synthetic)

```json
[{"id":"refund","relevant":["policy-v2"],"retrieved":["policy-v2","policy-v1"],"k":2}]
```

**Candidate** (expected FAIL)

```json
[{"id":"refund","retrieved":["policy-v1","policy-v2"]}]
```

Run from this repo to reproduce the failure. Replace candidate.json with fixed.json for a pass.

```sh
node cloud/cli/release.js --ranked examples/ranked/baseline.json examples/ranked/candidate.json
```

Providing baseline selects ranked mode and skips project rules. Use separate steps if both policies matter. JSON objects, arrays and JSONL are accepted (UTF-8, 2 MB per file, 1–5000 unique query IDs). Provide a shared integer k from 1 to 100 on the first baseline row or set the k input. Explicit row cutoffs must agree. Query sets and relevant labels must stay fixed. Use nonempty strings for IDs. The summary contains aggregate results only.

Ranked outputs include status (PASS, FAIL or INVALID), passed, total, regressions, rankDrops, recallBefore and recallAfter (fractions). Invalid inputs fail the step. CLI exit codes are 0, 1 and 2 respectively. A pass can preserve pre-existing misses. Check absolute quality separately. The action cannot establish freshness of candidate files or evaluate generated answers.

[Inspect the two runs in your browser](https://memora.services/rag-regression-checker#ci-check) after a failure. Keep the original reference until you have reviewed the difference.

## Original project mode (v0.1.3 pre-release)

The standalone Apache-2.0 Action is listed in [GitHub Marketplace](https://github.com/marketplace/actions/memora-release-gate) as a pre-release. Pin the tested commit below. The [public runner smoke test](https://github.com/danielfullsite/memora-checks/actions/runs/49881533073) passed the expected FAIL, PASS and INVALID assertions on synthetic data. This is a Memora test, not GitHub certification. The [Checks quickstart](https://github.com/danielfullsite/memora-checks) requires no hosted backend.

## Quickstart

1. Use Node.js 22 or newer and a runner with Bash. Export your own project to `.memora/project.json`. Review the baseline, critical questions, allowed regressions and minimum accuracy. Synthetic demo projects cannot pass as production checks.
2. Generate `.memora/candidate.json` using the agent under review. Keep baseline questions, categories, expected IDs and order. Change only `actual` to the retrieved document ID or `null` for abstention. Remove sensitive data before committing any files. The app checks retrieval and abstention. A separate evaluation is needed for generated text.
3. Add your own generation step before the action so that every change produces new predictions. Review changes to the workflow, the action and the baseline separately from agent changes.

```yaml
name: Memora
on: [pull_request, merge_group, workflow_dispatch]
permissions:
  contents: read
jobs:
  check:
    name: Release gate
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v6
        with:
          persist-credentials: false
      - uses: actions/setup-node@v6
        with:
          node-version: "22"
          package-manager-cache: false
      # Replace with the command that writes .memora/candidate.json.
      - run: node scripts/generate-predictions.mjs
      - uses: danielfullsite/memora-action@3fc08850af38469e04a157c7c26a029cb66b4d5f
        id: memora
        with:
          project: .memora/project.json
          candidate: .memora/candidate.json
```

Generate fresh predictions with your own reviewed adapter. This standalone action compares the two files it receives. It cannot determine their freshness or origin. The action reads both files locally on the runner. Its summary includes counts and a link to the public documentation without project data. GitHub hosts the runner and job log. Your own generator may contact external providers.

## Inputs

| Input | Default | Format |
|---|---|---|
| `project` | `.memora/project.json` | Single Memora project export with two or more ordered runs |
| `candidate` | `.memora/candidate.json` | JSON array, object with a `cases` array, or CSV with `question,expected,actual` and optional `category` |
| `badge-file` | empty | Optional path. When set, the action writes a [shields.io endpoint JSON](https://shields.io/badges/endpoint) there with the regression count (`0` on green, the count on red) |
| `badge-label` | `retrieval regressions` | Label on both badge variants |

Use repository-relative paths and regular UTF-8 files. Project limits are 2–20 runs of 1–2,000 questions each. The candidate size limit is 2 MiB.

## Outputs

| Output | Meaning |
|---|---|
| `status` | `PASS`, `FAIL` or `INVALID` |
| `passed` | `true` for `PASS` only |
| `total`, `baselineCorrect`, `correct` | Paired questions, baseline hits including correct abstentions, and candidate hits including correct abstentions |
| `regressions`, `fixes`, `criticalFailures` | Previously correct cases lost, prior mistakes fixed and all critical misses |
| `badge` | Markdown for a status badge of the calling workflow, ready to paste in a README. Also printed in the job summary |

Invalid data omits all counts. A failed rule or invalid run fails the step. Make this job a required status check on your protected branch to block merges. Review changes to the baseline and workflow independently.

## Badge

Every run prints a badge snippet in the job summary. It is the standard workflow-status badge with the label `retrieval regressions`: green while the check passes, red when a question loses its source. No extra service, no token.

```markdown
[![retrieval regressions](https://img.shields.io/github/actions/workflow/status/OWNER/REPO/retrieval-check.yml?label=retrieval%20regressions)](https://github.com/OWNER/REPO/actions/workflows/retrieval-check.yml)
```

To show the number instead of passing/failing, set `badge-file: badge/retrieval.json` and publish that file from your default branch (commit it in a follow-up step, or upload it to a gist or GitHub Pages). Then point shields at it:

```markdown
![retrieval regressions](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/OWNER/REPO/main/badge/retrieval.json)
```

The badge at the top of this README is the first variant, driven by this repository's own smoke test.

## License

This standalone distribution is licensed under Apache-2.0; see LICENSE and NOTICE. Hosted Memora services and proprietary modules are not included. Version 0.1.3 is a published pre-release. Do not interpret listing or synthetic tests as certification of your AI application.
## Integrity v1

Use one anonymous JSON object for the complete retrieval check. A legacy comparison alone does not certify this contract. Example with a retired source in second place

```json
{"version":1,"k":2,"cases":[{"id":"quote","required":["current"],"forbidden":["retired"],"before":["current","info"],"after":["current","retired"],"anchors_valid":true}]}
```

This must BLOCK even with a first hit at rank 1. Specify all required IDs and an explicit list of forbidden IDs. An empty forbidden list checks no exclusions. Only the first k results are considered. Every required ID must appear, the first hit may not move down, and no forbidden source may appear. For abstention use an empty required list and set abstain to true to require zero results. Omit anchors_valid if inapplicable, supply null for an unverified anchor or false for an invalid one. The caller validates anchors and supplies the catalog. This check does not read document text.

Use unique case IDs. IDs contain 1–64 ASCII letters, digits, underscores or hyphens. Use 1–100 cases, k from 1 to 100 and up to 100 entries per list. Missing or null runs mean unknown, empty arrays mean measured zero results. Only PASS permits release. BLOCK indicates a violation, HOLD incomplete data or invalid contract. A confirmed violation takes precedence over missing evidence in a valid payload. Exit codes are 0, 1 and 2 respectively. Keep inputs anonymous. The same object works in Memora Protection and as memora_check arguments over MCP (64 KiB envelope).

Use the single Action input `integrity: v1.json` with a commit that includes this feature, or run `node cloud/cli/release.js --integrity v1.json --json`. The ranked mode continues to measure relative changes only.

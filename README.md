# Memora release gate

Catch regressions in the first memory retrieved by an AI agent. Compare fresh predictions with a reviewed baseline on each pull request. A single critical miss fails the check even if overall accuracy improved.

[Install guide](https://memora.services/github) · [Guía en español](https://memora.services/es/github) · [Export a project](https://memora.services/projects)

## Install from the ZIP

[Reproduce a regression](https://memora.services/start) · [Join the free support-agent pilot](https://memora.services/pilot?lang=en)

Download the standalone action and extract it into `.github/actions/memora/` in your repository. The file `.github/actions/memora/action.yml` must exist. Check the SHA-256 digest before committing it. This example uses a local action and does not depend on a Marketplace listing.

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
      - uses: ./.github/actions/memora
        id: memora
        with:
          project: .memora/project.json
          candidate: .memora/candidate.json
```

For automatic collection with an adapter and double checks against the target branch's rules, use the [full workflow](https://memora.services/memora-release.zip). This standalone action compares the two files it receives. It cannot determine their freshness or origin. The action reads both files locally on the runner. Its summary includes counts and a link to the public documentation without project data. GitHub hosts the runner and job log. Your own generator may contact external providers.

## Inputs

| Input | Default | Format |
|---|---|---|
| `project` | `.memora/project.json` | Single Memora project export with two or more ordered runs |
| `candidate` | `.memora/candidate.json` | JSON array, object with a `cases` array, or CSV with `question,expected,actual` and optional `category` |

Use repository-relative paths and regular UTF-8 files. Project limits are 2–20 runs of 1–2,000 questions each. The candidate size limit is 2 MiB.

## Outputs

| Output | Meaning |
|---|---|
| `status` | `PASS`, `FAIL` or `INVALID` |
| `passed` | `true` for `PASS` only |
| `total`, `baselineCorrect`, `correct` | Paired questions, baseline hits including correct abstentions, and candidate hits including correct abstentions |
| `regressions`, `fixes`, `criticalFailures` | Previously correct cases lost, prior mistakes fixed and all critical misses |

Invalid data omits all counts. A failed rule or invalid run fails the step. Make this job a required status check on your protected branch to block merges. Review changes to the baseline and workflow independently.

## License

This standalone distribution is licensed under Apache-2.0; see LICENSE and NOTICE. Hosted Memora services and proprietary modules are not included. Version 0.1.3 is a local release candidate, not yet published to an official registry. The existing public 0.1.2 download instructions above refer to the previous distribution.

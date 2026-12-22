# Branch cleanup record, 22 Dec 2026

The laptop timer `minder-experiments-branch-cleanup.timer` deletes the two oldest eligible branches on `KakshiDEV56/minder_experiments` every 3 hours. It keeps `main`, protected branches, and any branch with an open pull request.

## First run

The first run was at `2026-12-22 06:58:11Z`.

| Branch | Tip | Commit time | Result |
| --- | --- | --- | --- |
| `add-vulnerable-dep` | `7a3ef75` | `2026-12-21T08:31:58Z` | Deleted |
| `ninjax-backend-change` | `c94c181` | `2026-12-21T08:52:07Z` | Deleted |

GitHub recorded the sender of both `delete` webhooks as `KakshiDEV56`. That first run used the enrolled owner token. Later runs delete through the `NinjaX295` SSH remote.

Kept on that run:

- `main`, because it is the default branch
- `backend` and `frontend`, because they are protected
- `dependabot/npm_and_yarn/lodash-4.18.1`, because pull request 16 was open

## Minder logs

GitHub delivered two `delete` events and two `push` events. Minder accepted all four with HTTP 200.

Minder does not handle the `delete` event itself:

```text
2026-12-22T06:58:11Z info webhook event delete not handled
2026-12-22T06:58:12Z info webhook event delete not handled
```

The matching `push` events did start repository evaluation. After those evaluations, `npm_dependabot` was Success and remediation was skipped. Pull request 15 had already been merged, and `.github/dependabot.yml` was on `main`.

The full Minder server lines from `2026-12-22T06:58:11Z` through `2026-12-22T06:58:26Z` are in [minder-server-2026-12-22-0658Z.log](minder-server-2026-12-22-0658Z.log).

The next timer run is scheduled for 15:28 IST.

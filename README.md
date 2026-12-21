# minder_experiments

A dummy web app for exercising [Minder](https://github.com/mindersec/minder) against a GitHub repository.

- `frontend/` is a static page.
- `backend/server.js` is a one-route Node server. Minder does not need it running.
- `minder/profile.yaml` is the policy you apply after the repository is registered.
- `lab/fixes/` holds the license and Dependabot file you add once you have seen the failures.
- `lab/pr/` holds the dependency files for the pull request that should be flagged.

The runbook is [LAB.md](LAB.md). Follow the local copy from the top. Setup problems found while doing that are recorded in [WORK_ARCHIVE.md](WORK_ARCHIVE.md). The GitHub token enroll failure is explained in [GITHUB_PROVIDER_TOKEN.md](GITHUB_PROVIDER_TOKEN.md). It starts Minder on this laptop, publishes port 8080 at `https://minder.revvfi.xyz`, and then walks through the repository checks, the GitHub alerts, the viewer account, and the pull request opened by the second account.

Run every `./bin/minder` command from `/home/ani/Documents/opensource/minder`, so the CLI uses the local `config.yaml` and talks to `127.0.0.1:8090`.

# minder_experiments

A dummy web app for exercising [Minder](https://github.com/mindersec/minder) against a private GitHub repository.

- `frontend/` is a static page.
- `backend/server.js` is a one-route Node server. Minder does not need it running.
- `minder/profile.yaml` is the policy you apply after the repository is registered.
- `lab/fixes/` holds the license and Dependabot file you add once you have seen the failures.
- `lab/pr/` holds the dependency files for the pull request that should be flagged.

The runbook is [LAB.md](LAB.md). Follow it from the top. It says which steps you do on GitHub and which files are already in this folder.

Run every `./bin/minder` command from `/home/ani/Documents/opensource/minder`, so the CLI uses the local `config.yaml` and talks to `127.0.0.1:8090`.

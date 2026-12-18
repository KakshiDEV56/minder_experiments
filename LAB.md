# Minder experiments lab

This folder is the app you will push to a private GitHub repository named `minder_experiments`. Minder then checks that repository and shows you a Success, Failure, or Error for each rule.

The Minder server and CLI stay in `/home/ani/Documents/opensource/minder`. This folder stays separate so it can be its own Git repository.

## Who does what

| Already prepared in this folder | You do this |
| --- | --- |
| Dummy page in `frontend/` | Create the private GitHub repo `minder_experiments` with an empty main branch |
| Dummy server in `backend/server.js` | Create a GitHub personal access token that can read that private repo |
| Profile in `minder/profile.yaml` | Log in to local Minder, enroll GitHub, register the repo, apply the rules and the profile |
| `lab/fixes/LICENSE` and `lab/fixes/dependabot.yml` | Turn on classic branch protection, then copy those two files onto `main` |
| `lab/pr/package.json` and `lab/pr/package-lock.json` | Open a pull request that adds those two files, then ask Minder to evaluate the pull request |
| This runbook | Sign up a second GitHub user yourself when you reach the authorization section |

Nothing in this folder has been pushed. No GitHub account, token, or password was created for you.

## What each part of the lab shows

1. **A change in the repo.** `main` starts with no branch protection, no license, and no Dependabot config. Minder's first evaluation fails those rules. After you change GitHub and reconcile, the same rules become Success. `minder history list` keeps both results.
2. **Security settings.** Secret scanning is one of the rules. On a private repository the first result is usually Failure, because GitHub has it turned off. Some accounts cannot turn it on without a paid security product. The Failure is still the flag.
3. **A package with a known vulnerability.** The pull request adds `lodash` 4.17.20. That version has a published advisory in [OSV](https://osv.dev/). The fixed release is 4.17.21. The same pull request also adds `request` 2.88.2, which is a deprecated HTTP client. Minder's pull-request rule asks OSV about package versions introduced by the diff of `package-lock.json`. A deprecation notice by itself is not a separate Minder rule, and this lab does not add malware.
4. **Wrong authorization.** Your login is admin of your Minder project, so you can enroll a provider and apply a profile. A second GitHub user, invited as `viewer`, can list repositories and read status. The same viewer's `profile apply` and `provider enroll` are rejected. That check is Minder's own roles. GitHub branch protection is a different control: it is the setting the profile looks for on the repository.

`alert: "on"` in the profile records a failure. `remediate: "off"` leaves the fix to you, so you can see the Failure before the Success.

## 0. Start local Minder

Checked on 18 Dec 2026: `http://127.0.0.1:8080/api/v1/health` did not connect. Start the stack before any Minder command below.

Open [TESTING_GUIDE.md](../minder/TESTING_GUIDE.md) and do section 1 until this returns `{"status":"OK"}`:

```bash
curl -sS http://127.0.0.1:8080/api/v1/health
```

Then do section 4 of that guide once, so Keycloak can log you in with GitHub. After that:

```bash
cd /home/ani/Documents/opensource/minder
./bin/minder auth login
```

Every later `./bin/minder` command also runs from `/home/ani/Documents/opensource/minder`.

## 1. Create the private repository

On GitHub, create a new repository:

- Name: `minder_experiments`
- Visibility: Private
- Do not add a README, a `.gitignore`, or a license. Those would make the first push diverge, and a license would hide the license failure you are about to see.
- Default branch: `main`

Create a personal access token that can read and write this repository. A classic token with the `repo` scope is enough for this lab. A fine-grained token needs Contents (read and write), Pull requests (read), and Administration (read and write) on this repository. Administration is what lets Minder read branch protection.

Keep the token out of this folder and out of shell history if you can. The enroll command below is the only place it goes. Minder stores it encrypted.

## 2. Push this folder

Replace `YOU` with your GitHub login.

```bash
cd /home/ani/Documents/opensource/minder_experiments
git init -b main
git add .
git commit -m "Add dummy app for Minder experiments"
git remote add origin git@github.com:YOU/minder_experiments.git
git push -u origin main
```

If you use HTTPS, the remote is `https://github.com/YOU/minder_experiments.git`.

Confirm on GitHub that the repository is private and that `main` contains `frontend/`, `backend/`, `package.json`, and `minder/profile.yaml`. It must not contain a root `LICENSE`, `.github/dependabot.yml`, or `package-lock.json` yet.

## 3. Enroll GitHub and register the repo

```bash
cd /home/ani/Documents/opensource/minder
./bin/minder provider enroll \
  --class github \
  --name github \
  --owner YOU \
  --token YOUR_TOKEN
./bin/minder repo register --provider github --name YOU/minder_experiments
./bin/minder repo get --name YOU/minder_experiments
```

`repo get` should show visibility private and default branch `main`. If the default branch is anything else, edit `branch: main` in `minder/profile.yaml` to that name before you apply the profile.

## 4. Apply the rule types and the profile

The profile refers to rule types published by Minder. Clone them once, next to this folder:

```bash
git clone --depth 1 https://github.com/mindersec/minder-rules-and-profiles.git \
  /home/ani/Documents/opensource/minder-rules-and-profiles
```

The license rule reads the SPDX list through a data source. Apply that first, from the Minder repo:

```bash
cd /home/ani/Documents/opensource/minder
RULES=/home/ani/Documents/opensource/minder-rules-and-profiles
./bin/minder datasource apply -f "$RULES/data-sources/spdx.yaml"
./bin/minder ruletype apply \
  -f "$RULES/rule-types/github/repo_visibility.yaml" \
  -f "$RULES/rule-types/github/branch_protection_enabled.yaml" \
  -f "$RULES/rule-types/github/branch_protection_require_pull_requests.yaml" \
  -f "$RULES/rule-types/github/branch_protection_allow_force_pushes.yaml" \
  -f "$RULES/rule-types/github/branch_protection_allow_deletions.yaml" \
  -f "$RULES/rule-types/github/dependabot_configured.yaml" \
  -f "$RULES/rule-types/github/permissive_license.yaml" \
  -f "$RULES/rule-types/github/secret_scanning.yaml" \
  -f "$RULES/rule-types/github/pr_vulnerability_check.yaml"
./bin/minder profile apply -f /home/ani/Documents/opensource/minder_experiments/minder/profile.yaml
```

Applying the profile queues an evaluation. Give it a few seconds, then read it:

```bash
./bin/minder repo reconcile --name YOU/minder_experiments
./bin/minder profile status list --name minder-experiments --detailed
./bin/minder history list
```

## 5. Read the first flags

Expected rows for `YOU/minder_experiments` on this first run:

| Rule | Expected | Why |
| --- | --- | --- |
| `repo_visibility` | Success | The repository is private, which is what the profile asks for. |
| `branch_protection_enabled` | Failure | `main` has no classic branch protection. GitHub's protection API returns 404, and the rule treats that as not protected. |
| `branch_protection_require_pull_requests` | Failure | Same missing protection. |
| `branch_protection_allow_force_pushes` | Failure | Same missing protection. |
| `branch_protection_allow_deletions` | Failure | Same missing protection. |
| `npm_dependabot` | Failure | `package.json` exists and `.github/dependabot.yml` does not. |
| `permissive_license` | Failure | GitHub has no license file to identify. |
| `secret_scanning` | Failure, or Error | The profile turns off the private-repo skip, so Minder asks GitHub. Off means Failure. A token or plan that cannot answer means Error. |
| `pr_vulnerability_check` | No row yet | There is no pull request entity. |

Status is the latest result. History is every evaluation, so the Failure rows stay after you fix them.

Minder does not see a GitHub click by itself. `repo reconcile` is how you pull the new settings down. A webhook would make that automatic, and it needs a public URL. This lab uses reconcile for repository rules.

If a row is Error, read the server log:

```bash
docker logs minder_server --tail 80
```

## 6. Make the repository rules pass

### Branch protection

In the GitHub repository open **Settings → Branches → Add branch protection rule** (classic branch protection). Set the branch name pattern to `main` and enable:

- Require a pull request before merging
- Leave "Allow force pushes" off
- Leave "Allow deletions" off

Minder reads `GET /repos/YOU/minder_experiments/branches/main/protection`. A repository ruleset is a different GitHub feature. If you only add a ruleset, this API can stay 404 and the four branch rules stay Failure.

On a free personal account, GitHub often refuses classic branch protection on a private repository and offers an upgrade. When that happens, leave the four Failures as the result of this check. The flag is the Failure. The Success path needs an account that is allowed to protect a private branch.

### License and Dependabot

On your machine:

```bash
cd /home/ani/Documents/opensource/minder_experiments
mkdir -p .github
cp lab/fixes/LICENSE LICENSE
cp lab/fixes/dependabot.yml .github/dependabot.yml
git add LICENSE .github/dependabot.yml
git commit -m "Add license and Dependabot config"
git push
```

GitHub takes a short time to classify `LICENSE` as MIT. Then, from the Minder repo:

```bash
cd /home/ani/Documents/opensource/minder
./bin/minder repo reconcile --name YOU/minder_experiments
./bin/minder profile status list --name minder-experiments --detailed
./bin/minder history list
```

`permissive_license` and `npm_dependabot` should be Success. The branch-protection rows should be Success if GitHub accepted the classic rule. History now has the earlier Failure and the new Success.

`repo_visibility` stays Success for as long as the repository stays private.

## 7. Flag a known-vulnerable package

`lab/pr/package.json` and `lab/pr/package-lock.json` add two npm packages:

- `lodash` 4.17.20. OSV lists an advisory for this version. 4.17.21 is the fixed release. Minder looks at versions added in the `package-lock.json` diff, which is why the lockfile is part of the pull request.
- `request` 2.88.2. This package is deprecated. If OSV also has an advisory for that version, Minder reports the advisory. The rule does not have a separate "deprecated" or "malware" result.

Do not `npm install` these versions for the lab. The flag comes from the lockfile diff.

```bash
cd /home/ani/Documents/opensource/minder_experiments
git checkout -b add-vulnerable-dep
cp lab/pr/package.json package.json
cp lab/pr/package-lock.json package-lock.json
git add package.json package-lock.json
git commit -m "Add a dependency with a known advisory"
git push -u origin add-vulnerable-dep
```

On GitHub, open a pull request from `add-vulnerable-dep` into `main`. Note the pull request number. Leave it open.

This Minder server is on your machine, so GitHub cannot deliver a pull-request webhook to it. Register the pull request, then apply the profile again. Applying a profile re-evaluates every entity already registered in the project, including that pull request.

```bash
cd /home/ani/Documents/opensource/minder
./bin/minder entity register \
  --provider github \
  --type pull_request \
  --property name=YOU/minder_experiments/NUMBER
./bin/minder profile apply -f /home/ani/Documents/opensource/minder_experiments/minder/profile.yaml
```

Wait a few seconds. The evaluation calls `https://api.osv.dev`. Then:

```bash
./bin/minder entity list --type pull_request
./bin/minder profile status list --name minder-experiments --detailed
./bin/minder history list
```

`pr_vulnerability_check` on that pull request should be Failure, and the detail should name `lodash`. The profile uses `action: profile_only`, so the result stays in Minder. It does not try to request changes on GitHub. A `review` action cannot request changes when the pull request author is the same identity Minder is using.

The repository rules from section 6 are evaluated again by the same profile apply. Their status should stay where section 6 left them.

## 8. Stop a viewer from changing policy

This section needs a second GitHub user. Create that account yourself on GitHub. Use a private browser window so it does not replace your current GitHub session.

Minder stores the CLI login in `~/.config/minder/credentials.json`. Copy it before the second login, or the second login replaces your admin token.

```bash
cp ~/.config/minder/credentials.json ~/minder-admin.credentials.json
```

In the private window, complete `./bin/minder auth login` as the second GitHub user. That creates their own Minder user. It does not put them in your project yet.

Switch the CLI back to your admin token:

```bash
cp ~/minder-admin.credentials.json ~/.config/minder/credentials.json
cd /home/ani/Documents/opensource/minder
./bin/minder project role grant --email SECOND_GITHUB_EMAIL --role viewer
./bin/minder project role grant list
```

Local Minder does not send the invite email. The CLI prints the invite code. In the private window, log in again as the second user if that login was overwritten, then:

```bash
cd /home/ani/Documents/opensource/minder
./bin/minder auth invite accept --code INVITE_CODE
./bin/minder repo list
./bin/minder profile status list --name minder-experiments --detailed
./bin/minder profile apply -f /home/ani/Documents/opensource/minder_experiments/minder/profile.yaml
./bin/minder provider enroll --class github --name github --owner YOU --token YOUR_TOKEN
```

`repo list` and `profile status` succeed. `profile apply` and `provider enroll` are rejected. That rejection is the authorization check.

Copy the admin credentials file back when you want the first login again:

```bash
cp ~/minder-admin.credentials.json ~/.config/minder/credentials.json
```

Roles on a project are `admin`, `editor`, `viewer`, `policy_writer`, and `permissions_manager`. A person has one role. You are admin because login created your personal project.

Branch protection from section 6 is the other half of "wrong authorization," on GitHub rather than in Minder. With "Require a pull request before merging" saved, a direct push to `main` is rejected by GitHub. If you also require one approving review, merging needs a second GitHub user, because you cannot approve your own pull request. Minder's job there is to notice whether that protection exists.

## 9. Files in this folder

| Path | Role |
| --- | --- |
| `frontend/` | Static page. Open `index.html` in a browser if you want to see it. |
| `backend/server.js` | Optional. `node backend/server.js` answers on `http://127.0.0.1:3001`. |
| `package.json` | Present so the Dependabot rule runs. No dependencies on `main`. |
| `minder/profile.yaml` | The policy. Alert on, remediate off. |
| `lab/fixes/LICENSE` | Copy to the repo root to clear `permissive_license`. |
| `lab/fixes/dependabot.yml` | Copy to `.github/dependabot.yml` to clear `npm_dependabot`. |
| `lab/pr/package.json` | Pull-request copy of the manifest. |
| `lab/pr/package-lock.json` | The file Minder's vulnerability rule actually parses. |

## 10. Limits of this lab

- Repository rules update when you run `repo reconcile` or apply the profile again.
- Pull-request rules run when that pull request is a registered entity and a profile evaluation is queued. A public webhook would register and evaluate it when GitHub sends the event. This server's webhook URL is still the example placeholder, so GitHub cannot call it.
- `secret_scanning` on a private repository often stays Failure on accounts without GitHub Secret Protection.
- Classic branch protection on a private repository often requires GitHub Pro. The Failure still demonstrates the flag.
- The profile does not auto-fix. If you later want Minder to open its own Dependabot pull request or patch force-push and deletion settings, change `remediate` to `"on"` and apply the profile again. Do that after you have seen the Failures, or the first result is harder to catch.

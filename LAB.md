# Minder experiments lab

Follow this file from the top. Each section says the command, what you should see, and how you know that step worked.

This laptop is the Minder server. GitHub has to reach it, so the HTTP port is published at `https://minder.revvfi.xyz` through a Cloudflare tunnel. The CLI and the GitHub login page stay on this machine.

The lab repository is already on GitHub:

- Local folder: `/home/ani/Documents/opensource/minder_experiments`
- Remote: `https://github.com/KakshiDEV56/minder_experiments`
- Visibility: public
- `main` is commit `ccdd324`, the dummy app

Minder itself stays in `/home/ani/Documents/opensource/minder`. Run every `./bin/minder` command from that directory. From any other directory the CLI talks to the public Custcodian server.

This copy of `LAB.md` is the one to follow. It is newer than the copy currently on GitHub. Do not push it unless you decide to.

## What you are checking

| Check | What should happen |
| --- | --- |
| Repository settings | `main` starts with no branch protection, no license, and no Dependabot file. Minder marks those rules Failure. |
| A later repo change | You add the missing files and turn protection on. The webhook tells Minder, status becomes Success, and history keeps the earlier Failure. |
| GitHub alert | For a failed rule that supports alerts, Minder opens a Security Advisory on the repository. When the rule passes, Minder closes that advisory. |
| Vulnerable package | A second GitHub account opens a pull request that adds `lodash` 4.17.20. Minder flags the pull request. `request` 2.88.2 is on that same pull request as a deprecated package. Minder's rule asks [OSV](https://osv.dev/) about versions in the `package-lock.json` diff. A deprecation notice by itself is not a separate Minder result, and this lab adds no malware. |
| Wrong authorization | Your login is admin of your Minder project. A second GitHub user, invited as `viewer`, can read repositories and status. That viewer's `profile apply` and `provider enroll` are rejected. |

`alert: "on"` in `minder/profile.yaml` is what opens the GitHub advisory. `remediate: "off"` leaves the fix to you, so the first Failure stays visible.

`permissive_license` shows Failure or Success in the CLI. That rule type has no alert section, so a missing license does not open a GitHub advisory. The rules that do open one are `repo_visibility`, the four `branch_protection_*` rules, `dependabot_configured`, `secret_scanning`, and `pr_vulnerability_check`.

## Accounts

Use two GitHub accounts.

| Account | Who | Role in this lab |
| --- | --- | --- |
| A | `KakshiDEV56` | Owns the repo. Logs in to Minder first, so this user is admin of the Minder project. Creates the token Minder uses. |
| B | `NinjaX295`, email `aniteshk809@gmail.com` | Secondary experiment account. Invited as a write collaborator. Allowed to change `backend/` only. First joins the Minder project as `viewer`. |

Keep account A in your normal browser. Use a private window for account B, so the two GitHub sessions stay separate.

Minder stores the CLI login in `~/.config/minder/credentials.json`. A second `auth login` replaces that file. Section 11 saves account A's file before account B logs in.

## What is already true on this laptop

Checked on 21 Dec 2026:

- `http://127.0.0.1:8080/api/v1/health` does not connect. The Minder containers are not running.
- `server-config.yaml`, `.ssh/`, and `.secrets/` are missing from the Minder folder. Section 1 creates them.
- `bin/minder` and `config.yaml` are present.
- `ko` and `cloudflared` are not installed. Sections 2 and 3 install them.
- `minder.revvfi.xyz` does not resolve yet. Section 3 creates that DNS name.
- The lab folder is already cloned, and `main` matches GitHub.

## 1. Create the local Minder config

These files stay on this laptop. `server-config.yaml` is gitignored. Do not commit the webhook secret.

```bash
cd /home/ani/Documents/opensource/minder
cp -n config/server-config.yaml.example ./server-config.yaml
mkdir -p .ssh .secrets "$HOME/.cache/minder-gotmp" "$HOME/.cache/go-build"
openssl rand -base64 32 > .ssh/token_key_passphrase
chmod 644 .ssh/token_key_passphrase
touch flags-config.yaml
test -f config.yaml && echo 'config.yaml is present'
```

Open `server-config.yaml` and find the `webhook-config` block. Leave the example URL for now. Replace only the secret, so the public URL is not left with the example password:

```bash
openssl rand -hex 32
```

Copy that value into `webhook_secret`. You will put the public URLs in during section 4, after the tunnel answers.

The GitHub App fields can stay as the example values. This lab enrolls GitHub with a personal access token.

## 2. Build and start Minder

`ko` builds the server image. `yq` is already in `$HOME/go/bin`.

```bash
export PATH="$HOME/go/bin:$HOME/.local/bin:$PATH"
go install github.com/google/ko@v0.17.1
ko version
```

Build and start the stack. The first build takes several minutes.

```bash
cd /home/ani/Documents/opensource/minder
export PATH="$HOME/go/bin:$HOME/.local/bin:$PATH"
export GOTOOLCHAIN=auto
export TMPDIR="$HOME/.cache/minder-gotmp"
export GOTMPDIR="$HOME/.cache/minder-gotmp"
export GOCACHE="$HOME/.cache/go-build"
make run-docker
```

Wait until the dependency containers are healthy, then confirm the API:

```bash
docker ps --format '{{.Names}} {{.Status}}' | grep -E 'minder_server|postgres_container|nats|openfga|keycloak_container'
curl -sS http://127.0.0.1:8080/api/v1/health
curl -sS http://127.0.0.1:8080/api/v1/version
```

You want `{"status":"OK"}` and a version string. `minder_server` should say `Up`.

If it says `Restarting`, read the log:

```bash
docker logs minder_server --tail 40
```

| Log text | What to do |
| --- | --- |
| `lookup keycloak` or `connection refused` | Wait until Keycloak is healthy, then `docker start minder_server`. |
| `store not found` | `docker start minder_migrate_up`, then wait for `minder_server` to come back. OpenFGA keeps the permission store in memory, and a restart wipes it. |
| `webhook` URL or secret empty | The server refuses to start when those three webhook fields are empty. Section 1 copied the example file, which already fills them. |

An unauthenticated API call must be rejected:

```bash
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8080/api/v1/repositories
```

You should see `401`.

Later, if the laptop rebooted and the images already exist, start the existing containers in this order:

```bash
docker start postgres_container nats openfga keycloak_container
docker start minder_migrate_up
docker start minder_server
curl -sS http://127.0.0.1:8080/api/v1/health
```

Stop the stack with:

```bash
docker stop minder_server keycloak_container openfga nats postgres_container
```

## 3. Publish port 8080 at minder.revvfi.xyz

The tunnel is only for GitHub to call Minder. Publish HTTP port `8080`. Leave Keycloak on `http://localhost:8081`, the CLI on `127.0.0.1:8090`, metrics on `9090`, and Postgres on `5432`.

Leave Cloudflare Access off for `minder.revvfi.xyz`. GitHub's webhook call cannot complete a browser login.

Install `cloudflared` into your home directory:

```bash
mkdir -p "$HOME/.local/bin"
curl -fsSL -o "$HOME/.local/bin/cloudflared" \
  https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64
chmod +x "$HOME/.local/bin/cloudflared"
export PATH="$HOME/.local/bin:$PATH"
cloudflared --version
```

Log in to the Cloudflare account that owns `revvfi.xyz`:

```bash
cloudflared tunnel login
```

A browser opens. Pick the `revvfi.xyz` zone and authorize it. That writes `~/.cloudflared/cert.pem`.

Create the tunnel and point the subdomain at it:

```bash
cloudflared tunnel create minder-local
cloudflared tunnel route dns minder-local minder.revvfi.xyz
cloudflared tunnel list
```

`tunnel list` prints a tunnel id. The credentials file is `~/.cloudflared/<TUNNEL_ID>.json`. Write `~/.cloudflared/config.yml`, replacing `<TUNNEL_ID>` with that id:

```yaml
tunnel: <TUNNEL_ID>
credentials-file: /home/ani/.cloudflared/<TUNNEL_ID>.json

ingress:
  - hostname: minder.revvfi.xyz
    service: http://127.0.0.1:8080
  - service: http_status:404
```

Start the tunnel in its own terminal and leave that terminal open:

```bash
export PATH="$HOME/.local/bin:$PATH"
cloudflared tunnel run minder-local
```

In another terminal, wait until the public health check works. DNS can take a minute.

```bash
curl -sS https://minder.revvfi.xyz/api/v1/health
```

You should see `{"status":"OK"}`. If you see a Cloudflare error page, the tunnel process is not running or the ingress file points at the wrong port. If the name does not resolve, check Cloudflare and `1.1.1.1` before recreating the DNS route. On 21 Dec 2026 this laptop showed `DNS_PROBE_FINISHED_NXDOMAIN` while Cloudflare already had the record, because the ISP resolver was still caching the earlier missing name. That diagnosis is in [WORK_ARCHIVE.md](WORK_ARCHIVE.md).

## 4. Tell Minder the public webhook URL

GitHub can call Minder only after this config matches the tunnel. Edit `/home/ani/Documents/opensource/minder/server-config.yaml` so the webhook block is:

```yaml
webhook-config:
  external_webhook_url: "https://minder.revvfi.xyz/api/v1/webhook/github"
  external_ping_url: "https://minder.revvfi.xyz/api/v1/health"
  webhook_secret: "<the hex secret from section 1>"
```

Restart the server so it reads the file, then check both addresses:

```bash
docker restart minder_server
sleep 8
curl -sS http://127.0.0.1:8080/api/v1/health
curl -sS https://minder.revvfi.xyz/api/v1/health
```

Both must return `{"status":"OK"}`. Do this before you register the repository. Registration is when Minder creates the GitHub webhook, and it uses the URL in this file.

## 5. Connect GitHub login

Do this once. The browser login stays on this laptop. The callback is localhost, even though the webhook uses the tunnel.

**Step 1.** Signed in as account A, open https://github.com/settings/developers and create an OAuth App.

**Step 2.** Set the callback URL to exactly:

```text
http://localhost:8081/realms/stacklok/broker/github/endpoint
```

**Step 3.** Create a client secret. Copy the client id and the secret.

**Step 4.** Install that app into the local Keycloak. Run this in your own terminal, because the command needs a keyboard:

```bash
cd /home/ani/Documents/opensource/minder
make KC_GITHUB_CLIENT_ID=<client_id> KC_GITHUB_CLIENT_SECRET=<client_secret> github-login
```

**Step 5.** Log in as account A:

```bash
cd /home/ani/Documents/opensource/minder
./bin/minder auth login
./bin/minder auth whoami
```

The browser opens Keycloak on `localhost:8081`. Choose GitHub, authorize as `KakshiDEV56`, and return. `whoami` should show your user and a project. You are admin of that project.

## 6. Create the token Minder will use

On account A, create a classic personal access token at https://github.com/settings/tokens with these scopes:

- `repo`
- `admin:repo_hook`

`repo` lets Minder read the repository, read branch protection, and open or close Security Advisories. `admin:repo_hook` lets Minder create the webhook.

A fine-grained token needs the same abilities: Contents, Webhooks, Administration or branch protection read, and Repository security advisories read and write.

Keep the token out of the lab folder. The enroll command is the only place it goes. Minder stores it encrypted.

Confirm the repository on GitHub is public, and that `main` has no root `LICENSE`, no `.github/dependabot.yml`, and no `package-lock.json`. Those absences are what the first evaluation flags.

## 7. Enroll GitHub and register the repository

The tunnel from section 3 must still be running.

`KakshiDEV56` is a user account, not an organization. Do not pass `--owner KakshiDEV56`. That flag makes Minder list organization repositories, and GitHub answers `404`.

If the repository is private, this local project also has to allow private repositories. Minder hides private repositories unless the project has the `private_repositories_enabled` entitlement. Without that row, `repo register` prints `No repositories registered`.

```bash
cd /home/ani/Documents/opensource/minder
./bin/minder provider enroll \
  --class github \
  --name github \
  --token YOUR_TOKEN
./bin/minder provider get --name github
./bin/minder repo register --provider github --name KakshiDEV56/minder_experiments
./bin/minder repo get --name KakshiDEV56/minder_experiments
```

`repo get` should show the repository and default branch `main`.

Then open the repository on GitHub: **Settings → Webhooks**. Minder should have added a webhook whose Payload URL starts with:

```text
https://minder.revvfi.xyz/api/v1/webhook/github/github/
```

Open that webhook, then **Recent Deliveries**. The `ping` delivery should be `200`. That ping is GitHub calling `https://minder.revvfi.xyz/api/v1/health`.

If the Payload URL still says `example.com`, the server was registered before section 4. Fix the config, restart `minder_server`, then register again only after you remove the old registration:

```bash
./bin/minder repo delete --name KakshiDEV56/minder_experiments
./bin/minder repo register --provider github --name KakshiDEV56/minder_experiments
```

If registration fails while creating the hook, the token is missing `admin:repo_hook`, or the public health URL is down.

## 8. Apply the rule types and the profile

The profile refers to rule types published by Minder. Clone them once:

```bash
git clone --depth 1 https://github.com/mindersec/minder-rules-and-profiles.git \
  /home/ani/Documents/opensource/minder-rules-and-profiles
```

The license rule reads the SPDX list through a data source. Apply that first:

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
./bin/minder profile status list --name minder-experiments --detailed
./bin/minder history list
```

## 9. Read the first flags and the GitHub alerts

Expected rows for `KakshiDEV56/minder_experiments`:

| Rule | Expected | Why |
| --- | --- | --- |
| `repo_visibility` | Success | The repository is public, which is what the profile asks for. |
| `branch_protection_enabled` | Failure | `main` has no classic branch protection. |
| `branch_protection_require_pull_requests` | Failure | Same missing protection. |
| `branch_protection_allow_force_pushes` | Failure | Same missing protection. |
| `branch_protection_allow_deletions` | Failure | Same missing protection. |
| `npm_dependabot` | Failure | `package.json` exists and `.github/dependabot.yml` does not. |
| `permissive_license` | Failure | GitHub has no license file to identify. |
| `secret_scanning` | Failure, or Error | Off means Failure. A token that cannot answer means Error. |
| `pr_vulnerability_check` | No row yet | There is no pull request yet. |

Status is the latest result. History is every evaluation.

Then open the repository on GitHub and go to **Security → Advisories**. For each failed rule that supports alerts, you should see an advisory whose name looks like:

```text
minder: profile minder-experiments failed with rule branch_protection_enabled
```

Look for the same pattern for `npm_dependabot` and `secret_scanning`. `repo_visibility` passed, so it should not open an advisory. `permissive_license` failed in the CLI and does not open an advisory.

If the CLI shows Failure and the advisory is missing, read the server log. The usual cause is a token that cannot write repository security advisories. A fine-grained token needs **Repository security advisories: Read and write**.

```bash
docker logs minder_server --tail 80
```

If a row is Error, the same log shows the GitHub response.

## 10. Change the repository and watch the alert close

The tunnel must still be running. After each change, wait for the webhook delivery, then read status again. `repo reconcile` is the fallback if a delivery failed.

Do these steps in this order. License, Dependabot, and documentation have to land on `main` before `main` requires a pull request. After that protection is saved, a direct push to `main` is rejected.

### License and Dependabot

Account A commits these. The author override matches the first commit on this repo. It does not change your saved git config.

```bash
cd /home/ani/Documents/opensource/minder_experiments
mkdir -p .github
cp lab/fixes/LICENSE LICENSE
cp lab/fixes/dependabot.yml .github/dependabot.yml
git add LICENSE .github/dependabot.yml
git -c user.name='Anitesh' -c user.email='kanitesh427@gmail.com' \
  commit -m "Add license and Dependabot config"
git push
```

On GitHub, open **Settings → Webhooks → Recent Deliveries**. You should see a `push` delivery with status `200`.

GitHub takes a short time to classify `LICENSE` as MIT. Then:

```bash
cd /home/ani/Documents/opensource/minder
./bin/minder profile status list --name minder-experiments --detailed
./bin/minder history list
```

`npm_dependabot` and `permissive_license` should be Success. History still has the earlier Failure. On the Security Advisories page, the `npm_dependabot` advisory should be closed. There is no license advisory to close.

If status did not change, pull the repository again and re-read status:

```bash
./bin/minder repo reconcile --name KakshiDEV56/minder_experiments
./bin/minder profile status list --name minder-experiments --detailed
```

### Secret scanning

On the public repository, turn secret scanning on:

**Settings → Code security → Secret scanning → Enable**

Or, with a token that can administer the repository:

```bash
curl -X PATCH \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Accept: application/vnd.github+json" \
  https://api.github.com/repos/KakshiDEV56/minder_experiments \
  -d '{"security_and_analysis":{"secret_scanning":{"status":"enabled"}}}'
```

Then re-read Minder status. `secret_scanning` should become Success.

### Create the backend and frontend branches

These branches start from the protected-to-be `main`. Create them before the protection rule, or push them as the owner while branch creation is still allowed.

```bash
cd /home/ani/Documents/opensource/minder_experiments
git checkout main
git pull
git push origin main:backend
git push origin main:frontend
```

`backend` is the branch for `backend/` work. `frontend` is the branch for `frontend/` work. Neither branch is the default branch. Minder's branch-protection rules in `minder/profile.yaml` watch `main`.

### Protect main, backend, and frontend

This repository belongs to the user `KakshiDEV56`, not to an organization. GitHub's "restrict who can push" list is available only on organization-owned repositories. On this personal repository, owner-only write access comes from collaborator access: right now `KakshiDEV56` is the only collaborator, and that account is the only one that can push.

Protect each of `main`, `backend`, and `frontend` with a classic branch protection rule:

- Require a pull request before merging
- Require 1 approving review
- Include administrators, so the owner also cannot bypass the rule
- Leave "Allow force pushes" off
- Leave "Allow deletions" off
- Leave push restrictions unset

In the GitHub repository open **Settings → Branches → Add branch protection rule**. Set the branch name pattern to `main`, then repeat for `backend` and `frontend`.

Minder reads GitHub's branch protection API. A repository ruleset is a different GitHub feature. Saving only a ruleset can leave that API empty, and the four branch rules stay Failure.

The repository is public, so a free personal account can save this classic branch protection rule.

If GitHub saved the rule on `main`, the webhook should deliver a `branch_protection_rule` event. Then:

```bash
cd /home/ani/Documents/opensource/minder
./bin/minder profile status list --name minder-experiments --detailed
```

The four branch-protection rows should be Success, and those advisories should close.

With "Require a pull request before merging" saved, a direct push to `main` is rejected by GitHub. That rejection is GitHub's control. Minder's job is to notice whether the protection exists.

### Open a pull request from the owner account

After `main` requires a pull request, open the vulnerable-dependency pull request from account A. This checks what Minder does when the pull request author is the same GitHub identity as the enrolled token.

```bash
cd /home/ani/Documents/opensource/minder_experiments
git checkout main
git pull
git checkout -b add-vulnerable-dep
cp lab/pr/package.json package.json
cp lab/pr/package-lock.json package-lock.json
git add package.json package-lock.json
git -c user.name='Anitesh' -c user.email='kanitesh427@gmail.com' \
  commit -m "Add a dependency with a known advisory"
git push -u origin add-vulnerable-dep
```

Open a pull request from `add-vulnerable-dep` into `main`. Leave it open.

The tunnel must be running. **Settings → Webhooks → Recent Deliveries** should show a `pull_request` delivery with status `200`.

```bash
cd /home/ani/Documents/opensource/minder
./bin/minder entity list --type pull_request
./bin/minder profile status list --name minder-experiments --detailed
```

`pr_vulnerability_check` should be Failure and should name `lodash`. Because this pull request was opened by the same account Minder uses, a later `review` action can comment and cannot request changes. Section 12 is the second-account version of this check.

## 10a. Secondary account, backend-only changes, and a separate git identity

Account B is `NinjaX295`. The invitation is already sent, with write access:

```text
https://github.com/KakshiDEV56/minder_experiments/invitations
```

Sign in as `NinjaX295` and accept it. Until that account accepts, it cannot push.

This repository is a personal public repository. GitHub cannot grant folder-only collaborator permission here. A push ruleset that blocks `frontend/` is rejected with `Source public repos cannot have push rules` and `Source only org-owned repos can have push rules`. Write access on GitHub is repository-wide.

The lab therefore uses three controls together:

1. `NinjaX295` is a write collaborator, so the account can push a topic branch and open a pull request.
2. `.github/CODEOWNERS` names `@KakshiDEV56` for every path. `/backend/` also names `@NinjaX295`.
3. The `backend-only-collaborator` check fails a pull request opened by `NinjaX295` when any changed file is outside `backend/`.

A rightful change edits only `backend/server.js`. A wrong change edits `frontend/app.js`, or any file outside `backend/`. GitHub can still receive the wrong branch push, because folder permissions are not available. The pull request check is what marks that wrong change. Minder does not decide folder permission. Minder evaluates the repository and the pull request after GitHub accepts the event. A backend-only pull request can still pass the current profile if it adds no vulnerable lockfile change. A pull request that adds `lodash` 4.17.20 is the Minder Failure case from section 12.

`main`, `backend`, and `frontend` stay protected. `NinjaX295` cannot push those branches directly. The account pushes a topic branch, then opens a pull request.

### Separate git identity for NinjaX295

Do not change the laptop git config. The owner identity stays `KakshiDEV56`. The secondary clone and wrapper are:

- Clone: `/home/ani/Documents/opensource/minder_experiments_ninjax`
- Wrapper: `/home/ani/Documents/opensource/ninjax-git`

The wrapper sets the commit author and committer to `NinjaX295 <aniteshk809@gmail.com>` for that one command.

```bash
cd /home/ani/Documents/opensource/minder_experiments_ninjax
/home/ani/Documents/opensource/ninjax-git status
/home/ani/Documents/opensource/ninjax-git checkout -b ninjax-backend-ok
```

The `NinjaX295` SSH host on this laptop is `github.com-ninjax`. After the invitation was accepted, that account pushed both experiment branches.

### What Minder did

Backend change, `ninjax-backend-change`, commit `c94c181`, file `backend/server.js`:

- GitHub recorded the author as `NinjaX295`.
- The webhook `push` delivery returned `200`.
- Minder re-evaluated the repository and stayed Success.
- No pull request was opened, so `entity list --type pull_request` stayed empty.

Frontend change, `ninjax-frontend-change`, commit `1e30668`, file `frontend/app.js`:

- GitHub recorded the author as `NinjaX295`.
- The webhook `push` delivery returned `200`.
- Minder re-evaluated the repository and stayed Success.
- No pull request entity was created.
- Minder did not mark the frontend edit as Failure. The current profile does not check folder permission.

The owner token cannot open the pull requests. GitHub returns `403` and asks for `pull_requests=write`. Until a pull request exists, Minder has no pull-request row to evaluate. The backend-only check also has to be on `main` before it can fail a `NinjaX295` frontend pull request.

## 11. Stop the viewer from changing policy

Create account B on GitHub yourself. Open a private browser window and sign in as account B.

Save account A's Minder login, because the next login replaces it:

```bash
cp ~/.config/minder/credentials.json ~/minder-admin.credentials.json
```

In the Minder directory, log in as account B:

```bash
cd /home/ani/Documents/opensource/minder
./bin/minder auth login
./bin/minder auth whoami
```

Use the private window and authorize GitHub as account B. This creates account B's own Minder user. It does not add that user to account A's project.

Put account A's login back, then invite account B. Use the email address on account B's GitHub account.

```bash
cp ~/minder-admin.credentials.json ~/.config/minder/credentials.json
cd /home/ani/Documents/opensource/minder
./bin/minder auth whoami
./bin/minder project role grant --email SECOND_GITHUB_EMAIL --role viewer
./bin/minder project role grant list
```

`whoami` should be account A again. Local Minder does not send the invite email. The CLI prints the invite code.

Log in as account B again, accept the invite, and try the commands a viewer must not be allowed to run:

```bash
cd /home/ani/Documents/opensource/minder
./bin/minder auth login
./bin/minder auth invite accept --code INVITE_CODE
./bin/minder repo list
./bin/minder profile status list --name minder-experiments --detailed
./bin/minder profile apply -f /home/ani/Documents/opensource/minder_experiments/minder/profile.yaml
./bin/minder provider enroll --class github --name github --token YOUR_TOKEN
```

`repo list` and `profile status` succeed. `profile apply` and `provider enroll` are rejected. That rejection is Minder refusing the wrong role.

Put account A's login back before the next section:

```bash
cp ~/minder-admin.credentials.json ~/.config/minder/credentials.json
cd /home/ani/Documents/opensource/minder
./bin/minder auth whoami
```

## 12. Have account B open the vulnerable pull request

The pull request adds two packages:

- `lodash` 4.17.20. OSV lists an advisory for this version. The fixed release is 4.17.21. Minder reads the version from the `package-lock.json` diff.
- `request` 2.88.2. This package is deprecated. Minder reports it only when OSV has an advisory for that version.

Do not run `npm install` for this check. The flag comes from the lockfile.

Account B needs permission to push a branch. On account A, open the repository **Settings → Collaborators**, invite account B, and give Write access. Account B accepts that GitHub invite in the private window.

The profile currently uses `action: profile_only`. A failed pull-request check then shows up in Minder status and, because the rule supports alerts, as a Security Advisory. It does not comment on the pull request. Leave `profile_only` for the first run.

Account B creates the branch. Use account B's own git identity for this commit.

```bash
cd /home/ani/Documents/opensource/minder_experiments
git checkout main
git pull
git checkout -b add-vulnerable-dep
cp lab/pr/package.json package.json
cp lab/pr/package-lock.json package-lock.json
git add package.json package-lock.json
git commit -m "Add a dependency with a known advisory"
git push -u origin add-vulnerable-dep
```

The push has to authenticate as account B. If this laptop's SSH key belongs to account A, do this push from a clone where account B is signed in, or open the pull request from GitHub's web editor while signed in as account B.

On GitHub, signed in as account B, open a pull request from `add-vulnerable-dep` into `main`. Leave it open. Note the pull request number.

The tunnel must be running. On GitHub, **Settings → Webhooks → Recent Deliveries** should show a `pull_request` delivery with status `200`.

Then, with account A's Minder login:

```bash
cd /home/ani/Documents/opensource/minder
./bin/minder entity list --type pull_request
./bin/minder profile status list --name minder-experiments --detailed
./bin/minder history list
```

The pull request should be listed as `KakshiDEV56/minder_experiments/<NUMBER>`. `pr_vulnerability_check` on that pull request should be Failure, and the detail should name `lodash`. The Security Advisories page should show a new Minder advisory for that failed rule.

If the pull request is missing from `entity list`, the webhook did not arrive. Register it by hand, apply the profile again, and re-read status:

```bash
./bin/minder entity register \
  --provider github \
  --type pull_request \
  --property name=KakshiDEV56/minder_experiments/NUMBER
./bin/minder profile apply -f /home/ani/Documents/opensource/minder_experiments/minder/profile.yaml
./bin/minder profile status list --name minder-experiments --detailed
```

The evaluation calls `https://api.osv.dev`, so this laptop needs outbound internet for that step.

### Optional: make Minder comment on the pull request

Do this only after you have seen the Failure above. Edit `minder/profile.yaml` and change the pull-request action from `profile_only` to `comment`. Then, as account A:

```bash
cd /home/ani/Documents/opensource/minder
./bin/minder profile apply -f /home/ani/Documents/opensource/minder_experiments/minder/profile.yaml
```

Minder comments on the open pull request. A `review` action can request changes only when the pull request author is a different GitHub identity from the token Minder enrolled. Account B opened this pull request, and account A's token is the Minder identity, so `review` can request changes here. If account A had opened the pull request, Minder would comment and would not request changes.

## 13. What to look at when a step fails

| What you see | What to check |
| --- | --- |
| Public health URL fails | The `cloudflared tunnel run` terminal is still open, and local `http://127.0.0.1:8080/api/v1/health` still returns OK. |
| Webhook delivery is not 200 | Public health, the webhook secret in `server-config.yaml`, and `docker logs minder_server --tail 80`. |
| CLI talks to Custcodian | The command was not run from `/home/ani/Documents/opensource/minder`. |
| `auth login` cannot finish | Section 5, and the OAuth callback URL. |
| Branch rules stay Failure after you saved a ruleset | Save a classic branch protection rule. |
| Pull request rule never runs | The `pull_request` delivery, then the manual `entity register` fallback in section 12. |
| Advisory missing while status is Failure | The enrolled token, and the server log. `permissive_license` never creates an advisory. |

## 14. Files in this folder

| Path | Role |
| --- | --- |
| `frontend/` | Static page. Open `index.html` in a browser if you want to see it. Minder does not need it. |
| `backend/server.js` | Optional. `node backend/server.js` answers on `http://127.0.0.1:3001`. Minder does not need it. |
| `package.json` | Present so the Dependabot rule runs. `main` starts with no dependencies. |
| `minder/profile.yaml` | The policy. Alert on, remediate off, pull-request action `profile_only`. |
| `lab/fixes/LICENSE` | Copy to the repo root to clear `permissive_license`. |
| `lab/fixes/dependabot.yml` | Copy to `.github/dependabot.yml` to clear `npm_dependabot`. |
| `lab/pr/package.json` | Pull-request copy of the manifest. |
| `lab/pr/package-lock.json` | The file the vulnerability rule parses. |
| `.github/CODEOWNERS` | Owner for every path. `backend/` also lists `NinjaX295`. |
| `.github/workflows/backend-only-collaborator.yml` | Fails a `NinjaX295` pull request that changes a file outside `backend/`. |

## 15. Limits

- Live updates need the tunnel process and `minder_server` both running. If either stops, use `repo reconcile` for repository rules and `entity register` for a pull request.
- `secret_scanning` stays Failure until it is turned on in the repository settings. The Failure, and its advisory, are still the flag.
- Classic branch protection and repository security advisories are available on this public repository.
- The profile does not auto-fix. After you have seen the Failures, you can set `remediate` to `"on"` and apply the profile again if you want Minder to try the fix.
- Stop the tunnel with Ctrl-C in its terminal when you are done. Stop Minder with the `docker stop` command in section 2.

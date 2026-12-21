# Work archive

Notes from setting up local Minder and the Cloudflare tunnel for `minder_experiments`. This file records what happened. The step-by-step runbook is [LAB.md](LAB.md).

## 21 Dec 2026 — GitHub provider token was not saved

`./bin/minder provider enroll --class github --token ...` created the provider `github`, then failed with `Error storing token`. The server log said `invalid token provided: invalid credential type: string`.

`./bin/minder repo register --provider github --name KakshiDEV56/minder_experiments` then failed with `cannot list repositories for providers: [github]`, because that provider had no saved token.

The Minder login was already working. The token in `PAT.txt` was not rejected by GitHub. The server passed the token to the GitHub credential checker as plain text, and that checker accepts only a wrapped OAuth token. The full flow is in [GITHUB_PROVIDER_TOKEN.md](GITHUB_PROVIDER_TOKEN.md).

The local server was later changed to wrap that token, rebuilt, and enrolled again without `--owner`. The token saved. Registration then needed one more local change: project `kakshidev56` had to be allowed to use private repositories. After that, `KakshiDEV56/minder_experiments` registered and the webhook ping returned `200`.

## 21 Dec 2026 — Private repository was filtered out

After the token saved, `repo register --provider github --name KakshiDEV56/minder_experiments` printed `No repositories registered`.

The server log showed GitHub listing succeeding, then `feature disabled for project` for `private_repositories_enabled`, then `filtering out private repositories`. The lab repository is private, so Minder dropped it before registration.

Enabling that entitlement for project `kakshidev56` made the next register succeed. `--owner KakshiDEV56` must stay off: that account is a user, and the owner flag makes Minder call the organization repository API, which returns `404`.

## 21 Dec 2026 — Repository made public

`KakshiDEV56/minder_experiments` was changed from private to public so the free GitHub plan could use branch protection and repository security advisories. The webhook delivered `repository` `publicized` with `200`. Branch protection then evaluated as Failure because `main` is unprotected, which is the lab's expected first result.

The profile still asked for `visibility: private`, so `repo_visibility` failed after the change. The lab profile now asks for `public`.

Alert creation still failed with `403 Resource not accessible by personal access token`. Listing advisories succeeded. The fine-grained token can read the public repository, and it cannot create security advisories until **Repository security advisories** is set to read and write.

## 21 Dec 2026 — Next repository controls

The next lab steps are written in [LAB.md](LAB.md) section 10. They add the license and Dependabot file, turn secret scanning on, create `backend` and `frontend`, protect `main`, `backend`, and `frontend`, and open a pull request from the owner account.

This repository is owned by the user `KakshiDEV56`. GitHub accepts a push-restriction list only on organization-owned repositories. Owner-only write access on this personal repository is the collaborator list: `KakshiDEV56` is currently the only account that can push.

## 21 Dec 2026 — Secondary account NinjaX295

`NinjaX295` exists on GitHub. A write invitation was created for `KakshiDEV56/minder_experiments`. The account has to accept it while signed in as `NinjaX295`.

Folder-only access is not available on this personal public repository. A push ruleset was rejected: public repos cannot have push rules, and only organization-owned repos can have push rules. The substitute is `CODEOWNERS` plus the `backend-only-collaborator` pull request check, which fails when `NinjaX295` changes a file outside `backend/`.

The secondary git identity is the wrapper `/home/ani/Documents/opensource/ninjax-git` and the clone `/home/ani/Documents/opensource/minder_experiments_ninjax`. It sets `NinjaX295 <aniteshk809@gmail.com>` without changing the laptop git config. After the SSH key was added and the invitation was accepted, pushes from that clone authenticated as `NinjaX295`.

## 21 Dec 2026 — NinjaX295 backend change, then frontend change

`NinjaX295` accepted write access. Two commits were pushed from that account.

Backend change, the allowed path:

- Branch `ninjax-backend-change`
- Commit `c94c181`
- Author and GitHub login `NinjaX295 <aniteshk809@gmail.com>`
- File changed: `backend/server.js`
- Webhook `create` and `push` deliveries returned `200`

Minder received those webhooks and re-evaluated the repository at `2026-12-21T08:52:28Z`. Profile `minder-experiments` stayed Success. `entity list --type pull_request` stayed empty, because no pull request was opened. The owner token cannot create pull requests: GitHub returned `403 Resource not accessible by personal access token`, and the missing permission is `pull_requests=write`.

Frontend change, the path this collaborator should not use:

- Branch `ninjax-frontend-change`
- Commit `1e30668`
- Author and GitHub login `NinjaX295 <aniteshk809@gmail.com>`
- File changed: `frontend/app.js`
- Webhook `create` and `push` deliveries returned `200`

Minder again re-evaluated the repository, at `2026-12-21T08:53:07Z`. Profile status stayed Success. No pull request entity was created. Minder did not treat the frontend edit as a Failure. The current profile checks repository settings and pull-request dependencies. It does not check which folder a collaborator changed.

The backend-only GitHub check is still only on `lab-backend-access`, not on `main`, so it did not run for these pushes.

## 21 Dec 2026 — `minder.revvfi.xyz` showed `DNS_PROBE_FINISHED_NXDOMAIN`

### What we were doing

Local Minder was running on this laptop. Port `8080` was published through a Cloudflare tunnel so GitHub could reach it at `https://minder.revvfi.xyz`.

The tunnel pieces that were already in place:

- `cloudflared` 2026.12.2, installed at `/home/ani/.local/bin/cloudflared`
- Tunnel name `minder-local`, id `679f25c2-d866-4acc-9d11-b4d70f603416`
- `~/.cloudflared/config.yml` sending `minder.revvfi.xyz` to `http://127.0.0.1:8080`
- `cloudflared tunnel run minder-local` running, with connections at `bom08`, `bom09`, and `del01`
- Minder webhook URL set in `/home/ani/Documents/opensource/minder/server-config.yaml` to `https://minder.revvfi.xyz/api/v1/webhook/github`

### What the browser showed

Opening `https://minder.revvfi.xyz` failed with:

```text
This site can't be reached
Check if there is a typo in minder.revvfi.xyz.
DNS_PROBE_FINISHED_NXDOMAIN
```

`NXDOMAIN` means the DNS resolver answered that the name does not exist. That is a DNS answer. It is not a tunnel error and not a Minder error.

### What was actually true

The Cloudflare record and the tunnel were already working. The failure was only on this laptop's DNS path.

| Check | Result at the time of the failure |
| --- | --- |
| `dig @houston.ns.cloudflare.com minder.revvfi.xyz A` | `NOERROR`, addresses `172.67.187.71` and `104.21.80.218` |
| `dig @1.1.1.1 minder.revvfi.xyz A` | Same two addresses |
| `dig @8.8.8.8 minder.revvfi.xyz A` | Same two addresses |
| `curl --resolve minder.revvfi.xyz:443:104.21.80.218 https://minder.revvfi.xyz/api/v1/health` | `{"status":"OK"}` |
| `curl http://127.0.0.1:8080/api/v1/health` | `{"status":"OK"}` |
| Laptop resolver `127.0.0.53` | `NXDOMAIN` |
| ISP DNS `10.193.187.205` | `NXDOMAIN` |
| ISP DNS `2401:4900:80cc:e0da::34` | `NXDOMAIN` |
| `curl https://minder.revvfi.xyz/api/v1/health` | `Could not resolve host` |

This laptop uses `systemd-resolved`. `/etc/resolv.conf` points at the local stub `127.0.0.53`. That stub forwards to the Wi-Fi DNS servers from the connection `oldmonk180ml`: `10.193.187.205` and `2401:4900:80cc:e0da::34`. The browser uses that same path, so it showed `DNS_PROBE_FINISHED_NXDOMAIN`.

The zone `revvfi.xyz` is on Cloudflare nameservers `houston.ns.cloudflare.com` and `lisa.ns.cloudflare.com`. Its SOA negative-cache time is 1800 seconds. An earlier lookup, made before the `minder` record existed, had been cached as "this name does not exist." The ISP resolvers kept returning that cached answer after Cloudflare had already published the record.

`resolvectl flush-caches` did not fix it. The local cache was cleared, and the next lookup asked the ISP again. The ISP still answered `NXDOMAIN`.

### How it cleared

No DNS setting on the laptop was changed. A later check, about two minutes after the diagnosis, showed the ISP cache had expired:

- `dig @10.193.187.205 minder.revvfi.xyz A` returned `NOERROR`
- `dig @127.0.0.53 minder.revvfi.xyz A` returned the Cloudflare addresses
- `https://minder.revvfi.xyz/api/v1/health` returned `{"status":"OK"}`

If the browser still shows the old error after the laptop resolver is fixed, the browser has its own DNS cache. A private window, or clearing the host cache, drops that leftover failure.

### How to tell this apart next time

Use these checks in order. Stop when one of them explains the failure.

1. Confirm Minder itself is up:

```bash
curl -sS http://127.0.0.1:8080/api/v1/health
```

2. Ask Cloudflare and a public resolver, not the laptop resolver:

```bash
dig @houston.ns.cloudflare.com minder.revvfi.xyz A
dig @1.1.1.1 minder.revvfi.xyz A
```

3. If those return addresses, test the tunnel without using the laptop DNS:

```bash
curl -sS --resolve minder.revvfi.xyz:443:104.21.80.218 https://minder.revvfi.xyz/api/v1/health
```

`{"status":"OK"}` means the tunnel and Minder are fine.

4. Ask the resolver the browser actually uses:

```bash
dig @127.0.0.53 minder.revvfi.xyz A
dig @10.193.187.205 minder.revvfi.xyz A
```

If step 2 succeeds and step 4 returns `NXDOMAIN`, the laptop is seeing a stale ISP cache. Wait for that cache to expire. Flushing only the local stub does not clear the ISP cache.

5. If step 2 itself returns `NXDOMAIN`, the Cloudflare DNS route is missing. Then recreate it:

```bash
cloudflared tunnel route dns minder-local minder.revvfi.xyz
```

### What this was not

- The hostname spelling was correct.
- The tunnel process was running.
- `keycloak_config` and `minder_migrate_up` showing `Exited (0)` was unrelated. Those two containers are one-shot setup jobs. Exit code 0 means they finished. `minder_server` stayed up, and local health stayed `{"status":"OK"}`.

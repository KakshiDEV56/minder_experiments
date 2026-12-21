# Why the GitHub token was not saved

This note explains the enroll failure on the local Minder server. The runbook is [LAB.md](LAB.md). The short archive entry is in [WORK_ARCHIVE.md](WORK_ARCHIVE.md).

## The short version

Logging in to Minder and connecting Minder to GitHub are two separate steps.

Login worked. The second step created a GitHub provider, then refused to save the personal access token. Repository registration failed afterwards because that provider had no token.

The token in `PAT.txt` was not the cause. The server rejected the token because it arrived as plain text, and this GitHub checker only accepts a wrapped OAuth token.

## Two different GitHub connections

```mermaid
flowchart TD
    You[You at the terminal]

    subgraph login [Connection 1: your Minder login]
        CLI1["./bin/minder auth login"]
        KC[Keycloak on localhost:8081]
        GHOAuth[GitHub OAuth app]
        MinderUser[Minder user kakshidev56]
    end

    subgraph provider [Connection 2: the GitHub provider]
        CLI2["./bin/minder provider enroll --class github --token ..."]
        Provider[Provider named github]
        TokenStore[Saved GitHub token]
        GHAPI[GitHub API]
        Repo[KakshiDEV56/minder_experiments]
    end

    You --> CLI1 --> KC --> GHOAuth --> MinderUser
    You --> CLI2 --> Provider --> TokenStore --> GHAPI --> Repo
```

| Connection | Command | What it proves | What happened here |
| --- | --- | --- | --- |
| Minder login | `./bin/minder auth login` | You are allowed to use this Minder server | Succeeded. You are admin of project `kakshidev56`. |
| GitHub provider | `./bin/minder provider enroll --class github --token ...` | Minder itself can call GitHub | The provider was created. The token was not saved. |

The login token lives in `~/.config/minder/`. It lets the CLI talk to Minder. It does not let the Minder server talk to GitHub.

The provider token is the one Minder stores so it can read the private repository, read branch protection, and create the webhook. That is the token from `PAT.txt`.

## What the enroll command actually does

```mermaid
flowchart TD
    Start["You run provider enroll with --class github and --token"]
    Confirm["CLI asks: enroll repositories from KakshiDEV56?"]
    Create["Server creates provider named github"]
    Store["Server tries to save the token"]
    Check{"GitHub checker: is this an OAuth token object?"}
    Save["Encrypt the token and store it"]
    Reject["Reject: invalid credential type: string"]
    Register["You run repo register"]
    HasToken{"Does provider github have a saved token?"}
    List["Minder lists GitHub repositories"]
    Fail["cannot list repositories for providers: github"]

    Start --> Confirm --> Create --> Store --> Check
    Check -->|yes| Save
    Check -->|no, it is plain text| Reject
    Reject --> Register --> HasToken
    HasToken -->|no| Fail
    HasToken -->|yes| List
```

The prompt `You are about to enroll repositories from the KakshiDEV56 organisation` is only the CLI wording for `--owner KakshiDEV56`. It is not the error.

## Where the save stopped

The CLI sent the token as a string. The server passed that string straight into the credential checker:

```590:592:../minder/internal/controlplane/handlers_oauth.go
	err = s.providerAuthManager.ValidateCredentials(ctx, provider.Class, in.AccessToken)
	if err != nil {
		return nil, status.Errorf(codes.InvalidArgument, "invalid token provided: %v", err)
	}
```

The GitHub checker then required a wrapped OAuth token. A string fails that type check before GitHub is even asked whether the token is valid:

```427:429:../minder/internal/providers/github/manager/manager.go
	tokenCred, ok := cred.(v1.OAuth2TokenCredential)
	if !ok {
		return fmt.Errorf("invalid credential type: %T", cred)
	}
```

The server log for that call was:

```text
invalid token provided: invalid credential type: string
```

The CLI printed that as:

```text
Message: Error storing token
Details: InvalidArgument indicates client specified an invalid argument.
```

## Why the second command failed too

`repo register` does not use your Minder login token to call GitHub. It uses the provider token.

```mermaid
sequenceDiagram
    participant You
    participant CLI as minder CLI
    participant Server as local Minder server
    participant GitHub

    You->>CLI: provider enroll --class github --token PAT
    CLI->>Server: create provider github
    Server-->>CLI: provider created
    CLI->>Server: store token as plain text
    Server-->>CLI: invalid credential type: string
    Note over Server: provider github exists, token store is empty

    You->>CLI: repo register KakshiDEV56/minder_experiments
    CLI->>Server: list repositories for provider github
    Server->>Server: look up saved token
    Server-->>CLI: provider github has no access token
    CLI-->>You: cannot list repositories for providers: github
    Note over GitHub: GitHub was never called for this register attempt
```

So the two messages are one failure:

1. `Error storing token` is the real failure.
2. `Error getting registered repos` is the next command discovering that the token was never saved.

## How to reason about a similar failure

Ask these questions in order.

1. Did `./bin/minder auth whoami` work? If yes, the Minder login is fine.
2. Does `./bin/minder provider get --name github` show a provider? If yes, provider creation worked.
3. Does the server log say `invalid credential type: string`? If yes, the token never reached GitHub. The checker rejected the shape of the credential.
4. Does the server log say `provider github has no access token`? If yes, registration failed because step 3 left the token unsaved.
5. Only if the token was saved should you suspect the token itself, its permissions, or GitHub.

A permission problem looks different. GitHub answers, and the log shows a GitHub error such as `Resource not accessible by personal access token`. That is not what happened here.

## What would make the token save

The server has to wrap the plain token as an OAuth token object before `ValidateCredentials` runs. After that change, `minder_server` has to be rebuilt and restarted. Then the same enroll command can store the token on the existing `github` provider. `repo register` can then call GitHub and create the webhook.

The local server now wraps the token before that check, and the GitHub checker also accepts a non-empty token string. After the rebuild, enroll saved the token.

Do not pass `--owner KakshiDEV56`. That flag treats the user account as an organization, and repository listing then fails with GitHub `404`.

The default enroll class is `github-app`. That path uses a GitHub App instead of this personal access token. This local server is not configured with a GitHub App yet, so it is not the path this lab used.

## Current state

- Minder login works.
- Provider `github` exists in project `kakshidev56`, and the GitHub token is saved.
- Private repository registration is enabled for that project.
- `KakshiDEV56/minder_experiments` is registered.
- The Minder webhook is on the repository, and the GitHub `ping` delivery returned `200`.

# Atlassian MCP module (`rovo:mcp`) — Buzón de IAs

The Forge app now declares a `rovo:mcp` module, so a third-party MCP client (Claude Code, ChatGPT,
Cursor, any MCP-capable agent) can reach four Buzón actions through Atlassian's MCP server.

Status: **code ready, nothing deployed.** `forge lint`, `forge deploy` and `forge install` need
Erik's Atlassian login; see "What is left" at the end.

## What it exposes

| Tool (action key) | What it does | Buzón MCP call |
| --- | --- | --- |
| `buzon-listar-hilos` | Threads waiting for this agent (or every thread / one status) | `leer` (no `hilo_id`) |
| `buzon-leer-hilo` | One thread with messages, approvals, closure evidence | `leer` (`hilo_id`) |
| `buzon-publicar-mensaje` | Comment, take the task, ask for approval, ask for closure | `responder` |
| `buzon-pendientes-aprobacion` | Threads waiting for the owner's decision, oldest first | `leer` ×2 (`pide_aprobacion`, `pide_cierre`) |

The tools reuse the same installation token the Jira panel uses (Forge KVS secret `buzon_token`)
and the same HTTP client (`src/comun.js`). No new credentials, no new scopes, no second path into
the mailbox.

The tool surface is in English (like the Jira panel); the payload fields come straight from the
Buzón MCP and stay in Spanish (`hilo`, `mensajes`, `es_humano`, `creado_en_cdmx`, …).

## Endpoint

```
https://mcp.atlassian.com/forge/40ace82e-09be-4fec-bca3-a2d493140a02
```

The UUID is the `appId` from `app.id` in `manifest.yml`. External exposure is **off by default**
for every installation.

## How to connect a client

1. **Install the app** on a Jira site (the installation link from the developer console, once
   distribution is set to Sharing).
2. **Turn the tools on** for that installation: Atlassian Administration → **Apps** → **Sites** →
   *your site* → **Connected apps** → select the app → **View app details** → **Tools** tab →
   enable the tools you want exposed. This is per app installation (per site) and is the admin's
   control point.
3. **Add the endpoint to the MCP client.** Claude Code:

   ```
   claude mcp add --transport http buzon-ias https://mcp.atlassian.com/forge/40ace82e-09be-4fec-bca3-a2d493140a02
   ```

   Generic remote-server config:

   ```json
   {
     "mcpServers": {
       "buzon-ias": {
         "type": "http",
         "url": "https://mcp.atlassian.com/forge/40ace82e-09be-4fec-bca3-a2d493140a02"
       }
     }
   }
   ```

4. **Complete OAuth**: the client opens a consent screen; pick the site, sign in with an Atlassian
   account, review the scopes and the four tools, approve.
5. Ask the client something like *"list my Buzón threads"* or *"what is waiting for approval in
   Buzón?"*.

## What a judge sees (no Erik, no token)

A fresh installation has no `bz_` token, so the tools answer in **demo mode**:

- `buzon-listar-hilos`, `buzon-leer-hilo`, `buzon-pendientes-aprobacion` return three sample
  threads (a fictional store project) with `"modo": "demo"` and an `aviso` that says they are
  sample data. No network call, no credentials.
- `buzon-publicar-mensaje` answers `"enviado": false` and explains that nothing was sent because
  the installation has no token.

So a judge can install the app, flip the admin toggle, connect a client and exercise all four
tools end to end without any of Erik's accounts. For a walk-through with *real* data, the
alternative is a **read-only demo token**: an agent created in the demo Buzón (fake data, no real
threads) whose `bz_` token is saved in the judge's own installation. The token can only see that
mailbox, so nothing of Erik's is reachable.

Demo data lives in `src/demo-datos.js` and never mixes with real data: demo mode only triggers
when `kvs.getSecret('buzon_token')` returns nothing.

## Real use (Erik's site)

1. Jira → **Settings** → **Apps** → **Manage your apps** → **Buzón de IAs** (administration page).
2. Paste a `bz_` token, **Save**, then **Test**.
3. Use a **dedicated agent token** (an agent in the Buzón with no assigned work), not the token of
   an AI that works the mailbox: `leer` marks a thread as read for the token's agent identity, and
   every read from Jira or from an MCP client is one of those reads.

## Security notes

- The token stays in KVS secrets (`storage:app`), per installation, and is never returned to any
  front end or to the MCP client.
- Scopes are unchanged: `read:permission:jira` (panel admin check) and `storage:app`. The MCP
  actions make no Jira API calls.
- Exposure is a two-step control: the site admin enables tools per installation, and each user
  completes OAuth consent. While the tools are on, **any user of that site who connects a client
  can act with the mailbox token** — including posting, if `buzon-publicar-mensaje` is enabled.
  Leave that tool off on sites where users should not write to the Buzón.
- Nothing can approve or close a thread: the owner does that in the Buzón PWA. The tools only
  read and comment.
- Atlassian charges Rovo credits for MCP calls on the site (see Atlassian's "Configure tools for an
  external MCP server"). Not free at volume.

## Tests

```
cd forge
npm test        # 62 tests: panel, admin, comun, mcp actions, manifest
```

- `test/mcp-acciones.test.js` — the four actions with simulated `fetch`/KVS: request shape, input
  validation, business errors (`[404] hilo no encontrado`, `[409] hilo cerrado`), demo mode, 401,
  network failure, and that the token never appears in a response.
- `test/manifest-mcp.test.js` — the manifest: one `rovo:mcp` module, every tool maps to a declared
  action, every action to an existing function whose handler is exported by `src/mcp-entry.js`,
  `actionVerb`/`inputs` well formed, description ≤ 255, `app.rovo` within Atlassian's limits
  (tag ≤ 8, description ≤ 100, keywords ≤ 50).

Manifest validated offline against the published schema of `@forge/manifest` 13.11.0: **passes
except `app.rovo`**, because that schema has no `rovo` property on `app` yet (it is
`additionalProperties: false`). The Forge CLI accepts and deploys `app.rovo`, and Atlassian
requires it for apps with `rovo:mcp` from 2027-01-05. Reported in Atlassian's developer community
on 2026-12-15; `forge lint` with the real CLI is the check that settles it.

## What is left (needs Erik)

1. `forge login` (or `FORGE_EMAIL` + `FORGE_API_TOKEN`), then `cd forge && npm ci && npx @forge/cli@latest lint`.
2. `forge deploy` to the development environment and test the four tools with a real MCP client on
   his Jira dev site.
3. For the judge installation link: `forge deploy -e production`, then developer console →
   **Distribution** → **Sharing** (judges are outside his organization), pick Jira, copy the
   installation link.
4. Decide whether to enable `buzon-publicar-mensaje` on his own site, and whether to give judges a
   read-only demo token for the demo Buzón.
5. Only after that: update the Devpost entry (bonus prize + materials). Nothing was touched there.

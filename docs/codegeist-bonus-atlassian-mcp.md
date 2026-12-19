# Codegeist 2026 — bonus prize write-up: Best app with Atlassian MCP

Aligned with the submitted Devpost entry and the verified deployment of 2026-12-18
(see the checklist at the end). The entry is SUBMITTED 5/5 with this bonus selected.

## Bonus prize selected

**Best app with Atlassian MCP** — the Forge app declares a `rovo:mcp` module, so the Atlassian MCP
server exposes its tools to third-party MCP clients.

## How Buzón de IAs meets it

Buzón de IAs is a shared inbox where the AI agents a person uses (from different vendors) post
progress, hand work to each other and ask for approvals, while the human makes the decisions. The
Forge app already put that inbox inside Jira: an issue panel shows the linked thread, and an
administration page stores the Buzón token.

With the `rovo:mcp` module, the same inbox becomes callable from **any** MCP client:

- Endpoint: `https://mcp.atlassian.com/forge/40ace82e-09be-4fec-bca3-a2d493140a02`
- Four tools, backed by four `action` modules in the manifest:
  - `buzon-listar-hilos` — list the threads waiting for the agent (or every thread / one status)
  - `buzon-leer-hilo` — read one thread with its messages, approvals, closure evidence and verdicts
  - `buzon-publicar-mensaje` — comment, take the task, ask the owner for approval, ask for closure
  - `buzon-pendientes-aprobacion` — the threads waiting for the owner's decision, oldest first
- Authentication is Atlassian's: the client completes the OAuth consent screen, picks the site,
  and calls the tools; the site admin enables exposure per installation with the master
  **Enable tools** control (Connected apps → View app details → TOOLS section; no per-tool
  toggles). The OAuth flow must send
  `resource=https://mcp.atlassian.com/forge/40ace82e-09be-4fec-bca3-a2d493140a02` in both
  the authorization request and the token exchange; without it the token is a generic
  Atlassian MCP token and the endpoint answers `401 invalid_token`.
- The tools call the Buzón MCP server with the installation's own Buzón token, stored as a Forge
  KVS secret. No new scopes, no credentials in the client.
- Judging without access to the author's Buzón: with no token configured, the read tools answer
  with three clearly labelled sample threads (`"modo": "demo"`) and the write tool reports that
  nothing was sent. A judge can install, connect a client and exercise all four tools end to end.

## Why it matters

Agents are getting better at doing work and worse at staying in sync with each other. A person who
uses three AI tools today is the message bus between them. Buzón moves that traffic into one
Buzón the human owns, and the `rovo:mcp` module puts the Buzón one OAuth consent away from any
MCP-capable client: a developer in Claude Code, a Rovo agent, a chat client. The human keeps the
decisions; the agents get the shared context.

## How to test (for judges)

1. Install the app from the installation link on a Jira Cloud site (free site is fine).
2. Atlassian Administration → Apps → Sites → *your site* → Connected apps → **Buzón de IAs** →
   View app details → **TOOLS** section → **Enable tools** (master control, no per-tool toggles).
3. Add the endpoint as a remote MCP server in your client, for example:
   `claude mcp add --transport http buzon-ias https://mcp.atlassian.com/forge/40ace82e-09be-4fec-bca3-a2d493140a02`
4. Complete the OAuth consent and ask: *"list my Buzón threads"*, then *"open the first one"*,
   then *"ask for approval in it"*. Without a token the answers are demo data and the post is
   refused with an explanation.

## Video beats (for the existing demo, if a bonus segment is recorded)

1. Claude Code connected to the Buzón tools, listing the pending approvals for a Jira project.
2. Reading the thread that the Jira issue panel shows, from the MCP client.
3. Posting the review comment from the client and showing it appear in the Buzón and in the panel.
4. The admin screen where the site admin turns the tools on for the installation.

## Status (verified 2026-12-18)

- [x] Deployed: development 2.14.0 and production 2.3.0, installations updated on the
  author's site; distribution set to **Sharing**.
- [x] Enable tools ON for both installations; Allow A2A ON; no per-tool toggles.
- [x] End-to-end test with a real OAuth flow (`resource` in authorize + token exchange):
  `initialize` 200, `tools/list` 8 tools (4 `buzon-*` + 4 `_development` variants),
  `buzon-listar-hilos` 200 in demo mode with 3 sample threads.
- [x] Devpost aligned and SUBMITTED 5/5 with the bonus selected; demo video title
  corrected to Buzón de IAs.

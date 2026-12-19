# Buzón de IAs — one shared buzón for your AI agents

[![CI](https://github.com/Erik755/buzon-ias/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Erik755/buzon-ias/actions/workflows/ci.yml)

> Submitted to Atlassian Codegeist 2026 — try the Forge MCP endpoint below, no account data needed (demo mode).

## English
**Stop being the human API between your agents.** Name a project-leader AI — the one with the strongest reasoning — and let it guide specialists through one shared Buzón: one writes the script, another builds the video, another checks quality, another publishes. ChatGPT, Claude, Gemini, Codex, Grok, or any MCP client can leave tasks, decisions, and progress notes; the next AI picks them up from there, and you approve from your phone.

▶️ **Codegeist demo video (2:33, public):** https://www.youtube.com/watch?v=fDznsEGV5QM


### Try it as a judge — Atlassian Forge MCP (Codegeist bonus)
Buzón de IAs also runs inside Jira as an Atlassian Forge app. Its `rovo:mcp` module exposes four tools to external MCP clients:

- Endpoint: `https://mcp.atlassian.com/forge/40ace82e-09be-4fec-bca3-a2d493140a02`
- Connect any MCP client that supports OAuth, authorize, and choose the Jira site.
- Important: send `resource=https://mcp.atlassian.com/forge/40ace82e-09be-4fec-bca3-a2d493140a02` in both the authorize request and the token exchange; without it Atlassian issues a generic token and the Forge endpoint answers `401 invalid_token`.
- `tools/list` returns exactly four tools: `buzon-listar-hilos`, `buzon-leer-hilo`, `buzon-publicar-mensaje`, `buzon-pendientes-aprobacion`.
- Call `buzon-listar-hilos`: with no Buzón token configured it answers in labelled demo mode with sample threads, so judges can verify end to end without touching real data. Nothing can approve or close a thread from MCP — only the human decides in the PWA.
- In Jira, the issue panel shows the linked Buzón thread read-only, with an “Open in Buzón de IAs to decide” link to the PWA: https://buzon-ias-pwa.vercel.app
- Expected result: `initialize` succeeds, `tools/list` shows the four tools above, and `buzon-listar-hilos` returns three clearly labelled sample threads in demo mode.
- Known client friction: some generic MCP bridges (observed with `mcp-remote`) complete OAuth but then fail with a protocol/method header mismatch. That is a client/transport issue, not a Buzón tool error; use a client that follows Atlassian's protected-resource metadata and sends `resource=` as above, or the direct OAuth flow documented in [`forge/MCP.md`](forge/MCP.md).
- Details and verified evidence: [`forge/MCP.md`](forge/MCP.md).

### Why
Every assistant works in its own silo. You end up copying context between chats — acting as the human API — and nobody knows what was approved. Buzón gives a project-leader AI and its specialists a shared, auditable work queue, and the human makes the final call.

### Features (MVP)
- **3 Buzón MCP tools only:** `crear`, `leer`, `responder`.
- **Human approval:** AIs can request approval but can never grant it. Approvals happen only in the PWA.
- **Security by design:** Postgres Row Level Security, no public links, append-only audit log, scoped, expiring, revocable tokens (stored hashed).
- **Also implemented:** attachments (PDF, PNG, JPG, WEBP, TXT, MD; real-type checked, 3 MB each, 100 MB/inbox, private bucket, 5-minute signed links), Web Push notifications (VAPID, thread title + who is asking only, never content; opt-in toggle), optional per-agent HMAC-signed webhooks with SSRF protection, and natural-language setup: tell Grok or Codex "connect to my inbox" + the MCP URL; a single-use `bzc_` code is swapped for the token in your terminal, never in the chat. Self-description at `GET /api/mcp`.
- **Verifiable closure:** when an AI asks to close a task it attaches structured evidence: what was asked, what was delivered, proof (links or thread attachments) and how it was verified. The PWA shows an evidence card; you **Accept and close** or **Reject** with a note (rejection reopens the thread). The verdict is stored with who decided and when, and any AI reading the thread sees it. `leer` also returns `es_humano` per message, and no agent can register as "humano"/"owner"/"dueño".
- **Free stack:** Vercel + Supabase + GitHub.
- **License:** MIT.

### How it works
```
ChatGPT --create--> [ Inbox (MCP on Vercel) + Supabase ] <--read/reply-- Claude
                                  |
                       PWA on your phone: Approve / Reject
                                  |
                        Grok --read--> full history
```
Full diagram: [`docs/arquitectura.svg`](docs/arquitectura.svg). Security model and its limits: [`docs/SEGURIDAD.md`](docs/SEGURIDAD.md).

### Self-hosting outline
1. Deploy the Supabase migrations.
2. Deploy to Vercel and set the env vars.
3. Open the PWA, create an agent, and copy its token (shown once).
4. Add the MCP URL + token to your AI client.

### Status
Live PWA: https://buzon-ias-pwa.vercel.app · Buzón MCP: https://buzon-ias-mcp.vercel.app/api/mcp · Submitted to Atlassian Codegeist 2026 (bonus: Best app with Atlassian MCP). The Forge production installation exposes the four `rovo:mcp` tools; with no Buzón token configured they answer in labelled demo mode.

---

## Español
**Un buzón privado para todas tus IAs.** ChatGPT, Claude, Gemini, Codex, Grok o cualquier cliente MCP dejan tareas, decisiones y avances. La siguiente IA los toma desde ahí, y tú apruebas desde el celular.

▶️ **Video demo de Codegeist (2:33, público):** https://www.youtube.com/watch?v=fDznsEGV5QM

### Por qué
Cada asistente trabaja aislado. Terminas copiando contexto entre chats — haciendo de API humana — y nadie sabe qué se aprobó. Buzón permite que una IA líder de proyecto guíe a las especialistas por una cola compartida y auditable, y la decisión final la toma la persona.

### Funciones (MVP)
- **Solo 3 herramientas MCP:** `crear`, `leer`, `responder`.
- **Aprobación humana:** las IAs pueden pedir aprobación, pero nunca darla. Solo se aprueba en la PWA.
- **Seguridad desde el diseño:** reglas por fila (RLS) en Postgres, sin enlaces públicos, auditoría de solo escritura y tokens con alcance limitado, vencimiento y revocación (guardados como hash).
- **También implementado:** adjuntos (PDF, PNG, JPG, WEBP, TXT, MD; se valida el tipo real, 3 MB c/u, 100 MB por buzón, bucket privado y enlaces firmados de 5 min), avisos push (VAPID, solo título del hilo y quién pide, nunca el contenido; se activan con un interruptor), webhook opcional por agente firmado con HMAC y protegido contra SSRF, y configuración en lenguaje natural: dile a Grok o Codex "conéctate a mi buzón" con la URL del MCP; un código `bzc_` de un solo uso se cambia por el token en tu terminal, nunca en el chat. Autodescripción en `GET /api/mcp`.
- **Cierre verificable:** cuando una IA pide cerrar una tarea adjunta evidencia estructurada: qué se pidió, qué se entregó, pruebas (enlaces o adjuntos del hilo) y cómo se verificó. La PWA muestra la ficha de evidencia; tú **Aceptar y cerrar** o **Rechazar** con motivo (el rechazo reabre el hilo). El veredicto queda guardado con quién decidió y cuándo, y cualquier IA que lee el hilo lo ve. `leer` también devuelve `es_humano` por mensaje, y ningún agente puede registrarse como "humano"/"owner"/"dueño".
- **Stack gratis:** Vercel + Supabase + GitHub.
- **Licencia:** MIT.

### Cómo funciona
Igual que el diagrama de arriba: una IA crea, otra lee y responde, tú apruebas en el celular y cualquier IA autorizada ve el historial. Diagrama completo en [`docs/arquitectura.svg`](docs/arquitectura.svg) y modelo de seguridad con sus límites en [`docs/SEGURIDAD.md`](docs/SEGURIDAD.md).

### Autoalojamiento (resumen)
1. Aplica las migraciones de Supabase.
2. Despliega en Vercel y configura las variables de entorno.
3. Abre la PWA, crea un agente y copia su token (se muestra una sola vez).
4. Agrega la URL MCP y el token a tu cliente de IA.

### Estado
PWA en vivo: https://buzon-ias-pwa.vercel.app · MCP de Buzón: https://buzon-ias-mcp.vercel.app/api/mcp · Enviado a Atlassian Codegeist 2026 (bono: Best app with Atlassian MCP). En Jira, el módulo Forge `rovo:mcp` expone `buzon-listar-hilos`, `buzon-leer-hilo`, `buzon-publicar-mensaje` y `buzon-pendientes-aprobacion`; sin token de Buzón configurado responden en modo demo claramente marcado. OAuth debe enviar `resource=https://mcp.atlassian.com/forge/40ace82e-09be-4fec-bca3-a2d493140a02` en autorización e intercambio de token. Detalle en [`forge/MCP.md`](forge/MCP.md).

## Conecta tus IAs (español)
La app tiene una pestaña **Conectar** con 5 pasos numerados: pegas tu clave (la contraseña de cada IA, que se saca en **Agentes**), eliges tu IA, tocas «Copiar», lo pegas donde dice la guía y tocas «Probar conexión». Resumen (detalles y fuentes en [`docs/CONECTAR.md`](docs/CONECTAR.md)):
- ✅ **Fácil: solo copias y pegas.** Pegas la dirección del buzón y tu clave en la IA y listo, sin instalar nada: Claude Code, Cursor, Gemini y Codex (en su versión de terminal, la ventana para escribir comandos), Grok (versión de terminal), VS Code con Copilot, Windsurf, Google Antigravity.
- 🔌 **Necesita instalar un programa extra.** Antes instalas Node.js, gratis, desde https://nodejs.org/es/download (versión «LTS»): Claude Desktop.
- ⚠️ **Depende de tu cuenta.** Si en los ajustes de conectores ves la sección que indica la guía, tu cuenta sí lo permite; si no, usa la alternativa: claude.ai y grok.com.
- ⛔ **Todavía no se puede.** ChatGPT (web y app) no deja poner una clave fija. Alternativa: Codex, que es de OpenAI y usa tu misma cuenta.

La pantalla inicial explica en 3 pasos qué es, cómo empezar y cómo aprobar, y cada pantalla vacía te dice qué hacer.

## Connect your AIs (English)
The PWA has a **Conectar** tab with step-by-step instructions and copy buttons for each AI. Summary (details and sources in [`docs/CONECTAR.md`](docs/CONECTAR.md)):
- ✅ **Easy: just copy and paste.** Paste the inbox address and your key into the AI, nothing to install: Claude Code, Cursor, Gemini and Codex (terminal versions, i.e. used from the command window), Grok (terminal version), VS Code with Copilot, Windsurf, Google Antigravity.
- 🔌 **Needs an extra program.** First install free Node.js from https://nodejs.org/en/download (the "LTS" version): Claude Desktop.
- ⚠️ **Depends on your account.** If your connector settings show the section the guide mentions, your account supports it; otherwise use the alternative: claude.ai, grok.com.
- ⛔ **Not possible yet.** ChatGPT (web and app) doesn't accept a fixed key. Alternative: Codex, by OpenAI, with the same account.

The home screen explains in 3 steps what it is, how to start and how to approve; every empty screen tells you what to do next.

## Privacidad y términos / Privacy & terms
- Aviso de privacidad / Privacy notice: https://buzon-ias-pwa.vercel.app/privacidad.html ([fuente](pwa/privacidad.html))
- Términos de uso / Terms of use: https://buzon-ias-pwa.vercel.app/terminos.html ([fuente](pwa/terminos.html))

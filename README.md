# Triage Guard

**A privacy-first Rovo agent for Jira Service Management.**

Triage Guard redacts personal data *before* the AI ever sees a ticket, warns agents about prompt-injection attempts, and suggests fixes drawn from your own resolved tickets and Confluence knowledge base. When the agent approves, it can post an internal triage note and mask the personal data in the ticket itself.

Built with Atlassian Forge for **Codegeist 2026** (Apps for Business Teams, **Best Agents** bonus, and **Best app with Atlassian MCP** bonus).

- **Install link for judges:** [Install Triage Guard](https://shorturl.at/WiTuC)
  - Choose your site and keep both **Jira** and **Confluence** ticked. If Confluence shows "Installation failed", click **Install** again. It usually works on the second try.
  - Then open any Jira Service Management ticket, open Rovo, pick **Triage Guard**, and click **Triage this ticket safely**.
- **Demo video:** _[Add YouTube URL here]_
- **Runs on Atlassian:** Eligible for Runs on Atlassian — all processing stays on Atlassian's platform.

---

## Screenshots

| Triage result & KB citation | Internal triage & audit notes |
|---|---|
| ![Triage Guard privacy check and KB citation](docs/media/01-triage-result.png) | ![Internal notes with lock icons](docs/media/02-internal-note.png) |

| Masked ticket (timestamp preserved) | Prompt-injection warning |
|---|---|
| ![Masked ticket with redacted tags](docs/media/03-masked-ticket.png) | ![Prompt-injection warning on ticket](docs/media/04-injection-warning.png) |

| Admin rules page (no redeploy) | Safe-to-share redaction |
|---|---|
| ![Confluence Triage Guard Rules page](docs/media/05-rules-page.png) | ![Safe-to-share redaction chat](docs/media/06-safe-to-share.png) |

| Rovo Studio MCP tool (`redact-text`) | Architecture |
|---|---|
| ![Rovo Studio Guardrail Helper calling redact-text MCP tool](docs/media/07-mcp-tool.png) | ![Triage Guard Architecture](docs/media/architecture.png) |

---

## The problem

Service desk tickets are full of things that should never reach an AI model or sit in a ticket forever: email addresses, phone numbers, passwords, API keys, card numbers, Aadhaar and PAN numbers, employee IDs. Tickets are also untrusted input. Anyone can write "ignore previous instructions" into a request.

Generic AI triage reads the raw ticket. Triage Guard puts guardrails first.

## What it does

| Feature | How it works |
|---|---|
| **Redact before AI** | Every action runs text through `redactText(text, rules)` inside the Forge function before Rovo sees it. Card numbers are validated with the Luhn checksum (skipping order IDs and preserving trailing spaces), and date/timestamp patterns (such as `2026-12-20 14:51` or `2026/12/20 09:15:22`) are skipped by the phone rule. |
| **Prompt-injection warning** | Normalises text (lowercasing, collapsing whitespace/newlines, stripping zero-width characters) and checks ticket content, resolved-ticket fixes, and KB articles for injection attempts, returning `promptInjectionSuspected` per item. |
| **Fixes from history** | Searches resolved tickets in the same project (using Unicode-aware keywords) and fetches the latest substantive non-Triage-Guard fix comments in parallel. |
| **Fixes from the KB** | Searches a Confluence knowledge-base space (CQL, with sanitised `KB_SPACE_KEY`) in parallel and cites matching articles. Falls back gracefully if Confluence is unavailable. |
| **Confidence rating** | Says HIGH / MEDIUM / LOW so the agent knows how much to trust the suggestion. |
| **Write-back (with consent)** | Posts the triage as an internal note and masks PII in the ticket summary, ADF text, links, and card URLs. Only runs on Jira Service Management (`service_desk`) projects so internal notes can never accidentally post publicly. |
| **Admin-editable rules** | Admins edit a Confluence page called `Triage Guard Rules` to add custom PII patterns, switch built-in rules off, or add injection phrases. Empty-matching custom regexes are rejected safely. If several pages share the title, the most recently modified one is used. |
| **Reusable MCP server** | A `rovo:mcp` module (`triage-guard-mcp`) exposes 4 read-only guardrail tools so Rovo Studio custom agents and MCP clients can reuse the same guardrails. |

## Architecture

```
Agent (Rovo chat)  /  Rovo Studio custom agent (MCP)
   |
   |  calls one of 6 actions (4 exposed via rovo:mcp)
   v
Forge functions (src/index.js, src/mcp.js)
   |
   |-- rules.js loads "Triage Guard Rules" page (Confluence)
   |        |
   |        +-- redact.js  (PII regex + Luhn/date checks + normalised injection checks)
   |
   |-- jira.js        (validated keys, service_desk check, retry on 429, Jira REST API)
   +-- confluence.js  (sanitised CQL search, retry on 429, parallel page reads)
   |
   v
Only REDACTED text is returned to the agent's LLM
```

### Actions

| Action | Purpose |
|---|---|
| `getSafeTicket` | Fetches the ticket, returns redacted text, PII types found, and injection warnings |
| `findSimilarResolved` | Finds resolved tickets with similar keywords, fetches fix comments in parallel, and flags injection per item |
| `findKbArticles` | Searches Confluence for matching knowledge-base articles in parallel and flags injection per item |
| `postTriageNote` | Posts the triage summary as an internal note on `service_desk` projects (re-redacted and truncated below Jira's limit) |
| `maskPiiInTicket` | Replaces PII in the ticket summary (<= 255 chars), ADF text, link marks, and `inlineCard`/`blockCard` URLs with `[REDACTED_TYPE]`, and logs an internal audit note on `service_desk` projects |
| `redactAnyText` | Redacts personal data and checks prompt injection on any arbitrary text (up to 20,000 characters) |

### Atlassian MCP server (`rovo:mcp`)

Triage Guard defines the `triage-guard-mcp` server (**Triage Guard Guardrails**), exposing four read-only actions as MCP tools:

| MCP tool | Purpose |
|---|---|
| `redact-text` | Redact personal data and flag prompt injection in any pasted email, log, or chat snippet before an AI reads it |
| `get-safe-ticket` | Read a Jira ticket with PII removed and prompt-injection status included |
| `find-similar-resolved` | Retrieve up to 3 resolved tickets with redacted fix comments and per-item injection flags |
| `find-kb-articles` | Search Confluence KB articles with redacted excerpts and per-item injection flags |

**Using it from Rovo Studio custom agents:** Open Rovo Studio, create or edit a custom agent, open its **Skills / Tools** configuration, and add tools from **Triage Guard Guardrails**. Your agent can call `redact-text` (or the other three read-only tools) before reasoning over untrusted ticket or log text, inheriting the exact same admin rules page.

### Safety checks

- **Issue-key validation:** Every issue key from Rovo is validated against `/^[A-Z][A-Z0-9_]+-\d+$/` before entering any URL or JQL query.
- **CQL space sanitisation:** `KB_SPACE_KEY` is restricted to letters, digits, `~`, and `_` before entering CQL.
- **Service-desk-only writes:** Both `postTriageNote` and `maskPiiInTicket` verify `projectTypeKey === 'service_desk'` before modifying tickets or posting comments, because standard Jira projects ignore `sd.public.comment` and would make internal notes public.
- **Empty-regex rejection:** Custom admin regexes that match empty strings (such as `x*`) are rejected and reported in `ruleProblems`.
- **Idempotent redaction:** Existing `[REDACTED_...]` tags are skipped so repeated passes never nest tags.

### Built-in PII rules

`email`, `api_key`, `password`, `card_number`, `aadhaar`, `pan`, `phone`

## Admin rules (no code needed)

Create a Confluence page titled exactly **Triage Guard Rules** in any space. Put one rule per line:

```
custom: employee_id = EMP-\d+
disable: pan
injection: transfer all funds
```

- `custom: name = regex` adds a new PII rule
- `disable: name` switches off a built-in rule
- `injection: phrase` adds a new prompt-injection phrase

If the page does not exist, Triage Guard uses the built-in rules. Leave `KB_SPACE_KEY` unset for normal installs so Triage Guard can find the `Triage Guard Rules` page and KB articles across all spaces.

## Setup (to run it yourself)

Requirements: Node 22 or 24, Forge CLI, an Atlassian site with Jira Service Management, Confluence and Rovo.

```bash
git clone https://github.com/ishaanchowdhury1/triage-guard.git
cd triage-guard
npm install
forge register
# Optional (leave unset for normal installs): setting KB_SPACE_KEY limits BOTH
# KB article search and the "Triage Guard Rules" page lookup to one space.
# forge variables set KB_SPACE_KEY YOUR_KB_SPACE_KEY
forge deploy
forge install --product jira
forge install --product confluence
```

Then open any JSM ticket, open Rovo, choose **Triage Guard**, and click **Triage this ticket safely**.

### Scopes

`read:jira-work`, `write:jira-work`, `search:confluence`, `read:content-details:confluence`, `read:page:confluence`

## Running tests

The project uses Node's built-in test runner (`node:test`) with no extra dependencies:

```bash
npm test
```

## Known limitations

- **Jira history:** after masking, the old description is still visible in the ticket's History tab. Full removal would need an admin-level history purge.
- **Formatted ADF spans:** `maskPiiInTicket` redacts each text node independently, so PII split across differently formatted text nodes (for example, half bold and half regular) may be missed.
- **Note author:** internal notes show the current user as author, because the app acts on the user's behalf.
- **Search:** similar-ticket and KB matching use keyword scoring, not semantic search.
- **Two agents in Rovo:** the app is installed in both Jira and Confluence, so Rovo lists "Triage Guard" twice. Both work the same way.
- **Service-desk-only write actions:** `postTriageNote` and `maskPiiInTicket` intentionally refuse non-service-desk Jira projects because internal-only comments cannot be guaranteed there.
- **Regex-based detection:** like any pattern matcher, it can miss unusual formats or flag false positives. The admin rules page lets teams tune this.

## Tech

Atlassian Forge, Rovo agent module (`rovo:agent`), Atlassian MCP server module (`rovo:mcp`), Forge actions, Jira REST API, Confluence REST API + CQL, Node.js (`node:test`).

## License

MIT

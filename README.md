# Triage Guard

**A privacy-first Rovo agent for Jira Service Management.**

Triage Guard redacts personal data *before* the AI ever sees a ticket, warns agents about prompt-injection attempts, and suggests fixes drawn from your own resolved tickets and Confluence knowledge base. When the agent approves, it can post an internal triage note and mask the personal data in the ticket itself.

Built with Atlassian Forge for **Codegeist 2026** (Apps for Business Teams, Best Agents bonus).

- **Install link for judges:** [Install Triage Guard](https://shorturl.at/WiTuC)
  - Choose your site and keep both **Jira** and **Confluence** ticked. If Confluence shows "Installation failed", click **Install** again. It usually works on the second try.
  - Then open any Jira Service Management ticket, open Rovo, pick **Triage Guard**, and click **Triage this ticket safely**.
- Demo video: _coming soon_

---

## The problem

Service desk tickets are full of things that should never reach an AI model or sit in a ticket forever: email addresses, phone numbers, passwords, API keys, card numbers, Aadhaar and PAN numbers, employee IDs. Tickets are also untrusted input. Anyone can write "ignore previous instructions" into a request.

Generic AI triage reads the raw ticket. Triage Guard puts guardrails first.

## What it does

| Feature | How it works |
|---|---|
| **Redact before AI** | Every action runs the ticket text through `applyGuardrails()` inside the Forge function. Rovo only receives the redacted version. |
| **Prompt-injection warning** | Detects phrases like "ignore previous instructions" and flags the ticket instead of obeying it. |
| **Fixes from history** | Searches resolved tickets in the same project and returns the fix comment from the closest match. |
| **Fixes from the KB** | Searches a Confluence knowledge-base space (CQL) and cites the matching article. |
| **Confidence rating** | Says HIGH / MEDIUM / LOW so the agent knows how much to trust the suggestion. |
| **Write-back (with consent)** | Posts the triage as an internal note, and masks PII in the ticket summary and description. Only after the user says yes. |
| **Admin-editable rules** | Admins edit a Confluence page called `Triage Guard Rules` to add custom PII patterns, switch built-in rules off, or add injection phrases. No redeploy needed. |

## Architecture

```
Agent (Rovo chat)
   |
   |  calls one of 5 actions
   v
Forge functions (src/index.js)
   |
   |-- applyGuardrails()  <-- rules.js loads "Triage Guard Rules" page (Confluence)
   |        |
   |        +-- redact.js  (PII regex rules + injection patterns)
   |
   |-- jira.js        (read issues, search resolved tickets, post notes, update fields)
   +-- confluence.js  (CQL search + page text for KB articles)
   |
   v
Only REDACTED text is returned to the agent's LLM
```

### Actions

| Action | Purpose |
|---|---|
| `getSafeTicket` | Fetches the ticket, returns redacted text, PII types found, and injection warnings |
| `findSimilarResolved` | Finds resolved tickets with similar keywords and returns their fix |
| `findKbArticles` | Searches Confluence for matching knowledge-base articles |
| `postTriageNote` | Posts the triage summary as an internal note (redacted) |
| `maskPiiInTicket` | Replaces PII in the ticket summary and description with `[REDACTED:type]` |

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

If the page does not exist, Triage Guard uses the built-in rules.

## Setup (to run it yourself)

Requirements: Node 22 or 24, Forge CLI, an Atlassian site with Jira Service Management, Confluence and Rovo.

```bash
git clone https://github.com/ishaanchowdhury1/triage-guard.git
cd triage-guard
npm install
forge register
forge variables set KB_SPACE_KEY YOUR_KB_SPACE_KEY   # optional: limits KB search to one space
forge deploy
forge install --product jira
forge install --product confluence
```

Then open any JSM ticket, open Rovo, choose **Triage Guard**, and click **Triage this ticket safely**.

### Scopes

`read:jira-work`, `write:jira-work`, `search:confluence`, `read:content-details:confluence`, `read:page:confluence`

## Known limitations

- **Jira history:** after masking, the old description is still visible in the ticket's History tab. Full removal would need an admin-level history purge.
- **Note author:** internal notes show the current user as author, because the app acts on the user's behalf.
- **Search:** similar-ticket and KB matching use keyword scoring, not semantic search.
- **Two agents in Rovo:** the app is installed in both Jira and Confluence, so Rovo lists "Triage Guard" twice. Both work the same way.
- **Regex-based detection:** like any pattern matcher, it can miss unusual formats or flag false positives. The admin rules page lets teams tune this.

## Tech

Atlassian Forge, Rovo agent module (`rovo:agent`), Forge actions, Jira REST API, Confluence REST API + CQL, Node.js.

## License

MIT

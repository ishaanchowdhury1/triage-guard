# YouTube Upload Guide — Triage Guard

## Visibility
- **Must be `PUBLIC`** (NOT Unlisted or Private — Devpost judges must be able to view it without issues).

## Title
```text
Triage Guard — Privacy-First Rovo Agent & MCP Server for Jira Service Management (Codegeist 2026)
```

## Thumbnail
- Upload **`docs/media/title-card.png`** (1920×1080).

## Description (ready to paste)
```text
Triage Guard is a privacy-first Rovo agent and Atlassian MCP server for Jira Service Management, built on Atlassian Forge for Codegeist 2026.

It redacts personal data (email, phone, Aadhaar, PAN, Luhn-valid cards, passwords, API keys, and admin-defined regex rules) inside Forge BEFORE the AI ever sees a ticket, flags prompt-injection attempts (including whitespace and zero-width tricks), cites resolved tickets and Confluence KB articles with confidence ratings, and exposes 4 reusable read-only guardrail tools via rovo:mcp.

Install Triage Guard: https://shorturl.at/WiTuC
GitHub repository: https://github.com/ishaanchowdhury1/triage-guard

Chapters:
0:00 Problem: sensitive data & prompt injection in support tickets
0:30 Live triage of a VPN ticket packed with fake PII
1:25 Internal triage note & masking PII (before and after)
2:05 Prompt-injection detection & refusal
2:30 Live admin rule update in Confluence (no redeploy)
3:05 Low-confidence human handoff
3:25 Atlassian MCP bonus: reusable guardrails in Rovo Studio
3:50 Architecture: only redacted text reaches the LLM
4:05 Impact & close

Categories:
- Apps for Business Teams
- Bonus: Best Agents (rovo:agent)
- Bonus: Best app with Atlassian MCP (rovo:mcp)

Note: All names, emails, phone numbers, IDs, cards, and passwords shown in this demo are fake placeholder values.
```

## Tags
```text
atlassian forge, codegeist 2026, rovo, rovo agent, atlassian mcp, jira service management, confluence, pii redaction, prompt injection, ai security, devops, it support
```

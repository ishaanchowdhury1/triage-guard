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
Triage Guard is a privacy-first Rovo agent and Atlassian MCP server for Jira Service Management.
Built for Atlassian Codegeist 2026 — Category: Apps for Business Teams — Bonus Prize: Best app with Atlassian MCP.

It redacts personal data (email, phone, Aadhaar, PAN, Luhn-valid cards, passwords, API keys, and admin-defined regex rules) inside Forge BEFORE the AI ever sees a ticket, flags prompt-injection attempts (including whitespace and zero-width tricks), cites resolved tickets and Confluence KB articles with confidence ratings, and exposes 4 reusable read-only guardrail tools via rovo:mcp.

Install Triage Guard: https://shorturl.at/WiTuC
GitHub repository: https://github.com/ishaanchowdhury1/triage-guard

Chapters:
0:00 Problem: sensitive data & prompt injection in support tickets
0:25 Live triage of IHD-15 (7 PII types redacted, timestamp intact)
1:15 Internal triage note & masking PII (before and after)
1:50 Prompt-injection warning on IHD-16
2:15 Live admin rule update in Confluence (no redeploy)
2:45 Low-confidence human handoff on IHD-17
3:05 Best app with Atlassian MCP: Guardrail Helper calling redact-text
3:45 Architecture: only redacted text reaches the LLM
4:05 Impact & close

Note: All names, emails, phone numbers, IDs, cards, and passwords shown in this demo are fake placeholder values.
```

## Tags
```text
atlassian forge, codegeist 2026, atlassian mcp, rovo, rovo studio, rovo agent, jira service management, confluence, pii redaction, prompt injection, ai security, it support
```

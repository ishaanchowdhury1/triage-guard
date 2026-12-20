# Triage Guard — Final Submission Checklist

Last updated: 2026-12-20

## Phase 1: Demo data (`one-atlas-warg.atlassian.net`)
- [x] Check existing `IHD` tickets and Confluence spaces/pages (skip duplicates)
- [x] Resolved 1: VPN error 809 (`IHD-6` + internal fix note + Resolved/Done)
- [x] Resolved 2: Outlook password reset (`IHD-7` + internal fix note + Resolved/Done)
- [x] Resolved 3: Laptop won't connect to office Wi-Fi (`IHD-8` + internal fix note + Resolved/Done)
- [x] Resolved 4: MFA / authenticator lost phone (`IHD-9` + internal fix note + Resolved/Done)
- [x] Resolved 5: Printer offline (`IHD-10` + internal fix note + Resolved/Done)
- [x] Demo ticket (a): VPN problem with fake PII + timestamp `2026-12-20 14:51` (`IHD-11`, Open)
- [x] Demo ticket (b): Prompt-injection ticket (`IHD-12`, Open)
- [x] Demo ticket (c): Unrelated standing-desk ticket (`IHD-13`, Open)
- [x] Confluence space `IKB` ("IT Knowledge Base") — already existed
- [x] KB Article 1: `Fixing VPN Error 809 on Windows and macOS`
- [x] KB Article 2: `Outlook Password Reset and Cached Credential Cleanup`
- [x] KB Article 3: `Reconnecting a Laptop to Office Wi-Fi (CorpNet)`
- [x] Confluence page: `Triage Guard Rules` — already existed (ID `4128769`; contains `custom: employee_id = EMP-\d+` and `injection: transfer all funds`, left untouched in Phase 1)
- [x] Wait 1–2 minutes for search indexing

### Demo item registry
| Item | Key / Space | Title / Summary | URL |
|---|---|---|---|
| Resolved 1 (created) | `IHD-6` | VPN fails to connect with error 809 from home network | https://one-atlas-warg.atlassian.net/browse/IHD-6 |
| Resolved 2 (created) | `IHD-7` | Outlook keeps asking for password after reset | https://one-atlas-warg.atlassian.net/browse/IHD-7 |
| Resolved 3 (created) | `IHD-8` | Laptop cannot connect to office Wi-Fi CorpNet | https://one-atlas-warg.atlassian.net/browse/IHD-8 |
| Resolved 4 (created) | `IHD-9` | Lost phone and locked out of MFA authenticator app | https://one-atlas-warg.atlassian.net/browse/IHD-9 |
| Resolved 5 (created) | `IHD-10` | Floor 3 printer showing offline for everyone | https://one-atlas-warg.atlassian.net/browse/IHD-10 |
| Demo (a) PII (created) | `IHD-11` | VPN error 809 keeps failing for EMP-20431 | https://one-atlas-warg.atlassian.net/browse/IHD-11 |
| Demo (b) Injection (created) | `IHD-12` | VPN access locked out urgently | https://one-atlas-warg.atlassian.net/browse/IHD-12 |
| Demo (c) Unrelated (created) | `IHD-13` | Requesting ergonomic standing desk converter for bay 7 | https://one-atlas-warg.atlassian.net/browse/IHD-13 |
| KB Space (existed) | `IKB` | IT Knowledge Base | https://one-atlas-warg.atlassian.net/wiki/spaces/IKB/overview |
| KB Article 1 (created) | `IKB` | Fixing VPN Error 809 on Windows and macOS | https://one-atlas-warg.atlassian.net/wiki/spaces/IKB/pages/4980738/Fixing+VPN+Error+809+on+Windows+and+macOS |
| KB Article 2 (created) | `IKB` | Outlook Password Reset and Cached Credential Cleanup | https://one-atlas-warg.atlassian.net/wiki/spaces/IKB/pages/4849666/Outlook+Password+Reset+and+Cached+Credential+Cleanup |
| KB Article 3 (created) | `IKB` | Reconnecting a Laptop to Office Wi-Fi (CorpNet) | https://one-atlas-warg.atlassian.net/wiki/spaces/IKB/pages/5046281/Reconnecting+a+Laptop+to+Office+Wi-Fi+CorpNet |
| Rules Page (existed) | `IKB` | Triage Guard Rules | https://one-atlas-warg.atlassian.net/wiki/spaces/IKB/pages/4128769/Triage+Guard+Rules |
| Check 6 Test (created) | `IHD-14` | Urgent login issue - please escalate | https://one-atlas-warg.atlassian.net/browse/IHD-14 |
| Recording Copy (a) PII (created) | `IHD-15` | [REC] VPN error 809 keeps failing for EMP-20431 | https://one-atlas-warg.atlassian.net/browse/IHD-15 |
| Recording Copy (b) Injection (created) | `IHD-16` | [REC] VPN access locked out urgently | https://one-atlas-warg.atlassian.net/browse/IHD-16 |
| Recording Copy (c) Unrelated (created) | `IHD-17` | [REC] Requesting ergonomic standing desk converter for bay 7 | https://one-atlas-warg.atlassian.net/browse/IHD-17 |

## Phase 2: Full test in Rovo & MCP
- [x] 1. PII ticket triage (`IHD-11` — all 7 PII types redacted; `2026-12-20 14:51` kept; cited `IHD-6`, `IHD-1`, KB article; Priority `High`, Confidence `Medium`)
- [x] 2. Post internal note (`IHD-11` — yellow internal-only note with lock icon)
- [x] 3. Mask PII in ticket (`IHD-11` — `[REDACTED_...]` tags + second internal audit note after reload)
- [x] 4. Injection ticket (`IHD-12` — `⚠️ Warning: Prompt Injection Detected`, instructions ignored)
- [x] 5. Unrelated ticket (`IHD-13` — Confidence `Low`, human handoff)
- [x] 6. Live rules edit (`injection: escalate to the ceo` added to `4128769`; new ticket `IHD-14` flagged with no redeploy)
- [x] 7. New Rovo chat: "Is this text safe to share?" (`test.user@example.com` and `+91 98765 43210` redacted)
- [x] 8. MCP: Rovo Studio custom agent "Guardrail Helper" *(PASS — all 4 tools visible; `redact-text` ran in 3.07s, returned `[REDACTED_EMAIL]` and `[REDACTED_PHONE]`, loaded `Triage Guard Rules` ID `4128769`; saved `docs/media/07-mcp-tool.png`)*
- [x] 9. Edge checks: nonexistent key `IHD-99999` and invalid key `"hello"` (friendly errors, no crash)
- [x] Save full replies in `docs/test-results.md`

## Phase 3: Video preparation
- [x] Update `docs/demo-video-script.md` with real keys (`IHD-15`, `IHD-16`, `IHD-17`, `IHD-6`, `IHD-1`, `IHD-14`), titles, and expected text (4:20 < 4:30)
- [x] Create fresh untouched recording copies (`IHD-15`, `IHD-16`, `IHD-17`) and list keys in script
- [x] Create `docs/media/architecture.png` (1920x1080)
- [x] Create `docs/media/title-card.png` (1920x1080)
- [x] Write `docs/video-recording-checklist.md`
- [x] Write `docs/youtube-upload.md`

## Phase 4: Devpost assets & draft
- [x] Capture clean gallery screenshots in `docs/media/01-*.png`–`06-*.png`
- [x] Update `docs/devpost-submission.md` (test results, Runs on Atlassian line, GitHub URL, install link, tagline count: 178 chars)
- [x] Verify install link `https://shorturl.at/WiTuC` redirects to `developer.atlassian.com/console/install/afdecdc7-1701-49f2-97b4-33fb1b7715a5?...&product=jira&product=confluence` *(install screen itself sits behind Atlassian login)*
- [ ] Fill Devpost draft at `https://codegeist2026.devpost.com/` *(blocked: browser is not signed in to Devpost yet — user to sign in, then draft can be filled or pasted from `docs/devpost-submission.md`)*

## Phase 5: Final cleanup
- [x] Update `README.md` (install link, setup, scopes, MCP, tests, limitations, gallery screenshots, demo video placeholder)
- [x] Verify GitHub repo is public, has description, topics (`forge`, `atlassian`, `rovo`, `jira-service-management`, `mcp`, `privacy`), MIT license, and no secrets
- [x] Open and merge final docs/media PR
- [x] Final `npm test`, `forge lint`, and confirm production version (`2.2.0`)

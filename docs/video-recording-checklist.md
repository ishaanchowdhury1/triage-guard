# Video Recording Checklist — Triage Guard

## Display & Audio Setup
- [ ] Resolution set to **1080p (1920×1080), 30fps** (QuickTime, OBS, or Loom)
- [ ] Browser zoom set to **110%–125%** so ticket text and Rovo replies are clearly readable
- [ ] **Hide bookmarks bar** (`Cmd + Shift + B` on macOS)
- [ ] Close all unrelated tabs, apps, and email clients
- [ ] Turn on **Do Not Disturb** (macOS Focus mode) to block notifications
- [ ] Check microphone input level and run a **10-second test recording** (listen back for echo, keyboard noise, or clipping)

## Tabs to Open (in order)
1. **Title card:** `docs/media/title-card.png` (fullscreen or clean preview tab)
2. **Jira Service Management (`IHD`):** fresh recording copy of the **PII ticket** (unmasked!)
3. **Jira Service Management (`IHD`):** fresh recording copy of the **Prompt-injection ticket**
4. **Confluence:** `Triage Guard Rules` page (ready to click **Edit**)
5. **Jira Service Management (`IHD`):** fresh recording copy of the **Unrelated low-confidence ticket**
6. **Rovo Studio** *(if available)*: **Guardrail Helper** custom agent with **Triage Guard Guardrails** MCP tools attached
7. **Architecture slide:** `docs/media/architecture.png` (fullscreen or clean preview tab)

## Do-Not-Show List
- [ ] No API tokens, Forge credentials, or `.env` files
- [ ] No terminal history or unrelated shell windows
- [ ] No personal email address, phone number, Slack messages, or browser autofill popups
- [ ] No developer console settings containing secret keys
- [ ] Only obviously fake demo data on screen (`rohan.demo@example.com`, `+91 98765 43210`, `1234 5678 9012`, `ABCDE1234F`, `4111 1111 1111 1111`, `Summer@2026`, `EMP-20431`)

## Final Check Before Recording
- [ ] Confirm you are using the **fresh untouched recording copies** listed at the top of `docs/demo-video-script.md`
- [ ] Keep target runtime under **4:30** (script is paced for ~4:20)
- [ ] After recording, trim any silent loading pauses, export as MP4 (1080p), and follow `docs/youtube-upload.md`

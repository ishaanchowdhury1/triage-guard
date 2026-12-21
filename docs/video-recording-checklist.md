# Video Recording Checklist — Triage Guard

## Display & Audio Setup
- [ ] Resolution set to **1080p (1920×1080), 30fps** (QuickTime, OBS, or Loom)
- [ ] Browser zoom set to **110%–125%** so ticket text and Rovo replies are clearly readable
- [ ] **Hide bookmarks bar** (`Cmd + Shift + B` on macOS)
- [ ] Close all unrelated tabs, apps, and email clients
- [ ] Turn on **Do Not Disturb** (macOS Focus mode) to block notifications
- [ ] Check microphone input level and run a **10-second test recording** (listen back for echo, keyboard noise, or clipping)

## Tabs to open in your own browser (in exact script order)

Open these 7 items left to right before hitting record:

1. **Title card image** (`0:00–0:10` and close `4:05–4:25`):  
   `file:///Users/krishna/codegeist/triage-guard/docs/media/title-card.png`
2. **`IHD-15` — PII ticket (untouched, unmasked)** (`0:10–1:50`):  
   https://one-atlas-warg.atlassian.net/browse/IHD-15
3. **`IHD-16` — Prompt-injection ticket (untouched)** (`1:50–2:15`):  
   https://one-atlas-warg.atlassian.net/browse/IHD-16
4. **`IHD-17` — Unrelated low-confidence ticket (untouched)** (`2:45–3:05`):  
   https://one-atlas-warg.atlassian.net/browse/IHD-17
5. **`Triage Guard Rules` Confluence page** (`2:15–2:45`, ready to click **Edit** and add `custom: laptop_tag = LAP-\d+`):  
   https://one-atlas-warg.atlassian.net/wiki/spaces/IKB/pages/4128769/Triage+Guard+Rules
6. **Rovo Studio — `Guardrail Helper` custom agent** (`3:05–3:45`, **Best app with Atlassian MCP**):  
   https://studio.atlassian.com/w/e41e0ed4-9f4f-418f-8bc0-8775eefca79e/spaces/823fdd13-fdec-497f-b020-7c8ff6bc53b4/s/c38d5405-ba83-42bd-b126-d061dfb74d6c/agents/ari%3Acloud%3Arovo%3A%3Aagent%2Factivation%2F3bcf61be-5cf8-4ec0-82c6-08abd9634f49%2Feacc28cd-aed5-4eb6-a8c2-81f834c42aa7/v/draft/details
7. **Architecture slide image** (`3:45–4:05`):  
   `file:///Users/krishna/codegeist/triage-guard/docs/media/architecture.png`

*(All 5 web tabs have already been verified untouched and ready: `IHD-15`–`IHD-17` are open with zero comments, `Triage Guard Rules` does not yet contain `custom: laptop_tag = LAP-\d+`, and `Guardrail Helper` has all 4 Triage Guard tools attached.)*

## Do-Not-Show List
- [ ] No API tokens, Forge credentials, or `.env` files
- [ ] No terminal history or unrelated shell windows
- [ ] No personal email address, phone number, Slack messages, or browser autofill popups
- [ ] No developer console settings containing secret keys
- [ ] Only obviously fake demo data on screen (`rohan.demo@example.com`, `+91 98765 43210`, `1234 5678 9012`, `ABCDE1234F`, `4111 1111 1111 1111`, `Summer@2026`, `EMP-20431`, `LAP-9042`, `test.user@example.com`)

## Final Check Before Recording
- [ ] Keep target runtime under **4:30** (`docs/demo-video-script.md` is paced for **4:25**, with **40s** on MCP)
- [ ] Remember to say **"Submitted to: Best app with Atlassian MCP"** during Scene 7 (and put a quick text banner on screen in editing)
- [ ] After recording, trim any silent loading pauses, export as **1080p MP4**, and follow `docs/youtube-upload.md`

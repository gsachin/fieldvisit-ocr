# Feedback & approval — Flow 14: Android offline, sync & recovery

**Mockup:** `flow-14-android-offline-sync/index.html`  
**Status:** In review — no implementation until approved

## How to review
1. Open `flow-14-android-offline-sync/index.html` (works offline). Step through with **Next →** / arrow keys; guide on the right.
2. Record decisions/verdict below or use **Print / Save PDF**.

## Decisions requested
| # | Decision | Recommendation / options | PO decision |
|---|---|---|---|
| 1 | Offline home | Offline banner + Pending sync card using live labels; disabled Sync now explains reconnect needed | |
| 2 | Offline review | Draft explicitly “Saved on this device · waiting to sync”, status Pending sync, queued ≠ submitted | |
| 3 | Queue & syncing | Pending sync rows, Sync now progress with current item/photo count and keep-open note; creation order | |
| 4 | Sync success | Sync complete → Synced → A24 pending-approval card appears only after sync accepted | |
| 5 | Sync failure | Connection loss card (What/Why/What to do: 2 of 3 photos, Retry sync / Keep working); session expired, conflict “visit changed on server”, validation failed | |
| 6 | Conflict wording | Confirm actual SyncWorker conflict detection; if not implemented mark as future state and keep connection/session/validation | |
| 7 | Edit pending visit | “Saving replaces the record and queues it for sync.” Discard requires confirmation, removes device copy | |
| 8 | Safety rules | Drafts/photos kept on every failure; never auto-delete; never show Submitted before server accepts | |

## Verdict
- [ ] Approved as shown
- [ ] Approved with minor changes (list below)
- [ ] Changes needed before approval

**Reviewer / role:** ______________________  **Date:** ____________

## Comments / changes requested
| Step / screen | Comment | Severity (Blocker / Major / Minor) |
|---|---|---|
| | | |

## Open questions for the team
- (e.g. real SyncWorker conflict/session handling, sync progress labels, creation order/duplicate replacement)

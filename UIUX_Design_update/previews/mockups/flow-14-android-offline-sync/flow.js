/* Flow 14 — Android offline, sync & recovery (clickable mockup). SAMPLE DATA only. */
(function () {
  "use strict";
  var U = window.MockUI;

  function statusBar() {
    return `<div class="m-status"><span>9:41</span><span class="m-status-icons">${U.icon("phone", 10)} ${U.icon("chart", 10)} ${U.icon("check", 10)}</span></div>`;
  }
  function topBar(o) {
    o = o || {};
    return `<div class="m-topbar">${o.back === false ? '<span style="width:32px"></span>' : '<span class="m-back">' + U.icon("arrowLeft", 15) + "</span>"}<div style=\"flex:1;min-width:0\"><div class=\"m-topbar-title\">${o.title || ""}</div>${o.subtitle ? `<div class="m-topbar-sub">${o.subtitle}</div>` : ""}</div>${o.action || ""}</div>`;
  }
  function bottomNav(active) {
    var tabs = [["home", "Home", "inventory"], ["tickets", "My tickets", "ticket"], ["proposals", "Proposals", "receipt"], ["settings", "Settings", "config"]];
    return `<div class="m-bottom-nav">` + tabs.map(function (t) { return `<div class="m-tab${t[0] === active ? " active" : ""}"><span class="m-tab-ico">${U.icon(t[2], 17)}</span><span>${t[1]}</span></div>`; }).join("") + `</div>`;
  }
  function phone(inner) { return `<div class="phone"><div class="phone-screen">${statusBar()}${inner}</div></div>`; }
  function screenPhone(inner, caption) { return `<div class="phone-stage"><div>${phone(inner)}${caption ? `<div class="phone-caption">${caption}</div>` : ""}</div></div>`; }
  function pairPhones(l, r, lc, rc) { return `<div class="phone-pair"><div>${phone(l)}${lc ? `<div class="phone-caption">${lc}</div>` : ""}</div><div>${phone(r)}${rc ? `<div class="phone-caption">${rc}</div>` : ""}</div></div>`; }

  function coverScreen() {
    return `<div class="site-page"><div class="cover">
      <div class="cover-top"><span class="eyebrow">Flow 14 · Android offline, sync &amp; recovery</span>
        <h1>Work without signal — and always know what is saved, what is waiting and what failed</h1>
        <p class="cover-sub">How Rohan Mehta (Field engineer) keeps working offline, sees drafts queued as Pending sync, watches Sync now succeed or fail with a plain reason, keeps his work when a sync fails, and edits a pending visit to re-queue it.</p>
        <div class="cover-personas">
          <div class="cover-persona">${U.avatar("rohan")}<div><strong>Rohan Mehta</strong><span>Field engineer · works offline in the field</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.icon("phone", 18)}<div><strong>Saved on this device</strong><span>Pending sync until the server accepts</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.icon("shield", 18)}<div><strong>Never lost, never faked</strong><span>Queued ≠ submitted · failed sync keeps draft</span></div></div>
        </div></div>
      <div class="cover-body">
        <div class="cover-section-label">The reliability journey you are approving</div>
        <div class="journey-grid">
          <div class="journey-card"><span class="j-num">1</span><h3>Offline is normal</h3><p>Home shows an offline banner and Pending sync count clearly — no blocking spinner.</p></div>
          <div class="journey-card"><span class="j-num">2</span><h3>Saved on device</h3><p>Centre review saves a draft locally; banner says waiting to sync, queued on this device.</p></div>
          <div class="journey-card"><span class="j-num">3</span><h3>Pending sync queue</h3><p>List shows Pending sync badges until connection returns; Sync now starts upload.</p></div>
          <div class="journey-card"><span class="j-num">4</span><h3>Syncing &amp; synced</h3><p>Progress states then Synced; after success show approval pending status (A24).</p></div>
          <div class="journey-card"><span class="j-num">5</span><h3>Failure explained</h3><p>Connection drop or server problem: why it failed, draft kept, Retry sync / Keep working.</p></div>
          <div class="journey-card"><span class="j-num">6</span><h3>Edit &amp; re-queue</h3><p>Editing a pending visit replaces the record and queues it again; conflict/session cases named.</p></div>
        </div>
        <div class="cover-foot"><div><h4>What you are approving</h4><ul class="cover-list">
          <li>Offline Home banner + Pending sync card using existing labels (“Pending sync”, “saved locally and waiting to sync. You can keep working offline.”).</li>
          <li>Queued drafts clearly distinct from submitted/synced; never show “Submitted” before server accepts.</li>
          <li>Sync success, failure, partial upload and conflict/session error states using the A24 What → Why → What to do pattern, with Retry sync / Keep working and drafts preserved.</li>
          <li>Edit pending visit copy from live app: “Saving replaces the record and queues it for sync.”</li>
          <li>No new routes, deps (A19), Room/SyncWorker logic changes; state labels are design proposals confirmed by Android dev.</li>
        </ul></div>
        <div class="cover-note"><span class="sample-tag">Sample data</span><br><br>Person: Rohan Mehta (Field engineer) · Sunrise Diagnostic Centre visit draft · Pending sync queue.<br><br>Design mockup only — nothing is saved, uploaded or connected to the live app.</div></div>
      </div>
    </div></div>`;
  }

  function offlineHomePhone() {
    return screenPhone(`
      ${topBar({ back: false, title: '<span style="display:flex;align-items:center;gap:7px"><span class="brand-logo" style="width:26px;height:26px;font-size:14px;border-radius:7px;background:#0b4f45">AM</span><span style="font-size:14px;font-weight:700">Anita Medical</span></span>', action: '<span class="m-icon-btn">' + U.icon("config", 15) + "</span>" })}
      <div class="m-body">
        <div class="m-banner m-banner-warn">${U.icon("alert", 12)}<span><strong>You are offline.</strong> Drafts save on this device and sync when a connection is available.</span></div>
        <div class="m-greeting">Good morning, Rohan</div>
        <div class="m-card" style="border-color:#e6cfa8;background:#fdf8ef">
          <div class="m-row"><div><strong style="font-size:12.5px">Pending sync</strong><span class="m-hint" style="display:block">1 visit saved locally and waiting to sync. You can keep working offline.</span></div><span class="m-pill pill-warning">${U.icon("clock", 9)} Pending</span></div>
          <div class="m-divider"></div>
          <div class="m-list-item" style="border-bottom:0;padding:4px 0">
            <div class="m-list-main"><strong>Sunrise Diagnostic Centre</strong><span>New centre · saved 9:12 AM · 3 photos on device</span></div>
            <span class="inline-link" style="font-size:12px">Edit</span>
          </div>
          <div class="m-btn m-btn-secondary" style="min-height:38px;opacity:.6;margin-top:5px">Sync now — reconnect to sync</div>
        </div>
        <div class="m-action-card"><span class="m-action-icon">${U.icon("phone", 17)}</span><div><strong>Capture a centre</strong><span>Works offline — saved on this device</span></div><span class="m-chev">${U.icon("arrowRight", 15)}</span></div>
        <div class="m-action-card"><span class="m-action-icon">${U.icon("ticket", 17)}</span><div><strong>Start a service ticket</strong><span>Queue while offline, syncs later</span></div><span class="m-chev">${U.icon("arrowRight", 15)}</span></div>
        <div class="m-hint" style="text-align:center">Nothing is marked submitted until the server accepts it.</div>
      </div>
      ${bottomNav("home")}`, "Offline home — Pending sync card and disabled Sync now with reason");
  }

  function reviewOfflinePhone() {
    return screenPhone(`
      ${topBar({ title: "Review centre", subtitle: "Sunrise Diagnostic Centre · offline draft" })}
      <div class="m-body">
        <div class="m-banner m-banner-info">${U.icon("info", 12)}<span><strong>Extracted from 2 photos.</strong> Check and correct anything that looks wrong — you can edit every field offline.</span></div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Centre details</div>
          <div class="m-field"><label>Centre name <span class="req">*</span></label><input type="text" value="Sunrise Diagnostic Centre"></div>
          <div class="m-field"><label>District <span class="req">*</span></label><input type="text" value="Pune"></div>
          <div class="m-field"><label>PIN code <span class="req">*</span></label><input type="text" value="411001"></div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Contact</div>
          <div class="m-field"><label>Contact person</label><input type="text" value="Dr. Meera Joshi"></div>
          <div class="m-field" style="margin-bottom:3px"><label>Phone <span class="req">*</span></label><input type="text" value="+91 98765 43210"><span class="m-hint">Include country code — for example +91.</span></div>
        </div>
        <div class="m-banner m-banner-warn">${U.icon("clock", 12)}<span><strong>Saved on this device · waiting to sync.</strong> This is still a local draft — status: <strong>Pending sync</strong>. It will submit automatically when online.</span></div>
        <div class="m-row" style="gap:8px"><div class="m-btn m-btn-secondary" style="flex:1">Save draft</div><div class="m-btn" style="flex:1.2">Save &amp; queue</div></div>
        <div class="m-hint" style="text-align:center;margin-top:5px">Queued drafts are not sent yet; you can keep capturing more centres.</div>
      </div>`, "Offline review — saved locally and Pending sync, not submitted yet");
  }

  function queuePairPhones() {
    var queued = `${topBar({ title: "My visits", subtitle: "Saved on this device", action: '<span class="inline-link" style="font-size:12px">Refresh</span>' })}
      <div class="m-body">
        <div class="m-banner m-banner-warn">${U.icon("alert", 12)}<span><strong>Offline — 2 drafts waiting.</strong> They stay on this device until the server accepts them.</span></div>
        <div class="m-card" style="border-color:#e6cfa8;background:#fdf8ef">
          <div class="m-row"><div><strong style="font-size:12.5px">Sunrise Diagnostic Centre</strong><span class="m-hint" style="display:block">New centre · saved 9:12 AM</span></div><span class="m-pill pill-warning">Pending sync</span></div>
          <div class="m-hint" style="margin-top:5px">3 photos on device · tap Edit to change before sync.</div>
          <div class="m-divider"></div>
          <div class="m-row"><span class="m-hint">Not yet submitted</span><span class="inline-link" style="font-size:12px">Edit</span></div>
        </div>
        <div class="m-card" style="border-color:#e6cfa8;background:#fdf8ef">
          <div class="m-row"><div><strong style="font-size:12.5px">Metro Diagnostics Andheri</strong><span class="m-hint" style="display:block">Update centre · saved 9:20 AM</span></div><span class="m-pill pill-warning">Pending sync</span></div>
          <div class="m-hint" style="margin-top:5px">Queued after edit · syncs in creation order.</div>
        </div>
        <div class="m-hint" style="text-align:center">Sync now becomes active when a connection returns.</div>
      </div>`;
    var syncing = `${topBar({ title: "My visits", subtitle: "Syncing", action: '<span class="inline-link" style="font-size:12px">Refresh</span>' })}
      <div class="m-body">
        <div class="m-card" style="text-align:center;padding:15px 12px">
          <div style="width:28px;height:28px;border:3px solid #d9e2dd;border-top-color:#0b5d4f;border-radius:50%;margin:0 auto 9px"></div>
          <strong style="font-size:12.5px">Syncing 1 of 2 drafts…</strong>
          <div class="m-hint" style="margin-top:3px">Sunrise Diagnostic Centre · uploading 3 photos</div>
        </div>
        <div class="m-where">
          <div class="m-where-head"><span class="m-where-ico">${U.icon("clock", 13)}</span><div><strong>Sunrise Diagnostic Centre</strong><span class="m-where-sub">Pending sync → Syncing… → Synced</span></div></div>
          <div class="m-where-steps"><span class="done">Saved on device ✓</span> → <span class="now">Syncing</span> → <span>Submitted</span></div>
          <div class="m-where-hint">Keep the app open until this finishes. If it fails, your draft stays on the device and you can Retry sync.</div>
        </div>
        <div class="m-card"><div class="m-row"><div><strong style="font-size:12px">Metro Diagnostics Andheri</strong><span class="m-hint" style="display:block">Waiting — syncing in order</span></div><span class="m-pill pill-warning">Pending sync</span></div></div>
      </div>`;
    return pairPhones(queued, syncing, "Queued — Pending sync, not submitted", "Syncing — progress and safe-to-keep-open note");
  }

  function syncSuccessPhone() {
    return screenPhone(`
      ${topBar({ title: "Sync complete", subtitle: "2 drafts synced", action: '<span class="inline-link" style="font-size:12px">Done</span>' })}
      <div class="m-body">
        <div class="m-card" style="text-align:center;padding:13px 12px">
          <div style="width:38px;height:38px;border-radius:50%;background:#ddeee4;color:#15603a;display:grid;place-items:center;margin:0 auto 7px">${U.icon("check", 18)}</div>
          <strong style="font-size:13px">Sync complete</strong>
          <div class="m-hint" style="margin-top:3px">2 drafts submitted · 01 Jan 2027, 10:35 IST</div>
        </div>
        <div class="m-card">
          <div class="m-row"><div><strong style="font-size:12.5px">Sunrise Diagnostic Centre</strong><span class="m-hint" style="display:block">Synced ✓ · 3 photos uploaded</span></div><span class="m-pill pill-success">Synced</span></div>
          <div class="m-where">
            <div class="m-where-head"><span class="m-where-ico">${U.icon("clock", 13)}</span><div><strong>Waiting with Reporting manager</strong><span class="m-where-sub">Arjun Deshmukh · Reporting manager · Step 1 of 1</span></div></div>
            <div class="m-where-steps"><span class="done">Synced ✓</span> → <span class="now">Pending approval</span> → <span>Centre created</span></div>
            <div class="m-where-hint">Now that sync succeeded, this is a real submitted proposal. If it is urgent, contact your reporting manager and share the proposal in Centre approvals.</div>
          </div>
        </div>
        <div class="m-card"><div class="m-row"><div><strong style="font-size:12px">Metro Diagnostics Andheri</strong><span class="m-hint" style="display:block">Synced ✓ · update request</span></div><span class="m-pill pill-success">Synced</span></div></div>
        <div class="m-banner m-banner-info">${U.icon("info", 12)}<span>Pending sync is now empty. Only after this step does the request appear to the office for approval.</span></div>
        <div class="m-btn">Back to home</div>
      </div>`, "Sync success — queued becomes Synced, then follows A24 pending-approval status");
  }

  function syncErrorPhones() {
    var conn = `${topBar({ title: "Sync problem", subtitle: "1 draft still on this device" })}
      <div class="m-body">
        <div class="m-banner m-banner-error">${U.icon("alert", 12)}<span><strong>Couldn’t sync — connection lost.</strong> Your draft is still saved on this device; nothing was lost or submitted.</span></div>
        <div class="m-card m-error-card">
          <div class="m-section-label" style="margin-top:0">Sunrise Diagnostic Centre</div>
          <div class="m-hint" style="line-height:1.6"><strong>What happened:</strong> upload stopped after 2 of 3 photos.<br><strong>Why:</strong> the internet connection dropped during sync.<br><strong>What to do:</strong> reconnect to Wi-Fi or mobile data and tap Retry sync. Your fields and photos are kept.</div>
          <div class="m-btn" style="margin-top:10px">Retry sync</div>
          <div class="m-hint" style="text-align:center;margin-top:6px">Keep working offline</div>
        </div>
        <div class="m-card"><div class="m-row"><div><strong style="font-size:12px">Metro Diagnostics Andheri</strong><span class="m-hint" style="display:block">Not attempted yet — queued</span></div><span class="m-pill pill-warning">Pending sync</span></div></div>
      </div>`;
    var problem = `${topBar({ title: "Sync problem", subtitle: "1 draft needs attention" })}
      <div class="m-body">
        <div class="m-banner m-banner-error">${U.icon("alert", 12)}<span><strong>Couldn’t sync one visit.</strong> The draft stays on this device.</span></div>
        <div class="m-card m-error-card">
          <div class="m-section-label" style="margin-top:0">Metro Diagnostics Andheri · update centre</div>
          <div class="m-list-item"><div class="m-list-main"><strong>Session expired</strong><span><strong>Why:</strong> you were signed out while offline.<br><strong>What to do:</strong> sign in again; the draft stays on this device. Do not discard it.</span></div><span class="m-pill pill-neutral">Sign in</span></div>
          <div class="m-list-item"><div class="m-list-main"><strong>Visit changed on server</strong><span><strong>Why:</strong> the record was updated by the office while you were offline.<br><strong>What to do:</strong> refresh to see the latest; your local copy is kept so you can compare and save again.</span></div><span class="m-pill pill-warning">Conflict</span></div>
          <div class="m-list-item" style="border-bottom:0"><div class="m-list-main"><strong>Server validation failed</strong><span><strong>Why:</strong> phone number is not valid.<br><strong>What to do:</strong> open the draft, fix the highlighted field and Save &amp; queue again.</span></div><span class="m-pill pill-danger">Fix draft</span></div>
        </div>
        <div class="m-card"><div class="m-section-label" style="margin-top:0">How sync errors are written</div><div class="m-hint" style="line-height:1.6"><strong>What happened</strong> — which visit failed to sync.<br><strong>Why</strong> — connection, session, conflict or validation.<br><strong>What to do</strong> — Retry sync, sign in, refresh, or fix the field. Draft always kept.</div></div>
      </div>`;
    return pairPhones(conn, problem, "Connection failure — reason, Retry sync, draft kept", "Other sync outcomes — session, conflict, validation");
  }

  function editPendingPhone() {
    return screenPhone(`
      ${topBar({ title: "Edit visit", subtitle: "Sunrise Diagnostic Centre · Pending sync" })}
      <div class="m-body">
        <div class="m-banner m-banner-warn">${U.icon("clock", 12)}<span><strong>This visit is still Pending sync.</strong> Editing keeps it on this device until it syncs.</span></div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Centre details</div>
          <div class="m-field"><label>Centre name <span class="req">*</span></label><input type="text" value="Sunrise Diagnostic Centre"></div>
          <div class="m-field"><label>Contact phone <span class="req">*</span></label><input type="text" value="+91 98765 43210"></div>
          <div class="m-field" style="margin-bottom:0"><label>PIN code <span class="req">*</span></label><input type="text" value="411001"></div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Photos</div>
          <div class="m-evidence"><div class="m-thumb">${U.slipSvg()}</div><div class="m-list-main"><strong>3 photos saved on device</strong><span>shop-board.jpg · storefront.jpg · prescription-pad.jpg</span></div></div>
        </div>
        <div class="m-banner m-banner-info">${U.icon("info", 12)}<span><strong>Saving replaces the record and queues it for sync.</strong> The previous queued version is replaced, not duplicated.</span></div>
        <div class="m-row" style="gap:8px"><div class="m-btn m-btn-secondary" style="flex:1">Cancel</div><div class="m-btn" style="flex:1.2">Save &amp; queue</div></div>
        <div class="m-hint" style="text-align:center;margin-top:6px">Discard draft asks for confirmation; discarding removes this draft from the device and cannot be undone.</div>
      </div>`, "Edit pending visit — save replaces record and re-queues sync");
  }

  function approvalSheet() {
    var checks = [
      "<strong>Offline home:</strong> offline banner and Pending sync card with count, plain text “saved locally and waiting to sync. You can keep working offline.”, draft row with Edit and disabled Sync now explaining reconnect needed.",
      "<strong>Offline review:</strong> draft is saved locally with “Saved on this device · waiting to sync”, status Pending sync, and clear action Save draft / Save &amp; queue.",
      "<strong>Queue &amp; syncing:</strong> visits list shows Pending sync cards and not-submitted hint; Sync now moves to progress card with current item/photo count and keep-app-open note; order preserved.",
      "<strong>Sync success:</strong> success card “Sync complete”; row becomes Synced; A24 pending-approval card appears only after sync (Waiting with Reporting manager, step 1 of 1).",
      "<strong>Sync failure:</strong> A24 error card for connection loss (What happened: upload stopped after 2 of 3 photos; Why: connection dropped; What to do: reconnect and Retry sync; Keep working offline). Other outcomes named the same way: session expired, visit changed on server (conflict), server validation failed (fix field).",
      "<strong>Edit pending visit:</strong> explains editing a pending visit keeps it on device; copy from live app “Saving replaces the record and queues it for sync.”; discard draft warns removal from device.",
      "<strong>Safety rule:</strong> queued is never shown as submitted; drafts/photos are kept on every failure; no silent deletion; no fake sync success."
    ];
    return `<div class="site-page"><div class="approval-sheet">
      <div class="approval-hero"><span class="eyebrow">Flow 14 · Android offline, sync &amp; recovery</span>
        <h1>Approval summary — offline, sync &amp; recovery</h1>
        <p>Please confirm these design decisions for Rohan Mehta (Field engineer). The flow explains the existing on-device draft + sync model; no Room/SyncWorker/API logic is changed by this mockup.</p></div>
      <div class="approval-body">
        <div class="approval-grid">
          <div class="approval-card"><h3>${U.icon("check", 13)} Design to approve</h3>
            <ul class="check-list">${checks.map(function (c) { return '<li><span class="check-box"></span><span>' + c + "</span></li>"; }).join("")}</ul></div>
          <div>
            <div class="approval-card" style="margin-bottom:10px"><h3>${U.icon("shield", 13)} Decisions / confirmations for Product Owner &amp; Android Tech Lead</h3>
              <div class="decision-row"><strong>Conflict handling wording</strong><span>Mockup shows “Visit changed on server — refresh to see latest; local copy kept”. Confirm actual SyncWorker conflict behaviour. If conflicts cannot be detected yet, mark this as a future state and keep connection/session/validation errors.</span></div>
              <div class="decision-row"><strong>Session expiry while offline</strong><span>Confirm sign-in flow preserves unsent drafts on the device. Mockup states drafts stay — must match real token-expiry handling.</span></div>
              <div class="decision-row"><strong>Sync order &amp; duplicates</strong><span>Mockup says queued items sync in creation order and editing replaces the queued record, not duplicates. Confirm existing Room/SyncWorker behaviour before implementation.</span></div>
              <div class="decision-row"><strong>Status labels</strong><span>“Pending sync” and “Synced” match live labels; “Syncing…” progress is proposed. Confirm terminology with Android dev.</span></div>
              <div class="decision-row"><strong>No silent discard</strong><span>Confirm discard-draft requires explicit confirmation and sync failures never auto-delete local drafts.</span></div>
            </div>
            <div class="approval-card"><h3>${U.icon("info", 13)} Scope check</h3><p class="field-hint" style="margin:0">No new routes, screens or dependencies (A19). Uses existing offline/Room/SyncWorker behaviour and labels (Visit syncState synced/pending, Home “Pending sync”, Edit visit queue copy). Error presentation follows A24; no API or validation change proposed.</p></div>
          </div>
        </div>
        <div class="approval-card" style="margin-top:12px"><h3>${U.icon("edit", 13)} Sign-off / changes requested</h3>
          <div class="signoff-grid"><div><div class="signoff-line"></div><div class="signoff-label">Approved / changes requested by</div></div><div><div class="signoff-line"></div><div class="signoff-label">Role</div></div><div><div class="signoff-line"></div><div class="signoff-label">Date</div></div></div>
          <div style="margin-top:8px"><div class="signoff-line"></div><div class="signoff-label">Comments / changes requested</div></div>
          <div class="print-note">${U.icon("printer", 12)} Use Print / Save PDF to share comments. Feedback log: flow-14-android-offline-sync/feedback.md.</div></div>
      </div>
    </div></div>`;
  }

  window.ANITA_FLOW = {
    id: "flow-14-android-offline-sync",
    shortTitle: "Android offline & sync",
    title: "Flow 14 — Android offline, sync & recovery",
    persona: "rohan",
    personasNote: "SAMPLE DATA: fictional drafts, visits and sync states — design mockup only, nothing is saved or sent.",
    steps: [
      { id: "cover", shortTitle: "Overview", title: "Offline, sync & recovery — saved on device, never faked", route: "Flow overview", chapter: "Overview", persona: "rohan", screen: coverScreen(),
        see: "A one-page map of the offline reliability journey on Android.",
        do: "Read the journey and press Next to step through offline home, local draft, queue, syncing, success, failure and edit.",
        next: "Step 2 shows Home while offline.", why: "Field work happens without signal; users must trust that drafts are safe and know exactly what has reached the server.",
        ask: "Does this explain how offline work reaches the office?", tech: "Grounded in Android Room draft/sync model (Visit syncState synced/pending), HomeScreen Pending sync copy, EditVisitScreen queue copy, SyncWorker 'anita-visit-sync'. Design proposal for state presentation; no code change." },
      { id: "offline-home", shortTitle: "Offline home", title: "Home offline — Pending sync card and clear offline state", route: "Android · Home (offline)", chapter: "Offline", persona: "rohan", screen: offlineHomePhone(),
        see: ["Warning banner: You are offline. Drafts save on this device and sync when a connection is available.", "Pending sync card: 1 visit saved locally and waiting to sync (“You can keep working offline.”), draft row with Edit, disabled Sync now explaining reconnect is needed.", "Capture/ticket actions remain available; note that nothing is marked submitted until server accepts."],
        do: "Keep working offline or edit the waiting draft; reconnect to enable Sync now.", next: "Step 3 shows a centre review saved locally.", why: "Offline should feel like a normal mode, not an error; the pending count tells the engineer what still has to go.", changed: "Offline banner + Pending sync card with existing labels; disabled Sync now gives reason instead of failing silently.", ask: "Is it clear which work is still only on the device?", tech: "HomeScreen pending-sync wording (“saved locally and waiting to sync. You can keep working offline.”), VisitDao pending count / syncState pending. No API change." },
      { id: "offline-review", shortTitle: "Offline review", title: "Offline review — saved on device, waiting to sync", route: "Android · Centre review (offline)", chapter: "Offline", persona: "rohan", screen: reviewOfflinePhone(),
        see: ["Review form as usual; banner says extracted from 2 photos and editable offline.", "Offline banner: “Saved on this device · waiting to sync. This is still a local draft — status: Pending sync. It will submit automatically when online.”", "Buttons Save draft / Save &amp; queue; helper says queued drafts are not sent yet and you can keep capturing."],
        do: "Check fields, then Save &amp; queue the draft for sync when online.", next: "Step 4 shows the queued drafts and syncing progress.", why: "The engineer must not believe the proposal is already submitted; local draft and Pending sync are stated explicitly.", changed: "Offline status renamed from vague saved note to explicit Pending sync state with what happens next. Existing offline/Room behaviour preserved.", ask: "Is the difference between saved draft and submitted proposal obvious?", tech: "CentreReviewScreen / CentreDraftViewModel offline save; Room draft store. No SyncWorker change." },
      { id: "queue-sync", shortTitle: "Queue & syncing", title: "Pending sync queue — from waiting to Syncing", route: "Android · My visits", chapter: "Sync", persona: "rohan", screen: queuePairPhones(),
        see: ["Left: offline banner “2 drafts waiting”; visit cards with Pending sync pills, saved time/photos, Edit link, “Not yet submitted” hint; note Sync now becomes active when connection returns.", "Right: syncing progress card “Syncing 1 of 2 drafts… Sunrise Diagnostic Centre uploading 3 photos”; tracker Saved on device ✓ → Syncing (current) → Submitted; note keep app open and Retry sync if fails; second draft waits in order."],
        do: "When back online, tap Sync now; keep the app open while sync runs.", next: "Step 5 shows sync success.", why: "Order and progress reduce uncertainty; users know which visit is uploading and that drafts remain safe if interrupted.", changed: "Queue and syncing states made explicit with tracker and photo progress; existing sync order/worker behaviour referenced.", ask: "Is the syncing progress clear enough to trust which visit is uploading?", tech: "VisitDao pending list order createdAt ASC; SyncWorker 'anita-visit-sync'. Progress/photo-step copy to confirm with Android dev; no new API." },
      { id: "sync-success", shortTitle: "Sync success", title: "Sync complete — Synced and then pending approval", route: "Android · Sync complete", chapter: "Sync", persona: "rohan", screen: syncSuccessPhone(),
        see: ["Success card: Sync complete · 2 drafts submitted · time.", "Row Sunrise Diagnostic Centre now Synced ✓ with 3 photos uploaded; A24 pending card appears: Waiting with Reporting manager · Arjun Deshmukh · Step 1 of 1; tracker Synced ✓ → Pending approval → Centre created; urgent contact hint.", "Metro Diagnostics Andheri shows Synced; info note says Pending sync is empty and only now does the request appear to the office."],
        do: "Return to home; follow up on pending approval only after sync succeeded.", next: "Step 6 shows what happens when sync fails.", why: "Sync success is the moment a draft becomes a real submission; showing the approval holder next closes the loop.", changed: "Success state connects queued → synced → A24 pending approval; no fake submitted status before sync.", ask: "Is it clear that approval starts only after sync succeeds?", tech: "SyncWorker success sets syncState synced; then existing proposal approval flow. Pending card follows A24." },
      { id: "sync-errors", shortTitle: "Sync errors", title: "Sync failure — reason, Retry sync, draft kept", route: "Android · Sync problem", chapter: "Recovery", persona: "rohan", screen: syncErrorPhones(),
        see: ["Left connection failure: banner “Couldn’t sync — connection lost. Your draft is still saved on this device; nothing was lost or submitted.” Card states What happened (upload stopped after 2 of 3 photos), Why (connection dropped), What to do (reconnect and tap Retry sync; fields/photos kept); actions Retry sync / Keep working offline; second draft still Pending sync.", "Right other outcomes: Session expired (sign in again; draft stays), Visit changed on server / conflict (refresh to compare; local copy kept), Server validation failed (open draft, fix highlighted field and Save &amp; queue again).", "Explanation card restates What happened / Why / What to do; draft always kept."],
        do: "Read why sync failed and follow the action: reconnect and Retry sync, sign in, refresh, or fix the field in the draft. Never discard the draft unless you intend to lose it.", next: "Step 7 shows editing a pending visit before sync.", why: "A failed sync is stressful in the field; naming the cause and preserving the draft avoids retyping and support calls.", changed: "Sync errors follow A24 standard with distinct outcomes (connection, session, conflict, validation); Retry only where meaningful; no auto-delete.", ask: "Would an engineer know what to do for each sync failure without calling support?", tech: "Error categories proposed; confirm actual SyncWorker error handling, token expiry, conflict detection and validation failure paths. No Room/SyncWorker logic change in mockup." },
      { id: "edit-pending", shortTitle: "Edit pending", title: "Edit a pending visit — save replaces the record and re-queues", route: "Android · Edit visit", chapter: "Recovery", persona: "rohan", screen: editPendingPhone(),
        see: ["Top bar Edit visit · Sunrise Diagnostic Centre · Pending sync; warning banner says visit is still Pending sync and editing keeps it on device until it syncs.", "Editable centre/contact fields; photos evidence thumbnail with 3 photos saved on device.", "Info banner: “Saving replaces the record and queues it for sync.” — previous queued version replaced, not duplicated. Buttons Cancel / Save &amp; queue; note discard asks confirmation and removes draft from device."],
        do: "Correct fields or photos, then Save &amp; queue. Use Cancel to keep the existing draft unchanged.", next: "Step 8 summarises decisions for approval.", why: "Engineers need to fix drafts before sync; they must know changes re-queue the same record and discarding is permanent.", changed: "Pending-sync context and replace-not-duplicate rule stated beside Edit visit form; discard confirmation note made explicit. Existing EditVisitScreen behaviour preserved.", ask: "Is it clear that editing re-queues the same visit rather than creating another?", tech: "EditVisitScreen copy “Saving replaces the record and queues it for sync.” VisitDetailScreen discard copy “This removes the visit from this device and deletes the synced copy. This cannot be undone.” Confirm draft-only discard wording." },
      { id: "approval", shortTitle: "Approval", title: "Approval summary & questions", route: "Approval summary", chapter: "Approve the flow", persona: "rohan", screen: approvalSheet(),
        see: "A printable summary of seven design points and the confirmations needed for offline/sync states.", do: "Use Print / Save PDF or record comments in flow-14-android-offline-sync/feedback.md.", next: "After Android dev confirms actual sync/conflict behaviour, this UX can be refined within Phase 9.", why: "Offline reliability must match real SyncWorker behaviour; approving the UX first prevents misleading promises.", ask: "Do you approve Flow 14 as shown, or what should change?", tech: "No implementation before sign-off. No new deps (A19); verify SyncWorker conflict/session/error handling and copy." }
    ]
  };
})();

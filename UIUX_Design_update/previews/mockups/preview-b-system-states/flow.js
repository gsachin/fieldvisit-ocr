/* Preview B — System states & feedback pattern library (web + Android + dark theme). SAMPLE DATA only. */
(function () {
  "use strict";
  var U = window.MockUI;

  function crumb(path) {
    return path.split(" / ").map(function (p, i, arr) { return i === arr.length - 1 ? '<span class="current">' + p + "</span>" : "<span>" + p + "</span>"; }).join('<span class="sep">/</span>');
  }
  function webPage(active, path, body, opts) {
    opts = opts || {};
    return U.webApp({ role: opts.role || "reporting_manager", persona: opts.persona || "arjun", active: active, crumb: crumb(path), badges: opts.badges || { queue: 2, tickets: 3, notifications: "dot" }, body: body });
  }
  function statusBar() { return `<div class="m-status"><span>9:41</span><span class="m-status-icons">${U.icon("phone", 10)} ${U.icon("chart", 10)} ${U.icon("check", 10)}</span></div>`; }
  function topBar(o) { o = o || {}; return `<div class="m-topbar"><span class="m-back">${U.icon("arrowLeft", 15)}</span><div style="flex:1;min-width:0"><div class="m-topbar-title">${o.title || ""}</div>${o.subtitle ? `<div class="m-topbar-sub">${o.subtitle}</div>` : ""}</div></div>`; }
  function phone(inner, dark) { return `<div class="phone${dark ? " preview-dark" : ""}"><div class="phone-screen">${statusBar()}${inner}</div></div>`; }
  function pairPhones(l, r, lc, rc) { return `<div class="phone-pair"><div>${phone(l)}${lc ? `<div class="phone-caption">${lc}</div>` : ""}</div><div>${phone(r)}${rc ? `<div class="phone-caption">${rc}</div>` : ""}</div></div>`; }

  function coverScreen() {
    return `<div class="site-page"><div class="cover">
      <div class="cover-top"><span class="eyebrow">Preview B · System states &amp; feedback pattern library</span>
        <h1>One consistent language for waiting, empty, loading, errors and dark mode</h1>
        <p class="cover-sub">A reference library of the A24 pending-status and error-message patterns across web and Android — plus the Android dark-theme companion. Use this as the single pattern source when implementing any screen.</p>
        <div class="cover-personas">
          <div class="cover-persona">${U.icon("clock", 18)}<div><strong>Pending status</strong><span>Stage · holder · waiting · next · contact</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.icon("alert", 18)}<div><strong>Errors</strong><span>What happened → Why → What to do</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.icon("eye", 18)}<div><strong>Dark theme (Android)</strong><span>Same tokens, light + dark parity</span></div></div>
        </div></div>
      <div class="cover-body">
        <div class="cover-section-label">What this library fixes</div>
        <div class="journey-grid">
          <div class="journey-card"><span class="j-num">1</span><h3>Web pending blocks</h3><p>Default, warning and no-approver-available variants with stage, holder, waiting time, next step and contact.</p></div>
          <div class="journey-card"><span class="j-num">2</span><h3>Web form &amp; action errors</h3><p>Summary banner + inline field error, explanation callout, retry rules, input preserved.</p></div>
          <div class="journey-card"><span class="j-num">3</span><h3>Web page states</h3><p>Loading, slow loading hint, empty, offline/server error, session expired and permission denied.</p></div>
          <div class="journey-card"><span class="j-num">4</span><h3>Android states</h3><p>Pending card, field error, submit error, offline queue vs synced, loading/error states.</p></div>
          <div class="journey-card"><span class="j-num">5</span><h3>Android dark theme</h3><p>Login, ticket detail, pending status and error screens using the same tokens in dark mode.</p></div>
          <div class="journey-card"><span class="j-num">6</span><h3>Accessibility rules</h3><p>Status live region polite; errors alert + focus; icon + text; contrast; 48dp targets.</p></div>
        </div>
        <div class="cover-foot"><div><h4>How to use this preview</h4><ul class="cover-list">
          <li>Reference for every flow's pending and error screens — especially new work after Flow 09 and the A24 developer instruction.</li>
          <li>Does not introduce a new route, component requirement or business rule; all copy follows <code>Dev_Handoff/01_Dev_Instructions_Pending_Approval_Visibility_and_Error_Messaging_v1.0.md</code>.</li>
          <li>Dark theme preview is design-only; Android tokens/values are already the implementation source (Material 3 + Manrope).</li>
        </ul></div>
        <div class="cover-note"><span class="sample-tag">Sample data</span><br><br>Patterns only — no real records. Design mockup only; nothing is saved or connected to the live app.</div></div>
      </div>
    </div></div>`;
  }

  function webPendingPatternsScreen() {
    var body = `
      ${U.pageHead("Pending status & error patterns", "Reference library for web — use the same anatomy on every screen that waits for approval or reports a problem.", "")}
      <div class="split-2">
        <div>
          ${U.panel("Pending status — default", "Teal · approval pending", U.pendingBox({
            title: "Waiting with Reporting manager approval queue",
            stage: "Step 1 of 1 · Approval decision · sample approver Arjun Deshmukh (Reporting manager)",
            rows: [["Submitted", "01 Jan 2027, 09:12 IST · Rohan Mehta · 2 days ago"], ["Current holder", "Reporting manager / Master data admin / System admin approvers"], ["Next after approval", "Centre record created · requester notified"], ["If urgent", "Contact Arjun Deshmukh · Reporting manager and share CR-1001"]],
            note: "Never show a bare Pending. Holder is named approver + role when known; otherwise role queue."
          }))}
          ${U.panel("Pending status — warning variant", "Amber · blocked or mismatch", U.pendingBox({
            warn: true,
            title: "Waiting with Accounts user approval",
            stage: "Step 1 of 1 · PO approval · sample approver Kavita Rao (Accounts user) · 5 h in this step",
            rows: [["Submitted", "PO-2027-0018 · linked to Q-2027-0042 · 5 h ago"], ["Current holder", "Accounts user approvers"], ["If approved", "PO approved · parts release becomes available"], ["If urgent", "Contact Accounts team and share PO-2027-0018"]],
            note: "Mismatch steps are never bulk-approved: an explicit exception reason is recorded first."
          }))}
          ${U.panel("No approver available — explicit blocked state", "Why + what to do", U.pendingBox({
            warn: true, icon: "alert",
            title: "No other inventory approver is available",
            stage: "The request cannot be approved by you — a different active inventory approver is required",
            rows: [["What happened", "Movement is proposed but waiting for an eligible approver"], ["Why", "You cannot approve your own request and no other active inventory approver exists"], ["What to do", "Contact your system admin to add another inventory approver"], ["Stock", "Stock will not change until someone can approve"]],
            note: "Existing backend flags other_approver_available / no_approver_available drive this state."
          }))}
        </div>
        <aside class="case-side">
          ${U.panel("Form error — summary + inline", "Validation example", '<div class="banner banner-error" role="alert">' + U.icon("alert", 14) + '<span><strong>Changes not saved — 1 field needs attention.</strong> Fix the sale price below and save again. Your other edits are kept.</span></div><div class="field invalid"><label>Sale price (₹) <span class="req">*</span></label><input type="text" value=""><span class="field-error">' + U.icon("alert", 11) + '<span><strong>Sale price is required.</strong> This part is chargeable, so a price above ₹0 is needed before saving. Enter the sale price to continue.</span></span></div>')}
          ${U.panel("Action error — What → Why → What to do", "Banner pattern", '<div class="banner banner-error">' + U.icon("alert", 14) + '<span><strong>Export couldn’t be prepared.</strong> No file was downloaded; filters are kept. <strong>Why:</strong> the server did not respond in time. <strong>What to do:</strong> try Export CSV again or narrow the date range.</span></div><div class="callout"><strong>Rules</strong><p>Retry only for transient causes; never show raw code/stack trace as the headline; keep typed input and drafts; move focus to summary or first invalid field; announce errors with <code>role="alert"</code>.</p></div>')}
          ${U.panel("Copy don’ts", "Avoid", '<ul class="cover-list"><li>“Something went wrong.”</li><li>“Error 500 / validation failed.”</li><li>“Pending” with no holder or next step.</li><li>Invented SLAs (“usually reviewed in 2 days”) unless PO-approved.</li><li>Fake named approver or exposed personal phone number.</li></ul>')}
        </aside>
      </div>`;
    return webPage("queue", "System patterns / Pending & errors", body, { badges: { queue: 2, tickets: 1, notifications: "dot" } });
  }

  function webStatesScreen() {
    var body = `
      ${U.pageHead("Loading, empty & page states", "Reference library for web — each state explains what is happening and what the user can do.", "")}
      <div class="split-2">
        <div>
          ${U.panel("Loading — initial and slow", "Never a blank screen", '<div class="card-list"><div class="list-card"><div class="list-card-title">Loading service tickets…</div><div class="list-card-sub">Checking for your latest service visits. A labelled spinner appears immediately.</div></div><div class="list-card"><div class="list-card-title">Taking longer than expected…</div><div class="list-card-sub">Still trying to reach the server. You can <span class="inline-link">Keep waiting</span> or <span class="inline-link">Retry</span>. Existing data stays visible if this is a refresh.</div></div></div>')}
          ${U.panel("Empty states", "No records vs no match", '<div class="card-list"><div class="list-card"><div class="list-card-title">No service tickets yet</div><div class="list-card-sub">Tickets raised by engineers will appear here. <span class="inline-link">Refresh</span></div></div><div class="list-card"><div class="list-card-title">No tickets match these filters</div><div class="list-card-sub">Try a wider date range or clear filters. <span class="inline-link">Clear filters</span></div></div></div>')}
          ${U.panel("Offline / server error", "Full-state card for page load", '<div class="banner banner-error">' + U.icon("alert", 14) + '<span><strong>Couldn’t load tickets.</strong> <strong>Why:</strong> this device has no internet connection. <strong>What to do:</strong> reconnect and try again. <span class="inline-link">Try again</span></span></div>')}
        </div>
        <aside class="case-side">
          ${U.panel("Session expired", "Sign in again — input kept", '<div class="banner banner-warn">' + U.icon("clock", 14) + '<span><strong>Session expired.</strong> You were signed out after inactivity. <strong>What to do:</strong> sign in again to continue — unsaved form entries on this page are kept while you sign in.</span></div><div class="decision-actions">' + U.btn("Sign in again", "btn-primary", "arrowRight") + "</div>")}
          ${U.panel("Permission denied", "Explain role, not hidden data", '<div class="banner banner-warn">' + U.icon("lock", 14) + '<span><strong>You don’t have access to this page.</strong> <strong>Why:</strong> your role does not include this area. <strong>What to do:</strong> go to your workspace or ask your manager/administrator if you need access. The page never reveals whether a hidden record exists.</span></div><div class="decision-actions">' + U.btn("Go to your workspace", "btn-primary", "arrowRight") + U.btn("Sign out / switch account", "", "undo") + "</div>")}
          ${U.panel("Refresh failed — keep existing data", "Inline warning above list", '<div class="banner banner-warn">' + U.icon("alert", 14) + '<span><strong>Couldn’t refresh.</strong> Showing the last loaded list. <strong>Why:</strong> the server didn’t respond in time. <span class="inline-link">Retry</span></span></div><p class="panel-note">Rows below remain interactive; nothing disappears on refresh failure.</p>')}
          ${U.panel("Accessibility rules", "Implementation notes", '<ul class="cover-list"><li>Status updates: <code>role="status"</code> / polite live region.</li><li>Errors: <code>role="alert"</code> or assertive live region + focus to summary/first invalid field.</li><li>Icon + text always; contrast AA; keyboard operable.</li><li>Do not rely on placeholder text as the only label.</li></ul>')}
        </aside>
      </div>`;
    return webPage("tickets", "System patterns / Page states", body, { badges: { queue: 2, tickets: 3, notifications: "dot" } });
  }

  function androidStatesScreen() {
    var left = `${topBar({ title: "Ticket detail", subtitle: "LifeCare Diagnostics" })}
      <div class="m-body">
        <div class="m-row" style="margin-bottom:8px"><span class="m-pill pill-info">${U.icon("clock", 9)} In progress</span><span class="m-hint">Cooling fan replacement</span></div>
        <div class="m-where">
          <div class="m-where-head"><span class="m-where-ico">${U.icon("clock", 13)}</span><div><strong>Waiting with Reporting manager</strong><span class="m-where-sub">Arjun Deshmukh · Reporting manager · Step 1 of 1</span></div></div>
          <div class="m-where-steps"><span class="done">Submitted ✓</span> → <span class="now">Pending approval</span> → <span>Approved</span></div>
          <div class="m-where-hint">If it is urgent, contact your reporting manager and share TKT-2027-0042.</div>
        </div>
        <div class="m-where m-where--warn" style="margin-top:8px">
          <div class="m-where-head"><span class="m-where-ico">${U.icon("alert", 13)}</span><div><strong>No other inventory approver is available</strong><span class="m-where-sub">A different active inventory approver is required</span></div></div>
          <div class="m-where-hint">You cannot approve your own request. Contact your system admin to add another inventory approver; stock will not change until then.</div>
        </div>
        <div class="m-card" style="margin-top:9px">
          <div class="m-section-label" style="margin-top:0">Form error anatomy</div>
          <div class="m-field"><label>Replacement photo <span class="req">*</span></label><div class="m-hint" style="margin-bottom:4px">Replaced movement · 2 pcs</div><div class="m-field-error">${U.icon("alert", 11)}<span><strong>Replacement photo required.</strong> A Replaced movement needs a photo of the replaced part. Attach one to continue.</span></div></div>
          <div class="m-btn m-btn-secondary" style="min-height:38px">Attach replacement photo</div>
        </div>
      </div>`;
    var right = `${topBar({ title: "My tickets", subtitle: "Service visits you have raised" })}
      <div class="m-body">
        <div class="m-card m-error-card" style="text-align:center;padding:15px 14px">
          <div style="width:36px;height:36px;border-radius:50%;background:#fceceb;color:#99302e;display:grid;place-items:center;margin:0 auto 8px">${U.icon("alert", 17)}</div>
          <strong style="font-size:12.5px">Couldn’t load tickets</strong>
          <div class="m-hint" style="margin-top:4px;text-align:left"><strong>Why:</strong> this device has no internet connection.</div>
          <div class="m-hint" style="margin-top:3px;text-align:left"><strong>What to do:</strong> reconnect to Wi-Fi or mobile data, then tap Try again. Tickets already on screen stay visible.</div>
          <div class="m-btn" style="margin-top:10px">Try again</div>
        </div>
        <div class="m-card"><div class="m-section-label" style="margin-top:0">Offline queued vs synced</div><div class="m-list-item"><div class="m-list-main"><strong>Sunrise Diagnostic Centre</strong><span>Saved 9:12 AM · 3 photos on device · not yet submitted</span></div><span class="m-pill pill-warning">Pending sync</span></div><div class="m-list-item" style="border-bottom:0"><div class="m-list-main"><strong>Metro Diagnostics Andheri</strong><span>Synced 10:35 AM · appears to office for approval</span></div><span class="m-pill pill-success">Synced</span></div></div>
        <div class="m-banner m-banner-warn">${U.icon("clock", 12)}<span><strong>Sync failure:</strong> Couldn’t sync — connection lost. Draft saved on device; reconnect and tap Retry sync.</span></div>
      </div>`;
    return pairPhones(left, right, "Android — pending cards, blocked state and inline field error", "Android — loading error, queued vs synced");
  }

  function androidDarkScreen() {
    var login = `${topBar({ title: "Field service", subtitle: "Sign in to capture centres and work your visits." })}
      <div class="m-body">
        <div class="m-card">
          <div class="m-field"><label>Mobile number</label><input type="text" value="+91 98666 77889"></div>
          <div class="m-field"><label>Password</label><input type="password" value="••••••••"></div>
          <div class="m-btn">Sign in ${U.icon("arrowRight", 14)}</div>
          <div class="m-divider"></div>
          <div class="m-btn m-btn-secondary">Sign in with identity provider</div>
        </div>
        <div class="m-card"><div class="m-row"><div class="m-section-label" style="margin:0">Server</div><span class="m-pill pill-success">${U.icon("check", 9)} Connected</span></div><div class="m-field" style="margin-top:7px;margin-bottom:0"><label>Server URL</label><input type="text" value="https://api.example.test"><span class="m-hint">HTTPS only. No path or trailing slash.</span></div></div>
        <div class="m-hint" style="text-align:center">Dark theme uses the same AnitaTheme tokens — no hardcoded colours.</div>
      </div>`;
    var detail = `${topBar({ title: "TKT-2027-0041", subtitle: "LifeCare Diagnostics" })}
      <div class="m-body">
        <div class="m-row" style="margin-bottom:8px"><span class="m-pill pill-info">${U.icon("clock", 9)} In progress</span><span class="m-hint">Cooling fan replacement</span></div>
        <div class="m-banner m-banner-warn">${U.icon("alert", 12)}<span><strong>Completion blocked — 1 material is waiting with Inventory.</strong> Inventory must approve or reject X-Ray Tube Fuse 5A before you can complete this visit.</span></div>
        <div class="m-where m-where--warn">
          <div class="m-where-head"><span class="m-where-ico">${U.icon("clock", 13)}</span><div><strong>Waiting with Inventory approval queue</strong><span class="m-where-sub">Priya Nair · Inventory user · Step 1 of 1 · submitted 1 h ago</span></div></div>
          <div class="m-where-steps"><span class="done">Submitted ✓</span> → <span class="now">Pending approval</span> → <span>Approved / Rejected</span></div>
          <div class="m-where-hint">You cannot approve your own request. If urgent, contact Priya Nair and share TX-2027-0194.</div>
        </div>
        <div class="m-card" style="margin-top:9px"><div class="m-section-label" style="margin-top:0">Materials</div><div class="m-list-item"><div class="m-list-main"><strong>X-Ray Tube Fuse 5A</strong><span>Used 2 pcs · MAT-XR-001 · TX-2027-0194</span></div><span class="m-pill pill-warning">Pending · Inventory</span></div><div class="m-list-item" style="border-bottom:0"><div class="m-list-main"><strong>Cooling Fan Assembly</strong><span>Used 1 pc · MAT-XR-014</span></div><span class="m-pill pill-success">Approved</span></div></div>
        <div class="m-card m-error-card"><div class="m-section-label" style="margin-top:0">Error example in dark theme</div><div class="m-field-error">${U.icon("alert", 11)}<span><strong>Replacement photo required.</strong> Attach a photo of the replaced part to continue.</span></div></div>
      </div>`;
    return `<div class="phone-pair"><div><div class="phone preview-dark"><div class="phone-screen">${statusBar()}${login}</div></div><div class="phone-caption">Dark theme — Login and Settings server card</div></div><div><div class="phone preview-dark"><div class="phone-screen">${statusBar()}${detail}</div></div><div class="phone-caption">Dark theme — Ticket pending card, material gate and error</div></div></div>`;
  }

  function summaryScreen() {
    return `<div class="site-page"><div class="approval-sheet">
      <div class="approval-hero"><span class="eyebrow">Preview B · System states &amp; feedback</span><h1>Usage rules — pending status, errors &amp; dark theme</h1><p>This library is the visual companion to <code>Dev_Handoff/01_Dev_Instructions_Pending_Approval_Visibility_and_Error_Messaging_v1.0.md</code> (A24). Use these patterns on every new or revised screen.</p></div>
      <div class="approval-body">
        <div class="approval-grid">
          <div class="approval-card"><h3>${U.icon("check", 13)} Must-follow rules</h3><ul class="check-list">
            <li><span class="check-box"></span><span><strong>No bare Pending:</strong> every pending surface shows stage/step, holder (named approver + role when known, else role queue), submitted/waiting time, next step and who to contact.</span></li>
            <li><span class="check-box"></span><span><strong>No-approver is blocked:</strong> explicit warning with why (self-approval / no other active approver) and system-admin action; stock does not change.</span></li>
            <li><span class="check-box"></span><span><strong>Errors say What happened → Why → What to do:</strong> inline under field + summary if multiple; action failures next to action or top of panel; page failures full state.</span></li>
            <li><span class="check-box"></span><span><strong>Preserve work &amp; retry only when safe:</strong> typed values/photos/drafts stay; Retry for transient (offline, timeout, upload drop); no Retry for validation, permission, session or no-approver.</span></li>
            <li><span class="check-box"></span><span><strong>Queued ≠ submitted:</strong> Pending sync/queued on device shown distinctly; show Submitted/approval status only after server accepts.</span></li>
            <li><span class="check-box"></span><span><strong>Dark theme parity:</strong> Android uses AnitaTheme tokens (light + dark); same status pills, pending card tones, error colours and 48dp targets; contrast AA.</span></li>
            <li><span class="check-box"></span><span><strong>Accessibility:</strong> status polite live region; errors assertive + focus to summary/first invalid field; icon + text never colour alone; no raw codes/stack traces/tokens on screen.</span></li>
          </ul></div>
          <div>
            <div class="approval-card" style="margin-bottom:10px"><h3>${U.icon("info", 13)} Where used</h3><p class="field-hint" style="margin:0">Flows 01–16: pending cards in Flow 02, 04, 05, 06, 07, 09, 11, 13, 14, 15; error steps in Flow 09 (step 13), Flow 10 (step 6), Flow 13 (step 8), Flow 14 (step 6), Flow 08/16 import errors; dark theme companion for Android Flow 09/11/13/14 screens.</p></div>
            <div class="approval-card"><h3>${U.icon("shield", 13)} Scope &amp; approval</h3><p class="field-hint" style="margin:0">Pattern/reference preview only — no new routes, APIs, validation or permissions. Android dark theme uses existing AnitaTheme values; no new dependencies (A19). Approve this pattern library once and reuse it across all flows instead of re-deciding state copy per screen.</p></div>
          </div>
        </div>
        <div class="approval-card" style="margin-top:12px"><h3>${U.icon("edit", 13)} Sign-off / changes requested</h3>
          <div class="signoff-grid"><div><div class="signoff-line"></div><div class="signoff-label">Approved / changes requested by</div></div><div><div class="signoff-line"></div><div class="signoff-label">Role</div></div><div><div class="signoff-line"></div><div class="signoff-label">Date</div></div></div>
          <div style="margin-top:8px"><div class="signoff-line"></div><div class="signoff-label">Comments / changes requested</div></div>
          <div class="print-note">${U.icon("printer", 12)} Use Print / Save PDF to share comments. Feedback log: preview-b-system-states/feedback.md.</div></div>
      </div>
    </div></div>`;
  }

  window.ANITA_FLOW = {
    id: "preview-b-system-states",
    shortTitle: "System states & feedback",
    title: "Preview B — System states, feedback & dark theme",
    persona: "priya",
    personasNote: "SAMPLE DATA: pattern library only — no real records; design mockup only.",
    steps: [
      { id: "cover", shortTitle: "Overview", title: "System states & feedback pattern library", route: "Preview overview", chapter: "Overview", persona: "priya", screen: coverScreen(),
        see: "A one-page map of the A24 state/error pattern library and Android dark-theme companion.", do: "Read and step through the web patterns, Android states, dark theme and usage rules.", next: "Step 2 shows web pending & error patterns.", why: "Consistent state language reduces support calls and makes every flow feel trustworthy.", ask: "Should this pattern library be the single reference for all pending/error states?", tech: "Reference companion to Dev_Handoff/01_Dev_Instructions_Pending_Approval_Visibility_and_Error_Messaging_v1.0.md (A24); mockup patterns only." },
      { id: "web-pending-errors", shortTitle: "Web pending & errors", title: "Web — pending status variants, blocked no-approver state and error anatomy", route: "Patterns · Web pending & errors", chapter: "Web patterns", persona: "arjun", screen: webPendingPatternsScreen(),
        see: ["Left: pending box default teal (Reporting manager approval, step 1 of 1), warning amber (Accounts PO approval, mismatch), and blocked no-approver state with What happened/Why/What to do/Stock rows.", "Right: form error summary + inline field error, action error banner (export failed with What/Why/What to do), copy don’ts."],
        do: "Use these exact variants on every web pending/error screen; adapt names, steps and references from real data.", next: "Step 3 shows loading, empty and page states.", why: "One anatomy everywhere — no bare Pending, no generic error.", changed: "Consolidates patterns already applied in Flows 02–16 into one reference.", ask: "Are the pending and error variants complete for web?", tech: "Reference only; `.pending-box` / `.pending-box--warn` in mockup.css; A24 rules. No new components beyond shared pattern." },
      { id: "web-page-states", shortTitle: "Web page states", title: "Web — loading, slow, empty, offline, session, permission and refresh failure", route: "Patterns · Web page states", chapter: "Web patterns", persona: "arjun", screen: webStatesScreen(),
        see: ["Left: labelled loading, slow-loading hint with Keep waiting/Retry, empty (no records vs no filter match), offline/server full-state error.", "Right: session expired (sign in again, entries kept), permission denied (role explained, no hidden-data leak), refresh failure with existing list preserved, accessibility rules."],
        do: "Pick the state by cause: initial load, refresh failure, empty, auth, permission. Keep data visible on refresh failure.", next: "Step 4 shows Android state patterns.", why: "Page-level states are where users feel lost first; naming cause and next step keeps them in control.", changed: "Reference consolidating Flow 03/09/14 patterns; no new behaviour.", ask: "Are the web page states and accessibility notes sufficient?", tech: "Patterns aligned with (app)/loading.tsx, (app)/error.tsx, login/no-access, A24; no API change." },
      { id: "android-states", shortTitle: "Android states", title: "Android — pending cards, blocked state, field errors, loading/offline and queued vs synced", route: "Patterns · Android states", chapter: "Android patterns", persona: "rohan", screen: androidStatesScreen(),
        see: ["Left: pending card Waiting with Reporting manager (step 1 of 1, tracker, contact), warn blocked card No other inventory approver is available, inline validation error under Replacement photo field.", "Right: Couldn’t load tickets error (Why no internet + What to do + Try again), offline queued vs synced rows (Pending sync / Synced), sync failure banner with draft saved + Retry sync."],
        do: "Use `.m-where` default/warn for pending and blocked states; `.m-field-error`/`.m-error-card` for errors; never show Submitted before sync accepts.", next: "Step 5 shows dark theme companion.", why: "Field engineers need the same certainty offline and online; queued vs submitted is critical.", changed: "Consolidates Flow 09/11/13/14 Android patterns into one reference.", ask: "Is the Android pending/error language consistent with what field users need?", tech: "Uses existing m-* CSS/mockup patterns; Kotlin implementation uses Material 3 + AnitaTheme tokens, 48dp targets, keyboard-safe forms; no new deps (A19)." },
      { id: "android-dark", shortTitle: "Dark theme", title: "Android dark theme companion — login, pending status, material gate and errors", route: "Patterns · Android dark theme", chapter: "Dark theme", persona: "rohan", screen: androidDarkScreen(),
        see: ["Two phones in dark theme: Login/Settings server card (Connected status pill, inputs, secondary OIDC button) and Ticket detail (In progress, Completion blocked warn banner, Waiting with Inventory pending card, Material rows, dark error example).", "Same tokens/patterns as light theme: status icon + text pills, pending card tone, error colour, readable contrast."],
        do: "Implement screens with AnitaTheme / LocalAnitaColors light + dark tokens — never hardcode colours per screen.", next: "Step 6 summarises usage rules for approval.", why: "Field engineers work outdoors and in dark environments; dark theme must be a first-class companion, not an afterthought.", changed: "Design preview of dark theme using same component anatomy; existing Android theme tokens referenced; no new dependency.", ask: "Does the dark theme feel like the same product with equal clarity?", tech: "Design preview only. Implementation: existing AnitaTheme / LocalAnitaColors and values-night tokens; no hardcoded colour literals; contrast AA; no new deps." },
      { id: "summary", shortTitle: "Usage rules", title: "Usage rules & sign-off", route: "Patterns · Usage rules", chapter: "Approve", persona: "priya", screen: summaryScreen(),
        see: "A printable summary of must-follow rules, where the patterns are used and scope/approval.", do: "Use Print / Save PDF or record approval in preview-b-system-states/feedback.md.", next: "Once approved, reuse these patterns across all remaining implementation work and P1/P2 mockups.", why: "Approving once avoids re-litigating state copy on every screen.", ask: "Do you approve Preview B as the standard for pending, error and dark-theme states?", tech: "No implementation before sign-off; reference only. Aligns with A24 dev instruction." }
    ]
  };
})();

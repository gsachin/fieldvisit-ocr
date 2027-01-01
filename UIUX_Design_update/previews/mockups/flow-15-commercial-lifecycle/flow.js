/* Flow 15 — Commercial document lifecycle & exceptions (clickable mockup). SAMPLE DATA only. */
(function () {
  "use strict";
  var U = window.MockUI;

  function crumb(path) {
    return path.split(" / ").map(function (p, i, arr) { return i === arr.length - 1 ? '<span class="current">' + p + "</span>" : "<span>" + p + "</span>"; }).join('<span class="sep">/</span>');
  }
  function page(active, path, body, opts) {
    opts = opts || {};
    return U.webApp({ role: opts.role || "accounts", persona: opts.persona || "kavita", active: active, crumb: crumb(path), body: body });
  }
  function kvMini(rows) { return U.kv(rows, "one-col kv-small"); }

  function coverScreen() {
    return `<div class="site-page"><div class="cover">
      <div class="cover-top"><span class="eyebrow">Flow 15 · Commercial document lifecycle &amp; exceptions</span>
        <h1>From pending quotation to accepted, amended, released and handed to finance</h1>
        <p class="cover-sub">How Kavita Rao (Accounts user) follows a quotation through its approval chain, sends the signed link, records customer acceptance or rejection with a reason, amends to a new version when needed, approves a mismatched PO with an exception, reverses a parts release safely, and how Neha Kulkarni (System admin) monitors the commercial outbox.</p>
        <div class="cover-personas">
          <div class="cover-persona">${U.avatar("kavita")}<div><strong>Kavita Rao</strong><span>Accounts user · quotation &amp; PO lifecycle</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.avatar("neha")}<div><strong>Neha Kulkarni</strong><span>System admin · outbox monitor</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.icon("commercial", 18)}<div><strong>Every state explained</strong><span>Pending → issued → accepted/rejected → amended/PO → release</span></div></div>
        </div></div>
      <div class="cover-body">
        <div class="cover-section-label">The lifecycle states you are approving</div>
        <div class="journey-grid">
          <div class="journey-card"><span class="j-num">1</span><h3>Pending quotation</h3><p>Quotation detail while approval chain is in progress: current step, holder, waiting time and next step.</p></div>
          <div class="journey-card"><span class="j-num">2</span><h3>Issued &amp; sent</h3><p>Signed link created and added to delivery history; status and available actions update.</p></div>
          <div class="journey-card"><span class="j-num">3</span><h3>Customer response</h3><p>Acceptance recorded; rejection requires a reason and shows it on the record.</p></div>
          <div class="journey-card"><span class="j-num">4</span><h3>Amend to new version</h3><p>New draft version created; previous version retained as history.</p></div>
          <div class="journey-card"><span class="j-num">5</span><h3>PO approved &amp; release</h3><p>Mismatch exception reason recorded; release parts; reverse release creates compensating record.</p></div>
          <div class="journey-card"><span class="j-num">6</span><h3>Outbox monitor</h3><p>System admin sees pending, published and failed commercial outbox events.</p></div>
        </div>
        <div class="cover-foot"><div><h4>What you are approving</h4><ul class="cover-list">
          <li>Pending quotation detail with chain progress/holder (A24), issued + signed link outcome, accepted and rejected states, amend-to-new-version confirmation.</li>
          <li>PO approved with mismatch exception reason; parts release and reverse-release confirmation explaining compensating record/stock effect.</li>
          <li>Finance outbox monitor for System admin with pending/failed counts and clear read-only/role boundary.</li>
          <li>No new routes, statuses, pricing or permission changes; existing lifecycle actions and server calculations preserved.</li>
        </ul></div>
        <div class="cover-note"><span class="sample-tag">Sample data</span><br><br>People: Kavita Rao (Accounts user) · Neha Kulkarni (System admin). Documents: Q-2027-0042 / Q-2027-0040 · PO-2027-0018 / PO-2027-0017 · REL-2027-0011.<br><br>Design mockup only — nothing is saved or connected to the live app.</div></div>
      </div>
    </div></div>`;
  }

  function pendingDetailScreen() {
    var chain = U.timeline([
      { title: "Commercial approval — Accounts user", meta: "Pending · waiting on Kavita Rao (Accounts user) · 2 h in this step", body: "Batch 1 · step 1 of 2. Approving moves the quotation to inventory stock verification.", tone: "warn" },
      { title: "Inventory stock verification", meta: "Waiting · starts after commercial approval", tone: "muted" },
      { title: "Issued to customer", meta: "Waiting", tone: "muted" }
    ]);
    var body = `
      <div class="crumb-line"><span class="inline-link">Commercial register</span><span>/</span><span class="current">Q-2027-0042</span></div>
      ${U.pageHead("Quotation Q-2027-0042", "Version 1 · Pending approval · Sunrise Diagnostic Centre", U.pill("warning", "Pending approval", "clock"))}
      <div class="case-grid">
        <div class="case-main">
          ${U.panel("Quotation summary", "Server-calculated", U.kv([
            ["Centre", '<span class="inline-link">Sunrise Diagnostic Centre</span>'],
            ["Ticket", '<span class="inline-link mono">TKT-2027-0042</span>'],
            ["Version", "1"],
            ["Valid until", "31 Jan 2027"],
            ["Grand total", '<span class="mono">₹1,42,500.00</span>'],
            ["Created by", "Rohan Mehta · draft · office priced by Kavita Rao"]
          ], "two-col") + '<div class="callout" style="margin-top:8px"><strong>Pending — not yet sent to the customer</strong><p>Reviewing happens here; the signed link and PDF become available only after approvals complete and the quotation is issued.</p></div>')}
          ${U.panel("Quotation lines", "2 lines", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact"><thead><tr><th>Kind</th><th>Description</th><th class="num">Qty</th><th class="num">Line total</th></tr></thead><tbody><tr><td><span class="tag tag-teal">Service</span></td><td>Annual preventive maintenance — X-ray suite</td><td class="num mono">1 job</td><td class="num money">₹1,38,650.00</td></tr><tr><td><span class="tag">Material</span></td><td>X-Ray Tube Fuse 5A</td><td class="num mono">2 pcs</td><td class="num money">₹2,950.00</td></tr></tbody></table></div>`)}
        </div>
        <aside class="case-side">
          ${U.pendingBox({
            warn: true,
            title: "Waiting with Accounts user approval",
            stage: "Step 1 of 2 · Commercial approval · sample approver Kavita Rao (Accounts user) · 2 h in this step",
            rows: [
              ["Submitted", "Draft prepared by Rohan Mehta; priced and submitted 01 Jan 2027, 11:02 IST"],
              ["Current holder", "Accounts user approvers (commercial role)"],
              ["If approved", "Moves to inventory stock verification, then issued"],
              ["If urgent", "Contact the Accounts team and share Q-2027-0042"]
            ],
            note: "Chain steps, sequence and approver roles come from ApprovalChainOut. Named approver display follows A24 (role queue fallback)."
          })}
          ${U.panel("Approval chain", "Pending · batch 1", chain)}
          ${U.panel("Available actions", "Pending approval", '<p class="panel-note">No customer-facing actions yet. Approve or reject the pending step from the Approval inbox. Edit draft actions disappear once submitted.</p>' + '<div class="decision-actions" style="margin-top:8px">' + U.btn("Open Approval inbox", "btn-primary", "arrowRight") + "</div>")}
        </aside>
      </div>`;
    return page("commercial", "Work / Commercial register / Q-2027-0042", body);
  }

  function issuedSentScreen() {
    var body = `
      <div class="crumb-line"><span class="inline-link">Commercial register</span><span>/</span><span class="current">Q-2027-0042</span></div>
      ${U.pageHead("Quotation Q-2027-0042", "Version 1 · Issued · Sunrise Diagnostic Centre", U.pill("info", "Issued", "check") + ' <span class="id-chip">PDF ready</span>')}
      <div class="banner banner-ok">${U.icon("check", 14)}<span><strong>Signed link created and added to the delivery history.</strong> The customer can now view and respond to the issued quotation. Quotation Q-2027-0042 · version 1.</span></div>
      <div class="split-2">
        <div>
          ${U.panel("Quotation summary", "Issued 01 Jan 2027, 12:00 IST", U.kv([
            ["Centre", "Sunrise Diagnostic Centre"],
            ["Ticket", '<span class="mono">TKT-2027-0042</span>'],
            ["Grand total", '<span class="mono">₹1,42,500.00</span>'],
            ["Approvals", "Accounts user ✓ · Inventory stock verification ✓"],
            ["PDF", U.pill("success", "Ready", "check") + ' <span class="inline-link">Download PDF</span>'],
            ["Signed link", U.pill("info", "Sent", "mail")]
          ], "two-col"))}
          ${U.panel("What happens next", "", '<div class="card-list"><div class="list-card"><div class="list-card-title">Waiting for customer response</div><div class="list-card-sub">Customer accepts → record acceptance and capture PO. Customer rejects → record rejection with a required reason. No response yet.</div></div></div>')}
        </div>
        <aside class="case-side">
          ${U.panel("Quotation actions", "Status: Issued", '<div class="decision-actions">' + U.btn("Download PDF", "", "external") + U.btn("Send signed link", "btn-primary", "mail") + U.btn("Record customer acceptance", "", "check") + '</div><div class="decision-actions" style="margin-top:7px">' + U.btn("Record customer rejection", "btn-danger", "x") + U.btn("Amend to new version", "", "edit") + '</div><span class="field-hint">Record rejection requires a reason. Amend creates a new draft version and keeps this version as history.</span>')}
          ${U.panel("Delivery & send history", "Existing events", U.timeline([
            { title: "Signed link created", meta: "01 Jan 2027, 12:02 IST · Kavita Rao · sent to customer contact", tone: "warn" },
            { title: "Issued", meta: "01 Jan 2027, 12:00 IST · Kavita Rao" }
          ]))}
        </aside>
      </div>`;
    return page("commercial", "Work / Commercial register / Q-2027-0042", body);
  }

  function acceptedScreen() {
    var body = `
      <div class="crumb-line"><span class="inline-link">Commercial register</span><span>/</span><span class="current">Q-2027-0042</span></div>
      ${U.pageHead("Quotation Q-2027-0042", "Version 1 · Accepted · Sunrise Diagnostic Centre", U.pill("success", "Accepted", "check"))}
      <div class="banner banner-ok">${U.icon("check", 14)}<span><strong>Customer acceptance recorded — Q-2027-0042 accepted.</strong> Recorded by Rohan Mehta · 01 Jan 2027, 12:40 IST. Next: capture the customer PO; parts release follows PO approval.</span></div>
      <div class="split-2">
        <div>
          ${U.panel("Quotation summary", "Accepted record", U.kv([
            ["Centre", "Sunrise Diagnostic Centre"],
            ["Grand total", '<span class="mono">₹1,42,500.00</span>'],
            ["Version / PDF", "Version 1 · PDF ready"],
            ["Accepted", "01 Jan 2027, 12:40 IST · recorded by Rohan Mehta (field)"],
            ["Purchase order", U.pill("warning", "Not captured yet", "clock")],
            ["Next step", "Capture customer PO"]
          ], "two-col"))}
        </div>
        <aside class="case-side">
          ${U.panel("Quotation actions", "Status: Accepted", '<div class="decision-actions">' + U.btn("Capture customer PO", "btn-primary", "plus") + U.btn("Download PDF", "", "external") + U.btn("Amend to new version", "", "edit") + '</div><div class="callout"><strong>Accepted means customer agreed</strong><p>Amending now creates a new draft version; this accepted record stays in history. Parts release remains disabled until a PO exists and is approved.</p></div>')}
          ${U.panel("Stock verification", "Completed", U.timeline([{ title: "Inventory stock verified", meta: "Priya Nair · 01 Jan 2027, 11:45 IST", tone: "success" }]))}
        </aside>
      </div>`;
    return page("commercial", "Work / Commercial register / Q-2027-0042", body);
  }

  function rejectedScreen() {
    var body = `
      <div class="crumb-line"><span class="inline-link">Commercial register</span><span>/</span><span class="current">Q-2027-0039</span></div>
      ${U.pageHead("Quotation Q-2027-0039", "Version 2 · Rejected · Metro Diagnostics Andheri", U.pill("danger", "Rejected", "x"))}
      <div class="banner banner-error">${U.icon("alert", 14)}<span><strong>Customer rejected Q-2027-0039 — reason recorded.</strong> “Customer chose a competitor due to delivery timeline.” Recorded by Rohan Mehta · 31 Dec 2026, 16:20 IST. The quotation is closed; amend to a new version if the customer reconsiders.</span></div>
      <div class="split-2">
        <div>
          ${U.panel("Quotation summary", "Rejected record", U.kv([
            ["Centre", "Metro Diagnostics Andheri"],
            ["Version", "2"],
            ["Grand total", '<span class="mono">₹56,000.00</span>'],
            ["Rejected", "31 Dec 2026, 16:20 IST · recorded by Rohan Mehta"],
            ["Rejection reason", "Customer chose a competitor due to delivery timeline."],
            ["Next action", "Amend to new version if scope or price changes"]
          ], "two-col"))}
          ${U.panel("Reject form behaviour", "Reason required", '<p class="panel-note">The reject action stays disabled until a reason is entered. On failure the form shows what happened, why a reason is required (office + audit), and keeps the Issued status unchanged (see Flow 13 step 8 for the Android error pattern).</p>')}
        </div>
        <aside class="case-side">
          ${U.panel("Quotation actions", "Status: Rejected", '<div class="decision-actions">' + U.btn("Amend to new version", "btn-primary", "edit") + U.btn("Download PDF", "", "external") + '</div><div class="callout"><strong>Amend rather than edit</strong><p>Amendment creates a new draft version; versions 1 and 2 remain in history with their statuses and rejection reason.</p></div>')}
          ${U.panel("Delivery history", "", U.timeline([{ title: "Customer rejected", meta: "31 Dec 2026, 16:20 IST · reason recorded", tone: "danger" }, { title: "Signed link sent", meta: "28 Dec 2026, 10:05 IST · Kavita Rao" }]))}
        </aside>
      </div>`;
    return page("commercial", "Work / Commercial register / Q-2027-0039", body);
  }

  function amendScreen() {
    var modal = U.modal({
      wide: true, icon: "edit", iconClass: "modal-icon--primary",
      title: "Amend Q-2027-0042 to a new version?",
      body: `<p>Amending creates a <strong>new draft version</strong> of the quotation. The current version stays unchanged in history with its status, approvals and PDF.</p>${kvMini([["Current record", "Q-2027-0042 · Version 1 · Accepted"], ["New record", "Q-2027-0042 · Version 2 · Draft"], ["What is copied", "Centre, ticket, lines and terms are copied for editing"], ["What is reset", "New version needs fresh checks / approval before it is issued"], ["History", "Version 1 remains viewable and linked as the previous version"]])}<div class="callout"><strong>Not a silent edit</strong><p>Customer-facing changes must never overwrite an accepted or issued version; version history keeps every earlier PDF and decision.</p></div>`,
      actions: U.btn("Cancel") + U.btn("Create new draft version", "btn-primary", "edit")
    });
    var body = `<div class="app-wrap">` + page("commercial", "Work / Commercial register / Q-2027-0042", `
      <div class="crumb-line"><span class="inline-link">Commercial register</span><span>/</span><span class="current">Q-2027-0042</span></div>
      ${U.pageHead("Quotation Q-2027-0042", "Version 1 · Accepted · Sunrise Diagnostic Centre", U.pill("success", "Accepted", "check"))}
      <div class="split-2">
        <div>${U.panel("Quotation summary", "Version 1 · accepted", U.kv([["Centre", "Sunrise Diagnostic Centre"], ["Grand total", '<span class="mono">₹1,42,500.00</span>'], ["Version", "1 · accepted 01 Jan 2027"], ["Purchase order", "PO-2027-0018 · Draft"]], "two-col"))}</div>
        <aside class="case-side">${U.panel("Quotation actions", "Status: Accepted", `<div class="decision-actions">${U.btn("Amend to new version", "btn-primary", "edit")}${U.btn("Download PDF", "", "external")}${U.btn("Capture customer PO", "", "plus")}</div>`)}</aside>
      </div>`) + modal + `</div>`;
    return body;
  }

  function poApprovedReleaseScreen() {
    var body = `
      <div class="crumb-line"><span class="inline-link">Commercial register</span><span>/</span><span class="inline-link">Q-2027-0040</span><span>/</span><span class="current">Parts release</span></div>
      ${U.pageHead("Quotation Q-2027-0040", "Version 1 · Accepted · LifeCare Diagnostics · PO-2027-0017 Approved", U.pill("success", "Accepted", "check") + ' <span class="id-chip">PO approved</span>')}
      <div class="banner banner-ok">${U.icon("check", 14)}<span><strong>Purchase order PO-2027-0017 approved.</strong> Quotation matched PO value ₹2,15,000.00; parts can now be released against this PO.</span></div>
      <div class="case-grid">
        <div class="case-main">
          ${U.panel("Quotation summary", "", U.kv([
            ["Centre", "LifeCare Diagnostics"],
            ["Ticket", '<span class="inline-link mono">TKT-2027-0041</span>'],
            ["Quotation total", '<span class="mono">₹2,15,000.00</span>'],
            ["Purchase order", "PO-2027-0017 · Approved · ₹2,15,000.00"],
            ["Stock verification", U.pill("success", "Verified", "check") + " · Priya Nair"],
            ["Parts release", "1 release available · Cooling Fan Assembly 1 pc"]
          ], "two-col"))}
          ${U.panel("Release parts", "Inventory / System admin action", `<div class="field-row"><div class="field"><label>Material</label><select><option>Cooling Fan Assembly · MAT-XR-014 · 1 pc</option></select></div><div class="field"><label>Quantity</label><input type="number" value="1"></div></div><div class="callout"><strong>Releasing deducts stock immediately</strong><p>The release records stock leaving CENTRAL-STORE against approved PO-2027-0017 and cannot be edited. To undo it, use Reverse release which creates a compensating record.</p></div><div class="decision-actions">${U.btn("Release parts", "btn-primary", "check")}${U.btn("Cancel")}</div>`)}
        </div>
        <aside class="case-side">
          ${U.panel("PO approval", "Mismatch exception recorded", '<div class="callout"><strong>PO value differs from quotation</strong><p>PO ₹1,39,800.00 vs quotation ₹1,42,500.00 — difference ₹2,700.00. Exception reason recorded before approval: “Customer negotiated a 2% discount on the maintenance service; approved by the service manager.”</p></div><div class="callout"><strong>PO approval chain</strong><p>Accounts user approval completed · approved by Kavita Rao · 01 Jan 2027, 12:10 IST.</p></div>')}
          ${U.panel("Release history", "Existing releases", U.timeline([{ title: "Release available", meta: "PO approved · waiting for parts release", tone: "warn" }]))}
        </aside>
      </div>`;
    return page("commercial", "Work / Commercial register / Q-2027-0040 / Parts release", body);
  }

  function reverseReleaseScreen() {
    var modal = U.modal({
      icon: "undo", iconClass: "modal-icon--warn",
      title: "Reverse release REL-2027-0011?",
      body: `<p>Reversing does not delete the original release. It creates a <strong>compensating record</strong> and returns the stock to the source location.</p>${kvMini([["Release", "REL-2027-0011 · Cooling Fan Assembly · 1 pc"], ["PO / quotation", "PO-2027-0017 · Q-2027-0040 · LifeCare Diagnostics"], ["Stock effect", "CENTRAL-STORE +1 pc (compensating return)"], ["Audit", "Original release stays visible; reversal linked to it"]])}<div class="field"><label>Reverse reason <span class="req">*</span></label><textarea rows="2">Part returned unused from the visit; PO quantity corrected with customer.</textarea><span class="field-hint">Required so history explains why the release was reversed.</span></div>`,
      actions: U.btn("Cancel") + U.btn("Confirm reverse release", "btn-danger-solid", "undo")
    });
    var body = `<div class="app-wrap">` + page("commercial", "Work / Commercial register / Q-2027-0040 / Parts release", `
      <div class="crumb-line"><span class="inline-link">Commercial register</span><span>/</span><span class="inline-link">Q-2027-0040</span><span>/</span><span class="current">Parts release</span></div>
      ${U.pageHead("Quotation Q-2027-0040", "Version 1 · Accepted · LifeCare Diagnostics · PO-2027-0017 Approved", U.pill("success", "Accepted", "check"))}
      ${U.panel("Parts releases", "1 approved release", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact"><thead><tr><th>Release</th><th>Material</th><th class="num">Qty</th><th>Status</th><th>Action</th></tr></thead><tbody><tr><td class="mono">REL-2027-0011</td><td><span class="cell-main">Cooling Fan Assembly</span><span class="cell-sub mono">MAT-XR-014</span></td><td class="num mono">1 pc</td><td>${U.pill("success", "Approved", "check")}</td><td><span class="row-action row-action-danger">Reverse release</span></td></tr></tbody></table></div>`)}`) + modal + `</div>`;
    return body;
  }

  function outboxScreen() {
    var body = `
      ${U.pageHead("Finance export", "Manual handoff of commercial facts for finance entry. Amounts stay in paise as recorded in Anita; no invoice data is created here.")}
      <div class="banner banner-info">${U.icon("info", 14)}<span><strong>System admin view:</strong> finance export plus the commercial outbox monitor. Accounts users see the export only; outbox monitoring is restricted to System admin roles.</span></div>
      <div class="split-2">
        <div>
          ${U.panel("Export summary", "Sample window", `<div class="summary-line"><span>Quotations</span><strong>3</strong></div><div class="summary-line"><span>Purchase orders</span><strong>2</strong></div><div class="summary-line"><span>Parts releases</span><strong>1</strong></div><div class="summary-line"><span>Delivery events</span><strong>4</strong></div><div class="decision-actions">${U.btn("Download CSV", "btn-primary", "external")}${U.btn("Download JSON", "", "external")}</div>`)}
          ${U.panel("Commercial outbox monitor", "Publication enabled", '<div class="callout"><strong>One outbox type has failed events</strong><p><strong>Finance handoff / commercial events:</strong> pending 2 · published 14 · failed 1 (oldest pending 3 h). Failed events stay visible until retried or investigated; nothing is silently dropped.</p></div><div class="table-wrap" style="margin:8px -13px 0"><table class="table table-compact"><thead><tr><th>Event type</th><th class="num">Pending</th><th class="num">Published</th><th class="num">Failed</th></tr></thead><tbody><tr><td>Finance handoff export</td><td class="num mono">1</td><td class="num mono">6</td><td class="num mono">0</td></tr><tr><td>Commercial notifications</td><td class="num mono">1</td><td class="num mono">8</td><td class="num mono">1</td></tr></tbody></table></div><div class="field-hint" style="margin-top:8px">Outbox report is read-only. Failed notification retry lives in the notifications delivery monitor (Flow 16); export data itself is never edited here.</div>')}
        </div>
        <aside class="case-side">
          ${U.panel("Handoff window", "Dates use recorded timestamps", U.kv([["From date", "01 Jan 2027"], ["To date", "01 Jan 2027"], ["Scope", "All centres (role scope applies)"], ["Amounts", "Stored in paise; CSV/JSON use recorded values"]], "one-col kv-small") + '<div class="callout"><strong>Read-only finance handoff</strong><p>No invoice, payment or accounting entry is created in Anita. Finance imports the CSV/JSON manually.</p></div>')}
          ${U.panel("Outbox status", "System admin only", U.kv([["Publication", U.pill("success", "Enabled", "check")], ["Pending total", "2"], ["Published total", "14"], ["Failed total", "1"], ["Oldest pending", "3 h"]], "one-col kv-small"))}
        </aside>
      </div>`;
    return page("commercial", "Commercial / Finance export", body, { role: "system_admin", persona: "neha" });
  }

  function approvalSheet() {
    var checks = [
      "<strong>Pending quotation detail:</strong> status, lines and summary with A24 pending card (Waiting with Accounts user approval · Step 1 of 2 · holder · waiting time · next step); approval chain timeline shows current step, next steps and what happens when approved; no customer-facing actions until issued.",
      "<strong>Issued &amp; sent:</strong> signed link outcome banner and delivery history event; actions reflect issued status (Download PDF, Send signed link, Record acceptance/rejection, Amend).",
      "<strong>Customer response:</strong> accepted state records who/when and next step (capture customer PO; release only after PO approval); rejected state shows recorded reason, keeps version history and offers Amend to new version.",
      "<strong>Amend to new version:</strong> confirmation explains a new draft version is created, previous version stays in history, new version needs fresh checks/approval — never a silent edit.",
      "<strong>PO approved &amp; release:</strong> approved PO with mismatch exception reason recorded; release panel explains immediate stock deduction; reverse release confirmation explains compensating record, stock return, required reason and linked audit history.",
      "<strong>Finance export &amp; outbox monitor:</strong> System admin sees export window/summary plus commercial outbox monitor (pending/published/failed counts by event type, oldest pending); read-only role boundary clear; Accounts users see export only."
    ];
    return `<div class="site-page"><div class="approval-sheet">
      <div class="approval-hero"><span class="eyebrow">Flow 15 · Commercial lifecycle &amp; exceptions</span>
        <h1>Approval summary — commercial lifecycle</h1>
        <p>Please confirm these design decisions for Kavita Rao (Accounts user) and Neha Kulkarni (System admin). All states use existing commercial lifecycle actions and server-side rules.</p></div>
      <div class="approval-body">
        <div class="approval-grid">
          <div class="approval-card"><h3>${U.icon("check", 13)} Design to approve</h3>
            <ul class="check-list">${checks.map(function (c) { return '<li><span class="check-box"></span><span>' + c + "</span></li>"; }).join("")}</ul></div>
          <div>
            <div class="approval-card" style="margin-bottom:10px"><h3>${U.icon("shield", 13)} Confirmations for Product Owner / Backend</h3>
              <div class="decision-row"><strong>Outbox "retry" wording</strong><span>Mockup says failed notification retry lives in Notifications delivery monitor; commercial outbox monitor is read-only. Confirm actual retry endpoints before implementation. Flow 16 covers notifications monitor.</span></div>
              <div class="decision-row"><strong>Reverse release reason</strong><span>Mockup shows a required reverse reason. Confirm whether live Release reverse requires reason server-side (ReleaseReverseRequest has optional reason); if optional, mockup proposes making it required in UI — confirm or use optional wording.</span></div>
              <div class="decision-row"><strong>Amend resets approvals</strong><span>Mockup states new draft version needs fresh checks/approval before issue. Confirm lifecycle rules for amended quotations match this wording.</span></div>
              <div class="decision-row"><strong>Pending holder display</strong><span>Follows A24: chain step and approver role from ApprovalChainOut; named approver sample/role fallback.</span></div>
            </div>
            <div class="approval-card"><h3>${U.icon("info", 13)} Scope check</h3><p class="field-hint" style="margin:0">No new routes, statuses, calculations or permissions. Uses existing /commercial/quotations/[id], lifecycle actions, PurchaseOrderApproveForm, ReleasePanel, /commercial/finance-export and commercial outbox report. Server pricing/GST/masking preserved.</p></div>
          </div>
        </div>
        <div class="approval-card" style="margin-top:12px"><h3>${U.icon("edit", 13)} Sign-off / changes requested</h3>
          <div class="signoff-grid"><div><div class="signoff-line"></div><div class="signoff-label">Approved / changes requested by</div></div><div><div class="signoff-line"></div><div class="signoff-label">Role</div></div><div><div class="signoff-line"></div><div class="signoff-label">Date</div></div></div>
          <div style="margin-top:8px"><div class="signoff-line"></div><div class="signoff-label">Comments / changes requested</div></div>
          <div class="print-note">${U.icon("printer", 12)} Use Print / Save PDF to share comments. Feedback log: flow-15-commercial-lifecycle/feedback.md.</div></div>
      </div>
    </div></div>`;
  }

  window.ANITA_FLOW = {
    id: "flow-15-commercial-lifecycle",
    shortTitle: "Commercial lifecycle",
    title: "Flow 15 — Commercial lifecycle & exceptions",
    persona: "kavita",
    personasNote: "SAMPLE DATA: fictional quotations, POs, releases and outbox counts — design mockup only, nothing is saved.",
    steps: [
      { id: "cover", shortTitle: "Overview", title: "Commercial lifecycle — pending, sent, accepted, amended, released, outbox", route: "Flow overview", chapter: "Overview", persona: "kavita", screen: coverScreen(),
        see: "A one-page map of commercial quotation/PO states beyond the Flow 07 happy path.", do: "Read the journey and press Next.", next: "Step 2 opens a pending quotation detail.", why: "Most expensive mistakes happen at state transitions — pending, customer response, amend, release/reverse.", ask: "Does this cover the lifecycle states you expect?", tech: "Grounded in /commercial/quotations/[id], QuotationLifecycleActions, PurchaseOrderApproveForm, ReleasePanel, /commercial/finance-export outbox monitor." },
      { id: "pending", shortTitle: "Pending detail", title: "Quotation pending approval — chain in progress and current holder", route: "/commercial/quotations/Q-2027-0042", chapter: "Pending", persona: "kavita", screen: pendingDetailScreen(),
        see: ["Header Quotation Q-2027-0042 · Version 1 · Pending approval; summary and lines visible; not yet sent to customer notice.", "Right: A24 warning pending card Waiting with Accounts user approval · Step 1 of 2 · sample approver Kavita Rao · 2 h in this step; submitted/current holder/if approved/urgent contact.", "Approval chain timeline shows current step (commercial approval pending), next steps (inventory stock verification, issued); actions panel says approve/reject from Approval inbox, no customer actions yet."],
        do: "Review the quotation and approval chain; approve or reject from Approval inbox; wait for issue before sending.", next: "Step 3 shows the issued & sent outcome.", why: "While pending, users need to know which step holds it and what remains before the customer can see it.", changed: "Pending detail now shows current chain step, holder and next steps using A24 pending card + existing chain data; no new statuses.", ask: "Is the pending step and next action clear on the quotation itself?", tech: "commercial/quotations/[id]: approval chain panel (ApprovalChainOut batch/sequence/approver_role/status), pending_approval status actions (accounts decide). Pending card follows A24." },
      { id: "issued-sent", shortTitle: "Issued & sent", title: "Issued quotation — signed link sent and added to delivery history", route: "/commercial/quotations/Q-2027-0042?sent=1", chapter: "Issued", persona: "kavita", screen: issuedSentScreen(),
        see: ["Header Q-2027-0042 · Issued · PDF ready; success banner says Signed link created and added to delivery history (live feedback copy).", "Summary shows approvals complete, PDF ready/Download, signed link Sent; what-happens-next card says waiting for customer response (accept or reject with reason).", "Actions: Download PDF, Send signed link, Record customer acceptance, Record customer rejection, Amend to new version; delivery history lists Signed link created and Issued."],
        do: "Share/download the PDF if needed, then wait for or record the customer response.", next: "Step 4 shows the accepted state.", why: "Sending the link is a delivery event; history and next action (customer response) should be obvious.", changed: "Signed-link feedback banner + delivery event and action grouping; existing lifecycle actions preserved.", ask: "Is it clear what happens after sending the signed link?", tech: "QuotationLifecycleActions / delivery history; feedback copy from live page ('Signed link created and added to the delivery history.'). No API change." },
      { id: "accepted", shortTitle: "Accepted", title: "Customer accepted — record response and move to customer PO", route: "/commercial/quotations/Q-2027-0042?accepted=1", chapter: "Customer response", persona: "kavita", screen: acceptedScreen(),
        see: ["Header Accepted pill; success banner names who recorded acceptance (Rohan Mehta, field) and when; next step capture customer PO.", "Summary: accepted record, PDF ready, PO not captured yet, next step Capture customer PO.", "Actions: Capture customer PO primary, Download PDF, Amend to new version; callout explains accepted means customer agreed and release stays disabled until PO approved."],
        do: "Capture the customer purchase order next; amend only if new terms are needed.", next: "Step 5 shows the rejected state.", why: "Acceptance is a commitment; the next action must lead clearly to PO and release.", changed: "Accepted state connects customer-response record to next step and PO capture; existing accepted actions preserved.", ask: "Is the next step after acceptance clear?", tech: "Quotation status accepted; acceptance recording existing (web/Android). No API change." },
      { id: "rejected", shortTitle: "Rejected", title: "Customer rejected — reason recorded and history kept", route: "/commercial/quotations/Q-2027-0039", chapter: "Customer response", persona: "kavita", screen: rejectedScreen(),
        see: ["Header Q-2027-0039 · Version 2 · Rejected; error-style banner records reason: Customer chose a competitor due to delivery timeline; recorded by Rohan Mehta; quotation closed; amend to new version if reconsiders.", "Summary shows rejected time, rejection reason and next action; explainer notes reject requires reason and error pattern on Android (Flow 13 step 8).", "Actions: Amend to new version primary, Download PDF; callout explains versions 1 and 2 stay in history; delivery history shows Customer rejected."],
        do: "Review the reason; if the customer reconsiders, choose Amend to new version.", next: "Step 6 shows the amend-to-new-version confirmation.", why: "A lost quotation must keep its reason and remain auditable; silent edits would destroy trust in history.", changed: "Rejected state surfaces rejection reason and history, links to amend path; no new statuses.", ask: "Is the rejection reason and amend path clear?", tech: "Quotation status rejected + rejection reason/delivery history existing; rejection reason required validation existing. No API change." },
      { id: "amend", shortTitle: "Amend version", title: "Amend to new version — new draft, previous version kept", route: "/commercial/quotations/Q-2027-0042#amend", chapter: "Amendment", persona: "kavita", screen: amendScreen(),
        see: ["Confirmation modal Amend Q-2027-0042 to a new version? explains new draft version; current accepted V1 stays unchanged with status, approvals, PDF.", "Summary rows: current record V1 Accepted → new record V2 Draft; what is copied (centre/ticket/lines/terms), what is reset (fresh checks/approval before issue), history link.", "Callout: not a silent edit — customer-facing changes never overwrite issued/accepted version. Buttons Cancel / Create new draft version."],
        do: "Choose Create new draft version to edit a copy; version 1 remains available in history.", next: "Step 7 shows PO approved and parts release readiness.", why: "Version history protects customer agreements and audit; users must understand what resets.", changed: "Amend confirmation explains copied/reset fields and history retention; live feedback 'Amended into a new version. The previous version is retained.' matched.", ask: "Is it clear what is copied and what needs re-approval on a new version?", tech: "Quotation amend lifecycle action; existing versioning/approval rules. Copy on reset approvals to confirm with backend/PO." },
      { id: "po-release", shortTitle: "PO approved & release", title: "PO approved with mismatch exception — parts release enabled", route: "/commercial/quotations/Q-2027-0040", chapter: "Release", persona: "kavita", screen: poApprovedReleaseScreen(),
        see: ["Header Q-2027-0040 · Accepted · PO-2027-0017 Approved; success banner says PO approved and parts can be released.", "Summary: centre, ticket, quotation total, approved PO, stock verification verified, parts release available.", "Release parts panel: material Cooling Fan Assembly qty 1, callout explains release deducts stock immediately and cannot be edited; reverse creates compensating record. Side PO approval panel shows mismatch exception reason recorded and approval by Kavita Rao."],
        do: "Release the approved quantity; if something changes later, use reverse release instead of editing.", next: "Step 8 shows reverse release confirmation.", why: "Release is the stock-affecting, irreversible action; showing PO approval/mismatch exception and stock consequence before releasing prevents errors.", changed: "PO approved + mismatch exception + release consequence grouped; existing ReleasePanel and PO approval data preserved.", ask: "Are the release consequences and mismatch exception clear before releasing parts?", tech: "ReleasePanel + PurchaseOrderApproveForm/PO approved status; mismatch exception reason stored on approval chain/audit. Existing stock deduction atomically by backend. No API change." },
      { id: "reverse", shortTitle: "Reverse release", title: "Reverse release — compensating record, stock returned, reason required", route: "/commercial/quotations/Q-2027-0040#reverse", chapter: "Release", persona: "kavita", screen: reverseReleaseScreen(),
        see: ["Releases table behind modal: REL-2027-0011 Cooling Fan Assembly 1 pc Approved with Reverse release action.", "Modal Reverse release REL-2027-0011? explains reversal does not delete original — creates compensating record and returns stock to source.", "Summary: stock effect CENTRAL-STORE +1 pc, original release stays visible linked to reversal; required Reverse reason textarea; buttons Cancel / Confirm reverse release."],
        do: "Enter the reason and confirm reversal; original release and reversal both remain in history.", next: "Step 9 shows the finance export + commercial outbox monitor (System admin).", why: "Corrections must be traceable; users need to know reversal adds stock back rather than erasing history.", changed: "Reverse confirmation adds plain consequence and required reason field; existing reverse action/compensating record preserved.", ask: "Is the compensating-record concept and reason requirement clear?", tech: "ReleasePanel reverse action; ReleaseReverseRequest.reason is optional server-side — mockup proposes required reason in UI; confirm with PO/backend." },
      { id: "outbox", shortTitle: "Finance & outbox", title: "Finance export — read-only handoff and commercial outbox monitor", route: "/commercial/finance-export", chapter: "Finance", persona: "neha", screen: outboxScreen(),
        see: ["Header Finance export with role note: System admin view sees export + commercial outbox monitor; Accounts users see export only.", "Export summary: quotations 3, POs 2, parts releases 1, delivery events 4; Download CSV / Download JSON.", "Commercial outbox monitor: publication enabled, pending 2 · published 14 · failed 1, oldest pending 3 h; table by event type with pending/published/failed; note report is read-only and failed notification retry lives in notifications delivery monitor.", "Handoff window, amounts in paise/recorded values, read-only/no invoice created; outbox status summary."],
        do: "Download the CSV/JSON for finance; as System admin monitor outbox pending/failed counts and follow up via notification delivery monitor.", next: "Step 10 summarises decisions for approval.", why: "Finance relies on a clear manual handoff; admins need visibility of failed/pending events without editing finance data.", changed: "Export + outbox monitor grouped with role boundary and failed counts clear; existing endpoints/reports unchanged.", ask: "Is the outbox monitor wording and failed-event follow-up clear?", tech: "commercial/finance-export page + CommercialOutboxReport (events_enabled, pending_total, published_total, oldest_pending_at/age, types[].failed). System admin only outbox. No API change." },
      { id: "approval", shortTitle: "Approval", title: "Approval summary & questions", route: "Approval summary", chapter: "Approve the flow", persona: "kavita", screen: approvalSheet(),
        see: "A printable summary of six design areas and confirmations for the commercial lifecycle.", do: "Use Print / Save PDF or record comments in flow-15-commercial-lifecycle/feedback.md.", next: "Once approved, lifecycle state panels can be reused on quotation/PO pages.", why: "Approving state transitions and release safeguards avoids financial and stock mistakes.", ask: "Do you approve Flow 15 as shown, or what should change?", tech: "No implementation before sign-off. Existing routes, lifecycle actions, pricing/masking, release and outbox APIs preserved; confirm reverse reason rule and amend reset wording." }
    ]
  };
})();

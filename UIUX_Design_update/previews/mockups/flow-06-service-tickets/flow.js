/* Flow 06 — Service tickets (clickable mockup). SAMPLE DATA only. */
(function () {
  "use strict";
  var U = window.MockUI;

  var ROWS = {
    t1: { code: "TKT-2027-0042", centre: "Sunrise Diagnostic Centre", equip: "Prestige X-Ray 500", service: "Preventive maintenance — X-ray suite", by: "Rohan Mehta", age: "12 min ago" },
    t2: { code: "TKT-2027-0043", centre: "Metro Diagnostics Andheri", equip: "Siemens Ultrasound 300", service: "Probe calibration", by: "Rohan Mehta", age: "1 h ago" },
    t3: { code: "TKT-2027-0041", centre: "LifeCare Diagnostics", equip: "CT Scanner 128", service: "Cooling fan replacement", by: "Rohan Mehta", age: "1 d ago" }
  };
  var ORDER = ["t1", "t2", "t3"];

  function appPage(crumb, body, opts) {
    opts = opts || {};
    return U.webApp({
      role: "reporting_manager", persona: "arjun", active: "tickets",
      crumb: crumb,
      badges: { queue: 2, tickets: opts.badge === undefined ? 3 : opts.badge, notifications: "dot" },
      body: body
    });
  }

  function rowHtml(id, selected, focusId) {
    var r = ROWS[id];
    var checked = selected.indexOf(id) >= 0 ? " checked" : "";
    return `<div class="queue-row queue--tickets${focusId === id ? " is-focus" : ""}">
      <span class="row-check"><input type="checkbox" aria-label="Select ${r.code}"${checked}></span>
      <span class="queue-kind">${r.code}</span>
      <span><span class="queue-title">${r.centre}</span><span class="queue-sub">${r.equip}</span></span>
      <span><span style="font-size:11.2px">${r.service}</span></span>
      <span>${r.by}</span>
      <span class="queue-age">${r.age}</span>
      <span>${U.pill("warning", "Pending approval", "clock")}</span>
      <span class="row-actions"><span class="row-action${focusId === id ? " is-active" : ""}">Approve</span><span class="row-action">Return</span><span class="row-action row-action-danger">Reject</span></span>
    </div>`;
  }

  function queuePanel(opts) {
    opts = opts || {};
    var ids = opts.ids || ORDER;
    var selected = opts.selected || [];
    var bulk = "";
    if (selected.length > 0) {
      bulk = `<div class="bulk-bar">
        <span class="bulk-count"><strong>${selected.length}</strong> selected</span>
        <span class="bulk-actions">${U.btn(`Approve selected (${selected.length})`, "btn-primary btn-sm", "check")}${U.btn(`Return selected (${selected.length})`, "btn-sm", "undo")}${U.btn(`Reject selected (${selected.length})`, "btn-danger btn-sm", "x")}<span class="bulk-clear">Clear selection</span></span>
      </div>`;
    }
    var head = selected.length > 0 && selected.length === ids.length ? " checked" : "";
    return U.panel("Service tickets waiting for a manager", opts.aside || "3 pending approval · newest first · manager scope", bulk + `
      <div class="queue" style="margin:${bulk ? "0 -13px -12px" : "-12px -13px -12px"}">
        <div class="queue-head queue--tickets">
          <span class="row-check"><input type="checkbox" aria-label="Select all tickets"${head}></span>
          <span>Ticket</span><span>Centre / equipment</span><span>Service type</span><span>Engineer</span><span>Age</span><span>Status</span><span>Actions</span>
        </div>
        ${ids.map(function (id) { return rowHtml(id, selected, opts.focusId); }).join("")}
      </div>`);
  }

  function listScreen(opts) {
    opts = opts || {};
    var body = `
      ${U.pageHead("Service tickets", "Equipment visits waiting for a manager or already in progress.", "")}
      <div class="tab-row">
        <span class="tab">All <span class="count">25</span></span>
        <span class="tab active">Pending approval <span class="count">${opts.pendingCount === undefined ? 3 : opts.pendingCount}</span></span>
        <span class="tab">Approved <span class="count">5</span></span>
        <span class="tab">In progress <span class="count">2</span></span>
        <span class="tab">Returned <span class="count">1</span></span>
        <span class="tab">Rejected <span class="count">0</span></span>
        <span class="tab">Completed <span class="count">14</span></span>
      </div>
      <div class="banner banner-info">${U.icon("info", 14)}<span><strong>Manager scope:</strong> tickets for your team and centres you manage. The list shows newest first; search and oldest-first sorting need backend work (A2/A3) and are not faked here.</span></div>
      ${opts.banner || ""}${opts.topPanels || ""}${queuePanel({ ids: opts.ids, selected: opts.selected, focusId: opts.focusId, aside: opts.aside })}
    `;
    return appPage(`<span>Work</span><span class="sep">/</span><span class="current">Service tickets</span>`, body, { badge: opts.badge === undefined ? 3 : opts.badge });
  }

  function bulkApproveModal() {
    return U.modal({
      wide: true, icon: "check", iconClass: "modal-icon--primary",
      title: "Approve 2 selected service tickets?",
      body: `<p>Approval moves each visit forward so the engineer can carry out the work. Each ticket is approved individually; approved tickets are not reversed if another fails.</p>
        <div class="bulk-items">
          <div class="bulk-item"><span><strong>TKT-2027-0042 · Sunrise Diagnostic Centre</strong><small>Prestige X-Ray 500</small></span><span class="bulk-move">Preventive maintenance</span><span class="bulk-ticket">12 min ago</span></div>
          <div class="bulk-item"><span><strong>TKT-2027-0043 · Metro Diagnostics Andheri</strong><small>Siemens Ultrasound 300</small></span><span class="bulk-move">Probe calibration</span><span class="bulk-ticket">1 h ago</span></div>
        </div>
        <div class="field"><label>Manager note <span class="opt">(optional, applies to both)</span></label><textarea rows="2" placeholder="What did you check before approving these visits?"></textarea><span class="field-hint">Optional for approval; recorded on each ticket’s history.</span></div>
        <div class="callout"><strong>If one ticket cannot be approved — the reason is always named</strong><p>For example: “Not approved — this ticket was already approved by another manager” or “Return failed — ticket is no longer pending approval.” That ticket stays in the queue with that reason and a Retry option — approved tickets are not reversed.</p></div>`,
      actions: U.btn("Cancel") + U.btn("Approve 2 visits", "btn-primary", "check")
    });
  }

  function bulkResultScreen() {
    var rows = [
      `<div class="result-item"><span class="result-icon">${U.icon("check", 12)}</span><div class="result-main"><strong>TKT-2027-0042 · Sunrise Diagnostic Centre</strong><span>Preventive maintenance — X-ray suite · approved by Arjun Deshmukh</span></div>${U.pill("success", "Approved", "check")}</div>`,
      `<div class="result-item"><span class="result-icon">${U.icon("check", 12)}</span><div class="result-main"><strong>TKT-2027-0043 · Metro Diagnostics Andheri</strong><span>Probe calibration · approved by Arjun Deshmukh</span></div>${U.pill("success", "Approved", "check")}</div>`
    ].join("");
    var banner = `<div class="banner banner-ok">${U.icon("check", 14)}<span><strong>2 of 2 service tickets approved.</strong> The engineers can proceed with the visits.<div class="banner-actions"><span class="inline-link">View tickets</span><span class="inline-link">View centre directory</span></div></span></div>`;
    var resultPanel = U.panel("Bulk decision result", "2 approved · 0 failed",
      `<div class="result-list">${rows}</div><div class="callout callout-warn" style="margin-top:10px"><strong>If one ticket fails — the reason is always named</strong><p>For example: “Not approved — this ticket was already approved by another manager” or “Return failed — ticket is no longer pending approval.” It stays pending with that exact reason and a Retry option; approved tickets are never reversed.</p></div>`);
    return listScreen({ ids: ["t3"], selected: [], pendingCount: 1, badge: 1, aside: "1 pending approval · newest first · manager scope", banner: banner, topPanels: resultPanel });
  }

  function bulkReturnModal() {
    return U.modal({
      wide: true, icon: "undo", iconClass: "modal-icon--warn",
      title: "Return 2 selected service tickets?",
      body: `<p>Returning sends each visit back to the engineer for correction. The ticket becomes <strong>Returned</strong> and can be corrected on the Android app and resubmitted.</p>
        <div class="bulk-items">
          <div class="bulk-item"><span><strong>TKT-2027-0042 · Sunrise Diagnostic Centre</strong><small>Prestige X-Ray 500</small></span><span class="bulk-move">Preventive maintenance</span><span class="bulk-ticket">12 min ago</span></div>
          <div class="bulk-item"><span><strong>TKT-2027-0043 · Metro Diagnostics Andheri</strong><small>Siemens Ultrasound 300</small></span><span class="bulk-move">Probe calibration</span><span class="bulk-ticket">1 h ago</span></div>
        </div>
        <div class="field"><label>Manager note <span class="req">*</span> <span class="opt">(required, applies to both)</span></label><textarea rows="3" placeholder="What needs correcting? The engineer sees this note."></textarea><span class="field-hint">Required — a return cannot be saved without a note. The same note is recorded on each selected ticket.</span></div>
        <div class="callout"><strong>Reject selected uses the same dialog</strong><p>Rejecting also requires a manager note and closes the visit. For different notes per ticket, use each row’s action or open the ticket.</p></div>`,
      actions: U.btn("Cancel") + U.btn("Confirm return 2 visits", "", "undo")
    });
  }

  function wfStepper(states) {
    var labels = ["Raised", "Manager approval", "Visit in progress", "Materials approved", "Owner verification", "Completed"];
    return '<div class="wf-steps">' + labels.map(function (l, i) {
      var st = states[i] || "todo";
      var glyph = st === "done" ? U.icon("check", 11) : (i + 1);
      return `<div class="wf-step ${st}"><span class="wf-dot">${glyph}</span><span class="wf-label">${l}</span></div>`;
    }).join("") + "</div>";
  }

  function detailScreen(opts) {
    opts = opts || {};
    var body = `
      <div class="crumb-line"><span class="inline-link">Service tickets</span><span>/</span><span class="current">${opts.code || "TKT-2027-0042"}</span></div>
      ${U.pageHead(opts.code || "TKT-2027-0042", `${opts.service || "Preventive maintenance — X-ray suite"} · <span class="inline-link">${opts.centre || "Sunrise Diagnostic Centre"}</span>`, U.pill(opts.statusTone || "warning", opts.statusLabel || "Pending approval", opts.statusIcon || "clock"))}
      ${wfStepper(opts.steps || ["done", "current", "todo", "todo", "todo", "todo"])}
      ${opts.where || ""}
      ${opts.alert || ""}
      <div class="case-grid">
        <div class="case-main">
          ${U.panel("Visit details", "", U.kv([
            ["Centre", `<span class="inline-link">${opts.centre || "Sunrise Diagnostic Centre"}</span>`],
            ["Engineer", "Rohan Mehta"],
            ["Service type", opts.service || "Preventive maintenance — X-ray suite"],
            ["Equipment", opts.equip || "Prestige X-Ray 500 · Serial XR-500-8821"],
            ["Billing mode", "Customer billable"],
            ["Raised", "01 Jan 2027, 10:12 IST"]
          ], "two-col") + (opts.notes ? `<div class="callout"><strong>Engineer notes</strong><p>${opts.notes}</p></div>` : ""))}
          ${opts.materials || ""}
          ${opts.report || ""}
        </div>
        <aside class="case-side">
          ${opts.motion || U.panel("Next action", "Manager decision", `
            <div class="callout"><strong>Approve, return or reject this visit</strong><p>The engineer cannot start the visit until a manager approves it.</p></div>
            <div class="field"><label>Manager note <span class="opt">(required for Return or Reject)</span></label><textarea rows="3" placeholder="What did you check before approving this visit?">${opts.note || ""}</textarea>${opts.noteError ? '<span class="field-error">' + U.icon("alert", 11) + "<span>" + opts.noteError + "</span></span>" : '<span class="field-hint">Optional for approval; required for return or rejection.</span>'}</div>
            <div class="decision-actions">${U.btn("Approve visit", "btn-primary", "check")}${U.btn("Return for correction", "", "undo")}${U.btn("Reject", "btn-danger", "x")}</div>
            <span class="field-hint" style="margin-top:6px">Every decision opens a confirmation dialog first.</span>
          `)}
        </aside>
      </div>
      ${opts.modal || ""}`;
    return opts.modal
      ? '<div class="app-wrap">' + appPage(`<span>Work</span><span class="sep">/</span><span class="current">Service tickets</span><span class="sep">/</span><span class="current">${opts.code || "TKT-2027-0042"}</span>`, body) + "</div>"
      : appPage(`<span>Work</span><span class="sep">/</span><span class="current">Service tickets</span><span class="sep">/</span><span class="current">${opts.code || "TKT-2027-0042"}</span>`, body);
  }

  function materialsGateScreen() {
    var materials = U.panel("Materials", "2 movements", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact">
      <thead><tr><th>Material</th><th>Movement</th><th>Status</th><th>Ticket</th></tr></thead>
      <tbody>
        <tr class="row-warn"><td><span class="cell-main">X-Ray Tube Fuse 5A</span><span class="cell-sub mono">MAT-XR-001 · CENTRAL-STORE</span></td><td>Used 2 pcs</td><td>${U.pill("warning", "Proposed", "clock")}<span class="cell-sub">Waiting for inventory approval</span></td><td class="mono">TKT-2027-0041</td></tr>
        <tr><td><span class="cell-main">Cooling Fan Assembly</span><span class="cell-sub mono">MAT-XR-014 · CENTRAL-STORE</span></td><td>Used 1 pc</td><td>${U.pill("success", "Approved", "check")}</td><td class="mono">TKT-2027-0041</td></tr>
      </tbody></table></div><div class="field-hint" style="margin-top:8px">Your role cannot open inventory movements — reference is shown as plain text. Inventory resolves the pending movement in Flow 01.</div>`);
    return detailScreen({
      code: "TKT-2027-0041", centre: "LifeCare Diagnostics", equip: "CT Scanner 128", service: "Cooling fan replacement",
      statusLabel: "In progress", statusTone: "info", statusIcon: "clock",
      steps: ["done", "done", "done", "current", "todo", "todo"],
      alert: `<div class="banner banner-warn">${U.icon("alert", 14)}<span><strong>Completion blocked — 1 material is waiting with Inventory.</strong> The engineer cannot complete this visit until X-Ray Tube Fuse 5A is approved or rejected by inventory.</span></div>`,
      where: U.pendingBox({
        warn: true,
        title: "1 material waiting with Inventory approval queue",
        stage: "Step 4 of 6 · Inventory approval · sample approver Priya Nair (Inventory user) · submitted 1 h ago",
        rows: [
          ["Movement", "X-Ray Tube Fuse 5A · Used 2 pcs · TX-2027-0194"],
          ["Current holder", "Inventory approvers (anyone other than submitter Rohan Mehta)"],
          ["If decided", "Approved / Rejected → Materials approved step updates; completion unblocks if nothing else pending"],
          ["If urgent", "Contact Priya Nair · Inventory user and share movement TX-2027-0194"]
        ],
        note: "Inventory movements are role-restricted for a manager, so the reference is plain text. If no other inventory approver exists the movement is flagged No approver available — contact the system admin."
      }),
      materials: materials,
      notes: "Cooling fan seized; replaced from van stock. Fuse replacement also required — 2 pcs recorded for this visit.",
      motion: U.panel("Manager decision", "Already approved", U.pill("success", "Approved", "check") + '<p class="field-hint" style="margin-top:6px">Approved by Arjun Deshmukh · 01 Jan 2027, 08:10 IST.</p><div class="callout"><strong>Approval note</strong><p>Fan replacement confirmed against centre asset list.</p></div>')
    });
  }

  function returnConfirmModal() {
    return U.modal({
      icon: "undo", iconClass: "modal-icon--warn",
      title: "Return for correction?",
      body: `<p>The ticket becomes <strong>Returned</strong> and goes back to the engineer. The engineer can correct it and resubmit.</p>
        ${U.kv([["Ticket", "TKT-2027-0042 · Sunrise Diagnostic Centre"], ["Manager note", "Please add the exact equipment serial number and a clearer fault description before resubmitting."]], "one-col kv-small")}`,
      actions: U.btn("Cancel") + U.btn("Confirm return", "", "undo")
    });
  }

  function completedReportScreen() {
    var report = U.panel("Service report", "Existing service-report actions", `
      <div class="kv two-col kv-small" style="margin-bottom:8px">
        <div><dt>Report number</dt><dd class="mono">SR-2027-0042</dd></div>
        <div><dt>Version</dt><dd>v1 · Generated</dd></div>
        <div><dt>PDF status</dt><dd>${U.pill("success", "Ready", "check")}</dd></div>
        <div><dt>Signed copy</dt><dd>${U.pill("success", "Uploaded", "check")} <span class="muted">· 01 Jan 2027, 12:05 IST</span></dd></div>
      </div>
      <div class="decision-actions">${U.btn("Download PDF", "", "external")}${U.btn("Upload signed copy", "", "upload")}${U.btn("Regenerate", "", "refresh")}${U.btn("Amend report", "", "edit")}</div>
      <div class="field-hint" style="margin-top:7px">PDF is generated from the approved visit details and completion outcome. Signed copy is stored as evidence. Version history keeps earlier amendments.</div>`);
    var feedback = U.panel("Feedback", "", U.kv([
      ["Owner rating", "4 / 5 — Very satisfied"],
      ["Comment", "“Quick service, explained the cause clearly.”"],
      ["Recorded by", "Rohan Mehta · 01 Jan 2027, 12:10 IST"]
    ], "two-col"));
    return detailScreen({
      code: "TKT-2027-0042", centre: "Sunrise Diagnostic Centre", equip: "Prestige X-Ray 500", service: "Preventive maintenance — X-ray suite",
      statusLabel: "Completed", statusTone: "success", statusIcon: "check",
      steps: ["done", "done", "done", "done", "done", "done"],
      alert: `<div class="banner banner-ok">${U.icon("check", 14)}<span><strong>Visit completed.</strong> Outcome: Complete · Completion notes and owner verification recorded · Service report SR-2027-0042 ready.</span></div>`,
      report: report,
      motion: U.panel("Visit summary", "Completed", U.kv([
        ["Outcome", U.pill("success", "Complete", "check")],
        ["Approved", "Arjun Deshmukh · 01 Jan 2027, 10:20 IST"],
        ["Completed", "Rohan Mehta · 01 Jan 2027, 11:55 IST"],
        ["Materials", "1 approved · 0 pending"],
        ["Service report", "v1 · Signed copy uploaded"]
      ], "one-col kv-small") + '<div class="callout"><strong>Completion notes</strong><p>Fuse replaced and imaging suite tested. No faults found after test exposure.</p></div>'+ feedback)
    });
  }

  function approvalSheet() {
    var checks = [
      "<strong>Ticket queue:</strong> existing status tabs with missing Returned/Rejected tabs added; rows show code, centre + equipment, service type, engineer, age and status.",
      "<strong>Single + bulk decisions:</strong> checkboxes + bulk bar (Approve / Return / Reject selected), row actions, confirmation dialogs; return/reject require manager note (shared for bulk); per-item results and partial-failure handling.",
      "<strong>Ticket detail:</strong> workflow stepper, Next action callout, visit details, materials, service report, feedback, history and sticky decision panel.",
      "<strong>Materials gate:</strong> clear “Completion blocked” banner listing pending inventory movements; no completion until all materials are approved/rejected.",
      "<strong>Return flow:</strong> required manager note validated inline; confirmation dialog restates the note; returned ticket goes back to engineer.",
      "<strong>Completed ticket:</strong> outcome, completion notes, feedback and service report status/actions (PDF, signed copy, regenerate, amend) preserved.",
      "<strong>Where is it pending (new):</strong> ticket detail shows the current stage in plain words (Step 2 of 6 · Manager approval), who holds it, waiting time, what happens if approved, who to contact if urgent; pending material names the inventory approval queue, sample approver and movement reference. Partial-failure messages name a concrete reason.",
      "<strong>Approver data rule (A24 — UX decided):</strong> show the named manager or approver and role when the system knows one; otherwise show the role queue. Never show bare Pending. TicketOut currently carries manager_user_id only — dev team decides how to expose the display name.",
    ];
    return `<div class="site-page"><div class="approval-sheet">
      <div class="approval-hero"><span class="eyebrow">Flow 06 · Service tickets</span>
        <h1>Approval summary — service tickets</h1>
        <p>Please confirm these design decisions for Arjun Deshmukh (Reporting manager) approving and tracking service visits from the field team.</p></div>
      <div class="approval-body">
        <div class="approval-grid">
          <div class="approval-card"><h3>${U.icon("check", 13)} Design to approve</h3>
            <ul class="check-list">${checks.map(function (c) { return '<li><span class="check-box"></span><span>' + c + "</span></li>"; }).join("")}</ul></div>
          <div>
            <div class="approval-card" style="margin-bottom:10px"><h3>${U.icon("shield", 13)} Decisions needed from Product Owner</h3>
              <div class="decision-row"><strong>Bulk ticket decisions (A22)</strong><span>Same single + bulk queue pattern requested for Materials. Current backend has only single ticket decision endpoint — choose server-action loop per item (no backend API change) or new backend bulk endpoint. Confirm shared manager note for bulk return/reject.</span></div>
              <div class="decision-row"><strong>Search and oldest-first sorting (A2/A3)</strong><span>Ticket list has no search/sort params today. Mockup does not fake them; confirm if backend search/oldest-first sorting is in scope for this version.</span></div>
              <div class="decision-row"><strong>Returned / Rejected tabs</strong><span>Add tabs using existing ?status= filter; confirm frontend query schema allows returned/rejected values (no new endpoint).</span></div>
              <div class="decision-row"><strong>Backend note enforcement</strong><span>Dashboard action requires a note for return/reject, but backend TicketDecision.comment is optional. Enforcing server-side is a PO/Backend/Security decision — mockup assumes dashboard rule only.</span></div>

              <div class="decision-row"><strong>Pending approver display (A24 — UX decided)</strong><span>UX rule: show the named approver and role when the system knows an assigned or eligible approver; otherwise show the role queue. Never show a bare “Pending”. Dev team decides how to supply and map the approver data.</span></div>            </div>
            <div class="approval-card"><h3>${U.icon("info", 13)} Scope check</h3><p class="field-hint" style="margin:0">No new routes, fields, permissions or validation changes. Existing decision note validation, team/role scope, materials gate and service report actions are preserved. Bulk/row actions need approval before implementation.</p></div>
          </div>
        </div>
        <div class="approval-card" style="margin-top:12px"><h3>${U.icon("edit", 13)} Sign-off / changes requested</h3>
          <div class="signoff-grid"><div><div class="signoff-line"></div><div class="signoff-label">Approved / changes requested by</div></div><div><div class="signoff-line"></div><div class="signoff-label">Role</div></div><div><div class="signoff-line"></div><div class="signoff-label">Date</div></div></div>
          <div style="margin-top:8px"><div class="signoff-line"></div><div class="signoff-label">Comments / changes requested</div></div>
          <div class="print-note">${U.icon("printer", 12)} Use Print / Save PDF to share comments. Feedback log: flow-06-service-tickets/feedback.md.</div></div>
      </div>
    </div></div>`;
  }

  window.ANITA_FLOW = {
    id: "flow-06-service-tickets",
    shortTitle: "Service tickets",
    title: "Flow 06 — Service tickets",
    persona: "arjun",
    personasNote: "SAMPLE DATA: fictional tickets and visits — design mockup only, nothing is saved.",
    steps: [
      {
        id: "cover", shortTitle: "Overview", title: "Service tickets — approve visits one by one or in bulk", route: "Flow overview", chapter: "Overview", persona: "arjun",
        screen: `<div class="site-page"><div class="cover">
          <div class="cover-top"><span class="eyebrow">Flow 06 · Service tickets</span>
            <h1>Approve service visits quickly — and keep the whole visit journey visible</h1>
            <p class="cover-sub">How Arjun Deshmukh (Reporting manager) reviews ticket queues, approves or returns/rejects visits individually or in bulk, sees the materials-pending completion gate, and follows completed visits through their service report.</p>
            <div class="cover-personas">
              <div class="cover-persona">${U.avatar("rohan")}<div><strong>Rohan Mehta</strong><span>Field engineer · raises &amp; completes visits on Android</span></div></div>
              <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
              <div class="cover-persona">${U.avatar("arjun")}<div><strong>Arjun Deshmukh</strong><span>Reporting manager · approves &amp; tracks</span></div></div>
              <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
              <div class="cover-persona">${U.icon("receipt", 18)}<div><strong>Service report</strong><span>Ready after completion</span></div></div>
            </div></div>
          <div class="cover-body">
            <div class="cover-section-label">The journey you are approving</div>
            <div class="journey-grid">
              <div class="journey-card"><span class="j-num">1</span><h3>Ticket queue</h3><p>Status tabs with Returned/Rejected, checkboxes, row actions and bulk Approve / Return / Reject.</p></div>
              <div class="journey-card"><span class="j-num">2</span><h3>Bulk approve &amp; result</h3><p>Confirm selected visits, optional shared note, per-item results and partial-failure handling.</p></div>
              <div class="journey-card"><span class="j-num">3</span><h3>Ticket detail</h3><p>Workflow stepper, next action, visit details and sticky manager decision panel.</p></div>
              <div class="journey-card"><span class="j-num">4</span><h3>Materials gate</h3><p>Completion blocked while any material movement is still waiting for inventory approval.</p></div>
              <div class="journey-card"><span class="j-num">5</span><h3>Return for correction</h3><p>Required manager note validated inline with confirmation before sending back.</p></div>
              <div class="journey-card"><span class="j-num">6</span><h3>Completed visit</h3><p>Outcome, notes, feedback and service report (PDF, signed copy, amend) all in one view.</p></div>
            </div>
            <div class="cover-foot"><div><h4>What you are approving</h4><ul class="cover-list">
              <li>Queue with checkboxes, bulk Approve / Return / Reject and row actions — same pattern as Materials and Centre approvals.</li>
              <li>Required manager note for Return and Reject (shared note for bulk); per-item results with failures kept visible.</li>
              <li>Ticket detail with stepper, next action, materials gate and confirmation dialogs.</li>
              <li>Clear completed-visit view with service report status and actions.</li>
            </ul></div>
            <div class="cover-note"><span class="sample-tag">Sample data</span><br><br>Story: TKT-2027-0042 Sunrise Diagnostic Centre · TKT-2027-0043 Metro Diagnostics Andheri · TKT-2027-0041 LifeCare Diagnostics.<br><br>Design mockup only — nothing is saved or connected to the live app.</div></div>
          </div>
        </div></div>`,
        see: "A one-page map of the service ticket manager journey, including the new bulk queue actions.",
        do: "Read the journey and press Next to step through queue decisions, ticket detail, the materials gate, return flow and completed visit.",
        next: "Step 2 opens the Service tickets queue.",
        why: "Managers handle frequent approval queues; batch actions speed up routine visits while the materials gate protects completion quality.",
        ask: "Does this cover the manager side of service tickets you expect?",
        tech: "Grounded in /tickets, /tickets/[id], TicketDecisionForm, ticket detail panels. Bulk/row actions follow the A20/A21 pattern and need approval; existing decision endpoint single only."
      },
      {
        id: "queue", shortTitle: "Ticket queue", title: "Service tickets queue — select one or many to decide", route: "/tickets", chapter: "Queue decisions", persona: "arjun",
        screen: listScreen({ selected: ["t1", "t2"] }),
        see: [
          "Status tabs: All, Pending approval (3), Approved (5), In progress (2), Returned (1), Rejected (0), Completed (14). Returned and Rejected tabs are added using the existing status filter.",
          "Rows show ticket code, centre + equipment, service type, engineer, age, status pill and row actions <strong>Approve / Return / Reject</strong>.",
          "Two rows are ticked, so the bulk bar shows <strong>2 selected · Approve selected (2) · Return selected (2) · Reject selected (2) · Clear selection</strong>."
        ],
        do: "Tick one or more pending tickets for a bulk decision. Use row actions to decide a single ticket from the queue, or click the ticket code to open the full visit. Use the tabs to switch queue status.",
        next: "Step 3 shows bulk approve confirmation; Step 5 shows bulk return/reject; Step 6 opens one ticket.",
        why: "Many visits are routine; batch approval saves manager time, while return/reject notes still protect the field engineer from unclear feedback.",
        changed: "New: row checkboxes, bulk action bar and row quick actions. Missing Returned/Rejected tabs added. Existing newest-first list and manager scope preserved; search/oldest sort are clearly marked as backend work, not faked.",
        ask: "Is the status tab set right? Should search / oldest-first sorting be built now (A2/A3) or later?",
        tech: "tickets/page.tsx FILTERS currently Pending approval, Approved, In progress, Completed, All → add Returned/Rejected via existing ?status= (verify frontend query schema). Search/sort need backend A2/A3. Bulk actions need approval (A22)."
      },
      {
        id: "bulk-approve-confirm", shortTitle: "Bulk approve", title: "Bulk approve — confirm selected visits", route: "/tickets", chapter: "Queue decisions", persona: "arjun",
        screen: '<div class="app-wrap">' + listScreen({ selected: ["t1", "t2"] }) + bulkApproveModal() + "</div>",
        see: [
          "Queue keeps the two selected rows and bulk bar behind the dialog.",
          "Dialog <strong>Approve 2 selected service tickets?</strong> lists each ticket with centre, equipment, service type and age.",
          "Optional shared manager note; note explains partial failure handling."
        ],
        do: "Check the selected tickets, optionally add a manager note for both, then choose <strong>Approve 2 visits</strong> — or Cancel to adjust.",
        next: "Step 4 shows the per-item result and the updated queue.",
        why: "Approval starts field work; a confirmation listing every selected visit prevents approving the wrong batch.",
        changed: "New bulk approve confirmation dialog. Each ticket still uses existing decision rules, team scope and audit.",
        ask: "Is one optional shared manager note right for bulk approval?",
        tech: "Each ticket decision uses existing action/endpoint semantics; bulk orchestration needs A22 approval; idempotency per ticket; partial results returned."
      },
      {
        id: "bulk-approve-result", shortTitle: "Bulk result", title: "Bulk approve result — each visit accounted for", route: "/tickets?bulk=approved", chapter: "Queue decisions", persona: "arjun",
        screen: bulkResultScreen(),
        see: [
          "Green banner: <strong>2 of 2 service tickets approved.</strong> The engineers can proceed with the visits.",
          "Bulk decision result lists each ticket with its outcome; 2 approved · 0 failed.",
          "Queue now shows only TKT-2027-0041 pending approval; a note explains that failed tickets stay pending with reason + Retry and approved tickets are not reversed."
        ],
        do: "Review the per-item result and continue with the remaining pending ticket (Step 6 shows a ticket detail).",
        next: "Step 5 shows bulk return/reject; Step 6 opens TKT-2027-0042 detail.",
        why: "Managers need to know exactly which visits were approved and which still need attention.",
        changed: "New result panel and banner; partial success is explicit and never silent.",
        ask: "Are the per-ticket outcomes clear enough after a bulk approve?",
        tech: "Per-item results from A22 flow; existing error codes mapped per ticket; revalidate /tickets and ticket pages."
      },
      {
        id: "bulk-return", shortTitle: "Bulk return", title: "Bulk return or reject — required manager note", route: "/tickets", chapter: "Queue decisions", persona: "arjun",
        screen: '<div class="app-wrap">' + listScreen({ selected: ["t1", "t2"] }) + bulkReturnModal() + "</div>",
        see: [
          "Dialog <strong>Return 2 selected service tickets?</strong> lists both tickets and a required manager note with helper text that the note is recorded on each ticket.",
          "A callout explains that Reject selected uses the same dialog with a required note and closes the visit."
        ],
        do: "Write a clear note, then choose <strong>Confirm return 2 visits</strong> — or Cancel. For different notes per ticket, use each row’s action or open the ticket.",
        next: "Returned tickets go back to the engineer on the Android app to correct and resubmit; rejected tickets are closed.",
        why: "A clear note tells the engineer what to fix; the required note prevents unexplained returns and rejections.",
        changed: "New bulk return/reject dialog with shared required note. Individual return/reject from a row opens the same dialog for one ticket.",
        ask: "Is one shared manager note acceptable for bulk return/reject, with individual notes available from rows?",
        tech: "Server action already validates note for return/reject; backend TicketDecision.comment optional — enforcement policy is a PO/Backend/Security decision. Bulk needs approval."
      },
      {
        id: "detail", shortTitle: "Ticket detail", title: "Review one ticket — stage, evidence and next action", route: "/tickets/TKT-2027-0042", chapter: "Ticket detail", persona: "arjun",
        screen: detailScreen({
          notes: "Preventive maintenance requested. Fuse blown; tube fuse replacement required before calibration.",
          where: U.pendingBox({
            title: "Waiting with Reporting manager approval queue",
            stage: "Step 2 of 6 · Manager approval · sample approver Arjun Deshmukh (Reporting manager)",
            rows: [
              ["Submitted", "01 Jan 2027, 10:12 IST · Rohan Mehta · 12 min ago"],
              ["Current holder", "Reporting manager approvers for Rohan Mehta’s team"],
              ["If approved", "Visit moves to In progress · engineer can start"],
              ["If urgent", "Rohan contacts Arjun Deshmukh · Reporting manager and shares TKT-2027-0042"]
            ],
            note: "Stage comes from the ticket approval state and workflow stepper. UX rule (A24): show the named manager/approver and role when available, otherwise the role queue. Dev team decides how to expose manager display data."
          })
        }),
        see: [
          "Header: ticket code, service type, centre link and status pill.",
          "Workflow stepper: Raised ✓ → Manager approval (current) → Visit in progress → Materials approved → Owner verification → Completed.",
          "Where-is-it-pending box under the stepper: Waiting with Reporting manager approval queue · Step 2 of 6 · submitted 12 min ago · current holder · what happens if approved · who to contact if urgent (sample named approver Arjun Deshmukh).",
          "Main: Visit details and Engineer notes. Right: sticky Next action / Manager decision panel with manager note and Approve visit / Return for correction / Reject."
        ],
        do: "Read the visit details and notes. Add a manager note if helpful, then approve, return or reject — a confirmation dialog always follows.",
        next: "Step 7 shows an in-progress ticket with a pending material blocking completion; Steps 8–9 show the return flow; Step 10 shows a completed visit.",
        why: "One glance shows where the visit stands and what happens next; the manager does not have to interpret raw statuses.",
        changed: "Workflow stepper mapped from approval/status/material state, where-pending status box with holder/next step/contact, Next action callout, clearer approval/return/reject guidance; existing panels and decision rules kept.",
        ask: "Is the stepper and Next action clear enough for a manager?",
        tech: "tickets/[id]/page.tsx panels (Visit details, Materials, Evidence, Service report, Feedback, History, Manager decision); TicketDecisionForm preserved. Existing team/role scope in backend."
      },
      {
        id: "materials-gate", shortTitle: "Materials gate", title: "Ticket in progress — completion blocked by pending material", route: "/tickets/TKT-2027-0041", chapter: "Ticket detail", persona: "arjun",
        screen: materialsGateScreen(),
        see: [
          "Warning banner: <strong>Completion blocked — 1 material is waiting with Inventory.</strong>",
          "Workflow stepper marks Visit in progress done and Materials approved as the current step.",
          "Where-pending box names the inventory approval queue, sample approver Priya Nair (Inventory user), movement TX-2027-0194, waiting 1 h, what happens when decided, who to contact if urgent, and the No approver available case.",
          "Materials panel lists X-Ray Tube Fuse 5A (Proposed — waiting for inventory approval) and Cooling Fan Assembly (Approved)."
        ],
        do: "No completion action is offered while a material is pending. Wait for the inventory team to approve or reject the proposed movement (Flow 01).",
        next: "Once inventory approves or rejects the pending movement, the visit can proceed to owner verification and completion.",
        why: "Prevents completing visits and issuing service reports while material usage is unapproved or stock has not been updated.",
        changed: "Blocking banner names the pending material; where-pending box shows stage, role/person holder and movement reference to follow up; material rows show clear statuses; links respect role.",
        ask: "Is the blocked-completion message clear about who needs to act next?",
        tech: "Existing backend rule: ticket cannot be completed while any material is pending inventory. Manager role is not INVENTORY_ROLES, so material references are plain text. No API change."
      },
      {
        id: "return-error", shortTitle: "Return error", title: "Return for correction — stop when the manager note is empty", route: "/tickets/TKT-2027-0042", chapter: "Decide", persona: "arjun",
        scrollTo: ".case-side .panel:last-child",
        screen: detailScreen({ note: "", noteError: "Add a note explaining why this visit is returned for correction." }),
        see: "The ticket detail with Manager decision panel outlined in red under the note field: “Add a note explaining why this visit is returned for correction.” Everything else stays unchanged.",
        do: "Arjun clicked Return for correction without a note. The action stopped and pointed to the note box.",
        next: "He writes a note (or picks a reason), then the confirmation dialog opens.",
        why: "Returning a visit without a note leaves the field engineer guessing what to fix.",
        changed: "Inline error under the note field; typed values preserved; expected input focused. Existing dashboard note validation kept; server remains authoritative.",
        ask: "Should return and reject always require a note, including in bulk? The mockup says yes.",
        tech: "Dashboard ticket action already validates return/reject note; backend TicketDecision.comment optional. No change without approval."
      },
      {
        id: "return-confirm", shortTitle: "Return confirm", title: "Confirm return — restate the note before sending back", route: "/tickets/TKT-2027-0042", chapter: "Decide", persona: "arjun",
        screen: detailScreen({
          note: "Please add the exact equipment serial number and a clearer fault description before resubmitting.",
          modal: returnConfirmModal()
        }),
        see: "The note is filled and confirmation dialog “Return for correction?” restates the ticket and the manager note, explaining that the ticket becomes Returned and goes back to the engineer.",
        do: "Check the note and choose <strong>Confirm return</strong> — or Cancel to edit.",
        next: "The ticket leaves the pending queue, the engineer sees the note in the Android app and can correct and resubmit.",
        why: "A final confirmation prevents accidental returns and shows exactly what the engineer will read.",
        changed: "New confirmation dialog for single-ticket Return (and Reject) with the note shown; existing decision semantics unchanged.",
        ask: "Is showing the full note in the confirmation helpful?",
        tech: "Client-side confirmation dialog around existing ticket decision action (decision=return/reject + comment). No API/permission change."
      },
      {
        id: "completed", shortTitle: "Completed visit", title: "Completed visit — outcome, feedback and service report", route: "/tickets/TKT-2027-0042", chapter: "Completed", persona: "arjun",
        screen: completedReportScreen(),
        see: [
          "Stepper shows every stage complete; green banner confirms the visit completed with outcome Complete.",
          "Service report panel: report number SR-2027-0042, version v1, PDF Ready, signed copy Uploaded, with actions Download PDF / Upload signed copy / Regenerate / Amend report.",
          "Visit summary shows outcome, approver, completion time, material count and report status; Feedback shows owner rating and comment; completion notes are visible."
        ],
        do: "Download or share the PDF, upload a signed copy, amend if needed, or review feedback and completion notes. No further approval is required.",
        next: "The completed visit remains in history; service report versions are retained.",
        why: "Managers and the office team need one clear place to confirm what was done and access the service report.",
        changed: "Clear completed header, report status pills with icons, grouped actions and separated completion notes/feedback sections. Existing service report actions and versioning preserved.",
        ask: "Is the completed-visit view complete for a manager, or is anything missing (for example service report versions)?",
        tech: "Existing panels: Completion notes, Service report (PDF generate/download, signed-copy upload/download, amend), Feedback, History; ServiceReportVersionOut exists but no UI (could be future). No API change."
      },
      {
        id: "approval", shortTitle: "Approval", title: "Approval summary & questions", route: "Approval summary", chapter: "Approve the flow", persona: "arjun",
        screen: approvalSheet(),
        see: "A printable summary of eight design points and the product/backend decisions for service tickets.",
        do: "Use Print / Save PDF or record comments in flow-06-service-tickets/feedback.md.",
        next: "Once approved, the single + bulk decision pattern is confirmed across Materials, Centre approvals and Service tickets.",
        why: "Approving the flow avoids rework and keeps approval queues consistent for managers.",
        ask: "Do you approve Flow 06 as shown, or what should change?",
        tech: "No implementation before sign-off. Bulk ticket decisions need approval (A22); search/sort A2/A3 and backend ticket-note enforcement remain decisions."
      }
    ]
  };
})();

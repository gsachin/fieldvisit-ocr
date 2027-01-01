/* Flow 04 — Centre approval (clickable mockup). SAMPLE DATA only. */
(function () {
  "use strict";
  var U = window.MockUI;

  var ROWS = {
    cr1: { id: "CR-1001", kind: "New", name: "Sunrise Diagnostic Centre", district: "Pune, Maharashtra", by: "Rohan Mehta", age: "2 d ago", chips: "New centre · Evidence 3", evidence: 3, duplicate: false },
    cr2: { id: "CR-1002", kind: "Update", name: "Metro Diagnostics Andheri", district: "Mumbai, Maharashtra", by: "Rohan Mehta", age: "1 d ago", chips: "Phone changed · Evidence 1", evidence: 1, duplicate: false },
    cr3: { id: "CR-1003", kind: "New", name: "Sunrise Diagnostics Pune", district: "Pune, Maharashtra", by: "Rohan Mehta", age: "5 h ago", chips: "Possible duplicate · Evidence 2", evidence: 2, duplicate: true },
    cr4: { id: "CR-1004", kind: "Update", name: "LifeCare Diagnostics", district: "Nagpur, Maharashtra", by: "Rohan Mehta", age: "4 h ago", chips: "Address changed · Evidence 2", evidence: 2, duplicate: false }
  };
  var ORDER = ["cr1", "cr2", "cr3", "cr4"];

  function appPage(crumb, body, opts) {
    opts = opts || {};
    return U.webApp({
      role: "reporting_manager",
      persona: "arjun",
      active: "queue",
      crumb: crumb,
      badges: { queue: opts.badge === undefined ? 4 : opts.badge, tickets: 1, notifications: "dot" },
      body: body
    });
  }

  function rowHtml(id, selected, focusId) {
    var r = ROWS[id];
    var cls = "queue-row queue--centre" + (focusId === id ? " is-focus" : "");
    var checked = selected.indexOf(id) >= 0 ? " checked" : "";
    var actions = r.duplicate
      ? '<span class="row-action">Review</span>'
      : '<span class="row-action' + (focusId === id ? " is-active" : "") + '">Approve</span><span class="row-action">Return</span><span class="row-action row-action-danger">Reject</span>';
    return `
      <div class="${cls}">
        <span class="row-check"><input type="checkbox" aria-label="Select ${r.name}"${checked}></span>
        <span><span class="tag ${r.kind === "New" ? "tag-teal" : ""}">${r.kind}</span></span>
        <span><span class="queue-title">${r.name}</span><span class="queue-sub">${r.district} · ${r.chips}</span></span>
        <span>${r.by}</span>
        <span class="queue-age">${r.age}</span>
        <span>${U.pill("warning", "Pending", "clock")}${r.duplicate ? '<span class="queue-alert">Possible duplicate — review first</span>' : ""}</span>
        <span class="row-actions">${actions}</span>
      </div>`;
  }

  function queuePanel(opts) {
    opts = opts || {};
    var ids = opts.ids || ORDER;
    var selected = opts.selected || [];
    var focusId = opts.focusId || null;
    var hasDup = selected.some(function (id) { return ROWS[id].duplicate; });
    var bulk = "";
    if (selected.length > 0) {
      var approveBtn = hasDup
        ? `<span class="btn btn-sm btn-disabled" title="Includes a request that needs duplicate review">${U.icon("check", 13)}<span>Approve selected (${selected.length})</span></span>`
        : U.btn(`Approve selected (${selected.length})`, "btn-primary btn-sm", "check");
      bulk = `<div class="bulk-bar">
        <span class="bulk-count"><strong>${selected.length}</strong> selected${hasDup ? ' <span class="bulk-note">· 1 needs duplicate review — approve individually</span>' : ""}</span>
        <span class="bulk-actions">${approveBtn}${U.btn(`Return selected (${selected.length})`, "btn-sm", "undo")}${U.btn(`Reject selected (${selected.length})`, "btn-danger btn-sm", "x")}<span class="bulk-clear">Clear selection</span></span>
      </div>`;
    }
    var headChecked = selected.length > 0 && selected.length === ids.length ? " checked" : "";
    var queue = `
      <div class="queue" style="margin:${bulk ? "0 -13px -12px" : "-12px -13px -12px"}">
        <div class="queue-head queue--centre">
          <span class="row-check"><input type="checkbox" aria-label="Select all requests"${headChecked}></span>
          <span>Type</span><span>Centre</span><span>Requested by</span><span>Age</span><span>Status</span><span>Actions</span>
        </div>
        ${ids.map(function (id) { return rowHtml(id, selected, focusId); }).join("")}
      </div>`;
    return U.panel("Requests waiting for review", opts.aside || "4 pending · oldest 2 d · 1 possible duplicate", bulk + queue);
  }

  function queueScreen(opts) {
    opts = opts || {};
    var body = `
      ${U.pageHead("Centre approvals", "Review new centre proposals and updates from the field team. Decide one request at a time or several together.", "")}
      <div class="tab-row">
        <span class="tab active">Pending <span class="count">${opts.pendingCount === undefined ? 4 : opts.pendingCount}</span></span>
        <span class="tab">Approved <span class="count">14</span></span>
        <span class="tab">Returned <span class="count">3</span></span>
        <span class="tab">Rejected <span class="count">1</span></span>
        <span class="tab">All</span>
      </div>
      <div class="card-list" style="margin-bottom:12px">
        <div class="list-card" style="padding:8px 10px">
          <div class="filters" style="margin:0">
            <div class="filter-field grow"><label>Search</label><div class="input-with-icon">${U.icon("search", 13)}<input type="search" placeholder="Centre, code, district, requester or request ID"></div></div>
            <div class="filter-field" style="max-width:120px"><label>Type</label><select><option>All types</option><option>New centre</option><option>Update centre</option></select></div>
            <div class="filter-field" style="max-width:130px"><label>Order</label><select><option>Newest first</option><option>Oldest first</option></select></div>
            <div class="filters-actions">${U.btn("Apply filters", "btn-primary")}</div>
          </div>
        </div>
      </div>
      <div class="priority-grid">
        <div class="priority-card priority-card--teal"><div class="priority-top"><span class="priority-label">Pending approvals</span>${U.icon("clock", 15)}</div><div class="priority-value">${opts.pendingCount === undefined ? 4 : opts.pendingCount}</div><div class="priority-hint">${opts.oldestHint || "Oldest waiting 2 d · 1 possible duplicate"}</div></div>
        <div class="priority-card priority-card--amber"><div class="priority-top"><span class="priority-label">Returned — awaiting new submission</span>${U.icon("undo", 15)}</div><div class="priority-value">3</div><div class="priority-hint">Returned requests cannot be decided again</div></div>
      </div>
      ${opts.banner || ""}${opts.topPanels || ""}${queuePanel({ ids: opts.ids, selected: opts.selected, focusId: opts.focusId, aside: opts.aside })}`;
    return appPage('<span>Centre approvals</span>', body, { badge: opts.badge === undefined ? 4 : opts.badge });
  }

  function bulkApproveModal() {
    return U.modal({
      wide: true, icon: "check", iconClass: "modal-icon--primary",
      title: "Approve 2 selected centre requests?",
      body: `
        <p>Approving creates or updates each centre record and address. Requests with a possible duplicate or unresolved readiness check are never bulk-approved.</p>
        <div class="bulk-items">
          <div class="bulk-item"><span><strong>Sunrise Diagnostic Centre</strong><small>New centre · Pune, Maharashtra</small></span><span class="bulk-move">3 evidence photos</span><span class="bulk-ticket">CR-1001</span></div>
          <div class="bulk-item"><span><strong>Metro Diagnostics Andheri</strong><small>Update centre · Mumbai, Maharashtra</small></span><span class="bulk-move">Phone changed</span><span class="bulk-ticket">CR-1002</span></div>
        </div>
        <div class="field"><label>Reviewer note <span class="opt">(optional, applies to both)</span></label><textarea rows="2" placeholder="What did you check against the evidence?"></textarea><span class="field-hint">Recorded on each request’s decision history.</span></div>
        <div class="callout"><strong>If one request cannot be approved — the reason is always named</strong><p>For example: “Not approved — another approver already returned CR-1002” or “Readiness check failed — possible duplicate found: CR-1003.” That request stays pending with that reason and a Retry option — approved requests are not reversed.</p></div>`,
      actions: U.btn("Cancel") + U.btn("Approve 2 requests", "btn-primary", "check")
    });
  }

  function bulkResultScreen() {
    var results = [
      '<div class="result-item"><span class="result-icon">' + U.icon("check", 12) + '</span><div class="result-main"><strong>Sunrise Diagnostic Centre</strong><span>New centre · CR-1001 · record created</span></div>' + U.pill("success", "Approved", "check") + "</div>",
      '<div class="result-item"><span class="result-icon">' + U.icon("check", 12) + '</span><div class="result-main"><strong>Metro Diagnostics Andheri</strong><span>Update centre · CR-1002 · phone updated</span></div>' + U.pill("success", "Approved", "check") + "</div>"
    ].join("");
    var banner = `<div class="banner banner-ok">${U.icon("check", 14)}<span><strong>2 of 2 centre requests approved.</strong> Centre records and addresses are updated.<div class="banner-actions"><span class="inline-link">View centre directory</span><span class="inline-link">View centre records</span></div></span></div>`;
    var resultPanel = U.panel("Bulk decision result", "2 approved · 0 failed",
      `<div class="result-list">${results}</div><div class="callout callout-warn" style="margin-top:10px"><strong>If one request fails — the reason is always named</strong><p>For example: “Not approved — another approver already returned CR-1002” or “Readiness check failed — possible duplicate found: CR-1003.” The request stays in the pending queue with that exact reason and a Retry option. Approved requests are never reversed.</p></div>`);
    return queueScreen({
      ids: ["cr3", "cr4"], selected: [], pendingCount: 2, badge: 2,
      oldestHint: "Oldest waiting 5 h · 1 possible duplicate",
      aside: "2 pending · oldest 5 h · 1 possible duplicate · approve creates or updates the centre record",
      banner: banner, topPanels: resultPanel
    });
  }

  function bulkReturnModal() {
    return U.modal({
      wide: true, icon: "undo", iconClass: "modal-icon--warn",
      title: "Return 2 selected centre requests?",
      body: `
        <p>Returning marks each request as returned. The field team must submit a fresh request with corrections — returned requests cannot be decided again.</p>
        <div class="bulk-items">
          <div class="bulk-item"><span><strong>Metro Diagnostics Andheri</strong><small>Update centre · Mumbai, Maharashtra</small></span><span class="bulk-move">Phone changed</span><span class="bulk-ticket">CR-1002</span></div>
          <div class="bulk-item"><span><strong>LifeCare Diagnostics</strong><small>Update centre · Nagpur, Maharashtra</small></span><span class="bulk-move">Address changed</span><span class="bulk-ticket">CR-1004</span></div>
        </div>
        <div class="field"><label>Reviewer note <span class="req">*</span> <span class="opt">(required, applies to both)</span></label><textarea rows="3" placeholder="Explain what needs correction. The field team sees this note."></textarea><span class="field-hint">Required — a return cannot be submitted without a note. The same note is recorded on each selected request.</span></div>
        <div class="callout"><strong>Reject selected uses the same dialog</strong><p>Rejecting also requires a note, is final for the request, and creates or changes no centre. For different notes per request, use each row’s action.</p></div>`,
      actions: U.btn("Cancel") + U.btn("Confirm return 2 requests", "", "undo")
    });
  }

  function detailHeader(title, subtitle, reqId, statusLabel) {
    return `
      <div class="crumb-line"><span>Centre approvals</span><span>/</span><span class="current">${reqId}</span></div>
      ${U.pageHead(title, subtitle, U.pill("warning", statusLabel || "Pending", "clock") + ` <span class="id-chip mono">${reqId}</span>`)}
    `;
  }

  function requestDetailScreen(opts) {
    opts = opts || {};
    var body = `
      ${detailHeader("Sunrise Diagnostic Centre", "New centre requested by Rohan Mehta · 2 days ago", "CR-1001")}
      <div class="case-grid">
        <div class="case-main">
          ${U.panel("Proposed record", "New centre", U.kv([
            ["Centre name", "Sunrise Diagnostic Centre"],
            ["Centre type", "Diagnostic centre"],
            ["District · State", "Pune · Maharashtra"],
            ["PIN code", "411001"],
            ["Contact person", "Dr. Meera Joshi"],
            ["Phone", "+91 98765 43210"],
            ["Email", "frontdesk@sunrisediag.example"],
            ["GSTIN", "27ABCDE1234F1Z5"],
            ["Services", '<span class="tag-list"><span class="tag tag-teal">X-Ray</span><span class="tag tag-teal">Ultrasound</span><span class="tag tag-teal">ECG</span></span>'],
            ["Address", "2nd Floor, Sunrise Plaza, MG Road, Pune 411001"]
          ], "two-col"))}
          ${U.panel("Evidence", "3 photos", '<div class="file-grid"><div class="file-thumb"><div class="thumb-art">' + U.icon("inventory", 18) + '</div>storefront.jpg</div><div class="file-thumb"><div class="thumb-art">' + U.icon("directory", 18) + '</div>shop-board.jpg</div><div class="file-thumb"><div class="thumb-art">' + U.icon("receipt", 18) + '</div>prescription-pad.jpg</div></div><div class="field-hint" style="margin-top:7px">Compare the photos with the proposed name, address, phone and services before approving.</div>')}
          ${U.panel("Approval readiness", "3 checks passed · 1 note", '<div class="card-list">' +
            '<div class="list-card" style="padding:7px 9px"><div class="row-actions" style="flex-wrap:nowrap;align-items:flex-start">' + U.pill("success", "Passed", "check") + '<span style="font-size:11px;color:var(--ink-2)">Required fields complete — name, address, district, PIN and contact present.</span></div></div>' +
            '<div class="list-card" style="padding:7px 9px"><div class="row-actions" style="flex-wrap:nowrap;align-items:flex-start">' + U.pill("success", "Passed", "check") + '<span style="font-size:11px;color:var(--ink-2)">Phone format valid (+91 98765 43210).</span></div></div>' +
            '<div class="list-card" style="padding:7px 9px"><div class="row-actions" style="flex-wrap:nowrap;align-items:flex-start">' + U.pill("warning", "Note", "info") + '<span style="font-size:11px;color:var(--ink-2)">Similar name exists: “Sunrise Diagnostics Pune”. Similarity 82% — not an exact match; no duplicate block.</span></div></div>' +
            '<div class="list-card" style="padding:7px 9px"><div class="row-actions" style="flex-wrap:nowrap;align-items:flex-start">' + U.pill("success", "Passed", "check") + '<span style="font-size:11px;color:var(--ink-2)">Evidence attached — 3 photos.</span></div></div>' +
          "</div>")}
          ${U.panel("Submission", "", '<span class="inline-link">Open submission evidence (SUB-2027-018)</span> <span class="field-hint" style="display:inline;margin-left:8px">Shows the original capture in a read-only evidence view.</span>')}
        </div>
        <aside class="case-side">
          ${opts.modal ? "" : U.pendingBox({
            title: "Waiting with Reporting manager approval queue",
            stage: "Step 1 of 1 · Approval decision · sample approver Arjun Deshmukh (Reporting manager) and other authorised approvers",
            rows: [
              ["Submitted", "01 Jan 2027, 09:12 IST · Rohan Mehta · 2 days ago"],
              ["Current holder", "Reporting manager / Master data admin / System admin approvers"],
              ["Next after approval", "Centre record created · requester notified"],
              ["If urgent", "Requester contacts Arjun Deshmukh · Reporting manager and shares CR-1001"]
            ],
            note: "UX rule (A24): always show stage, waiting time, holder and next step. Show the named approver and role when the system knows one; otherwise show the role queue. Dev team decides how to supply the data."
          })}
          ${U.panel("Decision", "Confirmation before any decision", `
            <div class="field"><label>Reviewer note <span class="opt">(optional for approve)</span></label><textarea rows="3" placeholder="What did you check against the evidence?">${opts.note || ""}</textarea><span class="field-hint">Required for Return, Reject or Reject as duplicate. The field team sees this note.</span></div>
            <div class="decision-actions">${U.btn("Approve request", "btn-primary", "check")}${U.btn("Return for correction", "", "undo")}${U.btn("Reject", "btn-danger", "x")}</div>
            <div class="callout"><strong>What each decision does</strong><p><strong>Approve</strong> creates the centre record and address. <strong>Return</strong> sends it back for a fresh request. <strong>Reject</strong> closes it with no centre created.</p></div>
            <div class="callout callout-warn"><strong>Possible duplicate check</strong><p>If a likely duplicate is found, Approve is blocked until it is reviewed or acknowledged.</p></div>
          `)}
        </aside>
      </div>
      ${opts.modal || ""}`;
    return opts.modal
      ? '<div class="app-wrap">' + appPage('<span>Centre approvals</span><span class="sep">/</span><span class="current">Sunrise Diagnostic Centre</span>', body, { badge: 4 }) + "</div>"
      : appPage('<span>Centre approvals</span><span class="sep">/</span><span class="current">Sunrise Diagnostic Centre</span>', body, { badge: 4 });
  }

  function duplicateDetailScreen() {
    var body = `
      ${detailHeader("Sunrise Diagnostics Pune", "New centre requested by Rohan Mehta · 5 hours ago", "CR-1003")}
      <div class="case-grid">
        <div class="case-main">
          ${U.panel("Possible duplicate centre", "Similarity 82%", `
            <div class="callout callout-warn"><strong>Same name pattern and phone number as an existing centre</strong><p>This looks like Sunrise Diagnostic Centre (CEN-PUN-0142), already approved in the directory. Check the photos and details before approving — approve only if this is genuinely a different centre, or link/reject it as a duplicate.</p></div>
            <div class="compare-table">
              <div class="compare-col existing"><h5>Existing centre · Sunrise Diagnostic Centre</h5>
                <div><strong>Name:</strong> Sunrise Diagnostic Centre</div>
                <div><strong>Phone:</strong> +91 98765 43210</div>
                <div><strong>Address:</strong> 2nd Floor, Sunrise Plaza, MG Road, Pune 411001</div>
                <div><strong>PIN:</strong> 411001</div>
                <div><strong>Contact:</strong> Dr. Meera Joshi</div>
              </div>
              <div class="compare-col"><h5>Proposed new centre · Sunrise Diagnostics Pune</h5>
                <div><strong>Name:</strong> Sunrise Diagnostics Pune <span class="diff-changed">similar</span></div>
                <div><strong>Phone:</strong> +91 98765 43210 <span class="diff-changed">same</span></div>
                <div><strong>Address:</strong> Shop 4, Sunrise Plaza, MG Road, Pune 411001 <span class="diff-changed">changed</span></div>
                <div><strong>PIN:</strong> 411001</div>
                <div><strong>Contact:</strong> Dr. Meera Joshi</div>
              </div>
            </div>
            <div class="card-list">
              <div class="list-card" style="padding:7px 9px"><div class="row-actions" style="flex-wrap:nowrap"><span class="check-box"></span><span style="font-size:11px">I reviewed the possible duplicate and confirm this is a different new centre.</span></div></div>
            </div>`)}
          ${U.panel("Evidence", "2 photos", '<div class="file-grid"><div class="file-thumb"><div class="thumb-art">' + U.icon("inventory", 18) + '</div>storefront.jpg</div><div class="file-thumb"><div class="thumb-art">' + U.icon("directory", 18) + '</div>board.jpg</div></div>')}
        </div>
        <aside class="case-side">
          ${U.panel("Decision", "Duplicate review required", `
            <div class="callout callout-warn"><strong>Approve is blocked until the duplicate is resolved</strong><p>Choose the existing centre to link to, reject this request as a duplicate, or tick the acknowledgement and approve as a genuinely different centre.</p></div>
            <div class="field"><label>Existing centre</label><select><option>Sunrise Diagnostic Centre · CEN-PUN-0142 (Pune)</option></select></div>
            <div class="field"><label>Reviewer note <span class="req">*</span></label><textarea rows="3" placeholder="Required when rejecting or rejecting as duplicate.">Same phone and almost identical name/address as CEN-PUN-0142 — duplicate submission.</textarea></div>
            <div class="decision-actions">${U.btn("Link to existing centre", "btn-primary", "check")}${U.btn("Reject as duplicate", "btn-danger", "x")}</div>
            <div class="decision-actions" style="margin-top:7px">${U.btn("Approve as new centre", "btn-disabled", "check")}</div>
            <span class="field-hint">Approve as new stays disabled until the duplicate acknowledgement is ticked.</span>
          `)}
        </aside>
      </div>`;
    return appPage('<span>Centre approvals</span><span class="sep">/</span><span class="current">Sunrise Diagnostics Pune</span>', body, { badge: 4 });
  }

  function approveConfirmModal() {
    return U.modal({
      icon: "alert", iconClass: "modal-icon--warn",
      title: "Approve this request?",
      body: `<p>Approval creates or updates the approved centre record and address. This cannot be undone.</p>
        ${U.kv([["Centre", "Sunrise Diagnostic Centre"], ["Request", "New centre · CR-1001"], ["Requested by", "Rohan Mehta"]], "one-col kv-small")}`,
      actions: U.btn("Cancel") + U.btn("Confirm approval", "btn-primary", "check")
    });
  }

  function returnedDetailScreen() {
    return requestDetailScreen({
      note: "Phone number differs from the shop board photo — please re-capture the board and submit a fresh update request.",
      modal: U.modal({
        icon: "undo", iconClass: "modal-icon--warn",
        title: "Return for correction?",
        body: `<p>The request is marked returned and the requester must submit a fresh request. Returned requests cannot be decided again.</p>
          ${U.kv([["Centre", "Sunrise Diagnostic Centre"], ["Request", "New centre · CR-1001"], ["Reviewer note", "Phone number differs from the shop board photo — please re-capture the board and submit a fresh update request."]], "one-col kv-small")}`,
        actions: U.btn("Cancel") + U.btn("Confirm return", "", "undo")
      })
    });
  }

  function submissionScreen() {
    var body = `
      <div class="crumb-line"><span class="inline-link">Centre approvals</span><span>/</span><span class="current">Submission</span></div>
      ${U.pageHead("Submission #SUB-2027-018", "Sunrise Diagnostic Centre · submitted by Rohan Mehta · 2 days ago", U.pill("warning", "Pending", "clock"))}
      <div class="case-grid">
        <div class="case-main">
          ${U.panel("Extracted fields", "Read-only · grouped", `
            <div class="role-section-label" style="margin-top:0">Identity</div>
            ${U.kv([["Centre name", "Sunrise Diagnostic Centre"], ["Centre type", "Diagnostic centre"], ["GSTIN", "27ABCDE1234F1Z5"]], "two-col")}
            <div class="role-section-label">Address</div>
            ${U.kv([["Address", "2nd Floor, Sunrise Plaza, MG Road, Pune 411001"], ["District · State", "Pune · Maharashtra"], ["PIN code", "411001"]], "two-col")}
            <div class="role-section-label">Contact</div>
            ${U.kv([["Contact person", "Dr. Meera Joshi"], ["Phone", "+91 98765 43210"], ["Email", "frontdesk@sunrisediag.example"]], "two-col")}
          `)}
          ${U.panel("Evidence photos", "3 attachments", '<div class="file-grid"><div class="file-thumb"><div class="thumb-art">' + U.icon("inventory", 18) + '</div>storefront.jpg</div><div class="file-thumb"><div class="thumb-art">' + U.icon("directory", 18) + '</div>shop-board.jpg</div><div class="file-thumb"><div class="thumb-art">' + U.icon("receipt", 18) + '</div>prescription-pad.jpg</div></div>')}
        </div>
        <aside class="case-side">
          ${U.panel("Approval status", "Pending · 2 days in this step", U.pendingBox({
            title: "Waiting with Reporting manager approval queue",
            stage: "Step 1 of 1 · Approval decision · sample approver Arjun Deshmukh (Reporting manager)",
            rows: [
              ["Submitted", "01 Jan 2027, 09:12 IST by Rohan Mehta (synced)"],
              ["Current holder", "Reporting manager / Master data admin / System admin approvers"],
              ["Next step", "Approved → centre created; Returned → note sent to Rohan Mehta to resubmit"],
              ["If urgent", "Contact Arjun Deshmukh · Reporting manager and share request CR-1001"]
            ],
            note: "This is what the requester and approver both see while a request is pending. UX rule (A24): named approver + role when known, otherwise role queue; stage, waiting time, next step and contact guidance are always shown."
          }))}
          ${U.panel("Audit trail", "Newest first", U.timeline([
            { title: "Submission received", meta: "01 Jan 2027, 09:12 IST · Rohan Mehta" },
            { title: "Change request created", meta: "01 Jan 2027, 09:13 IST · CR-1001" }
          ]))}
          ${U.panel("Back to decision", "", '<p class="panel-note">Return to the request to approve, return or reject. The breadcrumb stays role-safe: only parents this role can open are links.</p><div class="decision-actions" style="margin-top:8px">' + U.btn("Back to request", "", "arrowLeft") + "</div>")}
        </aside>
      </div>`;
    return appPage('<span>Centre approvals</span><span class="sep">/</span><span class="current">Submission</span>', body, { badge: 4 });
  }

  function approvalSheet() {
    var checks = [
      "<strong>Queue single + bulk decisions:</strong> checkboxes, bulk bar (Approve / Return / Reject selected), row actions Approve / Return / Reject; duplicate rows show Review only and cannot be bulk-approved.",
      "<strong>Bulk approve:</strong> confirmation lists every selected request, optional shared reviewer note, per-item results, partial-failure handling (failed item stays pending with reason + Retry).",
      "<strong>Bulk return / reject:</strong> required shared reviewer note; returned requests cannot be decided again; reject closes the request with no centre created or changed.",
      "<strong>Request detail:</strong> proposed record, evidence photos, readiness checks, submission link and a sticky Decision panel with confirmation dialogs.",
      "<strong>Duplicate review:</strong> plain-language reason and side-by-side comparison; Approve blocked until the duplicate is acknowledged or resolved; link / reject as duplicate available.",
      "<strong>Outcome &amp; evidence:</strong> clear success banner naming the centre and links back; read-only submission evidence view with role-safe breadcrumb.",
      "<strong>Where is it pending (new):</strong> detail and submission views show the pending stage (Step 1 of 1 · Approval decision), who holds it (Reporting manager / Master data admin / System admin queue, sample named approver), waiting time, next after approval and who to contact if urgent. Partial-failure messages name the concrete reason.",
      "<strong>Approver data rule (A24 — UX decided):</strong> show a named approver and role when the system knows an assigned or eligible approver; otherwise show the role queue. Never show bare Pending. Dev team decides how to expose the data.",
    ];
    return `<div class="site-page"><div class="approval-sheet">
      <div class="approval-hero"><span class="eyebrow">Flow 04 · Centre approval</span>
        <h1>Approval summary — centre approval</h1>
        <p>Please confirm these design decisions for Arjun Deshmukh (Reporting manager) and other approver roles. The queue follows the same single + bulk decision pattern approved for Materials, adapted for duplicate and readiness safety.</p></div>
      <div class="approval-body">
        <div class="approval-grid">
          <div class="approval-card"><h3>${U.icon("check", 13)} Design to approve</h3>
            <ul class="check-list">${checks.map(function (c) { return '<li><span class="check-box"></span><span>' + c + "</span></li>"; }).join("")}</ul></div>
          <div>
            <div class="approval-card" style="margin-bottom:10px"><h3>${U.icon("shield", 13)} Decisions needed from Product Owner</h3>
              <div class="decision-row"><strong>Bulk actions on centre approvals (A21)</strong><span>New stakeholder-requested pattern: approve/return/reject one or many requests. No bulk endpoint exists today — confirm option 1 frontend/server-action loop over existing single decision endpoint per item (no backend API change) or option 2 new backend bulk endpoint. Override-like safety: duplicate rows and unresolved readiness checks are never bulk-approved.</span></div>
              <div class="decision-row"><strong>Returned vs Rejected meaning (D1/D2)</strong><span>Confirm wording: Return for correction = amber, recoverable via fresh request; Reject = red/final. Status labels Pending / Approved / Returned / Rejected.</span></div>
              <div class="decision-row"><strong>Shared note for bulk return/reject</strong><span>One required reviewer note applied to each selected request (current mockup); individual rows open their own note.</span></div>
              <div class="decision-row"><strong>Duplicate handling</strong><span>Approve stays blocked until duplicate acknowledgement or link/reject as duplicate; confirm this remains a hard rule for bulk as well as single decisions.</span></div>
              <div class="decision-row"><strong>Pending approver display (A24 — UX decided)</strong><span>UX rule: show the named approver and role when the system knows an assigned or eligible approver; otherwise show the role queue. Never show a bare “Pending”. Dev team decides how to supply and map the approver data.</span></div>
            </div>
            <div class="approval-card"><h3>${U.icon("info", 13)} Scope check</h3><p class="field-hint" style="margin:0">No new routes, permissions, field names or validation rules. Existing DecisionForm confirmations, readiness checks, idempotency and server-side return-note requirement are preserved. Bulk/row actions need A21 approval before implementation.</p></div>
          </div>
        </div>
        <div class="approval-card" style="margin-top:12px"><h3>${U.icon("edit", 13)} Sign-off / changes requested</h3>
          <div class="signoff-grid"><div><div class="signoff-line"></div><div class="signoff-label">Approved / changes requested by</div></div><div><div class="signoff-line"></div><div class="signoff-label">Role</div></div><div><div class="signoff-line"></div><div class="signoff-label">Date</div></div></div>
          <div style="margin-top:8px"><div class="signoff-line"></div><div class="signoff-label">Comments / changes requested</div></div>
          <div class="print-note">${U.icon("printer", 12)} Use Print / Save PDF to share comments. Feedback log: flow-04-centre-approval/feedback.md.</div></div>
      </div>
    </div></div>`;
  }

  window.ANITA_FLOW = {
    id: "flow-04-centre-approval",
    shortTitle: "Centre approval",
    title: "Flow 04 — Centre approval",
    persona: "arjun",
    personasNote: "SAMPLE DATA: fictional centre requests and evidence — design mockup only, nothing is saved.",
    steps: [
      {
        id: "cover", shortTitle: "Overview", title: "Centre approvals — decide one request or many safely", route: "Flow overview", chapter: "Overview", persona: "arjun",
        screen: `<div class="site-page"><div class="cover">
          <div class="cover-top"><span class="eyebrow">Flow 04 · Centre approval</span>
            <h1>Approve centre proposals and updates with confidence — one row or a whole batch</h1>
            <p class="cover-sub">How Arjun Deshmukh (Reporting manager) and other approvers review field requests: select one or several in the queue, approve or return/reject with clear notes, resolve possible duplicates, and see exactly what was created or changed.</p>
            <div class="cover-personas">
              <div class="cover-persona">${U.avatar("rohan")}<div><strong>Rohan Mehta</strong><span>Field engineer · submits centre &amp; update requests</span></div></div>
              <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
              <div class="cover-persona">${U.avatar("arjun")}<div><strong>Arjun Deshmukh</strong><span>Reporting manager · reviews &amp; decides</span></div></div>
              <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
              <div class="cover-persona">${U.icon("directory", 18)}<div><strong>Centre directory</strong><span>Updated only after approval</span></div></div>
            </div></div>
          <div class="cover-body">
            <div class="cover-section-label">The journey you are approving</div>
            <div class="journey-grid">
              <div class="journey-card"><span class="j-num">1</span><h3>Pending queue</h3><p>What is waiting, age, type and duplicate warnings — with checkboxes, row actions and a bulk bar.</p></div>
              <div class="journey-card"><span class="j-num">2</span><h3>Bulk approve</h3><p>Confirm selected requests, per-item results and partial-failure handling — duplicate rows never bulk-approve.</p></div>
              <div class="journey-card"><span class="j-num">3</span><h3>Bulk return / reject</h3><p>One required reviewer note for the batch; nothing is returned or rejected without a reason.</p></div>
              <div class="journey-card"><span class="j-num">4</span><h3>Review a request</h3><p>Proposed record, evidence photos, readiness checks and submission link on one screen.</p></div>
              <div class="journey-card"><span class="j-num">5</span><h3>Duplicate review</h3><p>Plain language + side-by-side comparison; approve blocked until duplicate is acknowledged or resolved.</p></div>
              <div class="journey-card"><span class="j-num">6</span><h3>Outcome &amp; evidence</h3><p>Clear confirmation, link to the centre, and read-only submission evidence with safe breadcrumbs.</p></div>
            </div>
            <div class="cover-foot"><div><h4>What you are approving</h4><ul class="cover-list">
              <li>Queue with checkboxes, bulk Approve / Return / Reject and row actions — same pattern as Materials.</li>
              <li>Safety: duplicate-flagged or readiness-blocked requests are excluded from bulk approve and open individually.</li>
              <li>Required reviewer note for Return and Reject, both bulk (shared note) and individual.</li>
              <li>Evidence-first request detail with duplicate comparison, readiness checks and confirmations.</li>
              <li>Clear outcomes and a read-only submission evidence view.</li>
            </ul></div>
            <div class="cover-note"><span class="sample-tag">Sample data</span><br><br>Story: Sunrise Diagnostic Centre (new) · Metro Diagnostics Andheri (update) · Sunrise Diagnostics Pune (possible duplicate). All requests requested by Rohan Mehta.<br><br>Design mockup only — nothing is saved or connected to the live app.</div></div>
          </div>
        </div></div>`,
        see: "A one-page map of the centre approval journey including the new single + bulk queue decisions.",
        do: "Read the journey and press Next to step through the queue, bulk actions, duplicate review and evidence.",
        next: "Step 2 opens the Centre approvals queue.",
        why: "Approvers can clear routine requests faster while unusual ones — duplicates or failed readiness — still get individual review.",
        ask: "Does this cover how you review centre requests today? Anything missing?",
        tech: "Grounded in /queue and /queue/[id], backend /v1/change-requests with q/order/cursor/counts. Bulk/row actions follow the same A20 pattern; centre-specific bulk needs A21 approval."
      },
      {
        id: "queue", shortTitle: "Pending queue", title: "Centre approvals queue — select one, many or decide a row", route: "/queue", chapter: "Queue decisions", persona: "arjun",
        screen: queueScreen({ selected: ["cr1", "cr2"] }),
        see: [
          "Existing tabs (Pending, Approved, Returned, Rejected, All) with counts, search, Type filter and Order (Newest/Oldest) — all already supported server-side.",
          "Pending rows show type (New/Update), centre, district, requester, age, status and chips for what changed + evidence count.",
          "Each row has a checkbox and row actions <strong>Approve / Return / Reject</strong>. The possible-duplicate row shows <strong>Review</strong> only and a clear warning.",
          "Two clean rows are ticked, so the bulk bar shows <strong>2 selected · Approve selected (2) · Return selected (2) · Reject selected (2) · Clear selection</strong>."
        ],
        do: "Tick one or more rows to act in bulk. Use row actions to decide a single clean request from the queue, or click the row to open full evidence. A duplicate-flagged request must be reviewed individually before approval.",
        next: "Step 3 shows bulk approve confirmation; Step 5 shows bulk return/reject with a required note; Step 6 opens one request.",
        why: "Routine new-centre and update requests can be cleared in batches, while duplicate and readiness risks keep individual attention.",
        changed: "New: row checkboxes, bulk action bar and row quick actions. Existing filters, counts, ordering, cursor paging and confirmations are kept. Bulk approve is disabled when a duplicate-flagged request is selected.",
        ask: "Is Approve / Return / Reject as row actions clear, with Review for duplicates? Should Select all choose only approval-eligible rows (recommended)?",
        tech: "Grounded in queue/page.tsx (q, order, cursor, counts; existing fields/chips) and change_requests backend. Row/bulk actions need A21 approval."
      },
      {
        id: "bulk-approve-confirm", shortTitle: "Bulk approve", title: "Bulk approve — confirm each selected centre request", route: "/queue", chapter: "Queue decisions", persona: "arjun",
        screen: '<div class="app-wrap">' + queueScreen({ selected: ["cr1", "cr2"] }) + bulkApproveModal() + "</div>",
        see: [
          "Queue keeps the two selected rows and bulk bar behind the dialog.",
          "Dialog <strong>Approve 2 selected centre requests?</strong> lists each request with type, district, what changed and request ID.",
          "Optional shared reviewer note; callout explains duplicate/readiness failures stay pending with reason + Retry."
        ],
        do: "Check the selected requests, optionally add a reviewer note, then choose <strong>Approve 2 requests</strong> — or Cancel to adjust selection.",
        next: "Step 4 shows the per-item result and the updated pending queue.",
        why: "Approval creates or updates real centre records; a clear confirmation with per-item results prevents accidental bulk approval.",
        changed: "New bulk approve confirmation dialog. Duplicate-flagged requests are never included; readiness-blocked requests fail individually with a clear reason.",
        ask: "Is an optional shared reviewer note right for bulk approve?",
        tech: "Each request keeps existing decision semantics: server readiness checks, duplicate checks, idempotency, audit. A21: server-action loop over single decision endpoint or backend bulk endpoint."
      },
      {
        id: "bulk-approve-result", shortTitle: "Bulk result", title: "Bulk approve result — what was created or updated", route: "/queue?bulk=approved", chapter: "Queue decisions", persona: "arjun",
        screen: bulkResultScreen(),
        see: [
          "Success banner: <strong>2 of 2 centre requests approved.</strong> Centre records and addresses are updated.",
          "Bulk decision result lists each request with what happened: CR-1001 record created, CR-1002 phone updated.",
          "Queue now shows the remaining requests: the possible-duplicate row (Review only) and LifeCare Diagnostics.",
          "A note explains failed requests stay pending with the reason and a Retry option; approved requests are not reversed."
        ],
        do: "Review the per-item result, then continue with the remaining requests — open the duplicate one for review.",
        next: "Step 5 shows bulk return/reject for cases where requests need correction or rejection.",
        why: "Approvers need to know exactly which centres were created or changed and which requests still need attention.",
        changed: "New result panel + banner and reduced pending list. Partial success is explicit; no silent failures.",
        ask: "Is showing each request’s outcome (created / updated / failed) clear enough for bulk approval?",
        tech: "Per-item result from A21 flow; existing error codes/exceptions mapped per request; revalidate /queue and centre pages after success."
      },
      {
        id: "bulk-return", shortTitle: "Bulk return", title: "Bulk return or reject — one required note for the batch", route: "/queue", chapter: "Queue decisions", persona: "arjun",
        screen: '<div class="app-wrap">' + queueScreen({ selected: ["cr2", "cr4"] }) + bulkReturnModal() + "</div>",
        see: [
          "Rows CR-1002 and CR-1004 are ticked; the bulk bar offers Approve / Return / Reject for the selection.",
          "Dialog <strong>Return 2 selected centre requests?</strong> lists both requests and a required reviewer note with helper text that the note is recorded on each selected request.",
          "A callout explains Reject selected uses the same dialog with a required note and rejection is final."
        ],
        do: "Write a clear note, then choose <strong>Confirm return 2 requests</strong> — or Cancel. For different notes per request, use each row’s action or open the request.",
        next: "Returned requests leave the pending queue and await a fresh submission from the field team; rejected requests close permanently with no centre created or changed.",
        why: "A return or rejection without a clear reason slows the field team down and leaves audit records vague.",
        changed: "New bulk return/reject dialog with a shared required note. Individual return/reject from a row opens the same dialog for that one request.",
        ask: "Is one shared reviewer note acceptable for bulk return/reject, with individual notes available from rows?",
        tech: "Server already requires a non-blank note for return/reject; existing DecisionForm confirmation copy reused. Bulk needs A21 approval; idempotency and audit per request."
      },
      {
        id: "detail", shortTitle: "Request detail", title: "Review one request — proposed record, evidence and readiness", route: "/queue/CR-1001", chapter: "Review one request", persona: "arjun",
        screen: requestDetailScreen({}),
        see: [
          "Left: <strong>Proposed record</strong> fields, <strong>Evidence</strong> photos, <strong>Approval readiness</strong> checks (with a note for a similar-name centre) and a link to the submission evidence.",
          "Right: where-is-it-pending box — Waiting with Reporting manager approval queue, Step 1 of 1, submitted time, current holder, next step and who to contact if urgent.",
          "Right: <strong>Decision</strong> panel — reviewer note (optional for approve, required for return/reject) and Approve / Return / Reject actions.",
          "Every decision opens a confirmation dialog before it is saved."
        ],
        do: "Compare the proposed fields with the photos and readiness checks. Add a reviewer note if useful, then choose Approve request, Return for correction or Reject.",
        next: "Step 7 shows the possible-duplicate case; Step 8 shows the approval confirmation; Step 10 shows the return confirmation.",
        why: "Approvers can make a safe decision from one screen instead of hunting across attachments and previous requests.",
        changed: "Evidence-first layout with clear readiness checks, plain-language duplicate note, where-pending status box, sticky decision panel and explicit guidance on what each decision does.",
        ask: "Is everything an approver needs to decide visible on this one screen?",
        tech: "Grounded in queue/[id]/page.tsx: Proposed record, Approval readiness, Evidence, Submission, Previous requests, DecisionForm confirmations + duplicate acknowledgement + idempotency. Existing fields/actions preserved."
      },
      {
        id: "duplicate", shortTitle: "Duplicate review", title: "Possible duplicate — compare in plain language before approving", route: "/queue/CR-1003", chapter: "Review one request", persona: "arjun",
        screen: duplicateDetailScreen(),
        see: [
          "Warning names the issue in plain language: “Same name pattern and phone number as an existing centre” — not “name token overlap 1.00”.",
          "Side-by-side comparison of existing centre vs proposed new centre with changed/same fields highlighted.",
          "Decision panel offers <strong>Link to existing centre</strong>, <strong>Reject as duplicate</strong> (note required) and <strong>Approve as new centre</strong> — disabled until the duplicate acknowledgement is ticked."
        ],
        do: "Compare the two records. If it is the same centre, link to the existing centre or reject as duplicate with a note. Only if it is genuinely different, tick the acknowledgement and approve as new.",
        next: "Step 8 shows the standard approve confirmation for a clean request; Step 9 shows the approved outcome.",
        why: "Duplicate centres split service history and reporting. A side-by-side view with plain language makes the right decision obvious.",
        changed: "Duplicate reasons are human-readable; side-by-side comparison; actions grouped by outcome; Approve blocked visually until acknowledged. Existing link/reject-duplicate/acknowledgement rules preserved.",
        ask: "Is the duplicate comparison and the three choices clear enough for an approver?",
        tech: "MatchList percent score + DecisionForm duplicate acknowledgement/link_duplicate/reject_duplicate remain. Backend reasons may still return raw tokens; if so, backend copy change needed."
      },
      {
        id: "approve-confirm", shortTitle: "Approve confirm", title: "Confirm approval — creates or updates the centre record", route: "/queue/CR-1001", chapter: "Decide", persona: "arjun",
        screen: requestDetailScreen({ modal: approveConfirmModal() }),
        see: "Confirmation dialog “Approve this request?” summarises the centre, request type and requester, with the warning that approval creates or updates the approved centre record and cannot be undone.",
        do: "Check the summary and choose <strong>Confirm approval</strong> — or Cancel to return to the request.",
        next: "Step 9 shows the confirmed outcome and the centre directory now containing the approved centre.",
        why: "Approval changes the trusted centre directory; a final confirmation protects against mis-clicks.",
        changed: "Existing DecisionForm confirmation kept and made clearer with request context. No change to approval semantics.",
        ask: "Is the confirmation wording clear about what approval creates or changes?",
        tech: "Existing DecisionForm approve confirmation; backend apply decision creates/updates centre + address/version. Idempotency + audit unchanged."
      },
      {
        id: "approved-outcome", shortTitle: "Approved", title: "After approval — clear confirmation and centre link", route: "/queue?decided=approve", chapter: "Decide", persona: "arjun",
        screen: queueScreen({
          ids: ["cr2", "cr3", "cr4"], pendingCount: 3, badge: 3,
          oldestHint: "Oldest waiting 2 d · 1 possible duplicate",
          aside: "3 pending · oldest 2 d · 1 possible duplicate · approve creates or updates the centre record",
          banner: `<div class="banner banner-ok">${U.icon("check", 14)}<span><strong>Centre request approved — Sunrise Diagnostic Centre is now in the centre directory.</strong> Request CR-1001 (new centre) was approved by Arjun Deshmukh.<div class="banner-actions"><span class="inline-link">View centre</span><span class="inline-link">View centre directory</span><span class="inline-link">View queue</span></div></span></div>`
        }),
        see: [
          "Green success banner names the request and centre and links to the new centre, directory and queue.",
          "Pending count drops from 4 to 3; the remaining rows stay in place with the possible duplicate clearly flagged."
        ],
        do: "Open the centre record to confirm details, or continue with the next pending request.",
        next: "Step 10 shows what happens when a request is returned for correction; Step 11 shows the submission evidence view.",
        why: "Approvers get proof of what happened and a direct route to the created or updated record.",
        changed: "Success banner now names the request and centre and links to the record/directory/queue instead of a generic message.",
        ask: "Are the links after approval (View centre, Centre directory, View queue) the right ones?",
        tech: "Existing redirect banner enhanced with request + centre identity from queue data; no API change."
      },
      {
        id: "return-confirm", shortTitle: "Return confirm", title: "Return for correction — required note before sending back", route: "/queue/CR-1001", chapter: "Decide", persona: "arjun",
        screen: returnedDetailScreen(),
        see: [
          "The reviewer note is filled with a specific correction request: “Phone number differs from the shop board photo — please re-capture the board and submit a fresh update request.”",
          "Confirmation dialog <strong>Return for correction?</strong> restates that the request is marked returned, the requester must submit a fresh request, and returned requests cannot be decided again.",
          "Cancel is available and keeps the typed note."
        ],
        do: "Review the note and choose <strong>Confirm return</strong> — or Cancel to edit.",
        next: "The request leaves the pending queue, the field engineer sees the note and submits a fresh request.",
        why: "A specific note tells the field team exactly what to fix; the confirmation prevents an accidental return.",
        changed: "Required reviewer note validated inline before submission with the typed text kept; confirmation restates the note; returned state clearly non-decidable. Existing server-side non-blank note requirement preserved.",
        ask: "Is the return note required and specific enough for the field team to act on?",
        tech: "Existing DecisionForm return confirmation + server require non-blank comment (services/centres.py .decide); decision=return. No validation change."
      },
      {
        id: "submission", shortTitle: "Submission view", title: "Submission evidence — read-only, grouped, role-safe", route: "/submissions/SUB-2027-018", chapter: "Review one request", persona: "arjun",
        screen: submissionScreen(),
        see: [
          "A read-only evidence view: status pill, centre, requester and date; extracted fields grouped by Identity, Address and Contact; evidence photos; audit trail and a back link.",
          "Approval status panel: Waiting with Reporting manager approval queue · Step 1 of 1 · submitted time · current holder · next step · who to contact if urgent, plus the UX rule for named approver / role queue (A24)."
        ],
        do: "Use this page to inspect the original capture without duplicating the decision UI. Breadcrumbs link only to Centre approvals (openable by this role) and never dead-end.",
        next: "Step 12 summarises decisions for approval.",
        why: "Reviewers sometimes need the original submission context; grouping fields by meaning is easier to scan than a wall of repeated values.",
        changed: "Grouped sections, evidence-first layout, approval status panel showing where the request is pending and next steps, role-safe breadcrumb, back to decision preserves context.",
        ask: "Is the evidence page detailed enough without duplicating the request decision page?",
        tech: "submissions/[id]/page.tsx + AttachmentGrid; role-safe breadcrumb from shared route map; no new routes or data."
      },
      {
        id: "approval", shortTitle: "Approval", title: "Approval summary & questions", route: "Approval summary", chapter: "Approve the flow", persona: "arjun",
        screen: approvalSheet(),
        see: "A printable summary of eight design points and the product decisions for centre approvals.",
        do: "Use Print / Save PDF or record comments in flow-04-centre-approval/feedback.md.",
        next: "Once approved, the queue decision pattern is confirmed across Materials, Centre approvals and later Service tickets and Commercial approvals.",
        why: "Approving the flow avoids rework and keeps the single/bulk decision pattern consistent everywhere.",
        ask: "Do you approve Flow 04 as shown, or what should change?",
        tech: "No implementation before sign-off. Bulk/row actions on centre approvals need A21 approval; existing checks, confirmations, idempotency and audit preserved."
      }
    ]
  };
})();

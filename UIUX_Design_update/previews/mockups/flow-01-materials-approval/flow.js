/* Flow 01 — Materials & stock approval (clickable mockup data). SAMPLE DATA only. */
(function () {
  "use strict";
  var U = window.MockUI;

  var REJECT_PRESETS = [
    "Wrong quantity counted",
    "Wrong material selected",
    "Duplicate entry",
    "Opening stock missing",
    "Other correction"
  ];

  function invPage(crumb, body, badge) {
    return U.webApp({
      active: "inventory",
      crumb: crumb,
      body: body,
      badge: badge === undefined ? 4 : badge
    });
  }

  function detailHead(title, subtitle, statusHtml) {
    return (
      '<div class="crumb-line"><span>Inventory</span><span>/</span><span class="current">Material movement</span></div>' +
      U.pageHead(title, subtitle, statusHtml)
    );
  }

  function movementKv(o) {
    return U.kv([
      ["Material", o.material],
      ["Code", '<span class="mono">' + o.code + "</span>"],
      ["Movement", o.movement],
      ["Condition", o.condition],
      ["Quantity", '<span class="mono">' + o.qty + "</span>"],
      ["Stock location", o.location],
      ["Submitted by", o.by],
      ["Submitted", o.at],
      ["Ticket", o.ticket ? '<span class="inline-link mono">' + o.ticket + "</span>" : "No ticket"]
    ], "two-col");
  }

  function movementPanel(o) {
    return U.panel(
      "Movement",
      "",
      movementKv(o) +
      (o.reason ? '<div class="callout"><strong>Reason from field</strong><p>' + o.reason + "</p></div>" : "")
    );
  }

  function evidencePanel() {
    return U.panel(
      "Material slip",
      "1 attachment",
      '<div class="evidence">' +
        '<div class="evidence-media">' + U.slipSvg() + "</div>" +
        '<div class="evidence-meta">' +
          "<strong>material-slip-TKT-2027-0042.jpg</strong>" +
          "<span>Uploaded by Rohan Mehta<br>01 Jan 2027, 10:41 IST · 248 KB</span>" +
          U.btn("Open full size", "btn-sm", "external") +
        "</div>" +
      "</div>" +
      '<div class="field-hint" style="margin-top:8px">Check the slip matches the material, quantity and condition entered before you decide.</div>'
    );
  }

  function rejectChips(active) {
    return REJECT_PRESETS.map(function (c) {
      return '<span class="chip' + (c === active ? " chip-active" : "") + '">' + c + "</span>";
    }).join("");
  }

  function decisionForm(o) {
    o = o || {};
    var html = "";
    if (o.override) {
      html +=
        '<fieldset class="override-box"><legend>Override negative stock</legend>' +
        '<div class="callout callout-warn"><strong>Approval would take stock below zero</strong>' +
        "<p>Cooling Fan Assembly at CENTRAL-STORE: on hand 8 pcs, movement −9 pcs, projected after approval −1 pcs.</p></div>" +
        '<label class="checkline"><input type="checkbox" ' + (o.override.checked ? "checked" : "") +
          '><span>I approve taking stock below zero</span></label>' +
        '<span class="field-hint">This will be audited, visible in history, and notified to inventory/system admins. Clear the negative balance with a receipt or adjustment before period close.</span>';
      if (o.override.checked) {
        html +=
          '<div class="field" style="margin-top:8px"><label>Override reason (required, 10–500 characters)</label>' +
          '<textarea rows="2" placeholder="Explain why the stock exception is being approved.">' + (o.override.reason || "") + "</textarea>" +
          '<span class="field-hint">Required for a negative-stock override; 10–500 characters. 68/500</span></div>' +
          '<div class="callout"><strong>Confirmation summary</strong>' +
          "<p>Cooling Fan Assembly at CENTRAL-STORE: on hand 8 pcs, movement −9 pcs, projected after approval −1 pcs.</p>" +
          "<p>Override reason: " + o.override.reason + "</p>" +
          "<p>Clicking Approve movement opens a final confirmation dialog. The exception is audited and notified to inventory/system admins.</p></div>";
      }
      html += "</fieldset>";
    }
    html +=
      '<div class="field"><label>Approval note <span class="opt">(optional)</span></label>' +
      '<textarea rows="2" placeholder="What did you check against the stock figures?">' + (o.note || "") + "</textarea>" +
      '<span class="field-hint">Optional, up to 2,000 characters. Recorded on the audit trail.</span></div>';
    html +=
      '<div class="field' + (o.rejectError ? " invalid" : "") + '">' +
      "<label>Reason for rejection (required if rejecting, 10–500 characters)</label>" +
      '<div class="chip-row">' + rejectChips(o.chip) + "</div>" +
      '<textarea rows="2" placeholder="Explain why this movement is rejected.">' + (o.reject || "") + "</textarea>" +
      (o.rejectError
        ? '<span class="field-error">' + U.icon("alert", 11) + "<span>" + o.rejectError + "</span></span>"
        : '<span class="field-hint">Required to reject this proposal; 10–500 characters.</span>') +
      "</div>";
    html +=
      '<div class="decision-actions">' +
        U.btn("Approve movement", "btn-primary", "check") +
        U.btn("Reject movement", "btn-danger", "x") +
      "</div>";
    return html;
  }

  function impactFlow(onHand, moveLabel, moveVal, projectedLabel, projectedVal, opts) {
    opts = opts || {};
    var moveCls = "impact-cell " + (opts.moveCls || "impact-cell--move");
    var projCls = "impact-cell " + (opts.projCls || "impact-cell--projected");
    return (
      '<div class="impact-flow">' +
        '<div class="impact-cell"><span class="impact-label">' + onHand.label + '</span><span class="impact-val">' + onHand.val + "</span></div>" +
        '<span class="impact-arrow" aria-hidden="true">' + U.icon("arrowRight", 15) + "</span>" +
        '<div class="' + moveCls + '"><span class="impact-label">' + moveLabel + '</span><span class="impact-val">' + moveVal + "</span></div>" +
        '<span class="impact-arrow" aria-hidden="true">' + U.icon("arrowRight", 15) + "</span>" +
        '<div class="' + projCls + '"><span class="impact-label">' + projectedLabel + '</span><span class="impact-val">' + projectedVal + "</span></div>" +
      "</div>"
    );
  }

  function stockImpactProposed() {
    return U.panel(
      "Stock impact",
      "as of 01 Jan 2027, 10:43 IST",
      impactFlow({ label: "On hand", val: "12 pcs" }, "This movement", "−2 pcs", "Projected after approval", "10 pcs") +
      U.kv([
        ["Location", "Central Warehouse (CENTRAL-STORE)"],
        ["Proposed (pending outgoing)", '<span class="mono">2 pcs</span>'],
        ["Held", '<span class="mono">0 pcs</span>'],
        ["Available", '<span class="mono">10 pcs</span>'],
        ["Minimum level", '<span class="mono">5 pcs</span>']
      ], "two-col kv-small") +
      '<div class="impact-hint">' + U.icon("info", 12) +
        "<span>Available = on hand 12 − proposed 2 − held 0. Pending incoming is not counted until approved. Projected 10 pcs stays above the minimum of 5 pcs.</span></div>" +
      '<div class="panel-footer" style="margin:10px -13px -12px; padding:8px 13px">' +
        U.btn("Refresh figures", "btn-sm", "refresh") +
        '<span class="field-hint" style="margin:0">Re-checked when you submit</span>' +
      "</div>"
    );
  }

  function stockImpactApproved() {
    return U.panel(
      "Stock impact",
      "as of 01 Jan 2027, 10:51 IST",
      '<div class="impact-result"><span>Stock updated from this approved movement</span><strong>12 → 10 pcs</strong></div>' +
      impactFlow({ label: "Before approval", val: "12 pcs" }, "Movement applied", "−2 pcs", "Now on hand", "10 pcs") +
      U.kv([
        ["Location", "Central Warehouse (CENTRAL-STORE)"],
        ["Proposed (pending outgoing)", '<span class="mono">0 pcs</span>'],
        ["Held", '<span class="mono">0 pcs</span>'],
        ["Available", '<span class="mono">10 pcs</span>'],
        ["Minimum level", '<span class="mono">5 pcs</span>']
      ], "two-col kv-small") +
      '<div class="impact-hint">' + U.icon("info", 12) +
        "<span>Stock changed only after approval. Movement history records who approved it, when, and any note.</span></div>"
    );
  }

  function stockImpactRejected() {
    return U.panel(
      "Stock impact",
      "as of 01 Jan 2027, 10:46 IST",
      '<div class="impact-result"><span>No stock change — movement rejected</span><strong>12 pcs on hand</strong></div>' +
      impactFlow({ label: "On hand", val: "12 pcs" }, "This movement", "Not applied", "Available", "12 pcs") +
      U.kv([
        ["Location", "Central Warehouse (CENTRAL-STORE)"],
        ["Proposed (pending outgoing)", '<span class="mono">0 pcs</span>'],
        ["Held", '<span class="mono">0 pcs</span>'],
        ["Available", '<span class="mono">12 pcs</span>'],
        ["Minimum level", '<span class="mono">5 pcs</span>']
      ], "two-col kv-small") +
      '<div class="impact-hint">' + U.icon("info", 12) +
        "<span>Rejecting releases the proposed 2 pcs back to available. On hand was never reduced.</span></div>"
    );
  }

  function historyApproved() {
    return U.panel(
      "History",
      "Newest first",
      U.timeline([
        {
          title: "Approved by Priya Nair",
          meta: "01 Jan 2027, 10:51 IST · Inventory user",
          body: "Slip matches: 2 pcs, seal intact; stock projection checked.",
          tone: ""
        },
        {
          title: "Proposed by Rohan Mehta",
          meta: "01 Jan 2027, 10:42 IST · Field engineer",
          body: "Material used on TKT-2027-0042 · slip uploaded.",
          tone: "muted"
        }
      ])
    );
  }

  function historyRejected() {
    return U.panel(
      "History",
      "Newest first",
      U.timeline([
        {
          title: "Rejected by Priya Nair",
          meta: "01 Jan 2027, 10:46 IST · Inventory user",
          body: "Wrong quantity counted — slip shows 1 pc, entry says 2 pcs.",
          tone: "danger"
        },
        {
          title: "Proposed by Rohan Mehta",
          meta: "01 Jan 2027, 10:42 IST · Field engineer",
          body: "Material used on TKT-2027-0042 · slip uploaded.",
          tone: "muted"
        }
      ])
    );
  }

  function historyOverride() {
    return U.panel(
      "History",
      "Newest first · override audited",
      U.timeline([
        {
          title: "Approved with negative-stock override by Priya Nair",
          meta: "01 Jan 2027, 07:52 IST · Inventory user",
          body: "Override reason: Emergency replacement approved by service manager; GRN expected tomorrow. Audited; inventory/system admins notified.",
          tone: "warn"
        },
        {
          title: "Proposed by Rohan Mehta",
          meta: "01 Jan 2027, 07:36 IST · Field engineer",
          body: "Blower fan seized during preventive maintenance — replaced using van stock.",
          tone: "muted"
        }
      ])
    );
  }

  function decisionNote(extra) {
    extra = extra || "";
    return (
      '<div class="field-hint" style="margin-top:2px">' + extra +
      " Stock changes only after approval; the submitter sees the decision and reason on the ticket. If no other active inventory approver exists, the movement is flagged No approver available so the submitter knows to contact the system admin.</div>"
    );
  }

  var PENDING_ROWS = {
    tx1: { name: "X-Ray Tube Fuse 5A", code: "MAT-XR-001", loc: "CENTRAL-STORE", ticket: "TKT-2027-0042", move: "Used 2 pcs", by: "Rohan Mehta", age: "8 min ago", ageOld: false, override: false },
    tx2: { name: "Ultrasound Probe Gel", code: "MAT-US-014", loc: "KIT-ROHAN", ticket: "TKT-2027-0043", move: "Used 2 bottle", by: "Rohan Mehta", age: "6 h ago", ageOld: true, override: false },
    tx3: { name: "Cooling Fan Assembly", code: "MAT-XR-014", loc: "CENTRAL-STORE", ticket: "TKT-2027-0039", move: "Used 9 pcs", by: "Rohan Mehta", age: "3 h ago", ageOld: false, override: true },
    tx4: { name: "Thermal Printer Paper Roll", code: "MAT-US-021", loc: "CENTRAL-STORE", ticket: "TKT-2027-0044", move: "Used 2 roll", by: "Rohan Mehta", age: "20 min ago", ageOld: false, override: false }
  };
  var PENDING_ORDER = ["tx1", "tx2", "tx3", "tx4"];

  function queueRow(id, selected, focusId) {
    var r = PENDING_ROWS[id];
    var cls = "queue-row queue--pending" + (focusId === id ? " is-focus" : "");
    var checked = selected.indexOf(id) >= 0 ? " checked" : "";
    var actions = r.override
      ? '<span class="row-action">Open</span><span class="row-action row-action-danger">Reject</span>'
      : '<span class="row-action' + (focusId === id ? " is-active" : "") + '">Approve</span><span class="row-action row-action-danger">Reject</span>';
    return (
      '<div class="' + cls + '">' +
        '<span class="row-check"><input type="checkbox" aria-label="Select ' + r.name + '"' + checked + "></span>" +
        '<span><span class="queue-title">' + r.name + '</span><span class="queue-sub mono">' + r.code + " · " + r.loc + "</span></span>" +
        '<span class="mono">' + r.ticket + "</span>" +
        "<span>" + r.move + "</span>" +
        "<span>" + r.by + "</span>" +
        '<span class="queue-age' + (r.ageOld ? " queue-age-old" : "") + '">' + r.age + "</span>" +
        "<span>" + U.pill("warning", "Proposed", "clock") +
          (r.override ? '<span class="queue-alert">Override needed — open to approve</span>' : "") + "</span>" +
        '<span class="row-actions">' + actions + "</span>" +
      "</div>"
    );
  }

  function pendingQueuePanel(opts) {
    opts = opts || {};
    var ids = opts.ids || PENDING_ORDER;
    var selected = opts.selected || [];
    var focusId = opts.focusId || null;
    var aside = opts.aside || "";
    var hasOverrideSelected = selected.some(function (id) { return PENDING_ROWS[id].override; });
    var bulk = "";
    if (selected.length > 0) {
      var approveBtn = hasOverrideSelected
        ? '<span class="btn btn-sm btn-disabled" title="Includes an item needing negative-stock override">' + U.icon("check", 13) + "<span>Approve selected (" + selected.length + ")</span></span>"
        : U.btn("Approve selected (" + selected.length + ")", "btn-primary btn-sm", "check");
      bulk =
        '<div class="bulk-bar">' +
          '<span class="bulk-count"><strong>' + selected.length + "</strong> selected" +
            (hasOverrideSelected ? ' <span class="bulk-note">· 1 needs override — open individually to approve</span>' : "") +
          "</span>" +
          '<span class="bulk-actions">' +
            approveBtn +
            U.btn("Reject selected (" + selected.length + ")", "btn-danger btn-sm", "x") +
            '<span class="bulk-clear">Clear selection</span>' +
          "</span>" +
        "</div>";
    }
    var headChecked = selected.length > 0 && selected.length === ids.length ? " checked" : "";
    var queue =
      '<div class="queue" style="margin:' + (bulk ? "0 -13px -12px" : "-12px -13px -12px") + '">' +
        '<div class="queue-head queue--pending">' +
          '<span class="row-check"><input type="checkbox" aria-label="Select all pending movements"' + headChecked + "></span>" +
          "<span>Material</span><span>Ticket</span><span>Movement</span><span>Submitted by</span><span>Age</span><span>Status</span><span>Actions</span>" +
        "</div>" +
        ids.map(function (id) { return queueRow(id, selected, focusId); }).join("") +
      "</div>";
    return U.panel("Pending material movements", aside, bulk + queue);
  }

  function bulkItems(ids) {
    return '<div class="bulk-items">' + ids.map(function (id) {
      var r = PENDING_ROWS[id];
      return '<div class="bulk-item"><span><strong>' + r.name + '</strong><small>' + r.code + " · " + r.loc +
        '</small></span><span class="bulk-move">' + r.move + '</span><span class="bulk-ticket">' + r.ticket + "</span></div>";
    }).join("") + "</div>";
  }

  function bulkApproveModal() {
    return (
      '<div class="modal-layer"><div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="bap-title">' +
        '<div class="modal-head"><span class="modal-icon modal-icon--primary">' + U.icon("check", 15) + "</span>" +
        '<h3 id="bap-title">Approve 3 selected material movements?</h3></div>' +
        '<div class="modal-body">' +
          "<p>Each movement is approved individually and checked against current stock. Stock changes only for the items that succeed.</p>" +
          bulkItems(["tx1", "tx2", "tx4"]) +
          '<div class="field"><label>Approval note <span class="opt">(optional, applies to all selected)</span></label>' +
            '<textarea rows="2" placeholder="What did you check against the stock figures?"></textarea>' +
            '<span class="field-hint">Optional, up to 2,000 characters per movement. Recorded on each movement’s audit trail.</span></div>' +
          '<div class="callout"><strong>If one item cannot be approved — the reason is always named</strong><p>For example: “Not approved — stock changed since the queue loaded; approving would make projected stock negative (needs override).” That item stays in the queue with that reason and a Retry action — approved items are not reversed.</p></div>' +
        "</div>" +
        '<div class="modal-actions">' + U.btn("Cancel") + U.btn("Approve 3 movements", "btn-primary", "check") + "</div>" +
      "</div></div>"
    );
  }

  function bulkRejectModal() {
    return (
      '<div class="modal-layer"><div class="modal modal-wide" role="dialog" aria-modal="true" aria-labelledby="brj-title">' +
        '<div class="modal-head"><span class="modal-icon">' + U.icon("alert", 15) + "</span>" +
        '<h3 id="brj-title">Reject 2 selected material movements?</h3></div>' +
        '<div class="modal-body">' +
          "<p>Rejecting removes these proposals from the pending queue and <strong>does not change stock</strong>. The same reason is recorded against each selected movement.</p>" +
          bulkItems(["tx2", "tx3"]) +
          '<div class="field"><label>Reason for rejection <span class="req">*</span> <span class="opt">(10–500 characters, applies to both)</span></label>' +
            '<div class="chip-row"><span class="chip">Wrong quantity counted</span><span class="chip chip-active">Wrong material selected</span><span class="chip">Duplicate entry</span><span class="chip">Opening stock missing</span><span class="chip">Other correction</span></div>' +
            '<textarea rows="2">Wrong material selected — kit count does not match the ticket.</textarea>' +
            '<span class="field-hint">Required; 10–500 characters. Recorded against each selected movement.</span>' +
          "</div>" +
          '<div class="callout"><strong>Need different reasons?</strong><p>Reject each row individually from its row action, or open the movement to give a specific reason and note.</p></div>' +
        "</div>" +
        '<div class="modal-actions">' + U.btn("Cancel") + U.btn("Confirm reject 2 movements", "btn-danger-solid", "x") + "</div>" +
      "</div></div>"
    );
  }

  function quickApproveModal() {
    return (
      '<div class="modal-layer"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="qa-title">' +
        '<div class="modal-head"><span class="modal-icon modal-icon--primary">' + U.icon("check", 15) + "</span>" +
        '<h3 id="qa-title">Approve this material movement?</h3></div>' +
        '<div class="modal-body">' +
          U.kv([
            ["Material", "X-Ray Tube Fuse 5A (MAT-XR-001)"],
            ["Movement", "Used 2 pcs · TKT-2027-0042"],
            ["Location", "CENTRAL-STORE · Central Warehouse"]
          ], "one-col kv-small") +
          '<div class="stock-inline">' + U.icon("inventory", 12) + "<span>Stock impact: On hand <strong>12 pcs</strong> → Projected after approval <strong>10 pcs</strong> (minimum 5 pcs)</span></div>" +
          '<div class="field" style="margin-top:8px"><label>Approval note <span class="opt">(optional)</span></label>' +
            '<textarea rows="2" placeholder="What did you check against the stock figures?"></textarea></div>' +
          '<p class="field-hint">Need to check the material slip or approve a negative-stock override? Open the movement instead — overrides always need individual review.</p>' +
        "</div>" +
        '<div class="modal-actions">' + U.btn("Cancel") + U.btn("Open movement") + U.btn("Approve movement", "btn-primary", "check") + "</div>" +
      "</div></div>"
    );
  }

  function bulkApproveQueueScreen() {
    return '<div class="app-wrap">' + landingScreen({ selected: ["tx1", "tx2", "tx4"] }) + "</div>";
  }

  function bulkApproveConfirmScreen() {
    return '<div class="app-wrap">' + landingScreen({ selected: ["tx1", "tx2", "tx4"] }) + bulkApproveModal() + "</div>";
  }

  function bulkApproveResultScreen() {
    var resultItems = ["tx1", "tx2", "tx4"].map(function (id) {
      var r = PENDING_ROWS[id];
      return (
        '<div class="result-item"><span class="result-icon">' + U.icon("check", 12) + "</span>" +
          '<div class="result-main"><strong>' + r.name + "</strong><span>" + r.move + " · " + r.ticket + " · " + r.loc + "</span></div>" +
          U.pill("success", "Approved", "check") +
        "</div>"
      );
    }).join("");
    var banner =
      '<div class="banner banner-ok">' + U.icon("check", 14) +
        "<span><strong>3 of 3 material movements approved.</strong> Stock updated and recorded in history." +
        '<div class="banner-actions"><span class="inline-link">View inventory</span><span class="inline-link">View stock ledger</span></div></span></div>';
    var resultPanel = U.panel(
      "Bulk decision result",
      "3 approved · 0 failed",
      '<div class="result-list">' + resultItems + "</div>" +
      '<div class="callout callout-warn" style="margin-top:10px"><strong>If one item fails — the reason is always named</strong><p>For example: “Not approved — stock changed since the queue loaded; approving would make projected stock negative (needs override)” or “Already decided by another inventory approver.” The failed item stays in the queue with that exact reason and a Retry action; approved items are not reversed.</p></div>'
    );
    return landingScreen({
      ids: ["tx3"],
      selected: [],
      pendingCount: 1,
      oldest: "3 h",
      overrideCount: 1,
      badge: 1,
      aside: "1 pending · oldest 3 h · 1 override needed · stock changes only after approval",
      banner: banner,
      topPanels: resultPanel
    });
  }

  function bulkRejectScreen() {
    return '<div class="app-wrap">' + landingScreen({ selected: ["tx2", "tx3"] }) + bulkRejectModal() + "</div>";
  }

  function quickApproveScreen() {
    return '<div class="app-wrap">' + landingScreen({ focusId: "tx1", selected: [] }) + quickApproveModal() + "</div>";
  }

  /* ------------------------------- Screens ------------------------------- */

  function coverScreen() {
    return (
      '<div class="site-page">' +
      '<div class="cover">' +
        '<div class="cover-top">' +
          '<span class="eyebrow">Flow 01 · Materials &amp; stock approval</span>' +
          "<h1>Review material movements with confidence — and protect stock at every decision</h1>" +
          '<p class="cover-sub">How Priya Nair (Inventory user) selects one or many material movements from the queue, checks the stock impact before deciding, rejects with a clear reason, and handles the rare negative-stock exception safely.</p>' +
          '<div class="cover-personas">' +
            '<div class="cover-persona">' + U.avatar("rohan") + "<div><strong>Rohan Mehta</strong><span>Field engineer · submits material used</span></div></div>" +
            '<span class="cover-arrow">' + U.icon("arrowRight", 16) + "</span>" +
            '<div class="cover-persona">' + U.avatar("priya") + "<div><strong>Priya Nair</strong><span>Inventory user · reviews &amp; decides</span></div></div>" +
            '<span class="cover-arrow">' + U.icon("arrowRight", 16) + "</span>" +
            '<div class="cover-persona">' + U.icon("inventory", 18) + "<div><strong>Stock ledger</strong><span>Updates only after approval</span></div></div>" +
          "</div>" +
        "</div>" +
        '<div class="cover-body">' +
          '<div class="cover-section-label">The journey you are approving</div>' +
          '<div class="journey-grid">' +
            '<div class="journey-card"><span class="j-num">1</span><h3>Pending queue</h3><p>See what is waiting and what needs attention — then select one, several or all eligible rows.</p></div>' +
            '<div class="journey-card"><span class="j-num">2</span><h3>Movement detail</h3><p>Compare the material slip with the entered material, quantity, condition and ticket.</p></div>' +
            '<div class="journey-card"><span class="j-num">3</span><h3>Stock impact</h3><p>See on hand → this movement → projected after approval in one glance.</p></div>' +
            '<div class="journey-card"><span class="j-num">4</span><h3>Decision — one or many</h3><p>Approve or reject a single row from the queue, or bulk approve/reject selected rows with confirmation and per-item results.</p></div>' +
            '<div class="journey-card"><span class="j-num">5</span><h3>Negative-stock guard</h3><p>Clear warning, override reason and a final confirmation when stock would go below zero.</p></div>' +
            '<div class="journey-card"><span class="j-num">6</span><h3>Confirmation &amp; history</h3><p>Clear outcome, stock updated only on approval, every decision on the audit trail.</p></div>' +
          "</div>" +
          '<div class="cover-foot">' +
            "<div><h4>What you are approving</h4>" +
              '<ul class="cover-list">' +
                "<li>Pending queue with age, override flag, checkboxes, row actions and a bulk action bar.</li>" +
                "<li>Bulk approve/reject with confirmation, optional shared approval note, required shared reject reason, per-item results and partial-failure handling; override rows open individually to approve.</li>" +
                "<li>Evidence-first movement detail with stock impact shown before the decision.</li>" +
                "<li>Required rejection reason with quick presets, inline validation and a final confirmation.</li>" +
                "<li>Safe negative-stock override: warning, reason, confirmation summary and final dialog.</li>" +
                "<li>Clear approved/rejected outcomes that say whether stock changed and why.</li>" +
              "</ul>" +
            "</div>" +
            '<div class="cover-note">' +
              '<span class="sample-tag">Sample data</span><br><br>' +
              "Story: Sunrise Diagnostic Centre · Ticket <strong>TKT-2027-0042</strong> · X-Ray Tube Fuse 5A (MAT-XR-001) · Central Warehouse (CENTRAL-STORE).<br><br>" +
              "This is a design mockup only. Nothing on these screens is saved, sent or connected to the live app." +
            "</div>" +
          "</div>" +
        "</div>" +
      "</div>" +
      "</div>"
    );
  }

  function landingScreen(opts) {
    opts = opts || {};
    var pendingCount = opts.pendingCount === undefined ? 4 : opts.pendingCount;
    var oldest = opts.oldest || "6 h 12 min";
    var overrideCount = opts.overrideCount === undefined ? 1 : opts.overrideCount;
    var hint = "Oldest waiting " + oldest + (overrideCount ? " · " + overrideCount + " needs override" : "");
    var aside = opts.aside === undefined
      ? pendingCount + " pending · oldest " + oldest + (overrideCount ? " · " + overrideCount + " override needed" : "") + " · stock changes only after approval"
      : opts.aside;
    var body =
      U.pageHead(
        "Inventory",
        "Material movements waiting for approval, stock on hand and the current stock ledger.",
        U.btn("Record stock movement", "btn-primary", "plus")
      ) +
      U.invNav("inventory") +
      '<div class="priority-grid">' +
        '<div class="priority-card priority-card--teal">' +
          '<div class="priority-top"><span class="priority-label">Pending approvals</span>' + U.icon("clock", 15) + "</div>" +
          '<div class="priority-value">' + pendingCount + "</div>" +
          '<div class="priority-hint">' + hint + "</div>" +
        "</div>" +
        '<div class="priority-card priority-card--amber">' +
          '<div class="priority-top"><span class="priority-label">Below minimum</span>' + U.icon("alert", 15) + "</div>" +
          '<div class="priority-value">3</div>' +
          '<div class="priority-hint">Out of stock or below threshold</div>' +
        "</div>" +
      "</div>" +
      (opts.banner || "") +
      (opts.topPanels || "") +
      pendingQueuePanel({
        ids: opts.ids,
        selected: opts.selected,
        focusId: opts.focusId,
        aside: aside
      });
    return invPage('<span>Inventory</span>', body, opts.badge === undefined ? 4 : opts.badge);
  }

  function proposedScreen(opts) {
    opts = opts || {};
    var body =
      detailHead(
        "X-Ray Tube Fuse 5A",
        "Used 2 pcs · TKT-2027-0042",
        U.pill("warning", "Proposed", "clock") + ' <span class="id-chip mono">TX-900142</span>'
      ) +
      '<div class="case-grid">' +
        '<div class="case-main">' +
          movementPanel({
            material: "X-Ray Tube Fuse 5A", code: "MAT-XR-001", movement: "Used", condition: "Used",
            qty: "2 pcs", location: "CENTRAL-STORE · Central Warehouse", by: "Rohan Mehta",
            at: "01 Jan 2027, 10:42 IST", ticket: "TKT-2027-0042",
            reason: "Replaced faulty tube fuse during preventive maintenance."
          }) +
          evidencePanel() +
        "</div>" +
        '<aside class="case-side">' +
          stockImpactProposed() +
          U.panel("Inventory decision", "", decisionForm(opts)) +
        "</aside>" +
      "</div>";
    var modal = opts.modal || "";
    return (
      '<div class="app-wrap">' +
      invPage('<span>Inventory</span><span class="sep">/</span><span class="current">X-Ray Tube Fuse 5A</span>', body) +
      modal +
      "</div>"
    );
  }

  function approvedScreen() {
    var body =
      detailHead(
        "X-Ray Tube Fuse 5A",
        "Used 2 pcs · TKT-2027-0042",
        U.pill("success", "Approved", "check") + ' <span class="id-chip mono">TX-900142</span>'
      ) +
      '<div class="banner banner-ok">' + U.icon("check", 14) +
        "<span><strong>Movement approved — stock updated.</strong> X-Ray Tube Fuse 5A: on hand 10 pcs, available 10 pcs at CENTRAL-STORE." +
        '<div class="banner-actions"><span class="inline-link">View inventory</span><span class="inline-link">View material</span></div></span></div>' +
      '<div class="case-grid">' +
        '<div class="case-main">' +
          movementPanel({
            material: "X-Ray Tube Fuse 5A", code: "MAT-XR-001", movement: "Used", condition: "Used",
            qty: "2 pcs", location: "CENTRAL-STORE · Central Warehouse", by: "Rohan Mehta",
            at: "01 Jan 2027, 10:42 IST", ticket: "TKT-2027-0042",
            reason: "Replaced faulty tube fuse during preventive maintenance."
          }) +
          historyApproved() +
        "</div>" +
        '<aside class="case-side">' +
          stockImpactApproved() +
          U.panel(
            "Inventory decision",
            "",
            U.statusPill("approved") +
            '<p class="field-hint" style="margin-top:6px">Stock is updated from this approved movement.</p>' +
            '<div class="callout"><strong>Approval note</strong><p>Slip matches: 2 pcs, seal intact; stock projection checked.</p></div>' +
            U.kv([["Decided by", "Priya Nair"], ["Decided", "01 Jan 2027, 10:51 IST"]], "one-col kv-small") +
            '<div class="callout"><strong>Next step</strong><p>Nothing more to do for this movement. The stock ledger now shows 10 pcs available at CENTRAL-STORE.</p></div>'
          ) +
        "</aside>" +
      "</div>";
    return invPage('<span>Inventory</span><span class="sep">/</span><span class="current">X-Ray Tube Fuse 5A</span>', body);
  }

  function rejectedScreen() {
    var body =
      detailHead(
        "X-Ray Tube Fuse 5A",
        "Used 2 pcs · TKT-2027-0042",
        U.pill("danger", "Rejected", "x") + ' <span class="id-chip mono">TX-900142</span>'
      ) +
      '<div class="banner banner-info">' + U.icon("info", 14) +
        "<span><strong>Movement rejected — stock unchanged.</strong> No stock was deducted. The reason is visible to the submitter so the entry can be corrected." +
        '<div class="banner-actions"><span class="inline-link">View inventory</span><span class="inline-link">View material</span></div></span></div>' +
      '<div class="case-grid">' +
        '<div class="case-main">' +
          movementPanel({
            material: "X-Ray Tube Fuse 5A", code: "MAT-XR-001", movement: "Used", condition: "Used",
            qty: "2 pcs", location: "CENTRAL-STORE · Central Warehouse", by: "Rohan Mehta",
            at: "01 Jan 2027, 10:42 IST", ticket: "TKT-2027-0042",
            reason: "Replaced faulty tube fuse during preventive maintenance."
          }) +
          historyRejected() +
        "</div>" +
        '<aside class="case-side">' +
          stockImpactRejected() +
          U.panel(
            "Inventory decision",
            "",
            U.statusPill("rejected") +
            '<p class="field-hint" style="margin-top:6px">This movement was rejected and does not change stock.</p>' +
            '<div class="callout callout-danger"><strong>Reason for rejection</strong><p>Wrong quantity counted — slip shows 1 pc, entry says 2 pcs.</p></div>' +
            U.kv([["Decided by", "Priya Nair"], ["Decided", "01 Jan 2027, 10:46 IST"]], "one-col kv-small") +
            '<div class="callout"><strong>Next step</strong><p>The field engineer can resubmit the movement with the correct quantity (slip shows 1 pc).</p></div>'
          ) +
        "</aside>" +
      "</div>";
    return invPage('<span>Inventory</span><span class="sep">/</span><span class="current">X-Ray Tube Fuse 5A</span>', body);
  }

  function negativeScreen(opts) {
    opts = opts || {};
    var body =
      detailHead(
        "Cooling Fan Assembly",
        "Used 9 pcs · TKT-2027-0039",
        U.pill("warning", "Proposed", "clock") + ' <span class="id-chip mono">TX-900139</span>'
      ) +
      '<div class="case-grid">' +
        '<div class="case-main">' +
          movementPanel({
            material: "Cooling Fan Assembly", code: "MAT-XR-014", movement: "Used", condition: "Used",
            qty: "9 pcs", location: "CENTRAL-STORE · Central Warehouse", by: "Rohan Mehta",
            at: "01 Jan 2027, 07:36 IST", ticket: "TKT-2027-0039",
            reason: "Blower fan seized during preventive maintenance — replaced using van stock."
          }) +
          evidencePanel() +
        "</div>" +
        '<aside class="case-side">' +
          U.panel(
            "Stock impact",
            "as of 01 Jan 2027, 07:48 IST",
            impactFlow(
              { label: "On hand", val: "8 pcs" },
              "This movement", "−9 pcs",
              "Projected after approval", "−1 pcs",
              { projCls: "impact-cell--negative" }
            ) +
            '<div class="banner banner-warn">' + U.icon("alert", 14) +
              "<span><strong>Approving would take on hand to −1 pcs at CENTRAL-STORE.</strong> On hand 8, movement −9. If this is an approved exception, use the negative-stock override below; otherwise record opening stock, add stock by adjustment, or reject with a reason." +
              '<div class="banner-actions"><span class="inline-link">Record opening stock</span><span class="inline-link">Add stock by adjustment</span></div></span></div>' +
            U.kv([
              ["Location", "Central Warehouse (CENTRAL-STORE)"],
              ["Proposed (pending outgoing)", '<span class="mono">9 pcs</span>'],
              ["Held", '<span class="mono">0 pcs</span>'],
              ["Available", '<span class="mono">0 pcs</span>'],
              ["Minimum level", '<span class="mono">2 pcs</span>']
            ], "two-col kv-small") +
            '<div class="impact-hint">' + U.icon("info", 12) +
              "<span>Available never goes below zero. Pending incoming is not counted until approved.</span></div>"
          ) +
          U.panel("Inventory decision", "", decisionForm(opts)) +
        "</aside>" +
      "</div>";
    var modal = opts.modal || "";
    return (
      '<div class="app-wrap">' +
      invPage('<span>Inventory</span><span class="sep">/</span><span class="current">Cooling Fan Assembly</span>', body) +
      modal +
      "</div>"
    );
  }

  function approvedOverrideScreen() {
    var body =
      detailHead(
        "Cooling Fan Assembly",
        "Used 9 pcs · TKT-2027-0039",
        U.pill("success", "Approved", "check") + ' <span class="id-chip mono">TX-900139</span>'
      ) +
      '<div class="banner banner-ok">' + U.icon("check", 14) +
        "<span><strong>Approved with negative-stock override by Priya Nair.</strong> On hand is now −1 pcs at CENTRAL-STORE. This exception is recorded in the audit trail." +
        '<div class="banner-actions"><span class="inline-link">View inventory</span><span class="inline-link">View material</span></div></span></div>' +
      '<div class="case-grid">' +
        '<div class="case-main">' +
          movementPanel({
            material: "Cooling Fan Assembly", code: "MAT-XR-014", movement: "Used", condition: "Used",
            qty: "9 pcs", location: "CENTRAL-STORE · Central Warehouse", by: "Rohan Mehta",
            at: "01 Jan 2027, 07:36 IST", ticket: "TKT-2027-0039",
            reason: "Blower fan seized during preventive maintenance — replaced using van stock."
          }) +
          historyOverride() +
        "</div>" +
        '<aside class="case-side">' +
          U.panel(
            "Stock impact",
            "as of 01 Jan 2027, 07:52 IST",
            impactFlow(
              { label: "Before approval", val: "8 pcs" },
              "Movement applied", "−9 pcs",
              "Current on hand", "−1 pcs",
              { projCls: "impact-cell--negative" }
            ) +
            '<div class="banner banner-warn">' + U.icon("alert", 14) +
              "<span><strong>Negative stock — exception.</strong> On hand is below zero at CENTRAL-STORE. Clear it with a receipt or positive adjustment; new holds are blocked while negative." +
              '<div class="banner-actions"><span class="inline-link">Record supplier receipt</span><span class="inline-link">Add stock by adjustment</span></div></span></div>' +
            U.kv([
              ["Location", "Central Warehouse (CENTRAL-STORE)"],
              ["Proposed (pending outgoing)", '<span class="mono">0 pcs</span>'],
              ["Held", '<span class="mono">0 pcs</span>'],
              ["Available", '<span class="mono">0 pcs</span>'],
              ["Minimum level", '<span class="mono">2 pcs</span>']
            ], "two-col kv-small") +
            '<div class="impact-hint">' + U.icon("info", 12) +
              "<span>This movement is approved with an audited exception; the figures above are the current stock.</span></div>"
          ) +
          U.panel(
            "Inventory decision",
            "",
            U.statusPill("approved") +
            '<p class="field-hint" style="margin-top:6px">Stock is updated from this approved movement.</p>' +
            '<div class="callout callout-warn"><strong>Override reason</strong><p>Emergency replacement approved by service manager; GRN expected tomorrow.</p></div>' +
            U.kv([["Decided by", "Priya Nair"], ["Decided", "01 Jan 2027, 07:52 IST"]], "one-col kv-small") +
            '<div class="callout"><strong>Recorded as an audited exception</strong><p>Visible in history and notified to inventory/system admins. Clear the negative balance with a receipt or adjustment before period close.</p></div>'
          ) +
        "</aside>" +
      "</div>";
    return invPage('<span>Inventory</span><span class="sep">/</span><span class="current">Cooling Fan Assembly</span>', body);
  }

  function rejectModal() {
    return (
      '<div class="modal-layer">' +
        '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="rej-title">' +
          '<div class="modal-head"><span class="modal-icon">' + U.icon("alert", 15) + "</span>" +
          '<h3 id="rej-title">Reject this material movement?</h3></div>' +
          '<div class="modal-body">' +
            "<p>Rejecting removes this proposal from the pending queue and <strong>does not change stock</strong>.</p>" +
            U.kv([
              ["Material", "X-Ray Tube Fuse 5A (MAT-XR-001)"],
              ["Movement", "Used 2 pcs · TKT-2027-0042"],
              ["Reason for rejection", "Wrong quantity counted — slip shows 1 pc, entry says 2 pcs."]
            ], "one-col kv-small") +
            '<p class="field-hint">The submitter sees this reason on the ticket and can correct the entry.</p>' +
          "</div>" +
          '<div class="modal-actions">' + U.btn("Cancel") + U.btn("Confirm reject", "btn-danger-solid", "x") + "</div>" +
        "</div>" +
      "</div>"
    );
  }

  function overrideModal() {
    return (
      '<div class="modal-layer">' +
        '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="ovr-title">' +
          '<div class="modal-head"><span class="modal-icon">' + U.icon("alert", 15) + "</span>" +
          '<h3 id="ovr-title">Confirm negative-stock override</h3></div>' +
          '<div class="modal-body">' +
            "<p>Cooling Fan Assembly at CENTRAL-STORE: on hand 8 pcs, movement −9 pcs, projected after approval −1 pcs.</p>" +
            "<ul>" +
              "<li>Override reason: Emergency replacement approved by service manager; GRN expected tomorrow.</li>" +
              "<li>This will be audited, visible in history, and notified to inventory/system admins. Clear the negative balance with a receipt or adjustment before period close.</li>" +
            "</ul>" +
            "<p>This approval will be recorded as an audited negative-stock exception.</p>" +
          "</div>" +
          '<div class="modal-actions">' + U.btn("Cancel") + U.btn("Confirm override approval", "btn-danger-solid", "check") + "</div>" +
        "</div>" +
      "</div>"
    );
  }

  function approvalSheet() {
    var checks = [
      "<strong>Pending queue:</strong> what is waiting, age, override flag and one primary action are clear; checkboxes, row actions and the bulk action bar make single or bulk decisions easy.",
      "<strong>Queue decisions (new):</strong> approve/reject one row from the queue or bulk approve/reject selected rows; confirmation lists selected items; reject requires one shared reason (10–500); per-item results show successes and failures; override-needed or self-submitted rows cannot be bulk-approved and open individually.",
      "<strong>Movement detail:</strong> the material slip sits beside the entered material, quantity, condition and ticket.",
      "<strong>Stock impact:</strong> On hand → This movement → Projected after approval is readable in one glance, with plain-language definitions.",
      "<strong>Approve &amp; reject:</strong> approve needs one click for normal movements; reject requires a 10–500 character reason with quick presets and a final confirmation.",
      "<strong>Negative-stock guard:</strong> warning explains the safe options; override needs a reason, a summary and an explicit final confirmation, and is audited.",
      "<strong>Outcome:</strong> approved and rejected states clearly say whether stock changed, and history shows who, when and why.",
      "<strong>Where is it pending &amp; errors (new):</strong> Flow 02 submit confirmations show the submitter where a movement is pending (Inventory approval queue · Step 1 of 1 · cannot approve own request · sample approver · no-approver-available warning). In this flow, partial-failure messages name the concrete reason (stock changed / negative stock blocked / already decided) with Retry.",
      "<strong>Approver data rule (A24 — UX decided):</strong> always show stage, waiting time, holder and next step. Show the named approver and role when the system knows one; otherwise show the role queue. No-approver availability flags already exist (other_approver_available / no_approver_available) and must be surfaced."
    ];
    return (
      '<div class="site-page">' +
      '<div class="approval-sheet">' +
        '<div class="approval-hero">' +
          '<span class="eyebrow">Flow 01 · Materials &amp; stock approval</span>' +
          "<h1>Approval summary — reviewing material movements</h1>" +
          "<p>Please confirm these design decisions for Priya Nair (Inventory user). Once approved, these patterns become the baseline for the Inventory mockup and later implementation.</p>" +
        "</div>" +
        '<div class="approval-body">' +
          '<div class="approval-grid">' +
            '<div class="approval-card">' +
              '<h3>' + U.icon("check", 13) + " Design to approve</h3>" +
              '<ul class="check-list">' + checks.map(function (c) { return '<li><span class="check-box"></span><span>' + c + "</span></li>"; }).join("") + "</ul>" +
            "</div>" +
            "<div>" +
              '<div class="approval-card" style="margin-bottom:10px">' +
                '<h3>' + U.icon("shield", 13) + " Decisions needed from Product Owner</h3>" +
                '<div class="decision-row"><strong>Status labels &amp; colours (D1)</strong><span>Mockup uses amber “Proposed”, green “Approved”, red “Rejected”. Confirm wording (“Proposed” vs “Pending approval”) and tone mapping.</span></div>' +
                '<div class="decision-row"><strong>Reject confirmation</strong><span>New final dialog “Reject this material movement?”. Normal approvals stay one click. Confirm.</span></div>' +
                '<div class="decision-row"><strong>Bulk approve / reject (new stakeholder request)</strong><span>Queue supports selecting one or many rows and bulk approving/rejecting. Current backend only has the single-movement decision API — choose either (1) frontend/server-action loop over the existing single endpoint per item with per-item results and no backend API change, or (2) a new backend bulk-decision endpoint (cleaner contract, backend work). Confirm approach; bulk reject uses one shared reason (recommended); override-needed rows are not bulk-approved.</span></div>' +
                '<div class="decision-row"><strong>Negative-stock override</strong><span>Two-step consent: confirmation summary + final dialog, with mandatory override reason. Confirm wording.</span></div>' +
                '<div class="decision-row"><strong>Stock impact wording</strong><span>“On hand”, “This movement”, “Projected after approval”, “Available”. Confirm these terms are clear for non-finance users.</span></div>' +
                '<div class="decision-row"><strong>Success message</strong><span>Names the material, quantity and new on-hand figure using existing decision data. Confirm.</span></div>' +
                '<div class="decision-row"><strong>Pending approver display (A24 — UX decided)</strong><span>UX rule: show the named approver and role when the system knows an assigned or eligible approver; otherwise show the role queue. Never show a bare “Pending”. Dev team decides how to supply and map the approver data.</span></div>' +
              "</div>" +
              '<div class="approval-card">' +
                '<h3>' + U.icon("info", 13) + " Scope check</h3>" +
                '<p class="field-hint" style="margin:0">Inventory user journey. Same page and rules apply to System admin (who also sees Projection health). Individual decision rules, permissions and validation are unchanged; bulk decisions reuse the same per-item rules and need approval for the delivery approach (A20) before implementation.</p>' +
              "</div>" +
            "</div>" +
          "</div>" +
          '<div class="approval-card" style="margin-top:12px">' +
            '<h3>' + U.icon("edit", 13) + " Sign-off / changes requested</h3>" +
            '<div class="signoff-grid">' +
              '<div><div class="signoff-line"></div><div class="signoff-label">Approved / changes requested by</div></div>' +
              '<div><div class="signoff-line"></div><div class="signoff-label">Role</div></div>' +
              '<div><div class="signoff-line"></div><div class="signoff-label">Date</div></div>' +
            "</div>" +
            '<div style="margin-top:8px"><div class="signoff-line"></div><div class="signoff-label">Comments / changes requested</div></div>' +
            '<div class="print-note">' + U.icon("printer", 12) + " Use Print / Save PDF to share this page with your comments. Next mockup: Flow 02 — Inventory (stock overview &amp; operations).</div>" +
          "</div>" +
        "</div>" +
      "</div>" +
      "</div>"
    );
  }

  /* ------------------------------- Flow ------------------------------- */

  window.ANITA_FLOW = {
    id: "flow-01-materials",
    shortTitle: "Materials — review & approve movements",
    title: "Flow 01 — Materials: review & approve material movements",
    persona: "priya",
    personasNote: "SAMPLE DATA: Sunrise Diagnostic Centre, TKT-2027-0042, MAT-XR-001 — design mockup only, nothing is saved.",
    steps: [
      {
        id: "cover",
        shortTitle: "Overview",
        title: "Materials — review & approve material movements",
        route: "Flow overview",
        chapter: "Overview",
        persona: "priya",
        screen: coverScreen(),
        see: "A one-page map of the Materials approval journey: who is involved, the six stops in the flow, and what you are being asked to approve.",
        do: "Read the journey and the list of design points at the bottom. Then press Next to follow Priya through the real screens.",
        next: "Step 2 opens the Inventory landing page where material movements wait for approval.",
        why: "It shows how the whole approval story fits together before you look at individual screens.",
        ask: "Does this cover the Materials approval flow you expect? Anything missing or out of scope?",
        tech: "Web flow mapped to /inventory and /inventory/[id] for Inventory user / System admin (INVENTORY_ROLES). Existing functionality; visual and usability redesign only."
      },
      {
        id: "landing",
        shortTitle: "Pending queue",
        title: "Start at Inventory — select one, many or a single row",
        route: "/inventory",
        chapter: "Pending queue",
        persona: "priya",
        screen: bulkApproveQueueScreen(),
        see: [
          "A clean page header with one primary action: <strong>Record stock movement</strong>, and the existing inventory tabs below.",
          "Two priority cards: <strong>Pending approvals 4</strong> (oldest 6 h 12 min, 1 needs override) and <strong>Below minimum 3</strong>.",
          "The pending list, newest first, with a checkbox on each row and columns for material, ticket, movement, submitter, age, status and row actions.",
          "In this example rows 1, 2 and 4 are ticked, so the <strong>bulk action bar</strong> appears: “3 selected · Approve selected (3) · Reject selected (3) · Clear selection”. The Cooling Fan Assembly row needs override and shows “Override needed — open to approve” with <strong>Open</strong> and <strong>Reject</strong> actions (no quick Approve)."
        ],
        do: "Tick one or more rows to act in bulk. Use a row’s <strong>Approve</strong> / <strong>Reject</strong> actions to decide just that item without leaving the queue, or click the row title to open the full movement. Rows needing negative-stock override (or submitted by you) cannot be bulk-approved — open them individually to approve, or select them and reject in bulk.",
        next: "Step 3 shows the bulk approve confirmation for the 3 selected movements. Step 5 shows bulk reject; Step 6 shows a single-row decision; Step 7 opens the full movement detail.",
        why: "On busy days staff can clear several routine movements at once; unusual items still get individual evidence, override reason and confirmation.",
        changed: "New: row checkboxes, a bulk action bar and row quick actions. Existing counts, filters, status pills and links are kept. Bulk approve is unavailable when any selected row needs override; reject still requires a reason; every action is confirmed and results are shown per item.",
        ask: "Is the selection + bulk bar + row action pattern clear? Should Select all choose only rows eligible for approval (recommended) and leave override rows for individual review?",
        tech: "Grounded in /inventory pending list. Current backend has only POST /v1/inventory/transactions/{transaction_id}/decision (idempotent; per-item stock re-check; reject reason 10–500; override rules). Bulk/row actions require A20 approval: either a Next server action loops the existing single endpoint per item with unique idempotency keys and returns per-item results, or a new backend bulk-decision endpoint. No API/permission change before approval."
      },
      {
        id: "bulk-approve-confirm",
        shortTitle: "Bulk approve",
        title: "Bulk approve — review all selected movements before approving",
        route: "/inventory",
        chapter: "Queue decisions",
        persona: "priya",
        screen: bulkApproveConfirmScreen(),
        see: [
          "The queue keeps the 3 selected rows and the bulk bar visible behind the dialog.",
          "Confirmation dialog <strong>“Approve 3 selected material movements?”</strong> lists each selected item with code, location, movement and ticket.",
          "One optional approval note applies to all selected movements; a note explains that each item is still approved individually and checked against current stock."
        ],
        do: "Check the list, optionally add one approval note, then choose <strong>Approve 3 movements</strong> — or Cancel to change the selection.",
        next: "Step 4 shows the per-item result: what succeeded, what failed, and the updated queue.",
        why: "Bulk actions save time only if the user can see exactly what they are approving; stock is still checked per item so one stale row cannot corrupt stock.",
        changed: "New bulk approve confirmation dialog. Override-needed or self-submitted rows are never included in bulk approve; they must be opened individually.",
        ask: "Is one optional shared approval note right for bulk approve, or would you prefer no note field at all?",
        tech: "Each selected item still goes through the existing decision rules (approve note optional ≤ 2000, expected_projected stock re-check, self-approval forbidden, negative-stock blocked). A20: client server-action loop calling the single endpoint per item with unique idempotency keys, or backend bulk endpoint."
      },
      {
        id: "bulk-approve-result",
        shortTitle: "Bulk result",
        title: "Bulk approve result — per-item outcomes, nothing hidden",
        route: "/inventory?bulk=approved",
        chapter: "Queue decisions",
        persona: "priya",
        screen: bulkApproveResultScreen(),
        see: [
          "Green banner: <strong>3 of 3 material movements approved.</strong> Stock updated and recorded in history.",
          "<strong>Bulk decision result</strong> panel lists each approved movement with ticket and location: 3 approved · 0 failed.",
          "The pending queue now shows only the remaining override-needed movement (1 pending).",
          "A note explains what happens if one item fails: it stays in the queue with the concrete reason (for example stock changed or negative stock blocked) and a Retry action; approved items are not reversed."
        ],
        do: "Review the per-item result, then continue with the remaining pending movement (open it for override).",
        next: "Steps 5 and 6 show the other queue paths: bulk reject with a shared reason, and deciding a single row without leaving the queue.",
        why: "Bulk actions must never hide partial failures. Staff need to know exactly what succeeded and which items still need attention.",
        changed: "New result panel and banner plus the reduced pending list. Partial success is explicit — failed items stay pending with the server reason (for example Stock changed) and a Retry action.",
        ask: "Is showing successes and failures separately clear enough for bulk operations?",
        tech: "Per-item results from the orchestration; server error codes mapped per row: STOCK_CHANGED, NEGATIVE_STOCK_BLOCKED, SELF_APPROVAL_FORBIDDEN, INVENTORY_TXN_ALREADY_DECIDED, MATERIAL_INACTIVE, REJECT_REASON_REQUIRED. If a backend bulk endpoint is chosen (A20), it should return the same per-item result shape."
      },
      {
        id: "bulk-reject",
        shortTitle: "Bulk reject",
        title: "Bulk reject — one shared reason, confirmation required",
        route: "/inventory",
        chapter: "Queue decisions",
        persona: "priya",
        screen: bulkRejectScreen(),
        see: [
          "Rows 2 and 3 are ticked: Ultrasound Probe Gel and Cooling Fan Assembly (the override-needed row).",
          "Because a selected row needs override, <strong>Approve selected</strong> is disabled with a note; <strong>Reject selected</strong> stays available.",
          "Dialog <strong>“Reject 2 selected material movements?”</strong> lists both items and requires one reason (10–500 characters) with quick presets; helper text says the same reason is recorded against each selected movement."
        ],
        do: "Pick a preset or write a reason, then choose <strong>Confirm reject 2 movements</strong> — or Cancel. For different reasons per item, reject each row individually or open the movement.",
        next: "Both movements become Rejected, stock is unchanged, and the reason is saved in each movement’s history and shown to the submitter.",
        why: "Bulk rejection stays fast but auditable: one clear reason for a batch, individual reject when items differ.",
        changed: "New bulk reject dialog with shared required reason and presets. Override-needed rows can safely be bulk-rejected, while bulk approve is blocked when any selected row needs override.",
        ask: "Is one shared reason for bulk reject acceptable, with individual reject available for different reasons?",
        tech: "Each movement receives decision=reject with the same reject_reason (10–500) through the A20 flow; stock unchanged and audit/notification per movement."
      },
      {
        id: "row-quick-approve",
        shortTitle: "One-row action",
        title: "Decide a single material directly from its queue row",
        route: "/inventory",
        chapter: "Queue decisions",
        persona: "priya",
        screen: quickApproveScreen(),
        see: [
          "On the queue, row 1 (X-Ray Tube Fuse 5A) shows <strong>Approve</strong> and <strong>Reject</strong> row actions; clicking Approve opens a compact confirmation dialog.",
          "The dialog shows material, movement, ticket, location, stock impact (On hand 12 pcs → projected 10 pcs, minimum 5 pcs) and an optional approval note.",
          "<strong>Open movement</strong> stays available for the material slip and override; Cancel leaves the queue unchanged."
        ],
        do: "For a routine movement, check the summary and choose <strong>Approve movement</strong>. The row’s Reject action opens the same reject dialog with a required reason. Override-needed rows show Open instead of Approve; Reject stays available on the row.",
        next: "Step 7 opens the full movement detail with the material slip, full stock impact, reject confirmation and negative-stock override.",
        why: "Staff can clear a routine entry without loading the detail page, while still seeing a confirmation and the stock effect before stock changes.",
        changed: "New row-level quick actions on the queue. They follow the same confirmation and reason rules as the detail page; override-needed and self-submitted rows never offer quick approve.",
        ask: "Should Approve from a queue row open this compact confirmation (recommended), or always open the full movement detail?",
        tech: "Row approve/reject reuse the existing single decision endpoint and rules (approve note optional; reject reason 10–500); server remains authoritative. No permission or validation change."
      },
      {
        id: "detail",
        shortTitle: "Movement detail",
        title: "Check the movement, slip and stock impact",
        route: "/inventory/TX-900142",
        chapter: "Review the proposal",
        persona: "priya",
        screen: proposedScreen({}),
        see: [
          "Left: <strong>Movement</strong> details (material, code, movement, condition, quantity, location, submitter, time, ticket, reason) and the <strong>Material slip</strong> photo.",
          "Right: <strong>Stock impact</strong> showing On hand 12 pcs → This movement −2 pcs → Projected after approval 10 pcs, plus Available 10 pcs and Minimum 5 pcs.",
          "Below the stock impact: the <strong>Inventory decision</strong> panel with an optional approval note, rejection reason box with quick presets, and Approve / Reject actions."
        ],
        do: "Compare the slip with the entered material, quantity, condition and ticket. Check the projected stock. Optionally add an approval note, or write a rejection reason if something is wrong. Then choose Approve movement or Reject movement.",
        next: "If approved (Step 8), stock updates immediately and the page shows the outcome. If rejected (Steps 9–11), a reason is required and a confirmation dialog appears first.",
        why: "The decision is evidence-first: the slip, the entered values and the stock effect sit together, so no one has to do mental arithmetic or hunt for information.",
        changed: "Stock impact now leads with the three numbers that matter: On hand → This movement → Projected after approval. The decision panel stays beside the evidence. Existing approval note, 10–500 character rejection reason and presets are kept and made clearer.",
        ask: "Can you decide from this screen without scrolling away from the evidence? Is the stock impact clear?",
        tech: "/inventory/[id]; availability from GET /v1/inventory/availability with projectedStockOnHand; decision via decideMaterialAction; validation in lib/material-decision.ts (approval note ≤ 2000 optional; reject/withdraw reason 10–500). Server re-checks everything."
      },
      {
        id: "approved",
        shortTitle: "Approved",
        title: "After approval — stock is updated",
        route: "/inventory/TX-900142?decided=approve",
        chapter: "Decision outcomes",
        persona: "priya",
        screen: approvedScreen(),
        see: [
          "Status changes to <strong>Approved</strong> with a clear success message naming the material, quantity and new on-hand figure.",
          "Stock impact shows <strong>12 → 10 pcs</strong> and the new available balance.",
          "History shows the approval with Priya’s name, time and approval note; the decision panel summarises the outcome."
        ],
        do: "Nothing further for this movement — check the confirmation and move on to the next pending item from Inventory.",
        next: "Stock is now 10 pcs at Central Warehouse; the field team and inventory team see the approved outcome on the ticket and in history.",
        why: "Stock changes only after approval, and the confirmation tells everyone exactly what changed.",
        changed: "The success banner now names the material, quantity and new on-hand figure (using existing decision data), and the Stock impact card shows the before → after result instead of only a static table.",
        ask: "Would you trust that stock was updated from this confirmation?",
        tech: "Existing redirect `?decided=approve`; status `approved`; availability re-fetched shows on-hand 10. Banner copy is a proposal built from existing transaction + availability data."
      },
      {
        id: "reject-validation",
        shortTitle: "Reject error",
        title: "Rejecting without a reason is stopped",
        route: "/inventory/TX-900142",
        chapter: "Decision outcomes",
        persona: "priya",
        scrollTo: ".case-side .panel:last-child",
        screen: proposedScreen({
          rejectError: "Reason for rejecting must be at least 10 characters."
        }),
        see: "The same movement page; the rejection reason box is outlined in red with the message “Reason for rejecting must be at least 10 characters.”",
        do: "Priya clicked Reject movement with an empty reason. The form stopped the action, kept everything typed, and pointed her to the reason box.",
        next: "She picks a quick reason chip or types at least 10 characters; pressing Reject then opens the confirmation dialog.",
        why: "No movement can be rejected without telling the submitter why, so corrections are faster and audit records are meaningful.",
        changed: "Validation message appears directly under the reason field (inline) with red border, instead of only an error banner after submission. Quick presets stay next to the box.",
        tech: "Client-side validateRejectReason in MaterialDecisionForm before submit; server still enforces REJECT_REASON_REQUIRED if bypassed. No change to validation rules (10–500 characters)."
      },
      {
        id: "reject-confirm",
        shortTitle: "Reject confirm",
        title: "Confirm rejection — stock will not change",
        route: "/inventory/TX-900142",
        chapter: "Decision outcomes",
        persona: "priya",
        screen: proposedScreen({
          modal: rejectModal(),
          chip: "Wrong quantity counted",
          reject: "Wrong quantity counted — slip shows 1 pc, entry says 2 pcs."
        }),
        see: "The reason is filled and a confirmation dialog summarises the material, movement and reason. Underneath, the form keeps the typed reason.",
        do: "Priya checks the summary and chooses <strong>Confirm reject</strong> — or Cancel to go back and edit.",
        next: "Step 11 shows the rejected state: stock is unchanged, the reason is saved and the submitter can correct the entry.",
        why: "It prevents accidental rejection clicks and makes sure the reason shown to the submitter is the one intended.",
        changed: "New confirmation dialog for Reject. Normal approvals still take one click; rejection is protected because it sends work back to the field.",
        ask: "Should normal approvals stay one click while rejections ask for confirmation? The mockup recommends yes.",
        tech: "Client-side dialog around the existing reject submission (decision=reject + reject_reason). No API or permission change; server remains authoritative."
      },
      {
        id: "rejected",
        shortTitle: "Rejected",
        title: "After rejection — stock unchanged, reason saved",
        route: "/inventory/TX-900142?decided=reject",
        chapter: "Decision outcomes",
        persona: "priya",
        screen: rejectedScreen(),
        see: [
          "Status is <strong>Rejected</strong>; the message says stock is unchanged.",
          "Stock impact shows On hand 12 pcs, movement “Not applied”, Available 12 pcs — the proposed quantity is released.",
          "Decision panel shows the reason for rejection and who decided; History keeps both events."
        ],
        do: "Nothing further here. The field engineer can resubmit the movement with the correct quantity (1 pc).",
        next: "The rejected movement stays in history; a corrected movement appears as a new pending item in the queue.",
        why: "The submitter learns exactly what to fix, and stock is never reduced by a rejected entry.",
        changed: "Rejected outcome now explains clearly that stock did not change and that available stock returned to 12 pcs; history shows the rejection reason without opening another page.",
        tech: "Status `rejected`; availability shows proposed released; decision summary renders existing decision_comment. No API change."
      },
      {
        id: "negative",
        shortTitle: "Negative guard",
        title: "When approval would take stock below zero",
        route: "/inventory/TX-900139",
        chapter: "Negative-stock guard",
        persona: "priya",
        screen: negativeScreen({}),
        see: [
          "Stock impact projects <strong>8 pcs → −9 pcs → −1 pcs</strong>, highlighted in red.",
          "A warning explains the choices: record opening stock, add stock by adjustment, reject with a reason, or — only if authorised — override negative stock.",
          "The decision panel adds an <strong>Override negative stock</strong> section with a checkbox and helper text; it is off by default."
        ],
        do: "Review the warning. If this is not an approved exception, use one of the linked stock actions or reject with a reason. If it is an approved exception, tick “I approve taking stock below zero” to reveal the override reason.",
        next: "Step 13 shows the override reason filled, the confirmation summary, and the final confirmation dialog before anything is posted.",
        why: "It protects stock accuracy and gives the inventory user safe alternatives instead of a dead end or a silent negative balance.",
        changed: "The projected negative figure is shown inside the On hand → Movement → Projected strip, the warning is written in plain language, and the override stays opt-in. Existing business rule is unchanged.",
        ask: "Are the three safe options (add stock / reject / override) clear for an inventory user?",
        tech: "Backend blocks negative projected stock unless allow_negative=on + override_reason 10–500 by an override-authorised role (OVERRIDE_ROLES). UI shows override only when projectedNegative && canOverride && !isSubmitter."
      },
      {
        id: "override-confirm",
        shortTitle: "Override confirm",
        title: "Confirm the negative-stock exception",
        route: "/inventory/TX-900139",
        chapter: "Negative-stock guard",
        persona: "priya",
        screen: negativeScreen({
          note: "Replacement required to restore imaging suite; service manager approval noted.",
          override: {
            checked: true,
            reason: "Emergency replacement approved by service manager; GRN expected tomorrow."
          },
          modal: overrideModal()
        }),
        see: [
          "Override is ticked, the required override reason is filled, and a Confirmation summary appears above the actions.",
          "A final dialog restates on hand 8 pcs, movement −9 pcs, projected −1 pcs, the override reason and the audit notice.",
          "Cancel is available; the typed values remain if the user goes back."
        ],
        do: "Priya checks the summary and chooses <strong>Confirm override approval</strong> — or Cancel to review again.",
        next: "Step 14 shows the approved-with-override state: on hand −1 pcs, negative exception warning, and the override reason in history.",
        why: "An audited exception needs explicit, informed consent — it should never happen by accident.",
        changed: "The confirmation summary and final dialog are visually clear and list the override reason and what happens next; existing danger button style separates it from normal approval.",
        ask: "Is this two-step confirmation enough for an audited negative-stock exception?",
        tech: "Posts decision=approve, approval_note, allow_negative=on, override_reason, expected_projected=projectedOnHand. Server re-checks role, projected stock and reason length; override is audited and notified."
      },
      {
        id: "override-done",
        shortTitle: "Override done",
        title: "After override — exception recorded and visible",
        route: "/inventory/TX-900139?decided=approve&override=1",
        chapter: "Negative-stock guard",
        persona: "priya",
        screen: approvedOverrideScreen(),
        see: [
          "Success message: <strong>Approved with negative-stock override by Priya Nair.</strong>",
          "Stock impact shows current on hand <strong>−1 pcs</strong> with a red Negative stock — exception banner and next steps: record a supplier receipt or add stock by adjustment.",
          "Decision panel shows the override reason and audit note; History records the override with reason and time."
        ],
        do: "Priya knows the exception is recorded. When the GRN arrives, record the supplier receipt (shown in Flow 02) or add stock by adjustment to clear the negative balance.",
        next: "Stock stays negative and new holds are blocked until a receipt or positive adjustment clears it — the system protects itself.",
        why: "The exception is visible and auditable, the team knows exactly how to fix it, and nothing is hidden.",
        changed: "Override reason is shown beside the approval; the negative-stock banner offers direct next-step links to existing pages; history shows the override actor, time and reason.",
        tech: "availability: on_hand −1, available 0, negative_exception true. Next-step links go to existing /inventory/receipts and /inventory/new?kind=adjustment_increase. No API change."
      },
      {
        id: "approval",
        shortTitle: "Approval",
        title: "Approval summary & questions",
        route: "Approval summary",
        chapter: "Approve the flow",
        persona: "priya",
        screen: approvalSheet(),
        see: "A printable summary of the seven design points to approve — including single-row and bulk queue decisions — and the product decisions needed from the Product Owner.",
        do: "Use Print / Save PDF or note comments in flow-01-materials-approval/feedback.md. Confirm the decisions so we can lock this flow and move to Flow 02 — Inventory.",
        next: "Once approved, these patterns (status pills, stock impact, decision panel, dialogs) become the shared baseline for the Inventory mockup and later implementation.",
        why: "Approving the mockup first avoids rework during implementation and gives non-technical stakeholders a shared picture.",
        ask: "Do you approve Flow 01 as shown, or what should change before implementation?",
        tech: "No implementation until PO and stakeholder sign-off. Pending PO decisions: D1 status colours/names (Proposed/Approved/Rejected), reject confirmation, override wording, stock impact terms, success message, and A20 bulk/row decision delivery approach (frontend loop over existing single endpoint vs new backend bulk endpoint)."
      }
    ]
  };
})();

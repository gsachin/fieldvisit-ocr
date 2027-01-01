/* Flow 07 — Commercial (clickable mockup). SAMPLE DATA only. */
(function () {
  "use strict";
  var U = window.MockUI;

  function appPage(opts) {
    return U.webApp({
      role: opts.role || "accounts",
      persona: opts.persona || "kavita",
      active: opts.active,
      crumb: opts.crumb,
      badges: opts.badges || { commercialApprovals: 2, notifications: "dot" },
      body: opts.body
    });
  }

  function pageHeadActions(title, subtitle, actions) {
    return U.pageHead(title, subtitle, actions || "");
  }

  function approvalCards(selected, opts) {
    opts = opts || {};
    var sel = selected || [];
    var items = [
      { id: "ap1", ref: "Q-2027-0042", title: "Quotation Q-2027-0042 · Sunrise Diagnostic Centre", meta: "₹1,42,500.00 · 1 service + 1 material line · Step 2 of 2 · Accounts user approval · 2 h ago", status: "Pending approval", clean: true, note: "Quotation · Version 1" },
      { id: "ap2", ref: "PO-2027-0017", title: "Purchase order PO-2027-0017 · Sunrise Diagnostic Centre", meta: "₹84,200.00 · Matches quotation Q-2027-0041 · Step 1 of 1 · Accounts user approval · 5 h ago", status: "Pending approval", clean: true, note: "Purchase order · Value matches quotation" },
      { id: "ap3", ref: "PO-2027-0018", title: "Purchase order PO-2027-0018 · Sunrise Diagnostic Centre", meta: "₹1,39,800.00 vs quotation total ₹1,42,500.00 · Difference ₹2,700.00", status: "Pending approval", clean: false, note: "Purchase order · Value mismatch — exception reason required" }
    ];
    return items.map(function (it) {
      if (opts.ids && opts.ids.indexOf(it.id) === -1) return "";
      var checked = sel.indexOf(it.id) >= 0 ? " checked" : "";
      var actions = it.clean
        ? '<span class="row-actions"><span class="row-action">Approve</span><span class="row-action row-action-danger">Reject</span></span>'
        : '<span class="row-actions"><span class="row-action">Open to review</span></span>';
      return `<div class="list-card ${checked ? "selected" : ""}" style="display:flex;gap:10px;align-items:flex-start">
        <span class="row-check" style="padding-top:3px"><input type="checkbox" ${it.clean ? "" : "disabled"} aria-label="Select ${it.ref}"${checked}></span>
        <div style="flex:1;min-width:0">
          <div class="list-card-head">
            <div><div class="list-card-title">${it.title}</div><div class="list-card-sub">${it.meta}</div></div>
            <div style="display:flex;flex-direction:column;gap:5px;align-items:flex-end">${U.pill("warning", "Pending approval", "clock")}${actions}</div>
          </div>
          <div class="row-actions" style="margin-top:6px">
            <span class="tag">${it.note}</span>
            ${it.clean ? `<span class="inline-link" style="font-size:10.5px">Open ${it.ref.startsWith("Q-") ? "quotation" : "quotation & PO"}</span>` : '<span class="tag tag-amber">Mismatch — open individually to record exception reason</span>'}
          </div>
        </div>
      </div>`;
    }).join("");
  }

  function inboxScreen(opts) {
    opts = opts || {};
    var selected = opts.selected || [];
    var ids = opts.ids || ["ap1", "ap2", "ap3"];
    var bulk = "";
    if (selected.length > 0) {
      bulk = `<div class="bulk-bar" style="margin:0 -13px 10px;border:1px solid var(--teal-line);border-radius:var(--r-sm)">
        <span class="bulk-count"><strong>${selected.length}</strong> selected <span class="bulk-note">· mismatch items are excluded from bulk approve</span></span>
        <span class="bulk-actions">${U.btn(`Approve selected (${selected.length})`, "btn-primary btn-sm", "check")}${U.btn(`Reject selected (${selected.length})`, "btn-danger btn-sm", "x")}<span class="bulk-clear">Clear selection</span></span>
      </div>`;
    }
    var body = `
      ${pageHeadActions("Approval inbox", "Quotation and purchase-order steps waiting on you, in chain order. Review the document before deciding.", `<span class="pill pill-neutral">${U.icon("info", 11)}<span>${opts.actionable === undefined ? 3 : opts.actionable} actionable now</span></span>`)}
      ${opts.banner || ""}${opts.topPanels || ""}
      ${U.panel("Waiting on you", opts.aside || "3 actionable now · chain order", bulk + '<div class="card-list">' + approvalCards(selected, { ids: ids }) + "</div>")}
      ${U.panel("Recently decided", "Last 24 hours", `<div class="card-list">
        <div class="list-card"><div class="list-card-head"><div><div class="list-card-title">Quotation Q-2027-0041 · Metro Diagnostics Andheri</div><div class="list-card-sub">₹56,000.00 · Approved by Kavita Rao · 1 day ago</div></div>${U.pill("success", "Approved", "check")}</div></div>
      </div>`)}
    `;
    return appPage({ active: "commercial-approvals", crumb: '<span>Commercial</span><span class="sep">/</span><span class="current">Approval inbox</span>', body: body, badges: { commercialApprovals: opts.badge === undefined ? 3 : opts.badge, notifications: "dot" } });
  }

  function bulkApproveModal() {
    return U.modal({
      wide: true, icon: "check", iconClass: "modal-icon--primary",
      title: "Approve 2 selected commercial steps?",
      body: `<p>Each step is approved individually at your current position in the approval chain. Documents with a PO value mismatch or exception never bulk-approve.</p>
        <div class="bulk-items">
          <div class="bulk-item"><span><strong>Quotation Q-2027-0042</strong><small>Sunrise Diagnostic Centre · Version 1</small></span><span class="bulk-move">₹1,42,500.00</span><span class="bulk-ticket">Accounts step 2/2</span></div>
          <div class="bulk-item"><span><strong>Purchase order PO-2027-0017</strong><small>Sunrise Diagnostic Centre · matches quotation</small></span><span class="bulk-move">₹84,200.00</span><span class="bulk-ticket">Accounts step 1/1</span></div>
        </div>
        <div class="field"><label>Approval note <span class="opt">(optional, applies to both)</span></label><textarea rows="2" placeholder="What did you check before approving these steps?"></textarea></div>
        <div class="callout"><strong>If one step cannot be approved — the reason is always named</strong><p>For example: “Approval failed — waiting for an earlier step in the chain (Priority 1)” or “PO not approved — value mismatch requires an exception reason.” That step stays in the inbox with that reason and a Retry option — approved steps are not reversed.</p></div>`,
      actions: U.btn("Cancel") + U.btn("Approve 2 steps", "btn-primary", "check")
    });
  }

  function inboxResultScreen() {
    var rows = [
      `<div class="result-item"><span class="result-icon">${U.icon("check", 12)}</span><div class="result-main"><strong>Quotation Q-2027-0042 · Sunrise Diagnostic Centre</strong><span>₹1,42,500.00 · commercially approved · next: inventory stock verification</span></div>${U.pill("success", "Approved", "check")}</div>`,
      `<div class="result-item"><span class="result-icon">${U.icon("check", 12)}</span><div class="result-main"><strong>Purchase order PO-2027-0017 · Sunrise Diagnostic Centre</strong><span>₹84,200.00 · approved · parts can be released against this PO</span></div>${U.pill("success", "Approved", "check")}</div>`
    ].join("");
    var banner = `<div class="banner banner-ok">${U.icon("check", 14)}<span><strong>2 of 2 commercial steps approved.</strong> The approval chain continues for each document.<div class="banner-actions"><span class="inline-link">Open commercial register</span></div></span></div>`;
    var resultPanel = U.panel("Bulk decision result", "2 approved · 0 failed", `<div class="result-list">${rows}</div><div class="callout callout-warn" style="margin-top:10px"><strong>If one step fails — the reason is always named</strong><p>For example: “Approval failed — waiting for an earlier step in the chain (Priority 1)” or “PO not approved — value mismatch requires an exception reason.” It stays in the inbox with that exact reason and a Retry option. Approved steps are never reversed.</p></div>`);
    return inboxScreen({ selected: [], ids: ["ap3"], actionable: 1, badge: 1, aside: "1 actionable now · mismatch needs individual review", banner: banner, topPanels: resultPanel });
  }

  function registerScreen() {
    var rows = [
      ["Q-2027-0042", "Version 1", "PDF ready", "Sunrise Diagnostic Centre", "TKT-2027-0042", "₹1,42,500.00", "PO-2027-0018 (Draft)", "issued", "Issued"],
      ["Q-2027-0041", "Version 1", "PDF not generated", "Metro Diagnostics Andheri", "TKT-2027-0043", "₹56,000.00", "—", "draft", "Draft"],
      ["Q-2027-0040", "Version 1", "PDF ready", "LifeCare Diagnostics", "TKT-2027-0041", "₹2,15,000.00", "PO-2027-0017 (Approved)", "accepted", "Accepted"],
      ["Q-2027-0039", "Version 2", "PDF ready", "Sunrise Diagnostic Centre", "TKT-2027-0038", "₹38,500.00", "—", "rejected", "Rejected"]
    ].map(function (r, i) {
      return `<tr class="${i === 0 ? "row-focus" : ""}">
        <td><span class="cell-main inline-link">${r[0]}</span><span class="cell-sub"><span class="tag">${r[1]}</span> <span class="tag">${r[2]}</span></span></td>
        <td><span class="cell-main">${r[3]}</span><span class="cell-sub mono">${r[4]}</span></td>
        <td class="num money">${r[5]}</td>
        <td>${r[6] === "—" ? '<span class="muted">—</span>' : r[6]}</td>
        <td>${U.statusPill(r[7])}</td>
        <td><span class="inline-link">Open</span></td></tr>`;
    }).join("");
    var body = `
      ${pageHeadActions("Commercial register", "Read-only register of quotations, linked customer POs and conversion. Open a quotation to review, issue, send or manage its PO.", U.btn("New quotation", "btn-primary", "plus"))}
      <div class="kpi-row">
        <div class="kpi-card"><span class="kpi-label">Quotations in scope</span><span class="kpi-val">12</span><span class="kpi-sub">After filters</span></div>
        <div class="kpi-card"><span class="kpi-label">Total quotation value</span><span class="kpi-val">₹8,42,500</span><span class="kpi-sub">All versions in scope</span></div>
        <div class="kpi-card"><span class="kpi-label">Accepted value</span><span class="kpi-val">₹5,58,000</span><span class="kpi-sub">Customer accepted</span></div>
        <div class="kpi-card"><span class="kpi-label">PO value</span><span class="kpi-val">₹4,05,800</span><span class="kpi-sub">Linked purchase orders</span></div>
      </div>
      <div class="form-card" style="padding:10px 11px">
        <div class="filters" style="margin:0">
          <div class="filter-field grow"><label>Search</label><div class="input-with-icon">${U.icon("search", 13)}<input type="search" placeholder="Quotation no., ticket, centre, CRM or PO no."></div></div>
          <div class="filter-field"><label>Quotation status</label><select><option>All statuses</option><option>Draft</option><option>Pending approval</option><option>Issued</option><option>Accepted</option><option>Rejected</option></select></div>
          <div class="filter-field"><label>PO status</label><select><option>All PO statuses</option><option>No PO</option><option>Draft</option><option>Approved</option></select></div>
          <div class="filter-field"><label>Centre</label><select><option>All centres</option><option>Sunrise Diagnostic Centre</option><option>Metro Diagnostics Andheri</option></select></div>
          <div class="filters-actions">${U.btn("Apply filters", "btn-primary")}${U.btn("Clear")}</div>
        </div>
      </div>
      ${U.panel("Quotations", "12 quotations · newest first", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact">
        <thead><tr><th>Quotation</th><th>Centre / ticket</th><th class="num">Value</th><th>PO</th><th>Status</th><th><span class="sr-only">Open</span></th></tr></thead>
        <tbody>${rows}</tbody></table></div>
        <div class="panel-footer" style="margin:10px -13px -12px;padding:8px 13px"><span class="field-hint" style="margin:0">Showing 4 of 12 quotations · newest first</span><span class="inline-link">Next page →</span></div>`)}
    `;
    return appPage({ active: "commercial", crumb: '<span>Work</span><span class="sep">/</span><span class="current">Commercial register</span>', body: body });
  }

  function quotationFormScreen() {
    var body = `
      ${pageHeadActions("New quotation", "Create a draft quotation from a ticket. Services come from the Services catalogue; parts come from Materials. The server calculates GST and totals.", U.btn("Cancel"))}
      <div class="form-layout">
        <div>
          ${U.panel("Quotation context", "Required fields marked *", `
            <div class="form-grid-2">
              <div class="field"><label>Ticket <span class="req">*</span></label><select><option>TKT-2027-0042 · Sunrise Diagnostic Centre</option><option>TKT-2027-0043 · Metro Diagnostics Andheri</option></select><span class="field-hint">Quotation is linked to this visit.</span></div>
              <div class="field"><label>Customer GSTIN</label><input type="text" value="27ABCDE1234F1Z5"><span class="field-hint">From the centre tax identity when available.</span></div>
            </div>
            <div class="form-grid-2">
              <div class="field"><label>Valid until</label><input type="text" value="31 Jan 2027"></div>
              <div class="field"><label>Terms</label><select><option>Payment within 30 days</option><option>Payment on completion</option><option>AMC annual billing</option></select></div>
            </div>
            <div class="field"><label>Description</label><textarea rows="2">Annual preventive maintenance for the X-ray suite, including replacement tube fuse.</textarea></div>
            <div class="field" style="margin-bottom:0"><label>Contingency (₹) <span class="opt">— outside GST base</span></label><input type="text" value="900.00"><span class="field-hint">Added after tax to the grand total; never included in the GST base.</span></div>
          `)}
          ${U.panel("Quotation lines", "2 lines · 1 service · 1 material", `
            <div class="line-item">
              <div class="line-item-head"><span><span class="tag tag-teal">Service</span> <strong>Annual preventive maintenance — X-ray suite</strong></span><span class="remove-x">${U.icon("x", 11)}</span></div>
              <div class="line-grid" style="grid-template-columns: 1fr 1fr 1fr;">
                <div class="field" style="margin-bottom:6px"><label>Service</label><input type="text" value="Preventive maintenance — X-ray suite" readonly></div>
                <div class="field" style="margin-bottom:6px"><label>HSN / SAC</label><input type="text" value="998719"></div>
                <div class="field" style="margin-bottom:6px"><label>Description</label><input type="text" value="Annual preventive maintenance visit"></div>
              </div>
              <div class="form-grid-3" style="grid-template-columns: 0.7fr 0.7fr 1fr 0.8fr 1fr 0.6fr;">
                <div class="field" style="margin-bottom:0"><label>Qty</label><input type="number" value="1"></div>
                <div class="field" style="margin-bottom:0"><label>Unit</label><input type="text" value="job"></div>
                <div class="field" style="margin-bottom:0"><label>Rate (₹)</label><input type="text" value="1,17,500.00"></div>
                <div class="field" style="margin-bottom:0"><label>Discount (₹)</label><input type="text" value="0.00"></div>
                <div class="field" style="margin-bottom:0"><label>GST %</label><input type="number" value="18"></div>
                <div></div>
              </div>
            </div>
            <div class="line-item">
              <div class="line-item-head"><span><span class="tag">Material</span> <strong>X-Ray Tube Fuse 5A</strong> <span class="mono muted">MAT-XR-001</span></span><span class="remove-x">${U.icon("x", 11)}</span></div>
              <div class="line-grid" style="grid-template-columns: 1fr 1fr 1fr;">
                <div class="field" style="margin-bottom:6px"><label>Material</label><input type="text" value="X-Ray Tube Fuse 5A (MAT-XR-001)" readonly></div>
                <div class="field" style="margin-bottom:6px"><label>HSN / SAC</label><input type="text" value="8536"></div>
                <div class="field" style="margin-bottom:6px"><label>Description</label><input type="text" value="Replacement tube fuse — 2 pcs"></div>
              </div>
              <div class="form-grid-3" style="grid-template-columns: 0.7fr 0.7fr 1fr 0.8fr 1fr 0.6fr;">
                <div class="field" style="margin-bottom:0"><label>Qty</label><input type="number" value="2"></div>
                <div class="field" style="margin-bottom:0"><label>Unit</label><input type="text" value="pcs"></div>
                <div class="field" style="margin-bottom:0"><label>Rate (₹)</label><input type="text" value="1,250.00"></div>
                <div class="field" style="margin-bottom:0"><label>Discount (₹)</label><input type="text" value="0.00"></div>
                <div class="field" style="margin-bottom:0"><label>GST %</label><input type="number" value="18"></div>
                <div></div>
              </div>
            </div>
            <div class="decision-actions" style="margin-top:4px">${U.btn("Add material line", "btn-sm", "plus")}${U.btn("Add service line", "btn-sm", "plus")}</div>
          `)}
          <div class="decision-actions">${U.btn("Create draft quotation", "btn-primary", "check")}${U.btn("Cancel")}</div>
        </div>
        <aside class="side-sticky">
          ${U.panel("Draft totals", "Calculated by the server", `
            <div class="summary-line"><span>Lines</span><strong>2 (1 service · 1 material)</strong></div>
            <div class="summary-line"><span>Taxable value</span><strong class="money">₹1,20,000.00</strong></div>
            <div class="summary-line"><span>GST (18%)</span><strong class="money">₹21,600.00</strong></div>
            <div class="summary-line"><span>Contingency (outside GST)</span><strong class="money">₹900.00</strong></div>
            <div class="summary-line"><span><strong>Grand total</strong></span><strong class="money">₹1,42,500.00</strong></div>
            <div class="callout"><strong>Server-authoritative pricing</strong><p>GST and totals are computed by the server when you save. The form never calculates tax in the browser; standard charges and GST rates come from the Services catalogue and Materials master.</p></div>
          `)}
          ${U.panel("Before you save", "", '<p class="panel-note">Saving creates a <strong>Draft</strong> quotation. You can edit it, then Submit for approval; only Accounts can approve commercially. No PO or stock release exists until later steps.</p>' + U.pendingBox({
            title: "After you submit: where it goes",
            stage: "Approval chain shown on the quotation — example Step 2 of 2 · Accounts user approval",
            rows: [
              ["Step 1", "Inventory stock verification (sample: Priya Nair · Inventory user)"],
              ["Step 2 — current holder", "Accounts user approval (sample: Kavita Rao · Accounts user)"],
              ["After approval", "Quotation issued → signed link → customer accepts → PO and parts release"],
              ["If held up", "Open Approval chain on the quotation to see the current step and who holds it"]
            ],
            note: "Chain steps, sequence and approver roles already exist (ApprovalChainOut). UX rule (A24): show named approver + role when available, otherwise role queue; dev team decides data/API approach."
          }))}
        </aside>
      </div>`;
    return appPage({ active: "commercial", crumb: '<span>Commercial register</span><span class="sep">/</span><span class="current">New quotation</span>', body: body });
  }

  function quotationDetailScreen() {
    var linesPanel = U.panel("Quotation lines", "2 lines · amounts in ₹", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact">
      <thead><tr><th>Kind</th><th>Description</th><th>HSN/SAC</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Discount</th><th class="num">GST %</th><th class="num">Line total</th></tr></thead>
      <tbody>
        <tr><td><span class="tag tag-teal">Service</span></td><td><span class="cell-main">Annual preventive maintenance — X-ray suite</span><span class="cell-sub">Preventive maintenance visit</span></td><td class="mono">998719</td><td class="num mono">1 job</td><td class="num money">₹1,17,500.00</td><td class="num money">₹0.00</td><td class="num">18%</td><td class="num money">₹1,38,650.00</td></tr>
        <tr><td><span class="tag">Material</span></td><td><span class="cell-main">X-Ray Tube Fuse 5A</span><span class="cell-sub mono">MAT-XR-001</span></td><td class="mono">8536</td><td class="num mono">2 pcs</td><td class="num money">₹1,250.00</td><td class="num money">₹0.00</td><td class="num">18%</td><td class="num money">₹2,950.00</td></tr>
      </tbody></table></div>`);
    var body = `
      <div class="crumb-line"><span class="inline-link">Commercial register</span><span>/</span><span class="current">Q-2027-0042</span></div>
      ${pageHeadActions("Quotation Q-2027-0042", "Version 1 · Issued · Sunrise Diagnostic Centre", U.pill("info", "Issued", "check") + ' <span class="id-chip">PDF ready</span>')}
      ${linesPanel}
      <div class="split-2">
        <div>
          ${U.panel("GST split and totals", "Server-calculated", `<div class="totals-box">
            <div class="totals-line"><span>Taxable value</span><strong>₹1,20,000.00</strong></div>
            <div class="totals-line"><span>CGST @ 9%</span><strong>₹10,800.00</strong></div>
            <div class="totals-line"><span>SGST @ 9%</span><strong>₹10,800.00</strong></div>
            <div class="totals-line"><span>Total GST</span><strong>₹21,600.00</strong></div>
            <div class="totals-line"><span>Contingency (outside GST base)</span><strong>₹900.00</strong></div>
            <div class="totals-line grand"><span>Grand total</span><strong>₹1,42,500.00</strong></div>
          </div>`)}
          ${U.panel("Quotation context", "", U.kv([
            ["Centre", '<span class="inline-link">Sunrise Diagnostic Centre</span>'],
            ["Ticket", '<span class="inline-link mono">TKT-2027-0042</span>'],
            ["Customer GSTIN", '<span class="mono">27ABCDE1234F1Z5</span>'],
            ["Valid until", "31 Jan 2027"],
            ["Created by", "Kavita Rao · 01 Jan 2027, 11:02 IST"],
            ["PDF status", U.pill("success", "Ready", "check")]
          ], "two-col"))}
        </div>
        <div>
          ${U.panel("Quotation actions", "Status: Issued", `
            <div class="decision-actions">${U.btn("Download PDF", "", "external")}${U.btn("Send signed link", "btn-primary", "mail")}${U.btn("Amend to new version", "", "edit")}</div>
            <div class="callout"><strong>What each action does</strong><p><strong>Send signed link</strong> shares the issued PDF with the customer for acceptance. <strong>Amend to new version</strong> keeps this version for history and creates a new draft version. Actions are shown only when the current status allows them.</p></div>
            <span class="field-hint">Issue requires completed approvals and stock verification; actions follow the existing lifecycle rules.</span>
          `)}
          ${U.panel("Approval chain", "Completed", U.timeline([
            { title: "Commercial approval — Accounts user", meta: "Approved by Kavita Rao · 01 Jan 2027, 11:20 IST" },
            { title: "Inventory stock verification", meta: "Verified by Priya Nair · 01 Jan 2027, 11:45 IST" },
            { title: "Issued to customer", meta: "Issued by Kavita Rao · 01 Jan 2027, 12:00 IST" }
          ]))}
          ${U.panel("Purchase order", "PO-2027-0018 · Draft", U.kv([["PO value", "₹1,39,800.00"], ["Quotation total", "₹1,42,500.00"], ["Difference", '<span style="color:var(--amber);font-weight:650">₹2,700.00 mismatch</span>']], "one-col kv-small") + '<div class="decision-actions" style="margin-top:8px">' + U.btn("Open PO review", "", "arrowRight") + "</div>")}
          ${U.panel("Delivery & send history", "Existing events", U.timeline([{ title: "Signed link created", meta: "Not sent yet", tone: "muted" }]))}
        </div>
      </div>`;
    return appPage({ active: "commercial", crumb: '<span>Work</span><span class="sep">/</span><span class="current">Commercial register</span><span class="sep">/</span><span class="current">Q-2027-0042</span>', body: body });
  }

  function poReviewScreen() {
    var body = `
      <div class="crumb-line"><span class="inline-link">Commercial register</span><span>/</span><span class="inline-link">Q-2027-0042</span><span>/</span><span class="current">Purchase order PO-2027-0018</span></div>
      ${pageHeadActions("Purchase order PO-2027-0018", "Draft · Sunrise Diagnostic Centre · linked to quotation Q-2027-0042", U.pill("warning", "Draft", "clock") + ' <span class="id-chip">PO value ₹1,39,800.00</span>')}
      <div class="case-grid">
        <div class="case-main">
          ${U.panel("PO details", "", U.kv([
            ["PO number", '<span class="mono">PO-2027-0018</span>'],
            ["PO date", "01 Jan 2027"],
            ["Quotation", '<span class="inline-link">Q-2027-0042 · total ₹1,42,500.00</span>'],
            ["PO value", '<span class="mono">₹1,39,800.00</span>'],
            ["Difference", '<span style="color:var(--amber);font-weight:650">−₹2,700.00 (PO lower than quotation)</span>'],
            ["Document attachment", '<span class="inline-link">customer-po-0018.pdf</span>']
          ], "two-col"))}
          ${U.panel("PO lines", "1 line", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact"><thead><tr><th>Description</th><th class="num">Qty</th><th class="num">Unit rate</th><th class="num">Value</th></tr></thead><tbody><tr><td>Annual preventive maintenance — X-ray suite <span class="cell-sub">Customer-negotiated rate</span></td><td class="num mono">1 job</td><td class="num money">₹1,13,400.00</td><td class="num money">₹1,39,800.00</td></tr></tbody></table></div>`)}
        </div>
        <aside class="case-side">
          ${U.panel("PO approval", "Mismatch — exception reason required", `
            <div class="callout callout-warn"><strong>PO value differs from the quotation total</strong><p>PO value ₹1,39,800.00 vs quotation total ₹1,42,500.00 — difference ₹2,700.00. Add an exception reason explaining why the PO differs from the quotation before approving.</p></div>
            <div class="field"><label>Exception reason <span class="req">*</span></label><textarea rows="3">Customer negotiated a 2% discount on the maintenance service; approved by the service manager.</textarea><span class="field-hint">Required when PO value differs from the quotation total. Recorded on the approval chain and audit.</span></div>
            <div class="decision-actions">${U.btn("Approve PO", "btn-primary", "check")}${U.btn("Save PO changes", "")}${U.btn("Cancel")}</div>
            <span class="field-hint" style="margin-top:6px">This mismatch step cannot be bulk-approved in the inbox — it opens here for an explicit exception reason.</span>
          `)}
          ${U.panel("PO approval chain", "Waiting on Accounts user · Step 1 of 1", U.pendingBox({
            warn: true,
            title: "Waiting on Accounts user approval",
            stage: "Step 1 of 1 · PO approval · sample approver Kavita Rao (Accounts user) · 5 h in this step",
            rows: [
              ["Submitted", "PO-2027-0018 · linked to Q-2027-0042 · 5 h ago"],
              ["Current holder", "Accounts user approvers (commercial role)"],
              ["If approved", "PO becomes Approved · parts release becomes available"],
              ["If urgent", "Contact the Accounts team and share PO-2027-0018"]
            ],
            note: "Mismatch steps are never bulk-approved: an explicit exception reason is recorded first. UX rule (A24): named approver + role when available, otherwise role queue."
          }) + U.timeline([{ title: "Accounts user approval", meta: "Waiting on Kavita Rao · 5 h ago", tone: "warn" }]))}
        </aside>
      </div>`;
    return appPage({ active: "commercial-approvals", crumb: '<span>Work</span><span class="sep">/</span><span class="current">Commercial approvals</span><span class="sep">/</span><span class="current">PO-2027-0018</span>', body: body, badges: { commercialApprovals: 2, notifications: "dot" } });
  }

  function releaseScreen() {
    var body = `
      <div class="crumb-line"><span class="inline-link">Commercial register</span><span>/</span><span class="current">Q-2027-0040</span></div>
      ${pageHeadActions("Quotation Q-2027-0040", "Version 1 · Accepted · LifeCare Diagnostics", U.pill("success", "Accepted", "check") + ' <span class="id-chip">PO-2027-0017 · Approved</span>')}
      <div class="case-grid">
        <div class="case-main">
          ${U.panel("Quotation summary", "", U.kv([
            ["Centre", "LifeCare Diagnostics"],
            ["Ticket", '<span class="inline-link mono">TKT-2027-0041</span>'],
            ["Total", '<span class="mono">₹2,15,000.00</span>'],
            ["Purchase order", "PO-2027-0017 · Approved · ₹2,15,000.00"],
            ["Status", U.pill("success", "Accepted", "check") + " " + U.pill("success", "PO approved", "check")]
          ], "two-col"))}
          ${U.panel("Parts releases", "1 approved release", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact"><thead><tr><th>Release</th><th>Material</th><th class="num">Qty</th><th>Status</th><th>Action</th></tr></thead><tbody><tr><td class="mono">REL-2027-0011</td><td><span class="cell-main">Cooling Fan Assembly</span><span class="cell-sub mono">MAT-XR-014</span></td><td class="num mono">1 pc</td><td>${U.pill("success", "Approved", "check")}</td><td><span class="row-action row-action-danger">Reverse release</span></td></tr></tbody></table></div>`)}
        </div>
        <aside class="case-side">
          ${U.panel("Release parts", "Inventory / System admin action", `
            <div class="field"><label>Purchase order</label><select><option>PO-2027-0017 · Approved · ₹2,15,000.00</option></select></div>
            <div class="line-item"><div class="line-item-head"><span><strong>Cooling Fan Assembly</strong> <span class="mono muted">MAT-XR-014</span></span></div><div class="line-grid"><div class="field" style="margin:0"><label>Material</label><input type="text" value="Cooling Fan Assembly" readonly></div><div class="field" style="margin:0"><label>Qty</label><input type="number" value="1"></div><div class="field" style="margin:0"><label>Unit</label><input type="text" value="pc" readonly></div></div></div>
            <div class="decision-actions">${U.btn("Release parts", "btn-primary", "inventory")}</div>
            <div class="callout callout-warn"><strong>Release deducts stock immediately</strong><p>Releasing parts updates stock and creates an audit record. Reverse release creates a compensating record — the original release is never deleted. Only inventory users and system admins can release or reverse.</p></div>
          `)}
          ${U.panel("Release policy", "", '<p class="panel-note">Releases require an accepted quotation and an approved PO; where no approved PO exists, only an authorised exception with a required reason is allowed. Existing server rules and masking apply.</p>')}
        </aside>
      </div>`;
    return appPage({ role: "system_admin", persona: "neha", active: "commercial", crumb: '<span>Work</span><span class="sep">/</span><span class="current">Commercial register</span><span class="sep">/</span><span class="current">Q-2027-0040</span>', body: body, badges: { commercialApprovals: 1, queue: 2, tickets: 1, inventory: 3, modelReview: 1, notifications: "dot" } });
  }

  function financeExportScreen() {
    var body = `
      ${pageHeadActions("Finance export", "Manual handoff of commercial facts for finance entry. Amounts stay in paise as recorded in Anita; no invoice data is created here.", U.btn("Download CSV", "", "external") + " " + U.btn("Download JSON", "", "external"))}
      <div class="banner banner-info">${U.icon("info", 14)}<span>Read-only export for finance hand-off. Totals and maskings follow your role; this page does not create invoices or post to accounting.</span></div>
      <div class="case-grid">
        <div class="case-main">
          ${U.panel("Audience and scope", "", U.kv([
            ["Prepared for", "Accounts / finance team"],
            ["Scope", "Commercial facts: quotations, purchase orders, releases, delivery events"],
            ["Currency", "INR amounts in paise as recorded (no recalculation)"],
            ["Masking", "Applied by role — same as the commercial register"]
          ], "two-col"))}
          ${U.panel("Handoff window", "Choose a date range", `
            <div class="form-grid-3">
              <div class="field"><label>From (inclusive)</label><input type="text" value="01 Jan 2027"></div>
              <div class="field"><label>To (inclusive)</label><input type="text" value="31 Jan 2027"></div>
              <div class="field"><label>&nbsp;</label><div>${U.btn("Apply window", "btn-primary")}</div></div>
            </div>
            <div class="callout"><strong>All-dates scope</strong><p>Downloads below cover the selected handoff window. Leave the window unset only when finance explicitly confirms an all-dates handoff.</p></div>
            <div class="decision-actions">${U.btn("Download CSV", "btn-primary", "external")}${U.btn("Download JSON", "", "external")}</div>
          `)}
        </div>
        <aside class="case-side">
          ${U.panel("Export summary", "Sample window", `<div class="summary-line"><span>Quotations</span><strong>3</strong></div><div class="summary-line"><span>Purchase orders</span><strong>2</strong></div><div class="summary-line"><span>Parts releases</span><strong>1</strong></div><div class="summary-line"><span>Delivery events</span><strong>4</strong></div><div class="callout"><strong>CSV carries record_type</strong><p>quotation / purchase_order / release / delivery_event — one file for finance entry.</p></div>`)}
          ${U.panel("Outbox monitor", "System admin only", '<p class="panel-note">Delivery monitor and failed-notification retry appear only for System admin roles. Accounts users see the export only.</p>')}
        </aside>
      </div>`;
    return appPage({ active: "commercial-approvals", crumb: '<span>Commercial</span><span class="sep">/</span><span class="current">Finance export</span>', body: body, badges: { commercialApprovals: 2, notifications: "dot" } });
  }

  function approvalSheet() {
    var checks = [
      "<strong>Approval inbox:</strong> checkboxes + bulk bar (Approve / Reject selected) and row actions; PO mismatch or exception steps never bulk-approve and open individually with an exception reason.",
      "<strong>Bulk approve:</strong> confirmation lists each step, optional shared approval note; per-item result, partial-failure handling (failed stays with reason + Retry).",
      "<strong>Commercial register:</strong> existing search + filters, KPI summary, quotation version/PDF badges, PO link, status and value columns.",
      "<strong>Quotation form &amp; detail:</strong> context fields, service vs material line items, right-aligned money, server-calculated GST/totals, clear lifecycle actions.",
      "<strong>PO review:</strong> mismatch warning with required exception reason; draft edit/approve actions preserved.",
      "<strong>Parts release &amp; finance export:</strong> accepted quotation + approved PO for releases; reverse creates compensating record; finance export window + CSV/JSON clearly read-only.",
      "<strong>Where is it pending (new):</strong> after submitting a quotation or PO, the approval chain names the step (for example Step 1 of 1 · Accounts user approval), the current holder role and sample approver, time in the step, next step after approval, and who to contact if urgent. Approval inbox cards already show step X of Y; partial-failure messages name the concrete reason.",
      "<strong>Approver data rule (A24 — UX decided):</strong> show the named approver + role when available; otherwise show the role queue. Chain step and approver role already exist in ApprovalChainOut; dev team decides how to supply a display name/contact.",
    ];
    return `<div class="site-page"><div class="approval-sheet">
      <div class="approval-hero"><span class="eyebrow">Flow 07 · Commercial</span>
        <h1>Approval summary — commercial</h1>
        <p>Please confirm these design decisions for Kavita Rao (Accounts user), reporting managers approving commercial steps, and System admin users handling releases.</p></div>
      <div class="approval-body">
        <div class="approval-grid">
          <div class="approval-card"><h3>${U.icon("check", 13)} Design to approve</h3>
            <ul class="check-list">${checks.map(function (c) { return '<li><span class="check-box"></span><span>' + c + "</span></li>"; }).join("")}</ul></div>
          <div>
            <div class="approval-card" style="margin-bottom:10px"><h3>${U.icon("shield", 13)} Decisions needed from Product Owner</h3>
              <div class="decision-row"><strong>Bulk commercial approvals (A23)</strong><span>New pattern from Materials feedback: select one or many approval inbox items. No bulk endpoint today — confirm server-action loop over existing single decision (no backend API change) or backend bulk endpoint. PO mismatch steps never bulk-approve.</span></div>
              <div class="decision-row"><strong>PO mismatch exception (D10)</strong><span>Confirm that a PO differing from the quotation total always requires an explicit exception reason and cannot be bulk-approved.</span></div>
              <div class="decision-row"><strong>Status labels &amp; colours (D1)</strong><span>Confirm tone mapping for Draft, Pending approval, Issued, Accepted, Rejected, PO Draft/Approved, release Approved/Reversed.</span></div>
              <div class="decision-row"><strong>Sorting &amp; filtering (A14)</strong><span>Register supports existing filters; extra sort columns need backend contract approval — mockup does not fake sort.</span></div>
              <div class="decision-row"><strong>Pending approver display (A24 — UX decided)</strong><span>UX rule: show the named approver and role when the system knows an assigned or eligible approver; otherwise show the role queue. Never show a bare “Pending”. Dev team decides how to supply and map the approver data.</span></div>
            </div>
            <div class="approval-card"><h3>${U.icon("info", 13)} Scope check</h3><p class="field-hint" style="margin:0">No new routes, fields, calculations or permissions. Server pricing/GST/split, role masking, PO mismatch block, release stock deduction and finance export masking are preserved. Account-only and inventory release role boundaries unchanged.</p></div>
          </div>
        </div>
        <div class="approval-card" style="margin-top:12px"><h3>${U.icon("edit", 13)} Sign-off / changes requested</h3>
          <div class="signoff-grid"><div><div class="signoff-line"></div><div class="signoff-label">Approved / changes requested by</div></div><div><div class="signoff-line"></div><div class="signoff-label">Role</div></div><div><div class="signoff-line"></div><div class="signoff-label">Date</div></div></div>
          <div style="margin-top:8px"><div class="signoff-line"></div><div class="signoff-label">Comments / changes requested</div></div>
          <div class="print-note">${U.icon("printer", 12)} Use Print / Save PDF to share comments. Feedback log: flow-07-commercial/feedback.md.</div></div>
      </div>
    </div></div>`;
  }

  window.ANITA_FLOW = {
    id: "flow-07-commercial",
    shortTitle: "Commercial",
    title: "Flow 07 — Commercial",
    persona: "kavita",
    personasNote: "SAMPLE DATA: fictional quotations, POs and amounts — design mockup only, nothing is saved.",
    steps: [
      {
        id: "cover", shortTitle: "Overview", title: "Commercial — quotation to PO, release and finance hand-off", route: "Flow overview", chapter: "Overview", persona: "kavita",
        screen: `<div class="site-page"><div class="cover">
          <div class="cover-top"><span class="eyebrow">Flow 07 · Commercial</span>
            <h1>Approve commercial steps faster — with pricing, approvals and releases under control</h1>
            <p class="cover-sub">How Kavita Rao (Accounts user) works through the commercial approval inbox individually or in bulk, reviews the register and quotation detail, handles PO mismatches with an exception reason, and hands off finance exports.</p>
            <div class="cover-personas">
              <div class="cover-persona">${U.avatar("kavita")}<div><strong>Kavita Rao</strong><span>Accounts user · approvals, register, finance export</span></div></div>
              <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
              <div class="cover-persona">${U.icon("commercial", 18)}<div><strong>Quotation &amp; PO</strong><span>Server-priced, versioned</span></div></div>
              <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
              <div class="cover-persona">${U.icon("inventory", 18)}<div><strong>Parts release</strong><span>Inventory / System admin</span></div></div>
              <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
              <div class="cover-persona">${U.icon("chart", 18)}<div><strong>Finance export</strong><span>Read-only CSV / JSON handoff</span></div></div>
            </div></div>
          <div class="cover-body">
            <div class="cover-section-label">The journey you are approving</div>
            <div class="journey-grid">
              <div class="journey-card"><span class="j-num">1</span><h3>Approval inbox</h3><p>Steps waiting on you in chain order — selectable for bulk approve/reject; mismatches open individually.</p></div>
              <div class="journey-card"><span class="j-num">2</span><h3>Commercial register</h3><p>KPI summary, filters, quotation values, linked PO and status badges with clear version/PDF context.</p></div>
              <div class="journey-card"><span class="j-num">3</span><h3>New quotation</h3><p>Context fields and service/material lines with server-calculated GST and totals.</p></div>
              <div class="journey-card"><span class="j-num">4</span><h3>Quotation detail</h3><p>Lines, GST split, totals, lifecycle actions, approval chain and linked PO.</p></div>
              <div class="journey-card"><span class="j-num">5</span><h3>PO mismatch &amp; release</h3><p>Exception reason required for mismatched PO; release deducts stock, reverse creates compensating record.</p></div>
              <div class="journey-card"><span class="j-num">6</span><h3>Finance export</h3><p>Windowed CSV/JSON hand-off with clear scope and masking — read-only, no invoice data created.</p></div>
            </div>
            <div class="cover-foot"><div><h4>What you are approving</h4><ul class="cover-list">
              <li>Approval inbox with checkboxes, bulk Approve / Reject and row actions — PO mismatch steps excluded from bulk approve.</li>
              <li>Readable commercial register with existing search/filters and no fake sorting.</li>
              <li>Quotation form/detail with service vs material lines, right-aligned money and server-calculated GST/totals.</li>
              <li>PO mismatch exception reason, release/reverse rules and finance export clarity.</li>
            </ul></div>
            <div class="cover-note"><span class="sample-tag">Sample data</span><br><br>Story: Q-2027-0042 (₹1,42,500 · Issued · Sunrise Diagnostic Centre) · Q-2027-0040 (₹2,15,000 · Accepted · LifeCare Diagnostics) · PO-2027-0018 mismatch ₹2,700.<br><br>Design mockup only — nothing is saved or connected to the live app.</div></div>
          </div>
        </div></div>`,
        see: "A one-page map of the commercial journey from approval inbox through quotation, PO, release and finance export.",
        do: "Read the journey and press Next to start with the approval inbox.",
        next: "Step 2 opens the commercial Approval inbox.",
        why: "Commercial steps are high-value and chain-dependent; batching routine approvals while protecting mismatches keeps finance accurate and speed high.",
        ask: "Does this cover the commercial flow you expect?",
        tech: "Grounded in /commercial, /commercial/approvals, /commercial/quotations/new, /commercial/quotations/[id], /commercial/finance-export and related components. No new routes."
      },
      {
        id: "inbox", shortTitle: "Approval inbox", title: "Approval inbox — approve one step or several clean steps", route: "/commercial/approvals", chapter: "Approvals", persona: "kavita",
        screen: inboxScreen({ selected: ["ap1", "ap2"] }),
        see: [
          "Page header <strong>Approval inbox</strong> with “3 actionable now” and subtitle explaining steps are in chain order.",
          "Three items waiting on Accounts: a quotation commercial approval, a PO approval that matches its quotation, and a PO whose value differs from its quotation.",
          "Clean items have checkboxes and Approve / Reject actions; the mismatch item shows <strong>Open to review</strong> and a warning — it cannot be bulk-approved.",
          "Two clean rows are selected, showing the bulk bar <strong>2 selected · Approve selected (2) · Reject selected (2) · Clear selection</strong>."
        ],
        do: "Tick clean approval items for a bulk decision, or use row Approve / Reject on one item. Open a mismatch item individually to record the required exception reason.",
        next: "Step 3 shows bulk approve confirmation; Step 4 shows the result; Step 8 shows the mismatch PO review.",
        why: "Accounts often clear several steps at once; separating mismatch and exception items protects pricing accuracy.",
        changed: "New: checkboxes, bulk bar and row actions on the existing inbox. Chain order, item details and the recently decided list are preserved; mismatch steps stay individual.",
        ask: "Is it clear that PO mismatch steps cannot be bulk-approved and must be opened to record an exception reason?",
        tech: "Grounded in commercial/approvals/page.tsx + ApprovalDecisionForm. Existing single decision endpoint only; bulk requires A23 approval (server-action loop or backend bulk endpoint)."
      },
      {
        id: "bulk-approve-confirm", shortTitle: "Bulk approve", title: "Bulk approve — confirm each selected commercial step", route: "/commercial/approvals", chapter: "Approvals", persona: "kavita",
        screen: '<div class="app-wrap">' + inboxScreen({ selected: ["ap1", "ap2"] }) + bulkApproveModal() + "</div>",
        see: "Dialog <strong>Approve 2 selected commercial steps?</strong> lists each quotation or PO with centre, value and approval step. Optional shared approval note; callout explains partial failure handling.",
        do: "Check the list, optionally add one approval note, then choose <strong>Approve 2 steps</strong> — or Cancel to change selection.",
        next: "Step 4 shows the per-step result and the updated inbox.",
        why: "Commercial approvals move money and commitments; users must confirm exactly which documents they approve.",
        changed: "New bulk confirmation dialog. Mismatch or exception items are never included; each approval still follows chain order and role checks.",
        ask: "Is one optional shared approval note right for bulk approval?",
        tech: "Each step still follows existing approval rules (role, chain sequence, delegation, idempotency, audit). Bulk A23 approval needed; no API changes before approval."
      },
      {
        id: "bulk-approve-result", shortTitle: "Bulk result", title: "Bulk approve result — each step outcome is explicit", route: "/commercial/approvals?bulk=approved", chapter: "Approvals", persona: "kavita",
        screen: inboxResultScreen(),
        see: [
          "Banner: <strong>2 of 2 commercial steps approved.</strong>",
          "Result panel lists each step and what happens next: quotation → inventory stock verification; PO → parts can be released against it.",
          "Inbox now shows only the mismatch PO-2027-0018 with 1 actionable now; a note explains failed steps stay with reason + Retry."
        ],
        do: "Review per-step outcomes, then open the mismatch PO to review and record the exception reason.",
        next: "Step 5 opens the commercial register; Step 8 shows the mismatch PO review.",
        why: "Bulk approvals must never hide partial failures or chain-order issues.",
        changed: "New result panel and banner; failures stay with reason + Retry; approved steps not reversed.",
        ask: "Is showing each step’s outcome and next stage clear enough for bulk approval?",
        tech: "Per-item results from A23 flow; existing error codes/chain sequence rules mapped per item; revalidate inbox and commercial pages."
      },
      {
        id: "register", shortTitle: "Register", title: "Commercial register — values, status and linked PO at a glance", route: "/commercial", chapter: "Register & quotation", persona: "kavita",
        screen: registerScreen(),
        see: [
          "KPI cards summarise quotations in scope, total quotation value, accepted value and linked PO value.",
          "Search and filters: quotation status, PO status, centre. Existing filters are preserved; extra sort APIs are not faked (A14).",
          "Rows show quotation number with version + PDF status badges, centre + ticket link, value (right-aligned), linked PO and status."
        ],
        do: "Use the KPI cards for a quick pulse, filter to a centre/status, then open a quotation to review, issue, send or manage its PO.",
        next: "Step 6 shows the New quotation form; Step 7 shows quotation detail.",
        why: "Accounts needs a trustworthy overview of what is quoted, accepted and linked to POs without opening each record.",
        changed: "KPI cards and clearer value/PO columns; version and PDF badges grouped under the quotation; status pills with icons. Existing search, filters and cursor paging preserved.",
        ask: "Are the four KPI cards the right headline numbers for the register?",
        tech: "commercial/page.tsx: existing filters q, status, po_status, centre, cursor, badges, mismatch labels. Extra sorting needs backend A14 approval."
      },
      {
        id: "quotation-form", shortTitle: "New quotation", title: "New quotation — context and line items, server-priced", route: "/commercial/quotations/new", chapter: "Register & quotation", persona: "kavita",
        screen: quotationFormScreen(),
        see: [
          "Quotation context: Ticket*, Customer GSTIN, Valid until, Terms, Description and Contingency (outside GST base).",
          "Quotation lines: one Service line (from Services catalogue) and one Material line (from Materials), each with HSN/SAC, Qty, Unit, Rate ₹, Discount ₹, GST %; buttons Add material line / Add service line.",
          "Side panel: Draft totals shown as server-calculated (Taxable ₹1,20,000.00, GST ₹21,600.00, Contingency ₹900.00, Grand total ₹1,42,500.00), a server-authoritative pricing note, and an “After you submit: where it goes” card showing each approval step and current holder."
        ],
        do: "Pick the ticket and context, add service and material lines, check the draft totals, then choose <strong>Create draft quotation</strong>.",
        next: "Step 7 shows the saved quotation detail with lines, GST split and lifecycle actions.",
        why: "Quotation lines mix services and parts; grouping them clearly and showing the server totals prevents pricing mistakes.",
        changed: "Line items clearly labelled Service vs Material with aligned money columns; contingency shown outside GST base; totals explicitly marked server-calculated; after-submit card explains where the quotation goes for approval and who holds each step. Existing fields, validation and actions preserved.",
        ask: "Is the Service vs Material line distinction and the server-pricing note clear enough?",
        tech: "QuotationForm/QuotationPickerField existing fields (ticket, gstin, valid_until, terms, description, contingency, lines with kind/service/material/hsn/qty/unit/rate/discount/gst). GST/totals server-calculated — UI never calculates tax."
      },
      {
        id: "quotation-detail", shortTitle: "Quotation detail", title: "Quotation detail — lines, GST split, actions and approval chain", route: "/commercial/quotations/Q-2027-0042", chapter: "Register & quotation", persona: "kavita",
        screen: quotationDetailScreen(),
        see: [
          "Header: Quotation Q-2027-0042 · Version 1 · Issued with status and PDF-ready chips.",
          "Main: Quotation lines (Service + Material, right-aligned rates/discount/GST/line totals) and GST split & totals (Taxable, CGST, SGST, Total GST, Contingency, Grand total).",
          "Right: Quotation actions (Download PDF, Send signed link, Amend to new version), approval chain (commercial approval + inventory stock verification + issued — pending steps show current holder and waiting time), linked PO summary and delivery history."
        ],
        do: "Review the lines and totals, then use the lifecycle action appropriate to the current status (download, send signed link, amend). Open PO review when a purchase order is linked.",
        next: "Step 8 shows the mismatch PO review; Step 9 shows parts releases for an accepted quotation.",
        why: "One detail view shows what is being charged, who approved it and what can happen next — with server-calculated totals trusted.",
        changed: "Clearer line table, grouped totals box, status-aware action grouping and approval chain timeline that names step, holder and next action while pending. Existing pricing/masking/actions and version history preserved.",
        ask: "Are the quotation actions and approval chain easy to understand for a non-finance reviewer?",
        tech: "commercial/quotations/[id]/page.tsx panels: Quotation summary, context, actions (QuotationLifecycleActions), lines, GST split/totals, approval chain, PO, delivery history, parts releases. No API change."
      },
      {
        id: "po-review", shortTitle: "PO mismatch", title: "Purchase order with a value mismatch — exception reason required", route: "/commercial/quotations/Q-2027-0042#purchase-order", chapter: "Purchase order", persona: "kavita",
        screen: poReviewScreen(),
        see: [
          "Header: Purchase order PO-2027-0018 · Draft · linked to quotation Q-2027-0042.",
          "PO details show PO value ₹1,39,800.00 vs quotation total ₹1,42,500.00 — difference −₹2,700.00 clearly flagged.",
          "Approval panel requires an exception reason: “Customer negotiated a 2% discount on the maintenance service; approved by the service manager.” Approve PO stays unavailable without it.",
          "PO approval chain shows Waiting on Accounts user · Step 1 of 1 · sample approver Kavita Rao · 5 h in this step · what happens after approval · who to contact if urgent."
        ],
        do: "Check the PO lines and attachment, read the difference, write the exception reason, then Approve PO (or Save PO changes / Cancel).",
        next: "Approving the PO enables parts release against it (Step 9).",
        why: "Mismatched POs are a financial control point; requiring an explicit exception reason keeps the approval auditable.",
        changed: "Difference presented prominently with a required exception reason field; PO pending-status card names step, holder, waiting time and next step; draft PO form/edit controls grouped. Existing PO approval/block rules preserved.",
        ask: "Is the mismatch warning and required exception reason clear for an accounts approver?",
        tech: "PurchaseOrderApproveForm existing mismatch logic + exception reason; PO value mismatch blocks approval without reason. Mismatch steps excluded from inbox bulk approve."
      },
      {
        id: "releases", shortTitle: "Parts release", title: "Release parts against an approved PO — stock deducts, reverse compensates", route: "/commercial/quotations/Q-2027-0040#releases", chapter: "Purchase order", persona: "neha",
        role: "system_admin",
        screen: releaseScreen(),
        see: [
          "Quotation Q-2027-0040 is Accepted with approved PO-2027-0017.",
          "Parts releases table shows REL-2027-0011 · Cooling Fan Assembly × 1 pc · Approved with a Reverse release action.",
          "Release parts panel: choose approved PO, add material and quantity, and press Release parts. A warning explains stock deducts immediately and reverse creates a compensating record."
        ],
        do: "As a System admin (or inventory user with access), release parts against the approved PO, or reverse an approved release when needed.",
        next: "Releases appear in the finance export hand-off (Step 10).",
        why: "Releases connect commercial approvals to physical stock; clear warnings and reversal records prevent silent stock errors.",
        changed: "Release and reverse actions grouped with clear consequences; existing rules preserved (accepted quotation + approved PO or authorised exception with reason; release deducts stock atomically; reverse creates a compensating record).",
        ask: "Are release and reverse consequences clear enough before an inventory user clicks them?",
        tech: "ReleasePanel existing rules: canRelease = inventory_user/system_admin; release deducts stock; exception requires reason without approved PO; reverse creates compensating record. No API change."
      },
      {
        id: "finance-export", shortTitle: "Finance export", title: "Finance export — windowed, read-only hand-off to finance", route: "/commercial/finance-export", chapter: "Finance hand-off", persona: "kavita",
        screen: financeExportScreen(),
        see: [
          "Page header <strong>Finance export</strong> with Download CSV / Download JSON actions and subtitle stating amounts stay in paise, no invoice data is created.",
          "Audience and scope panel and Handoff window (From inclusive / To inclusive) with Apply window and downloads.",
          "Export summary panel lists counts by record type (quotations, purchase orders, parts releases, delivery events) and notes CSV carries record_type."
        ],
        do: "Choose the date window finance asked for, apply the window, and download CSV or JSON. Leave dates blank only when finance confirms all-dates scope.",
        next: "Step 11 summarises decisions for approval.",
        why: "Finance needs a predictable, clearly scoped export file without confusing it with invoice creation or accounting posting.",
        changed: "Scope, window and export summary grouped clearly; read-only nature and paise amounts stated up-front; masking follows role rules. Existing export routes and queries unchanged.",
        ask: "Is the export wording clear that this is a manual hand-off and not invoice data?",
        tech: "FinanceExportPage: /commercial/finance-export, existing window validation, CSV/JSON links; outbox monitor only for system_admin. Masking/roles unchanged."
      },
      {
        id: "approval", shortTitle: "Approval", title: "Approval summary & questions", route: "Approval summary", chapter: "Approve the flow", persona: "kavita",
        screen: approvalSheet(),
        see: "A printable summary of eight design points and the product decisions for commercial.",
        do: "Use Print / Save PDF or record comments in flow-07-commercial/feedback.md.",
        next: "Once approved, the approval inbox single + bulk pattern is confirmed across Materials, Centre approvals, Service tickets and Commercial.",
        why: "Approving the flow avoids rework and keeps commercial screens consistent with the rest of the console.",
        ask: "Do you approve Flow 07 as shown, or what should change?",
        tech: "No implementation before sign-off. Bulk inbox actions need A23 approval; PO mismatch exception rule, status colours and sorting A14 remain decisions."
      }
    ]
  };
})();

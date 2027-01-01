/* Flow 16 — Reports, audit, notifications & import results (clickable mockup). SAMPLE DATA only. */
(function () {
  "use strict";
  var U = window.MockUI;

  function crumb(path) {
    return path.split(" / ").map(function (p, i, arr) { return i === arr.length - 1 ? '<span class="current">' + p + "</span>" : "<span>" + p + "</span>"; }).join('<span class="sep">/</span>');
  }
  function page(active, path, body, opts) {
    opts = opts || {};
    return U.webApp({ role: opts.role || "reporting_manager", persona: opts.persona || "arjun", active: active, crumb: crumb(path), badges: opts.badges, body: body });
  }
  function field(label, control, hint, req, opt) {
    return '<div class="field"><label>' + label + (req ? ' <span class="req">*</span>' : "") + (opt ? ' <span class="opt">' + opt + "</span>" : "") + "</label>" + control + (hint ? '<span class="field-hint">' + hint + "</span>" : "") + "</div>";
  }

  function coverScreen() {
    return `<div class="site-page"><div class="cover">
      <div class="cover-top"><span class="eyebrow">Flow 16 · Reports, audit, notifications &amp; import results</span>
        <h1>Trust the numbers, follow the trail, deliver the notices and finish the import</h1>
        <p class="cover-sub">How Arjun Deshmukh (Reporting manager), Neha Kulkarni (System admin) and Meera Iyer (Master data admin) read Visits and Materials reports with CSV/JSON exports, inspect the role-masked audit trail, manage notifications and retry failed deliveries, and complete a clean bulk import through to row-level results.</p>
        <div class="cover-personas">
          <div class="cover-persona">${U.avatar("arjun")}<div><strong>Arjun Deshmukh</strong><span>Reporting manager · reports &amp; export</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.avatar("neha")}<div><strong>Neha Kulkarni</strong><span>System admin · audit &amp; delivery monitor</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.avatar("meera")}<div><strong>Meera Iyer</strong><span>Master data admin · bulk import result</span></div></div>
        </div></div>
      <div class="cover-body">
        <div class="cover-section-label">The insight &amp; data-operations journey you are approving</div>
        <div class="journey-grid">
          <div class="journey-card"><span class="j-num">1</span><h3>Visits report</h3><p>Existing filters, role/team scope, date basis note and CSV/JSON export.</p></div>
          <div class="journey-card"><span class="j-num">2</span><h3>Materials report</h3><p>Transaction-type and status filters, material usage/stock-movement rows and export.</p></div>
          <div class="journey-card"><span class="j-num">3</span><h3>Export result &amp; limits</h3><p>Export downloaded/generated feedback; caps (500 report rows / 10,000 export rows) and error reason + retry.</p></div>
          <div class="journey-card"><span class="j-num">4</span><h3>Audit trail</h3><p>Read-only, role-masked events with filters, entity detail and CSV export.</p></div>
          <div class="journey-card"><span class="j-num">5</span><h3>Notifications &amp; delivery monitor</h3><p>Inbox unread icon + label, read/dismiss/restore; System admin delivery monitor shows failed notification and Retry.</p></div>
          <div class="journey-card"><span class="j-num">6</span><h3>Bulk import success</h3><p>Clean dry run enables Confirm import; result lists created records and row-level failures with nothing skipped silently.</p></div>
        </div>
        <div class="cover-foot"><div><h4>What you are approving</h4><ul class="cover-list">
          <li>Reports tabs Visits and Materials with existing filters, columns and export actions; caps and CSV/JSON-only stated honestly.</li>
          <li>Export feedback and failure reason (What happened → Why → What to do) with filters kept.</li>
          <li>Audit read-only table with filters, entity detail and export; role masking preserved.</li>
          <li>Notifications inbox actions + System-admin-only delivery monitor with failed count and retry; Bulk import confirm → result with created rows and row-level failures.</li>
        </ul></div>
        <div class="cover-note"><span class="sample-tag">Sample data</span><br><br>People: Arjun Deshmukh (Reporting manager) · Neha Kulkarni (System admin) · Meera Iyer (Master data admin).<br><br>Design mockup only — nothing is exported, sent or imported.</div></div>
      </div>
    </div></div>`;
  }

  function reportsVisitsScreen() {
    var rows = [
      ["TKT-2027-0042", "Sunrise Diagnostic Centre", "Pune", "Preventive maintenance — X-ray suite", "Rohan Mehta", "Completed", "28 Dec 2026"],
      ["TKT-2027-0043", "Metro Diagnostics Andheri", "Mumbai", "Probe calibration", "Rohan Mehta", "Approved", "27 Dec 2026"],
      ["TKT-2027-0041", "LifeCare Diagnostics", "Nagpur", "Cooling fan replacement", "Rohan Mehta", "In progress", "26 Dec 2026"],
      ["TKT-2027-0038", "Sunrise Diagnostic Centre", "Pune", "Tube fuse replacement", "Rohan Mehta", "Completed", "24 Dec 2026"]
    ].map(function (r) {
      return `<tr><td class="mono">${r[0]}</td><td><span class="cell-main">${r[1]}</span><span class="cell-sub">${r[2]}</span></td><td>${r[3]}</td><td>${r[4]}</td><td>${U.pill(r[5] === "Completed" ? "success" : r[5] === "Approved" ? "info" : "warning", r[5], r[5] === "In progress" ? "clock" : "check")}</td><td>${r[6]}</td></tr>`;
    }).join("");
    var body = `
      ${U.pageHead("Reports", "Visits and material usage for the selected period. Date basis is the ticket/transaction creation date.", "")}
      <div class="banner banner-info">${U.icon("info", 14)}<span><strong>Visits scope:</strong> tickets for your team and centres you manage. Dates filter by UTC calendar day; displays are in IST. Exports follow the same scope and filters (CSV / JSON, capped at 10,000 rows).</span></div>
      ${U.panel("Report", "4 rows · newest first", `<div class="tab-row"><span class="tab active">Visits</span><span class="tab">Materials</span></div><div class="filters"><div class="filter-field"><label>From date</label><input type="text" value="01 Dec 2026"></div><div class="filter-field"><label>To date</label><input type="text" value="01 Jan 2027"></div><div class="filter-field"><label>District</label><select><option>All districts</option><option>Pune</option><option>Mumbai</option><option>Nagpur</option></select></div><div class="filter-field"><label>Status</label><select><option>All statuses</option><option>Completed</option><option>In progress</option></select></div><div class="filters-actions">${U.btn("Apply filters", "btn-primary")}${U.btn("Clear")}${U.btn("Export CSV", "", "external")}${U.btn("Export JSON", "", "external")}</div></div><div class="table-wrap" style="margin:-4px -13px 0"><table class="table table-compact"><thead><tr><th>Ticket</th><th>Centre</th><th>Service type</th><th>Engineer</th><th>Status</th><th>Completed</th></tr></thead><tbody>${rows}</tbody></table></div><div class="field-hint" style="margin-top:8px">On-screen report is capped at 500 rows; exports are capped at 10,000 rows and follow the same filters and role scope.</div>`)}`;
    return page("reports", "Insight / Reports", body, { badges: { queue: 2, tickets: 3, notifications: "dot" } });
  }

  function reportsMaterialsScreen() {
    var rows = [
      ["31 Dec 2026", "X-Ray Tube Fuse 5A", "MAT-XR-001", "Used", "2 pcs", "CENTRAL-STORE", "TKT-2027-0042", "Approved"],
      ["30 Dec 2026", "Cooling Fan Assembly", "MAT-XR-014", "Replaced", "1 pc", "CENTRAL-STORE", "TKT-2027-0041", "Approved"],
      ["29 Dec 2026", "Ultrasound Probe Gel", "MAT-US-014", "Used", "2 bottle", "KIT-ROHAN", "TKT-2027-0043", "Proposed"],
      ["28 Dec 2026", "Thermal Printer Paper Roll", "MAT-US-021", "Used", "1 roll", "KIT-ROHAN", "TKT-2027-0038", "Approved"]
    ].map(function (r) {
      return `<tr><td>${r[0]}</td><td><span class="cell-main">${r[1]}</span><span class="cell-sub mono">${r[2]}</span></td><td>${r[3]}</td><td class="num mono">${r[4]}</td><td>${r[5]}</td><td class="mono">${r[6]}</td><td>${U.pill(r[7] === "Approved" ? "success" : "warning", r[7], r[7] === "Approved" ? "check" : "clock")}</td></tr>`;
    }).join("");
    var body = `
      ${U.pageHead("Reports", "Material usage and stock movements for the selected period. Date basis is the transaction creation date.", "")}
      <div class="banner banner-info">${U.icon("info", 14)}<span><strong>Materials scope:</strong> visible movements according to your role (Inventory users see all materials; managers see their team/centre scope). Exports follow the same filters and scope (CSV / JSON only — no PDF or Excel).</span></div>
      ${U.panel("Material usage report", "4 rows · newest first", `<div class="tab-row"><span class="tab">Visits</span><span class="tab active">Materials</span></div><div class="filters"><div class="filter-field"><label>From date</label><input type="text" value="01 Dec 2026"></div><div class="filter-field"><label>To date</label><input type="text" value="01 Jan 2027"></div><div class="filter-field"><label>Transaction type</label><select><option>All types</option><option>Used</option><option>Replaced</option><option>Returned</option><option>Damaged</option></select></div><div class="filter-field"><label>Status</label><select><option>All statuses</option><option>Approved</option><option>Proposed</option><option>Rejected</option></select></div><div class="filters-actions">${U.btn("Apply filters", "btn-primary")}${U.btn("Clear")}${U.btn("Export CSV", "", "external")}${U.btn("Export JSON", "", "external")}</div></div><div class="table-wrap" style="margin:-4px -13px 0"><table class="table table-compact"><thead><tr><th>Date</th><th>Material</th><th>Transaction type</th><th class="num">Qty</th><th>Location</th><th>Ticket</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table></div><div class="field-hint" style="margin-top:8px">4 rows match these filters · on-screen cap 500 rows · export cap 10,000 rows. Reports and exports are audited.</div>`)}`;
    return page("reports", "Insight / Reports", body, { badges: { queue: 2, tickets: 3, notifications: "dot" } });
  }

  function exportResultScreen() {
    var body = `
      ${U.pageHead("Reports", "Material usage and stock movements for the selected period.", "")}
      <div class="banner banner-ok">${U.icon("check", 14)}<span><strong>Export ready — Materials_2026-12-01_to_2027-01-01.csv.</strong> 4 rows · CSV · filters applied: From 01 Dec 2026, To 01 Jan 2027, Transaction type All, Status All. The export follows the same role scope as the report.</span></div>
      <div class="split-2">
        <div>
          ${U.panel("Export format &amp; limits", "CSV / JSON only", U.kv([
            ["Selected format", "CSV (comma-separated)"],
            ["Rows in this export", "4 rows"],
            ["Row cap", "10,000 rows (server-enforced)"],
            ["On-screen report cap", "500 rows"],
            ["PDF / Excel", "Not offered — CSV or JSON only"],
            ["Audit", "Export recorded in audit trail with filters and actor"]
          ], "one-col kv-small"))}
          ${U.panel("What happens if export fails", "Error pattern", U.pendingBox({
            warn: true,
            title: "Export couldn’t be prepared",
            stage: "What happened → Why → What to do",
            rows: [
              ["What happened", "No file was downloaded; filters kept on screen"],
              ["Why", "Example: server did not respond within the export limit"],
              ["What to do", "Tap Export CSV again; if it repeats, narrow the date range or contact support"],
              ["Reference", "Report / Materials · 01 Dec 2026 – 01 Jan 2027"]
            ],
            note: "Errors follow the A24 standard; no partial or corrupt file is downloaded silently."
          }))}
        </div>
        <aside class="case-side">
          ${U.panel("Export scope", "Same as report", '<p class="panel-note">Exports follow the same role/team/centre scope and filters as the report. Changing a filter after downloading requires a new export.</p>')}
          ${U.panel("Next steps", "", '<div class="decision-actions">' + U.btn("Back to report", "btn-primary", "arrowLeft") + U.btn("Open audit trail") + "</div>")}
        </aside>
      </div>`;
    return page("reports", "Insight / Reports / Export ready", body, { badges: { queue: 2, tickets: 3, notifications: "dot" } });
  }

  function auditScreen() {
    var rows = [
      ["01 Jan 2027, 12:20 IST", "Priya Nair", "Inventory user", "Material updated", "X-Ray Tube Fuse 5A · MAT-XR-001", "Sale price ₹1,200 → ₹1,250"],
      ["01 Jan 2027, 12:00 IST", "Kavita Rao", "Accounts user", "Quotation issued", "Q-2027-0042", "Version 1 issued"],
      ["01 Jan 2027, 11:20 IST", "Kavita Rao", "Accounts user", "Commercial approval", "Q-2027-0042", "Accounts user approved"],
      ["01 Jan 2027, 10:20 IST", "Priya Nair", "Inventory user", "Transfer received", "TR-2027-0008", "2 lines received at KIT-ROHAN"],
      ["01 Jan 2027, 09:13 IST", "Rohan Mehta", "Field engineer", "Change request created", "CR-1001", "New centre proposal"]
    ].map(function (r) {
      return `<tr><td>${r[0]}</td><td><span class="cell-main">${r[1]}</span><span class="cell-sub">${r[2]}</span></td><td>${r[3]}</td><td class="mono">${r[4]}</td><td>${r[5]}</td><td><span class="row-action">View</span></td></tr>`;
    }).join("");
    var body = `
      ${U.pageHead("Audit", "Read-only, role-masked audit trail across permitted entities.", U.btn("Export CSV", "", "external"))}
      <div class="banner banner-info">${U.icon("info", 14)}<span><strong>Read-only trail:</strong> events are never edited or deleted from the console. Sensitive values are masked according to your role; opening an entity shows only what you are allowed to see.</span></div>
      ${U.panel("Audit events", "5 events · newest first", `<div class="filters"><div class="filter-field grow"><label>Search</label><div class="input-with-icon">${U.icon("search", 13)}<input type="search" placeholder="Entity, actor or action"></div></div><div class="filter-field" style="max-width:160px"><label>Entity type</label><select><option>All entities</option><option>Equipment / material</option><option>Quotation</option><option>Centre request</option><option>User</option></select></div><div class="filter-field" style="max-width:150px"><label>From</label><input type="text" value="01 Jan 2027"></div><div class="filters-actions">${U.btn("Apply filters", "btn-primary")}${U.btn("Clear")}</div></div><div class="table-wrap" style="margin:-4px -13px 0"><table class="table table-compact"><thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Entity</th><th>Summary</th><th></th></tr></thead><tbody>${rows}</tbody></table></div><div class="field-hint" style="margin-top:8px">Showing 5 of 1,248 events · cursor paging preserves filters · export follows current role scope.</div>`)}`;
    return page("audit", "Insight / Audit", body, { role: "system_admin", persona: "neha", badges: { queue: 2, tickets: 1, commercialApprovals: 1, inventory: 3, modelReview: 1, notifications: "dot" } });
  }

  function notificationsScreen() {
    var list = [
      ["New centre request waiting", "Rohan Mehta submitted Sunrise Diagnostic Centre (new centre) for approval.", "2 h ago", "Centre approvals", true],
      ["Quotation accepted", "Customer accepted Q-2027-0040 · LifeCare Diagnostics.", "5 h ago", "Commercial", false],
      ["Ticket returned", "TKT-2027-0042 returned for correction — manager note added.", "1 d ago", "Service tickets", false]
    ].map(function (n) {
      return `<div class="list-card" style="${n[4] ? "border-left:3px solid var(--teal);background:var(--teal-tint)" : ""}"><div class="list-card-head"><div><div class="list-card-title">${n[4] ? U.icon("bell", 12) + " <span style=\"font-size:12px;color:var(--teal);font-weight:750\">UNREAD</span> · " : ""}${n[0]}</div><div class="list-card-sub">${n[1]}</div></div><span class="field-hint" style="white-space:nowrap">${n[2]}</span></div><div class="list-card-head" style="margin-top:6px"><span class="tag">${n[3]}</span><span class="row-actions"><span class="row-action">Mark read</span><span class="row-action">Dismiss</span></span></div></div>`;
    }).join("");
    var delivery = `<div class="card-list">
      <div class="list-card" style="border-color:#ecc5c2;background:#fffafa"><div class="list-card-head"><div><div class="list-card-title">Verification code delivery — failed</div><div class="list-card-sub">Ticket TKT-2027-0042 · recipient masked · attempt 1 of 5 · failed at 10:02 IST · <strong>Why:</strong> provider did not confirm delivery.</div></div>${U.pill("danger", "Failed", "alert")}</div><div class="list-card-head" style="margin-top:6px"><span class="cell-sub">Retry resends the same verification event; no new code is generated.</span><span class="row-actions"><span class="row-action">Retry delivery</span><span class="row-action">View ticket</span></span></div></div>
      <div class="list-card"><div class="list-card-head"><div><div class="list-card-title">Approval notification — delivered</div><div class="list-card-sub">Centre request CR-1001 · delivered 09:14 IST</div></div>${U.pill("success", "Delivered", "check")}</div></div>
      <div class="list-card"><div class="list-card-head"><div><div class="list-card-title">Quotation accepted notification — queued</div><div class="list-card-sub">Q-2027-0040 · queued for next delivery attempt</div></div>${U.pill("warning", "Queued", "clock")}</div></div>
    </div>`;
    var body = `
      ${U.pageHead("Notifications", "Updates for your role. Unread items are marked with an icon and text, never colour alone.", "")}
      <div class="tab-row"><span class="tab">All <span class="count">3</span></span><span class="tab active">Unread <span class="count">1</span></span><span class="tab">Read</span><span class="tab">Delivery monitor</span></div>
      <div class="split-2">
        <div>${U.panel("Unread notifications", "1 unread · 3 total", '<div class="card-list">' + list + '</div><div class="field-hint" style="margin-top:8px">Mark read and Dismiss act on one item; dismissed items can be restored from the Read / All view where available.</div>')}</div>
        <aside class="case-side">
          ${U.panel("Delivery monitor", "System admin only", delivery + '<div class="field-hint" style="margin-top:8px">Delivery monitor and failed-notification retry are visible only to System admin roles; other roles never see this tab.</div>')}
          ${U.panel("About delivery failures", "", U.pendingBox({ warn: true, title: "Verification code delivery failed", stage: "What happened → Why → What to do", rows: [["What happened", "Code not delivered to owner’s phone"], ["Why", "Provider did not confirm delivery (recipient masked)"], ["What to do", "Tap Retry delivery or share the code securely with the owner"], ["Limit", "Maximum 5 attempts per verification request"]], note: "Failed delivery is shown to authorised roles only; recipient details stay masked." }))}
        </aside>
      </div>`;
    return page("notifications", "Insight / Notifications", body, { role: "system_admin", persona: "neha", badges: { queue: 2, tickets: 1, commercialApprovals: 1, inventory: 3, modelReview: 1, notifications: "dot" } });
  }

  function importCleanScreen() {
    var body = `
      ${U.pageHead("Bulk import", "Import materials and opening stock from CSV. Upload, dry run, confirm, then see results.", U.btn("Download template", "", "external"))}
      <div class="stepper-pills"><span class="stepper-pill done">✓ 1. Upload CSV</span><span class="stepper-pill done">✓ 2. Dry run — 0 errors</span><span class="stepper-pill active">3. Confirm import</span><span class="stepper-pill">4. Result</span></div>
      <div class="case-grid">
        <div class="case-main">
          ${U.panel("Dry run passed — ready to import", "materials-opening-stock-jan2027.csv · 42 rows", `<div class="priority-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:10px"><div class="stat-card stat-ok"><span class="stat-label">Total rows</span><span class="stat-value">42</span><span class="stat-hint">Parsed from file</span></div><div class="stat-card stat-ok"><span class="stat-label">Valid rows</span><span class="stat-value">42</span><span class="stat-hint">Ready to import</span></div><div class="stat-card"><span class="stat-label">Errors</span><span class="stat-value">0</span><span class="stat-hint">Nothing to fix</span></div></div><div class="banner banner-ok">${U.icon("check", 14)}<span><strong>Dry run clean — Confirm import is now enabled.</strong> 42 materials will be created and 42 opening-stock postings posted once per material and location.</span></div><div class="callout"><strong>Safe import rules</strong><p>Dry run validates every row before anything is created. Confirming creates materials and opening-stock postings in one validated import; failures are reported row by row and nothing is silently skipped.</p></div><div class="decision-actions">${U.btn("Confirm import", "btn-primary", "check")}${U.btn("Upload different file")}${U.btn("Cancel")}</div>`)}
        </div>
        <aside class="case-side">
          ${U.panel("Upload file", "Step 1 complete", '<div class="selected-card">' + U.icon("receipt", 16) + '<div><strong>materials-opening-stock-jan2027.csv</strong><span>18 KB · uploaded by Meera Iyer · 01 Jan 2027, 14:12 IST</span></div></div>')}
          ${U.panel("What confirming will create", "Preview", U.kv([["Materials", "42 new material records"], ["Opening stock", "42 postings via approved opening-stock path"], ["Duplicates", "None detected in dry run"], ["Audit", "Import recorded with actor, file and counts"]], "one-col kv-small"))}
        </aside>
      </div>`;
    return page("admin-import", "Master data / Bulk import", body, { role: "master_data_admin", persona: "meera", badges: { queue: 2, modelReview: 1, inventory: 3, notifications: "dot" } });
  }

  function importResultScreen() {
    var rows = [
      ["MAT-XR-031", "X-Ray Tube Fuse 10A", "Created", "Opening 6 pcs · CENTRAL-STORE", "Posted"],
      ["MAT-US-041", "Ultrasound Probe Gel 500ml", "Created", "Opening 12 bottle · CENTRAL-STORE", "Posted"],
      ["MAT-XR-032", "Cooling Fan Filter", "Created", "Opening 4 pcs · KIT-ROHAN", "Posted"],
      ["MAT-US-042", "ECG Paper Roll", "Created", "Opening 20 roll · CENTRAL-STORE", "Posted"]
    ].map(function (r) {
      return `<tr><td class="mono">${r[0]}</td><td><span class="cell-main">${r[1]}</span></td><td>${U.pill("success", r[2], "check")}</td><td>${r[3]}</td><td>${U.pill("success", r[4], "check")}</td></tr>`;
    }).join("");
    var body = `
      ${U.pageHead("Bulk import result", "Import finished — counts below show exactly what was created and what failed.", U.btn("Back to bulk import") + U.btn("View materials", "btn-primary", "inventory"))}
      <div class="stepper-pills"><span class="stepper-pill done">✓ 1. Upload CSV</span><span class="stepper-pill done">✓ 2. Dry run — 0 errors</span><span class="stepper-pill done">✓ 3. Confirm import</span><span class="stepper-pill active">4. Result</span></div>
      <div class="banner banner-ok">${U.icon("check", 14)}<span><strong>Import complete — 42 materials created, 0 failed.</strong> 42 opening-stock postings posted once per material and location. File materials-opening-stock-jan2027.csv · imported by Meera Iyer · 01 Jan 2027, 14:21 IST.</span></div>
      <div class="priority-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:10px">
        <div class="stat-card stat-ok"><span class="stat-label">Rows processed</span><span class="stat-value">42</span><span class="stat-hint">Validated dry run</span></div>
        <div class="stat-card stat-ok"><span class="stat-label">Materials created</span><span class="stat-value">42</span><span class="stat-hint">New part records</span></div>
        <div class="stat-card stat-ok"><span class="stat-label">Opening stock posted</span><span class="stat-value">42</span><span class="stat-hint">Once per material/location</span></div>
        <div class="stat-card"><span class="stat-label">Row failures</span><span class="stat-value">0</span><span class="stat-hint">Nothing skipped silently</span></div>
      </div>
      ${U.panel("Result rows", "Showing 4 of 42 created records", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact"><thead><tr><th>Material code</th><th>Name</th><th>Result</th><th>Opening stock</th><th>Posting status</th></tr></thead><tbody>${rows}</tbody></table></div><div class="field-hint" style="margin-top:8px">Full result list supports cursor paging. If any row had failed, it would appear here with its row number, reason and how to fix — nothing is silently skipped.</div>`)}
      ${U.panel("If some rows fail", "Example error reporting", U.pendingBox({ warn: true, title: "Row 18 — MAT-XR-031 could not be imported", stage: "What happened → Why → What to do", rows: [["What happened", "Row not created; other valid rows follow the result policy"], ["Why", "Material code already exists with a different unit"], ["What to do", "Change the code or unit on row 18 and import the corrected file; download error rows CSV"]], note: "Row-level failures are reported individually with fix guidance." }))}`;
    return page("admin-import", "Master data / Bulk import / Result", body, { role: "master_data_admin", persona: "meera", badges: { queue: 2, modelReview: 1, inventory: 3, notifications: "dot" } });
  }

  function approvalSheet() {
    var checks = [
      "<strong>Reports Visits &amp; Materials:</strong> existing tabs, filters (date/district/status for visits; date/transaction type/status for materials), role/team scope notes, columns, row counts and CSV/JSON export buttons.",
      "<strong>Export feedback &amp; limits:</strong> success names file, rows, format and filters; caps (500 on-screen / 10,000 export) and CSV/JSON-only stated honestly; failure pattern follows A24 (what happened, why, what to do; filters kept; no partial file).",
      "<strong>Audit:</strong> read-only events table with actor + role, action, entity, summary and View action; search/entity/date filters; role-masked values; CSV export follows scope.",
      "<strong>Notifications &amp; delivery monitor:</strong> inbox unread marked with icon + UNREAD label; Mark read/Dismiss/Restore actions; System-admin-only Delivery monitor tab with failed notification reason and Retry delivery (no new code generated, max attempts noted, recipient masked).",
      "<strong>Bulk import confirm:</strong> clean dry run shows 0 errors and enabled Confirm import; clear preview of materials/opening-stock postings and safe import rules.",
      "<strong>Bulk import result:</strong> counts for processed / materials created / opening stock posted / failures; result rows with statuses; paging; row failure pattern shows row number, reason and fix."
    ];
    return `<div class="site-page"><div class="approval-sheet">
      <div class="approval-hero"><span class="eyebrow">Flow 16 · Reports, audit, notifications &amp; import results</span>
        <h1>Approval summary — insight &amp; data operations</h1>
        <p>Please confirm these design decisions for Arjun Deshmukh (Reporting manager), Neha Kulkarni (System admin) and Meera Iyer (Master data admin). Existing exports, audit masking and import rules are preserved.</p></div>
      <div class="approval-body">
        <div class="approval-grid">
          <div class="approval-card"><h3>${U.icon("check", 13)} Design to approve</h3>
            <ul class="check-list">${checks.map(function (c) { return '<li><span class="check-box"></span><span>' + c + "</span></li>"; }).join("")}</ul></div>
          <div>
            <div class="approval-card" style="margin-bottom:10px"><h3>${U.icon("shield", 13)} Confirmations for Product Owner / Backend</h3>
              <div class="decision-row"><strong>Reports on-screen cap</strong><span>Mockup states 500-row on-screen report cap / 10,000-row export cap per current backend. Confirm frontend wording matches actual behaviour.</span></div>
              <div class="decision-row"><strong>Export failure copy</strong><span>How the browser download failure is detected (server error vs browser cancel) needs implementation confirmation; error pattern shown is the target UX.</span></div>
              <div class="decision-row"><strong>Notifications retry</strong><span>Mockup shows System-admin Delivery monitor with failed verification code delivery and Retry delivery (same event, max 5 attempts, masked recipient). Confirm live endpoints/actions match. Commercial outbox monitoring stays in Flow 15.</span></div>
              <div class="decision-row"><strong>Import result policy</strong><span>Mockup clean success 42/42 and shows row-failure example. Confirm whether a partially failing confirm rolls back or continues per row; copy follows live safe-import rules.</span></div>
              <div class="decision-row"><strong>Audit entity view</strong><span>Mockup shows View action linking to allowed entity history; confirm role-masking stays server-enforced.</span></div>
            </div>
            <div class="approval-card"><h3>${U.icon("info", 13)} Scope check</h3><p class="field-hint" style="margin:0">No new routes, reports, export formats, fields or permissions. Uses existing /reports, /audit, /notifications, /admin/import pages, filters, exports and role scopes. Audit events and delivery details remain role-masked. No API change.</p></div>
          </div>
        </div>
        <div class="approval-card" style="margin-top:12px"><h3>${U.icon("edit", 13)} Sign-off / changes requested</h3>
          <div class="signoff-grid"><div><div class="signoff-line"></div><div class="signoff-label">Approved / changes requested by</div></div><div><div class="signoff-line"></div><div class="signoff-label">Role</div></div><div><div class="signoff-line"></div><div class="signoff-label">Date</div></div></div>
          <div style="margin-top:8px"><div class="signoff-line"></div><div class="signoff-label">Comments / changes requested</div></div>
          <div class="print-note">${U.icon("printer", 12)} Use Print / Save PDF to share comments. Feedback log: flow-16-insight-data-operations/feedback.md.</div></div>
      </div>
    </div></div>`;
  }

  window.ANITA_FLOW = {
    id: "flow-16-insight-data-operations",
    shortTitle: "Insight & data operations",
    title: "Flow 16 — Reports, audit, notifications & import results",
    persona: "arjun",
    personasNote: "SAMPLE DATA: fictional report rows, audit events, notifications and import rows — design mockup only, nothing is exported or saved.",
    steps: [
      { id: "cover", shortTitle: "Overview", title: "Insight & data operations — reports, audit, notifications, import result", route: "Flow overview", chapter: "Overview", persona: "arjun", screen: coverScreen(),
        see: "A one-page map of reports/export, audit, notifications delivery and bulk import completion.",
        do: "Read the journey and press Next.", next: "Step 2 shows Reports Visits tab.", why: "Reporting, audit and imports are where data becomes decisions; edge states and limits must be honest.", ask: "Does this cover the insight and import states you expect?", tech: "Grounded in /reports, /audit, /notifications, /admin/import pages and existing exports; extends Flow 08." },
      { id: "reports-visits", shortTitle: "Visits report", title: "Reports — Visits tab with scope note and export", route: "/reports", chapter: "Reports", persona: "arjun", screen: reportsVisitsScreen(),
        see: ["Header Reports and scope banner: team/centre scope, UTC date filter vs IST display, export caps 10,000 rows.", "Tabs Visits (active) / Materials; filters From date, To date, District, Status; Apply filters, Clear, Export CSV, Export JSON.", "Visit report table: Ticket, Centre+district, Service type, Engineer, Status pill, Completed; footer row cap note 500 on-screen."],
        do: "Adjust dates/district/status, apply filters, review rows, then export CSV or JSON if needed.", next: "Step 3 shows the Materials tab.", why: "Managers need to know what scope the numbers cover and that exports match the filters.", changed: "Scope and limits stated clearly; status pills icon + text; filters and exports existing behaviour preserved.", ask: "Is the scope and row-cap note clear enough on the report?", tech: "reports page Visits tab; filters From/To/District/Status; /api/exports/[kind] CSV/JSON allow-list; backend caps 500 report / 10,000 export. No API change." },
      { id: "reports-materials", shortTitle: "Materials report", title: "Reports — Materials tab with transaction type and status filters", route: "/reports?tab=materials", chapter: "Reports", persona: "arjun", screen: reportsMaterialsScreen(),
        see: ["Materials tab active; scope banner: role scope (inventory sees all; managers team/centre), CSV/JSON only — no PDF/Excel.", "Filters From/To date, Transaction type, Status; Apply, Clear, Export CSV, Export JSON.", "Table: Date, Material+code, Transaction type, Qty, Location, Ticket, Status pill; footer 4 rows match · caps · reports/exports audited."],
        do: "Filter by transaction type/status, review usage rows, then export.", next: "Step 4 shows export result and failure handling.", why: "Material usage questions (used vs replaced, proposed vs approved) need the right filters and clear movement status.", changed: "Materials tab given complete table layout and role/format note; existing filters preserved.", ask: "Are the Materials report columns and filters right for your questions?", tech: "reports Materials tab: transaction_type/status filters, material usage/stock movements data, role scope; exports CSV/JSON existing. No API change." },
      { id: "export", shortTitle: "Export", title: "Export result — file, rows, filters, limits and failure reason", route: "/reports/exports/materials", chapter: "Reports", persona: "arjun", screen: exportResultScreen(),
        see: ["Success banner: Export ready — Materials_2026-12-01_to_2027-01-01.csv · 4 rows · filters applied · same role scope as report.", "Export format & limits panel: CSV selected, rows, 500 on-screen / 10,000 export caps, PDF/Excel not offered, export audited.", "Error pattern box (A24 warn): Export couldn’t be prepared · What happened / Why (server timeout example) / What to do (retry, narrow range) / Reference; no partial file."],
        do: "Confirm the file and filters; if export fails, follow the reason and retry or narrow the date range.", next: "Step 5 shows the Audit trail.", why: "Users trust exports when they know what is included and what to do when it fails.", changed: "Export feedback and limits made explicit; failure follows A24; no partial/corrupt file silently downloaded.", ask: "Is the export scope and failure guidance clear?", tech: "Existing export endpoints and caps; browser download; failure UX target (detect server error vs browser cancel) to confirm in implementation." },
      { id: "audit", shortTitle: "Audit trail", title: "Audit — read-only, role-masked events with filters and entity view", route: "/audit", chapter: "Audit", persona: "neha", screen: auditScreen(),
        see: ["Header Audit with Export CSV; info banner: read-only, role-masked, entities show only what role allows.", "Filters Search, Entity type, From date, Apply/Clear; table When, Actor+role, Action, Entity ref, Summary, View action.", "Footer: 5 of 1,248 events · cursor paging preserves filters · export follows role scope."],
        do: "Filter events, open View on an entity you are allowed to see, or export CSV for your scope.", next: "Step 6 shows Notifications inbox + Delivery monitor.", why: "Auditors and admins need a trustworthy trail without exposing data beyond their role.", changed: "Actor role shown with name, entity reference clear, role-masking banner visible; existing audit query/export preserved.", ask: "Is it clear what the audit trail does and does not allow?", tech: "audit page + AuditHistory; filters, cursor paging, export CSV; role-masked events. No API change." },
      { id: "notifications", shortTitle: "Notifications", title: "Notifications — unread icon + label and delivery monitor retry", route: "/notifications", chapter: "Notifications", persona: "neha", screen: notificationsScreen(),
        see: ["Tabs All / Unread (1) active / Read / Delivery monitor.", "Inbox cards: unread shown with bell icon + UNREAD text + left accent; each shows title, description, age, tag, Mark read/Dismiss actions.", "System-admin-only Delivery monitor: failed verification code delivery with masked recipient, reason, Retry delivery/View ticket; delivered and queued examples; explainer that retry resends same event, no new code, max 5 attempts.", "A24 warn pending box: what happened / why / what to do / limit."],
        do: "Mark read or dismiss inbox items; as System admin, open Delivery monitor to see failures and Retry delivery when appropriate.", next: "Step 7 shows Bulk import clean dry run.", why: "Unread state must not rely on colour; failed verification delivery needs clear reason and safe retry.", changed: "Unread icon + label, delivery failure reason/retry grouped; System-admin role boundary stated. Existing notification actions preserved.", ask: "Is the failed-delivery reason and Retry action clear without exposing recipient details?", tech: "notifications page: inbox read/dismiss/restore, outbox/delivery monitor; verification delivery status queued/sent/delivered/failed/expired, retry limits (5 attempts). Confirm retry endpoint/action. No API change." },
      { id: "import-confirm", shortTitle: "Import confirm", title: "Bulk import — clean dry run enables Confirm import", route: "/admin/import", chapter: "Bulk import", persona: "meera", screen: importCleanScreen(),
        see: ["Stepper: Upload CSV ✓ → Dry run — 0 errors ✓ → Confirm import (current) → Result.", "Summary cards: Total rows 42, Valid rows 42, Errors 0; success banner says dry run clean — Confirm import enabled; safe import rules.", "What confirming will create preview: 42 materials, 42 opening-stock postings via approved path, no duplicates, audit recorded; buttons Confirm import / Upload different file / Cancel."],
        do: "Check counts and preview, then Confirm import to create materials and opening-stock postings.", next: "Step 8 shows the import result.", why: "The error path (Flow 08) shows blocked import; the clean path must show what will be created before committing.", changed: "Clean state, preview counts and safe rules presented clearly; existing dry-run/confirm validation preserved.", ask: "Is it clear what Confirm import will create?", tech: "admin/import page: dry run validate → confirm import; CSV template; existing API. No validation change." },
      { id: "import-result", shortTitle: "Import result", title: "Bulk import result — created records, postings and row-failure reporting", route: "/admin/import?result=1", chapter: "Bulk import", persona: "meera", screen: importResultScreen(),
        see: ["Stepper Result current; success banner: Import complete — 42 materials created, 0 failed; 42 opening-stock postings posted once per material/location; file, actor and time.", "Summary cards: rows processed 42, materials created 42, opening stock posted 42, row failures 0.", "Result rows table (Material code, Name, Result, Opening stock, Posting status) showing 4 of 42 with paging; error-example box for a failed row with row number, reason and fix guidance."],
        do: "Review result counts and rows; if failures exist, download error rows, fix and upload corrected file. Open materials to verify created parts.", next: "Step 9 summarises decisions for approval.", why: "Import is high-impact; showing exact created counts and row failures avoids duplicate imports and silent gaps.", changed: "Result page with counts, posting status and row-failure anatomy; existing result/import data preserved.", ask: "Is the result summary enough to trust that everything was created correctly?", tech: "admin/import result/status poller; result rows created materials + opening-stock postings + row failures per safe-import rules. Confirm partial-failure policy in implementation." },
      { id: "approval", shortTitle: "Approval", title: "Approval summary & questions", route: "Approval summary", chapter: "Approve the flow", persona: "arjun", screen: approvalSheet(),
        see: "A printable summary of six design areas and confirmations for insight and data operations.", do: "Use Print / Save PDF or record comments in flow-16-insight-data-operations/feedback.md.", next: "Once approved, reports/audit/notifications/import refinements can be implemented with Flow 08.", why: "Approving limits and error handling keeps reporting trustworthy.", ask: "Do you approve Flow 16 as shown, or what should change?", tech: "No implementation before sign-off. Existing routes, filters, exports, audit masking and import rules preserved." }
    ]
  };
})();

/* Flow 08 — Master data, administration & insight (clickable mockup). SAMPLE DATA only. */
(function () {
  "use strict";
  var U = window.MockUI;

  var ROLE_BADGES = {
    master_data_admin: { queue: 2, modelReview: 1, inventory: 3, notifications: "dot" },
    system_admin: { queue: 2, tickets: 1, commercialApprovals: 1, inventory: 3, modelReview: 1, notifications: "dot" },
    reporting_manager: { queue: 2, tickets: 1, notifications: "dot" }
  };

  function appPage(o) {
    return U.webApp({
      role: o.role || "system_admin",
      persona: o.persona || "neha",
      active: o.active,
      crumb: o.crumb,
      badges: ROLE_BADGES[o.role || "system_admin"],
      body: o.body
    });
  }

  function crumb(path) {
    return path.split(" / ").map(function (p, i, arr) {
      return i === arr.length - 1 ? `<span class="current">${p}</span>` : `<span>${p}</span>`;
    }).join('<span class="sep">/</span>');
  }

  function coverScreen() {
    return `<div class="site-page"><div class="cover">
      <div class="cover-top"><span class="eyebrow">Flow 08 · Master data, administration &amp; insight</span>
        <h1>Keep catalogues accurate, manage access safely, and see the operation clearly</h1>
        <p class="cover-sub">How Meera Iyer (Master data admin), Neha Kulkarni (System admin) and Arjun Deshmukh (Reporting manager) maintain service types, the services catalogue, models and imports; administer users, teams and configuration; and use reports, audit and notifications.</p>
        <div class="cover-personas">
          <div class="cover-persona">${U.avatar("meera")}<div><strong>Meera Iyer</strong><span>Master data admin · catalogues, models, bulk import</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.avatar("neha")}<div><strong>Neha Kulkarni</strong><span>System admin · users, teams, config, audit</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.avatar("arjun")}<div><strong>Arjun Deshmukh</strong><span>Reporting manager · reports &amp; notifications</span></div></div>
        </div></div>
      <div class="cover-body">
        <div class="cover-section-label">The journeys you are approving</div>
        <div class="journey-grid">
          <div class="journey-card"><span class="j-num">1</span><h3>Service types</h3><p>Visit purposes with Active state, approval requirement and checklist — fix cramped rows.</p></div>
          <div class="journey-card"><span class="j-num">2</span><h3>Services catalogue</h3><p>Billable services with SAC/HSN, standard charge and GST — clearly distinct from Service types.</p></div>
          <div class="journey-card"><span class="j-num">3</span><h3>Models &amp; model review</h3><p>Catalogue models and the review queue for equipment models captured in the field.</p></div>
          <div class="journey-card"><span class="j-num">4</span><h3>Bulk import</h3><p>Upload CSV → dry run → confirm → result, with row-level errors before import.</p></div>
          <div class="journey-card"><span class="j-num">5</span><h3>Administration</h3><p>Users, teams and read-only configuration with safe role display.</p></div>
          <div class="journey-card"><span class="j-num">6</span><h3>Insight</h3><p>Reports with CSV/JSON export, role-masked audit trail and the notification inbox.</p></div>
        </div>
        <div class="cover-foot"><div><h4>What you are approving</h4><ul class="cover-list">
          <li>Clear, non-overlapping catalogue tables and sectioned forms with inline validation.</li>
          <li>Unambiguous naming: Service types = visit purposes; Services = billable catalogue for quotations.</li>
          <li>Model review queue and catalogue models; bulk import dry-run error handling.</li>
          <li>Readable users, teams and read-only configuration; reports, audit and notifications with consistent states.</li>
        </ul></div>
        <div class="cover-note"><span class="sample-tag">Sample data</span><br><br>People: Meera Iyer (Master data admin), Neha Kulkarni (System admin), Arjun Deshmukh (Reporting manager). All codes, charges and rows are fictional.<br><br>Design mockup only — nothing is saved or connected to the live app.</div></div>
      </div>
    </div></div>`;
  }

  function serviceTypesScreen() {
    var rows = [
      ["ST-PM-XRAY", "Preventive maintenance — X-ray suite", "active", "Required", "4 items"],
      ["ST-PM-USG", "Preventive maintenance — Ultrasound", "active", "Required", "3 items"],
      ["ST-INSTALL", "Installation & commissioning", "active", "Not required", "5 items"],
      ["ST-CAL-INST", "Calibration — on-site", "active", "Required", "2 items"],
      ["ST-OLD-VISIT", "Legacy visit", "inactive", "Not required", "1 item"]
    ].map(function (r) {
      return `<tr>
        <td class="mono">${r[0]}</td>
        <td><span class="cell-main">${r[1]}</span></td>
        <td>${U.statusPill(r[2], r[2] === "active" ? "Active" : "Non-Active")}</td>
        <td>${r[3] === "Required" ? U.pill("warning", "Approval required", "clock") : U.pill("neutral", "No approval", "dash")}</td>
        <td>${r[4]}</td>
        <td><span class="row-actions"><span class="row-action">Edit</span><span class="row-action">${r[2] === "active" ? "Deactivate" : "Activate"}</span></span></td>
      </tr>`;
    }).join("");
    var list = U.panel("Service types", "10 total · 8 active · 5 require approval", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact">
      <thead><tr><th style="width:96px">Code</th><th>Label</th><th style="width:96px">Status</th><th style="width:128px">Approval</th><th style="width:72px">Checklist</th><th style="width:112px">Actions</th></tr></thead>
      <tbody>${rows}</tbody></table></div>
      <div class="panel-footer" style="margin:10px -13px -12px;padding:8px 13px"><span class="field-hint" style="margin:0">Fixed column grid — long labels wrap inside the cell; no overlapping rows.</span><span class="inline-link">Next page →</span></div>`);
    var form = U.panel("New service type", "Used as visit purpose on tickets", `
      <div class="field"><label>Code <span class="req">*</span></label><input type="text" value="ST-PM-CT" placeholder="ST-..."><span class="field-hint">Short unique code. Cannot be changed later.</span></div>
      <div class="field"><label>Label <span class="req">*</span></label><input type="text" value="Preventive maintenance — CT scanner"></div>
      <div class="field"><label>Checklist items</label><textarea rows="2" placeholder="One item per line">Safety check
Image quality test
Cleaning &amp; calibration</textarea><span class="field-hint">Shown to the field engineer during the visit.</span></div>
      <div class="field"><label>Status</label><select><option>Active</option><option>Non-Active</option></select></div>
      <div class="field"><label>Approval</label><select><option>Requires manager approval</option><option>No approval needed</option></select></div>
      <div class="decision-actions">${U.btn("Save service type", "btn-primary", "check")}${U.btn("Cancel")}</div>
      <span class="field-hint">Inline errors appear under each field and focus the first invalid field.</span>
    `);
    var body = `
      ${U.pageHead("Service types", "The visit purposes a field user can choose, and whether they need approval.", "")}
      <div class="banner banner-info">${U.icon("info", 14)}<span><strong>Service types</strong> are visit purposes on tickets (approval + checklist, no price). Billable quotation items live in <strong>Services</strong>.</span></div>
      <div class="split-2" style="grid-template-columns:1.5fr 1fr">
        <div>${list}</div>
        <div>${form}</div>
      </div>`;
    return appPage({ role: "master_data_admin", persona: "meera", active: "admin-service-types", crumb: crumb("Master data / Service types"), body: body });
  }

  function servicesScreen() {
    var rows = [
      ["SRV-PM-XRAY", "Annual preventive maintenance — X-ray suite", "998719", "₹1,17,500.00", "18%", "active"],
      ["SRV-PM-USG", "Preventive maintenance — Ultrasound", "998719", "₹45,000.00", "18%", "active"],
      ["SRV-CAL-INST", "Calibration — on-site", "998719", "₹8,500.00", "18%", "active"],
      ["SRV-INSTALL", "Installation & commissioning", "998719", "₹25,000.00", "18%", "active"],
      ["SRV-AMC-ANNUAL", "Annual maintenance contract — full suite", "998719", "₹2,40,000.00", "18%", "inactive"]
    ].map(function (r) {
      return `<tr>
        <td class="mono">${r[0]}</td>
        <td><span class="cell-main">${r[1]}</span></td>
        <td class="mono">${r[2]}</td>
        <td class="num money">${r[3]}</td>
        <td class="num mono">${r[4]}</td>
        <td>${U.statusPill(r[5], r[5] === "active" ? "Active" : "Non-Active")}</td>
        <td><span class="row-actions"><span class="row-action">Edit</span><span class="row-action">History</span></span></td>
      </tr>`;
    }).join("");
    var body = `
      ${U.pageHead("Services", "Billable services engineers can add to a quotation. The server applies the standard charge and GST rate to every line.", "")}
      <div class="banner banner-info">${U.icon("info", 14)}<span><strong>Services</strong> are the billable catalogue used on quotations (SAC/HSN, standard charge, GST). <strong>Service types</strong> are visit purposes on tickets — different page.</span></div>
      <div class="form-card" style="padding:10px 11px">
        <div class="filters" style="margin:0">
          <div class="filter-field grow"><label>Search</label><div class="input-with-icon">${U.icon("search", 13)}<input type="search" placeholder="Name, code or SAC"></div></div>
          <div class="filter-field" style="max-width:160px"><label>Status</label><select><option>All statuses</option><option>Active</option><option>Non-Active</option></select></div>
          <div class="filters-actions">${U.btn("Apply filters", "btn-primary")}${U.btn("Clear")}</div>
        </div>
      </div>
      <div class="split-2" style="grid-template-columns:1.5fr 1fr">
        ${U.panel("Services catalogue", "14 total · 12 active", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact">
          <thead><tr><th>Code</th><th>Service</th><th>SAC/HSN</th><th class="num">Standard charge</th><th class="num">GST %</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>${rows}</tbody></table></div>`)}
        ${U.panel("New service", "Billable catalogue item", `
          <div class="field"><label>Code <span class="req">*</span></label><input type="text" value="SRV-CAL-CT"></div>
          <div class="field"><label>Service name <span class="req">*</span></label><input type="text" value="CT scanner calibration"></div>
          <div class="field-row">
            <div class="field"><label>SAC/HSN <span class="req">*</span></label><input type="text" value="998719"></div>
            <div class="field"><label>GST % <span class="req">*</span></label><input type="number" value="18"></div>
          </div>
          <div class="field"><label>Standard charge (₹) <span class="req">*</span></label><input type="text" value="12,500.00"><span class="field-hint">Server uses this charge and GST rate as the starting values on quotation lines; repricing on a quotation is controlled separately.</span></div>
          <div class="field"><label>Status</label><select><option>Active</option><option>Non-Active</option></select></div>
          <div class="decision-actions">${U.btn("Save service", "btn-primary", "check")}${U.btn("Cancel")}</div>
        `)}
      </div>`;
    return appPage({ role: "master_data_admin", persona: "meera", active: "admin-services", crumb: crumb("Master data / Services"), body: body });
  }

  function modelsScreen() {
    var queue = [
      ["Prestige X-Ray 500", "Sunrise Diagnostic Centre", "2 days ago", "4 uses"],
      ["Siemens Ultrasound 300", "Metro Diagnostics Andheri", "1 day ago", "3 uses"],
      ["CT Scanner 128", "LifeCare Diagnostics", "5 h ago", "1 use"]
    ].map(function (r) {
      return `<tr>
        <td><span class="cell-main">${r[0]}</span><span class="cell-sub">${r[1]}</span></td>
        <td class="nowrap">${r[2]}</td><td class="num">${r[3]}</td>
        <td>${U.pill("warning", "Pending review", "clock")}</td>
        <td><span class="row-actions"><span class="row-action">Review</span></span></td>
      </tr>`;
    }).join("");
    var body = `
      ${U.pageHead("Catalogue models &amp; model review", "Catalogue models are the approved equipment reference list; the review queue holds field-captured models waiting to be linked or created.", "")}
      ${U.panel("Model review queue", "3 pending · individual review", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact">
        <thead><tr><th>Captured model / centre</th><th style="width:84px">Age</th><th class="num" style="width:56px">Uses</th><th style="width:118px">Status</th><th style="width:178px">Actions</th></tr></thead>
        <tbody>${queue}</tbody></table></div><div class="callout" style="margin-top:10px"><strong>How review works</strong><p>Each captured model is reviewed individually on its nameplate evidence: <strong>link to a catalogue model</strong> (replace printed text), <strong>approve the printed text</strong> (keep free text, no link), or <strong>reject the printed text</strong> with a reason. New catalogue models are created/edited under Catalogue models. This queue stays individual because choosing the wrong model splits equipment history.</p></div>`)}
      ${U.panel("Catalogue models", "3 shown · 28 total", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact">
        <thead><tr><th>Model</th><th>Manufacturer</th><th>Category</th><th>Status</th></tr></thead>
        <tbody>
          <tr><td><span class="cell-main">Prestige X-Ray 500</span><span class="cell-sub mono">MOD-XR-0500</span></td><td>Prestige Medical</td><td>X-Ray</td><td>${U.statusPill("active")}</td></tr>
          <tr><td><span class="cell-main">Siemens Ultrasound 300</span><span class="cell-sub mono">MOD-US-0300</span></td><td>Siemens Healthineers</td><td>Ultrasound</td><td>${U.statusPill("active")}</td></tr>
          <tr><td><span class="cell-main">CT Scanner 128</span><span class="cell-sub mono">MOD-CT-0128</span></td><td>MedTech Imaging</td><td>CT</td><td>${U.statusPill("active")}</td></tr>
        </tbody></table></div>`)}`;
    return appPage({ role: "master_data_admin", persona: "meera", active: "equipment-review", crumb: crumb("Master data / Model review"), body: body });
  }

  function importScreen() {
    var body = `
      ${U.pageHead("Bulk import", "Import materials and opening stock from CSV. Upload, dry run, confirm, then see results.", U.btn("Download template", "", "external"))}
      <div class="stepper-pills">
        <span class="stepper-pill done">✓ 1. Upload CSV</span>
        <span class="stepper-pill active">2. Dry run — 3 errors found</span>
        <span class="stepper-pill">3. Confirm import</span>
        <span class="stepper-pill">4. Result</span>
      </div>
      <div class="case-grid">
        <div class="case-main">
          ${U.panel("Dry run result", "materials-opening-stock-jan2027.csv · 42 rows", `<div class="kpi-row" style="grid-template-columns:repeat(3,1fr)">
            <div class="kpi-card"><span class="kpi-label">Total rows</span><span class="kpi-val">42</span><span class="kpi-sub">Parsed from file</span></div>
            <div class="kpi-card"><span class="kpi-label">Valid rows</span><span class="kpi-val" style="color:var(--green)">39</span><span class="kpi-sub">Ready to import</span></div>
            <div class="kpi-card"><span class="kpi-label">Errors</span><span class="kpi-val" style="color:var(--red)">3</span><span class="kpi-sub">Must be fixed first</span></div>
          </div>
          <div class="banner banner-warn">${U.icon("alert", 14)}<span><strong>Import blocked until the 3 error rows are fixed.</strong> Correct the CSV and upload it again — no rows have been imported yet.</span></div>
          <div class="table-wrap" style="margin:0 -13px -12px"><table class="table table-compact">
            <thead><tr><th>Row</th><th>Code</th><th>Problem</th><th>How to fix</th></tr></thead>
            <tbody>
              <tr class="row-warn"><td class="mono">7</td><td class="mono">MAT-XR-031</td><td>Unit is missing</td><td>Add a valid unit (pcs, box, bottle…)</td></tr>
              <tr class="row-warn"><td class="mono">18</td><td class="mono">MAT-XR-001</td><td>Code already exists</td><td>Use the existing material or choose a new code</td></tr>
              <tr class="row-warn"><td class="mono">30</td><td class="mono">MAT-US-022</td><td>Opening quantity must be positive</td><td>Enter a quantity greater than 0</td></tr>
            </tbody></table></div>`)}
          <div class="decision-actions">${U.btn("Download error rows (CSV)", "", "external")}${U.btn("Upload corrected file", "btn-primary", "upload")}${U.btn("Cancel")}</div>
        </div>
        <aside class="case-side">
          ${U.panel("Upload file", "Step 1 complete", '<div class="selected-card">' + U.icon("receipt", 16) + '<div><strong>materials-opening-stock-jan2027.csv</strong><span>18 KB · uploaded by Meera Iyer · 01 Jan 2027, 14:12 IST</span></div></div>')}
          ${U.panel("Safe import rules", "", '<p class="panel-note">Dry run validates every row before anything is created. Confirm import stays disabled while errors exist. On success, the result page lists created materials and opening-stock postings; failures are shown row by row with nothing silently skipped.</p>')}
        </aside>
      </div>`;
    return appPage({ role: "master_data_admin", persona: "meera", active: "admin-import", crumb: crumb("Master data / Bulk import"), body: body });
  }

  function usersScreen() {
    var rows = [
      ["Priya Nair", "+91 98111 22334", "Inventory user", "active", "01 Jan 2027, 09:14 IST"],
      ["Arjun Deshmukh", "+91 98222 33445", "Reporting manager", "active", "01 Jan 2027, 10:20 IST"],
      ["Meera Iyer", "+91 98333 44556", "Master data admin", "active", "01 Jan 2027, 14:02 IST"],
      ["Kavita Rao", "+91 98444 55667", "Accounts user", "active", "31 Dec 2026, 16:40 IST"],
      ["Sana Khan", "+91 98555 66778", "Website admin", "active", "30 Dec 2026, 11:05 IST"],
      ["Rohan Mehta", "+91 98666 77889", "Field visitor (mobile app)", "active", "01 Jan 2027, 08:02 IST"]
    ].map(function (r) {
      return `<tr><td><span class="cell-main">${r[0]}</span><span class="cell-sub mono">${r[1]}</span></td><td><span class="tag">${r[2]}</span></td><td>${U.statusPill(r[3])}</td><td>${r[4]}</td><td><span class="row-actions"><span class="row-action">Edit</span><span class="row-action">Deactivate</span></span></td></tr>`;
    }).join("");
    var body = `
      ${U.pageHead("Users", "Console and field accounts, assigned roles and active status.", U.btn("Add user", "btn-primary", "plus"))}
      <div class="form-card" style="padding:10px 11px"><div class="filters" style="margin:0">
        <div class="filter-field grow"><label>Search</label><div class="input-with-icon">${U.icon("search", 13)}<input type="search" placeholder="Name or phone"></div></div>
        <div class="filter-field" style="max-width:160px"><label>Role</label><select><option>All roles</option><option>Reporting manager</option><option>Inventory user</option></select></div>
        <div class="filter-field" style="max-width:140px"><label>Status</label><select><option>All statuses</option><option>Active</option><option>Inactive</option></select></div>
        <div class="filters-actions">${U.btn("Apply filters", "btn-primary")}</div>
      </div></div>
      ${U.panel("Users", "6 accounts", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact">
        <thead><tr><th>Name / phone</th><th>Role</th><th>Status</th><th>Last active</th><th>Actions</th></tr></thead>
        <tbody>${rows}</tbody></table></div>
        <div class="callout" style="margin-top:10px"><strong>Role display</strong><p>Roles use the canonical display names (Reporting manager, Master data admin, Inventory user, Accounts user, Website admin, System admin, Field visitor). Accounts created by registration or CLI showing an implicit “Field visitor” caption is a product policy decision (D5/A10).</p></div>`)}
    `;
    return appPage({ role: "system_admin", persona: "neha", active: "admin-users", crumb: crumb("Administration / Users"), body: body });
  }

  function teamsScreen() {
    var teams = [
      ["Pune Service Team", "Arjun Deshmukh", "4 members"],
      ["Mumbai Service Team", "Sneha Kulkarni", "3 members"],
      ["Inventory Operations", "Priya Nair", "2 members"]
    ].map(function (t) {
      return `<div class="list-card"><div class="list-card-head"><div><div class="list-card-title">${t[0]}</div><div class="list-card-sub">Manager: ${t[1]} · ${t[2]}</div></div><span class="row-actions"><span class="row-action">Edit team</span><span class="row-action">Manage members</span></span></div></div>`;
    }).join("");
    var body = `
      ${U.pageHead("Teams", "Service teams and who manages them. Team scope controls which tickets a manager sees.", "")}
      <div class="split-2">
        <div>${U.panel("Teams", "3 teams", '<div class="card-list">' + teams + "</div>")}</div>
        <div>${U.panel("Create team", "Constrained form width", `
          <div class="field"><label>Team name <span class="req">*</span></label><input type="text" value="Nagpur Service Team"></div>
          <div class="field"><label>Manager <span class="req">*</span></label><select><option>Arjun Deshmukh · Reporting manager</option><option>Sneha Kulkarni · Reporting manager</option></select><span class="field-hint">Manager must hold a manager role; they see tickets for this team.</span></div>
          <div class="field"><label>Members</label><select><option>Rohan Mehta (Field visitor)</option><option>+ Add more members</option></select><span class="field-hint">Engineers can belong to a team; empty team is allowed only after confirmation.</span></div>
          <div class="decision-actions">${U.btn("Create team", "btn-primary", "plus")}${U.btn("Cancel")}</div>
        `)}</div>
      </div>`;
    return appPage({ role: "system_admin", persona: "neha", active: "admin-teams", crumb: crumb("Administration / Teams"), body: body });
  }

  function configScreen() {
    var body = `
      ${U.pageHead("Configuration", "Read-only view of environment configuration. Values are managed centrally by deployment and cannot be edited here.", U.pill("neutral", "Read-only", "lock"))}
      <div class="banner banner-info">${U.icon("info", 14)}<span><strong>Read-only by design (T14 Option B).</strong> Configuration is environment-authoritative; changing values requires a deployment change, not a console edit. Secrets and credentials are never displayed.</span></div>
      <div class="split-2">
        ${U.panel("Application", "Environment", U.kv([
          ["Environment label", "Development / testing"],
          ["API base URL", '<span class="mono">https://api.example.test</span>'],
          ["Identity provider (OIDC)", U.pill("success", "Enabled", "check")],
          ["Session cookie name", '<span class="mono">anita_session</span>'],
          ["Upload size limit", "10 MB per attachment"],
          ["Supported languages", "English (India)"]
        ], "one-col kv-small"))}
        ${U.panel("Feature and safety settings", "Read-only", U.kv([
          ["Negative stock override", "Allowed for Inventory user and System admin; reason required"],
          ["Second-person approval", "Required for material movements and count adjustments"],
          ["Audit retention", "Standard retention — read-only trail"],
          ["Notification delivery", "Email / in-app channels configured"],
          ["Commercial finance export", "Manual hand-off window required"],
          ["Maintenance mode", U.pill("neutral", "Off", "dash")]
        ], "one-col kv-small"))}
      </div>
      <p class="field-hint" style="margin-top:2px">This page shows values only. To change configuration, contact the platform/deployment owner — no UI edit controls are offered.</p>`;
    return appPage({ role: "system_admin", persona: "neha", active: "admin-config", crumb: crumb("Administration / Configuration"), body: body });
  }

  function reportsScreen() {
    var rows = [
      ["TKT-2027-0042", "Sunrise Diagnostic Centre", "Preventive maintenance — X-ray suite", "Rohan Mehta", "Completed", "28 Dec 2026, 11:55 IST"],
      ["TKT-2027-0043", "Metro Diagnostics Andheri", "Probe calibration", "Rohan Mehta", "Approved", "01 Jan 2027, 10:30 IST"],
      ["TKT-2027-0041", "LifeCare Diagnostics", "Cooling fan replacement", "Rohan Mehta", "In progress", "01 Jan 2027, 08:10 IST"],
      ["TKT-2027-0038", "Sunrise Diagnostic Centre", "Tube fuse replacement", "Rohan Mehta", "Completed", "20 Dec 2026, 16:20 IST"]
    ].map(function (r) {
      return `<tr><td class="mono">${r[0]}</td><td><span class="cell-main">${r[1]}</span></td><td>${r[2]}</td><td>${r[3]}</td><td>${U.pill(r[4] === "Completed" ? "success" : r[4] === "Approved" ? "success" : "info", r[4], r[4] === "In progress" ? "clock" : "check")}</td><td>${r[5]}</td></tr>`;
    }).join("");
    var body = `
      ${U.pageHead("Reports", "Visits and material usage for the selected period. Date basis is the ticket/transaction creation date.", "")}
      <div class="banner banner-info">${U.icon("info", 14)}<span><strong>Visits scope:</strong> tickets for your team and centres you manage. Dates filter by UTC calendar day; displays are in IST. Exports follow the same scope and filters (CSV / JSON, capped at 10,000 rows).</span></div>
      <div class="form-card" style="padding:10px 11px">
        <div class="tab-row" style="margin-bottom:8px"><span class="tab active">Visits</span><span class="tab">Materials</span></div>
        <div class="filters" style="margin:0">
          <div class="filter-field"><label>From date (UTC)</label><input type="text" value="01 Dec 2026"></div>
          <div class="filter-field"><label>To date (UTC)</label><input type="text" value="01 Jan 2027"></div>
          <div class="filter-field"><label>District</label><select><option>All districts</option><option>Pune</option><option>Mumbai</option></select></div>
          <div class="filter-field"><label>Status</label><select><option>All statuses</option><option>Pending approval</option><option>In progress</option><option>Completed</option></select></div>
          <div class="filters-actions">${U.btn("Apply filters", "btn-primary")}${U.btn("Clear")}</div>
          <div class="filters-actions">${U.btn("Export CSV", "", "external")}${U.btn("Export JSON", "", "external")}</div>
        </div>
      </div>
      ${U.panel("Visit report", "4 rows · newest first", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact">
        <thead><tr><th>Ticket</th><th>Centre</th><th>Service type</th><th>Engineer</th><th>Status</th><th>Created (IST)</th></tr></thead>
        <tbody>${rows}</tbody></table></div>
        <div class="panel-footer" style="margin:10px -13px -12px;padding:8px 13px"><span class="field-hint" style="margin:0">4 rows shown · no on-screen totals (export for summaries)</span><span class="inline-link">Next page →</span></div>`)}
    `;
    return appPage({ role: "reporting_manager", persona: "arjun", active: "reports", crumb: crumb("Insight / Reports"), body: body });
  }

  function auditScreen() {
    var rows = [
      ["01 Jan 2027, 14:12 IST", "Meera Iyer", "material.updated", "Material MAT-XR-014", "Minimum level corrected from 1 to 2"],
      ["01 Jan 2027, 11:55 IST", "Rohan Mehta", "ticket.completed", "Ticket TKT-2027-0042", "Outcome Complete; notes added"],
      ["01 Jan 2027, 11:20 IST", "Kavita Rao", "approval.decided", "Quotation Q-2027-0042", "Approved — Accounts user step"],
      ["01 Jan 2027, 09:15 IST", "Priya Nair", "transfer.dispatched", "Transfer TR-2027-0008", "CENTRAL-STORE → KIT-ROHAN"]
    ].map(function (r) {
      return `<tr><td class="nowrap">${r[0]}</td><td>${r[1]}</td><td class="mono">${r[2]}</td><td>${r[3]}</td><td>${r[4]}</td></tr>`;
    }).join("");
    var body = `
      ${U.pageHead("Audit", "Read-only, role-masked audit trail across permitted entities.", U.btn("Export CSV", "", "external"))}
      <div class="form-card" style="padding:10px 11px">
        <div class="filters" style="margin:0">
          <div class="filter-field"><label>Entity</label><select><option>All entities</option><option>material</option><option>ticket</option><option>quotation</option></select></div>
          <div class="filter-field"><label>Entity ID</label><input type="text" placeholder="UUID"></div>
          <div class="filter-field"><label>Action</label><input type="text" placeholder="e.g. material.updated"></div>
          <div class="filter-field"><label>Actor</label><input type="text" placeholder="Name, phone or user ID"></div>
          <div class="filter-field"><label>From date (UTC)</label><input type="text" placeholder="YYYY-MM-DD"></div>
          <div class="filter-field"><label>To date (UTC)</label><input type="text" placeholder="YYYY-MM-DD"></div>
          <div class="filters-actions">${U.btn("Apply audit filters", "btn-primary")}${U.btn("Reset")}</div>
        </div>
      </div>
      <div class="banner banner-info">${U.icon("info", 14)}<span><strong>Role-masked:</strong> the trail and CSV export apply the same role masking as the console. Some fields may be hidden for roles without permission. Event times display in IST; filters use UTC dates.</span></div>
      ${U.panel("Audit events", "4 events · newest first", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact">
        <thead><tr><th>When (IST)</th><th>Actor</th><th>Action</th><th>Entity</th><th>Reason / note</th></tr></thead>
        <tbody>${rows}</tbody></table></div>`)}
    `;
    return appPage({ role: "system_admin", persona: "neha", active: "audit", crumb: crumb("Insight / Audit"), body: body });
  }

  function notificationsScreen() {
    var items = [
      { title: "New centre request waiting", body: "Rohan Mehta submitted Sunrise Diagnostic Centre (new centre) for approval.", time: "2 h ago", unread: true, tag: "Centre approvals" },
      { title: "Service ticket approved", body: "TKT-2027-0042 was approved by Arjun Deshmukh. The engineer can proceed with the visit.", time: "1 h ago", unread: false, tag: "Service tickets" },
      { title: "Material movement approved", body: "X-Ray Tube Fuse 5A used 2 pcs was approved. Stock on hand is now 10 pcs at CENTRAL-STORE.", time: "20 min ago", unread: false, tag: "Inventory" }
    ].map(function (n) {
      return `<div class="list-card ${n.unread ? "selected" : ""}"><div class="list-card-head"><div><div class="list-card-title">${n.unread ? U.pill("info", "Unread", "clock") + " " : ""}${n.title}</div><div class="list-card-sub">${n.body}</div><div class="list-card-sub">${n.tag} · ${n.time}</div></div><span class="row-actions"><span class="row-action">Open</span><span class="row-action">${n.unread ? "Mark read" : "Dismiss"}</span></span></div></div>`;
    }).join("");
    var body = `
      ${U.pageHead("Notifications", "Your approval alerts, acknowledgements and delivery updates.", "")}
      <div class="tab-row"><span class="tab">All <span class="count">3</span></span><span class="tab active">Unread <span class="count">1</span></span><span class="tab">Delivery monitor</span></div>
      <div class="panel-head" style="border:1px solid var(--line);border-radius:var(--r-md);margin-bottom:11px;background:#fff"><span class="panel-title">Inbox</span><span class="inline-link" style="font-size:12px">Mark all read</span></div>
      <div class="banner banner-info">${U.icon("info", 14)}<span>Open a notification to jump to the related record. Unread items are highlighted with an icon + label, never colour alone. The Delivery monitor tab is visible to System admin only.</span></div>
      <div class="card-list">${items}</div>`;
    return appPage({ role: "reporting_manager", persona: "arjun", active: "notifications", crumb: crumb("Insight / Notifications"), body: body });
  }

  function approvalSheet() {
    var checks = [
      "<strong>Catalogue clarity:</strong> Service types (visit purposes, approval, checklist) and Services (billable SAC/HSN, standard charge, GST) are clearly separated with fixed, non-overlapping columns.",
      "<strong>Models &amp; review:</strong> catalogue models list plus individual model review queue (Review → link to catalogue model / approve printed text / reject printed text with reason) because wrong matches split equipment history.",
      "<strong>Bulk import:</strong> upload → dry run → confirm → result; 3 error rows block import with row-level fixes before anything is created.",
      "<strong>Administration:</strong> Users with canonical role names; Teams with constrained create form and clear manager/members; Configuration is read-only with no secrets shown.",
      "<strong>Insight:</strong> Reports with existing filters and CSV/JSON export; Audit read-only role-masked; Notifications inbox with unread icon + label and System-admin-only delivery monitor.",
      "<strong>Status colour consistency:</strong> active/non-active, approved/pending/rejected, unread/dismissed follow the shared status matrix and icon + text rule."
    ];
    return `<div class="site-page"><div class="approval-sheet">
      <div class="approval-hero"><span class="eyebrow">Flow 08 · Master data, administration &amp; insight</span>
        <h1>Approval summary — master data, admin &amp; insight</h1>
        <p>Please confirm these design decisions for Meera Iyer (Master data admin), Neha Kulkarni (System admin) and Arjun Deshmukh (Reporting manager).</p></div>
      <div class="approval-body">
        <div class="approval-grid">
          <div class="approval-card"><h3>${U.icon("check", 13)} Design to approve</h3>
            <ul class="check-list">${checks.map(function (c) { return '<li><span class="check-box"></span><span>' + c + "</span></li>"; }).join("")}</ul></div>
          <div>
            <div class="approval-card" style="margin-bottom:10px"><h3>${U.icon("shield", 13)} Decisions needed from Product Owner</h3>
              <div class="decision-row"><strong>Terminology (D2)</strong><span>Confirm that “Service types” = visit purposes and “Services” = billable catalogue are used consistently everywhere.</span></div>
              <div class="decision-row"><strong>Status labels &amp; colours (D1)</strong><span>Confirm Active / Non-Active for service types and services, plus roles showing Active/Inactive and unread states. Never colour alone.</span></div>
              <div class="decision-row"><strong>Role caption policy (D5/A10)</strong><span>Users list shows canonical role names; accounts with implicit Field visitor caption from registration/CLI remain a policy decision.</span></div>
              <div class="decision-row"><strong>Sorting (A14)</strong><span>Catalogue/admin tables do not fake sorting. Extra sortable columns need the backend allow-listed contract.</span></div>
              <div class="decision-row"><strong>Read-only configuration (T14 Option B)</strong><span>Confirm the Configuration page stays read-only (env-authoritative) and shows no secrets.</span></div>
            </div>
            <div class="approval-card"><h3>${U.icon("info", 13)} Scope check</h3><p class="field-hint" style="margin:0">No new routes, fields, import logic, report calculations or permission changes. Existing import dry-run, audit masking, export caps and notification rules are preserved. No new dependencies.</p></div>
          </div>
        </div>
        <div class="approval-card" style="margin-top:12px"><h3>${U.icon("edit", 13)} Sign-off / changes requested</h3>
          <div class="signoff-grid"><div><div class="signoff-line"></div><div class="signoff-label">Approved / changes requested by</div></div><div><div class="signoff-line"></div><div class="signoff-label">Role</div></div><div><div class="signoff-line"></div><div class="signoff-label">Date</div></div></div>
          <div style="margin-top:8px"><div class="signoff-line"></div><div class="signoff-label">Comments / changes requested</div></div>
          <div class="print-note">${U.icon("printer", 12)} Use Print / Save PDF to share comments. Feedback log: flow-08-master-data-admin-insight/feedback.md.</div></div>
      </div>
    </div></div>`;
  }

  window.ANITA_FLOW = {
    id: "flow-08-master-data-admin-insight",
    shortTitle: "Master data, admin & insight",
    title: "Flow 08 — Master data, administration & insight",
    persona: "meera",
    personasNote: "SAMPLE DATA: fictional catalogue, users, reports and audit rows — design mockup only, nothing is saved.",
    steps: [
      {
        id: "cover", shortTitle: "Overview", title: "Master data, administration & insight — catalogues, access and reports", route: "Flow overview", chapter: "Overview", persona: "meera",
        screen: coverScreen(),
        see: "A one-page map of the master data, administration and insight journeys.",
        do: "Read the journey and press Next to start with Service types.",
        next: "Step 2 shows the Service types admin page with the fixed table layout.",
        why: "Catalogues feed tickets and quotations; access and insight keep the operation safe and visible.",
        ask: "Does this cover the admin and insight areas you expect?",
        tech: "Grounded in /admin/service-types, /admin/services, /admin/models, /equipment/review, /admin/import, /admin/users, /admin/teams, /admin/config, /reports, /audit, /notifications. No new routes."
      },
      {
        id: "service-types", shortTitle: "Service types", title: "Service types — clean fixed columns, no overlapping rows", route: "/admin/service-types", chapter: "Master data", persona: "meera",
        screen: serviceTypesScreen(),
        see: [
          "Header <strong>Service types</strong> with subtitle explaining these are visit purposes a field user chooses, and whether approval is needed.",
          "Table with fixed columns — Code, Label, Status, Approval, Checklist, Actions. Long labels wrap inside the cell; rows stay aligned and readable.",
          "Right: New service type form with code, label, checklist items, status and approval setting."
        ],
        do: "Scan or filter the list, edit/deactivate an existing type, or add a new one with a checklist and approval rule.",
        next: "Step 3 shows the separate Services catalogue used for quotation line items.",
        why: "The current page has cramped/overlapping rows; a stable column grid makes the list readable at a glance.",
        changed: "Fixed table column widths, wrapping, consistent status + approval pills with icons, sectioned create/edit form with inline errors. Existing fields, validation and handlers preserved.",
        ask: "Is the distinction between Service types (visit purpose) and Services (billable catalogue) clear?",
        tech: "admin/service-types/page.tsx; existing fields code, label, active, requires_approval, checklist. No API change."
      },
      {
        id: "services", shortTitle: "Services", title: "Services catalogue — billable items for quotations", route: "/admin/services", chapter: "Master data", persona: "meera",
        screen: servicesScreen(),
        see: [
          "Header <strong>Services</strong> with subtitle: billable services engineers can add to a quotation; server applies standard charge and GST rate to every line.",
          "Table: Code, Service, SAC/HSN, Standard charge (right-aligned ₹), GST %, Status, Actions.",
          "Right: New service form with code, name, SAC/HSN, GST %, standard charge and status."
        ],
        do: "Search/filter services, edit or view history, or add a new billable service. Use Service types for ticket visit purposes instead.",
        next: "Step 4 shows Catalogue models and the Model review queue.",
        why: "Quotation lines pull prices and GST from this catalogue; clear separation from Service types prevents selecting the wrong list.",
        changed: "Banner clarifies Services vs Service types; money columns right-aligned; status pills with icons; form grouped clearly. Existing server-side pricing rules untouched.",
        ask: "Is the Services vs Service types naming clear on both screens?",
        tech: "admin/services/page.tsx; existing filters and fields. Server applies standard charge and GST; no client-side pricing."
      },
      {
        id: "models", shortTitle: "Models &amp; review", title: "Catalogue models & model review queue", route: "/equipment/review", chapter: "Master data", persona: "meera",
        screen: modelsScreen(),
        see: [
          "Model review queue: field-captured model name, centre, age, number of uses, Pending review status and a Review action opening the individual decision screen (see Flow 11).",
          "A note explains review stays individual because choosing the wrong model splits equipment history.",
          "Catalogue models list: model name, model code, manufacturer, category and Active status."
        ],
        do: "Open Review for each captured model and choose link to catalogue model, approve printed text, or reject printed text with a reason (details in Flow 11).",
        next: "Step 5 shows Bulk import with dry-run validation.",
        why: "Accurate model linking keeps equipment history and service reports attached to the right device.",
        changed: "Side-by-side catalogue and review queue; clear Review action and supporting context (uses, centre, age); review outcomes aligned with live ModelReviewForm (Flow 11). Existing individual review workflow preserved.",
        ask: "Should model review stay individual (current mockup) or also support bulk linking where names match exactly?",
        tech: "equipment/review + admin/models pages; ModelReviewForm decisions link / approve_text / reject; MODEL_REVIEW_ROLES/MASTER_DATA_ROLES gates preserved. No API change."
      },
      {
        id: "import", shortTitle: "Bulk import", title: "Bulk import — dry run catches errors before anything is created", route: "/admin/import", chapter: "Master data", persona: "meera",
        screen: importScreen(),
        see: [
          "Stepper: 1 Upload CSV (done) → 2 Dry run — 3 errors found (current) → 3 Confirm import → 4 Result.",
          "Summary cards: 42 total rows, 39 valid, 3 errors. A warning states import is blocked until errors are fixed — no rows imported yet.",
          "Error table lists row number, code, problem and how to fix; actions Download error rows / Upload corrected file."
        ],
        do: "Download the error rows, fix the CSV and upload again. When the dry run has no errors, Confirm import becomes available.",
        next: "After a clean confirm, the result step lists created records and any remaining row failures; nothing is silently skipped.",
        why: "A dry run with row-level fixes prevents half-imported catalogues and wrong opening stock.",
        changed: "Clear step progress, summary cards and row-level error table with fix guidance; existing dry-run validation and confirm rules preserved.",
        ask: "Are the dry-run error messages and fix guidance clear enough for a master data admin?",
        tech: "admin/import: upload, dry run, confirm, result; existing validation; no new import logic or dependencies."
      },
      {
        id: "users", shortTitle: "Users", title: "Users — accounts, roles and active status with canonical role names", route: "/admin/users", chapter: "Administration", persona: "neha",
        screen: usersScreen(),
        see: [
          "Header <strong>Users</strong> with Add user primary action, search and role/status filters.",
          "Table: name/phone, canonical role tag, Active status pill, last active and Edit/Deactivate actions.",
          "A note explains canonical role display names and flags the implicit Field visitor caption as a product policy decision (D5/A10)."
        ],
        do: "Search or filter users, edit roles or deactivate an account; add a new user when needed.",
        next: "Step 7 shows Teams.",
        why: "Administrators can confirm who has which role and whether accounts are active without reading raw role codes.",
        changed: "Role display uses canonical labels (Reporting manager, Master data admin, Inventory user, Accounts user, Website admin, System admin, Field visitor); status pills include icons; filters grouped. Existing actions/permissions preserved.",
        ask: "Should registration/CLI-created accounts keep showing an implicit “Field visitor” caption (D5), or be labelled differently?",
        tech: "admin/users page; existing user APIs and SYSTEM_ADMIN gate. Role labels mirror domain/access.ts ROLE_LABELS."
      },
      {
        id: "teams", shortTitle: "Teams", title: "Teams — constrained form and clear team cards", route: "/admin/teams", chapter: "Administration", persona: "neha",
        screen: teamsScreen(),
        see: [
          "Team cards: team name, manager, member count and Edit / Manage members actions.",
          "Right: Create team form constrained to a readable width — team name, manager select with role hint, members.",
          "Hints explain that team scope controls which tickets a manager sees."
        ],
        do: "Edit a team or its members, or create a new team with a manager and members.",
        next: "Step 8 shows the read-only Configuration page.",
        why: "The current Teams page looks broken/unstructured; a constrained form and clear cards make team management predictable.",
        changed: "Constrained form width, team cards with member counts, clear manager and member hints. Existing fields, validation and actions preserved.",
        ask: "Are team cards + a constrained create form the right layout for Teams?",
        tech: "admin/teams page: existing form fields and actions (manager role, members). No API change."
      },
      {
        id: "config", shortTitle: "Configuration", title: "Configuration — read-only environment settings, no secrets", route: "/admin/config", chapter: "Administration", persona: "neha",
        screen: configScreen(),
        see: [
          "Header Configuration with a Read-only pill and subtitle explaining values are managed centrally by deployment.",
          "Application panel: environment label, API base URL (sample), OIDC enabled, session cookie name, upload limit, language.",
          "Feature and safety settings panel: negative-stock override, second-person approval, audit retention, notification delivery, finance export, maintenance mode."
        ],
        do: "Review values only. There are no edit controls; changes require a deployment change by the platform owner.",
        next: "Step 9 shows Reports.",
        why: "A read-only view removes the false expectation that admins can change environment settings in the browser and keeps secrets hidden.",
        changed: "Read-only layout with grouped key-values, read-only badge and explicit note that no edit controls exist. No secrets or tokens displayed.",
        ask: "Is read-only configuration (T14 Option B) clear enough for administrators?",
        tech: "admin/config is read-only env-authoritative (T14 Option B). No mutation endpoints or UI added."
      },
      {
        id: "reports", shortTitle: "Reports", title: "Reports — filter visits and export CSV/JSON", route: "/reports", chapter: "Insight", persona: "arjun",
        screen: reportsScreen(),
        see: [
          "Header Reports with subtitle and scope note (team/centres the manager can see; dates filter by UTC day; displays in IST).",
          "Tabs Visits / Materials; filters From date, To date, District, Status; Apply filters / Clear and Export CSV / Export JSON.",
          "Visit report table: Ticket, Centre, Service type, Engineer, Status, Created (IST), with row count and paging."
        ],
        do: "Choose the report tab and period, apply filters, review rows and export CSV or JSON for the same scope and filters.",
        next: "Step 10 shows Audit; Step 11 shows Notifications.",
        why: "Managers need quick self-service reporting and export without asking for database access; scope and date basis must be clear.",
        changed: "Tabs, filters and export actions grouped clearly; scope/date-basis note visible; status pills with icons; row count shown. Existing filters, caps and exports unchanged.",
        ask: "Are the existing report filters/exports enough for this version, or is an on-screen summary needed?",
        tech: "reports page: Visits/Materials tabs, date/district/status/transaction_type filters, /api/exports/[kind] CSV/JSON with allow-list, backend caps 500 rows report / 10,000 export, scope by role. No API change."
      },
      {
        id: "audit", shortTitle: "Audit", title: "Audit trail — read-only, role-masked, filterable", route: "/audit", chapter: "Insight", persona: "neha",
        screen: auditScreen(),
        see: [
          "Header Audit with subtitle “Read-only, role-masked audit trail across permitted entities.” and Export CSV.",
          "Filters: Entity, Entity ID, Action, Actor, From/To date (UTC), Apply audit filters / Reset.",
          "Banner explains role masking and time display; events table shows When (IST), Actor, Action, Entity, Reason/note."
        ],
        do: "Filter to the events you need and export CSV using the same filters and masking. Fields hidden by your role stay hidden.",
        next: "Step 11 shows Notifications.",
        why: "Auditors and admins can trace who changed what and why; clear role-masking and timezone notes avoid misinterpretation.",
        changed: "Grouped filters, masking/timezone note prominent, clear table columns and wrapping. Existing audit endpoint, masking rules and export preserved.",
        ask: "Is the audit trail readable enough for admin/compliance use?",
        tech: "audit page + AuditExportButton; AUDIT_ROLES gate; role-masked fields; filters entity/entity_id/action/actor/reason/date UTC. No API change."
      },
      {
        id: "notifications", shortTitle: "Notifications", title: "Notifications — unread highlighted by icon + label, actions clear", route: "/notifications", chapter: "Insight", persona: "arjun",
        screen: notificationsScreen(),
        see: [
          "Header Notifications with subtitle; tabs All (3), Unread (1), Delivery monitor (System admin only).",
          "Inbox list: unread item highlighted with an Unread pill (icon + label) plus notification title, body, source and age; actions Open / Mark read / Dismiss.",
          "Mark all read available in the inbox header; delivery monitor tab note explains it is System admin only."
        ],
        do: "Open a notification to jump to the related record; mark one or all as read, or dismiss. System admins switch to Delivery monitor for delivery health and retries.",
        next: "Step 12 summarises decisions for approval.",
        why: "Alerts must be quick to scan and clearly actionable; unread state should not rely on colour alone.",
        changed: "Unread items use icon + label + subtle border; notification cards grouped with source and age; actions grouped clearly. Existing inbox/delivery monitor rules preserved.",
        ask: "Are notification actions (Open, Mark read, Dismiss) and the unread highlight right?",
        tech: "notifications page: inbox tabs All/Unread, Mark all read, restore/mark read/dismiss, delivery monitor for system_admin with retry confirmation. No API change."
      },
      {
        id: "approval", shortTitle: "Approval", title: "Approval summary & questions", route: "Approval summary", chapter: "Approve the flow", persona: "meera",
        screen: approvalSheet(),
        see: "A printable summary of six design points and the product decisions for master data, admin and insight.",
        do: "Use Print / Save PDF or record comments in flow-08-master-data-admin-insight/feedback.md.",
        next: "Once approved, all web flows are covered for stakeholder feedback before implementation.",
        why: "Approving the full set avoids rework and keeps admin/insight consistent with the core flows.",
        ask: "Do you approve Flow 08 as shown, or what should change?",
        tech: "No implementation before sign-off. D1/D2/D5, A10, A14 sorting and read-only config remain decisions recorded in plan v2.1."
      }
    ]
  };
})();

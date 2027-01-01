/* Flow 05 — Centre directory (clickable mockup). SAMPLE DATA only. */
(function () {
  "use strict";
  var U = window.MockUI;

  function appPage(crumb, body, active) {
    return U.webApp({
      role: "master_data_admin",
      persona: "meera",
      active: active || "centres",
      crumb: crumb,
      badges: { queue: 2, modelReview: 1, inventory: 3, notifications: "dot" },
      body: body
    });
  }

  function coverScreen() {
    return `<div class="site-page"><div class="cover">
      <div class="cover-top"><span class="eyebrow">Flow 05 · Centre directory</span>
        <h1>Find the right centre — and trust the contact, address and record you see</h1>
        <p class="cover-sub">How Meera Iyer (Master data admin) searches the centre directory, opens a centre with contact details first, understands address verification and record freshness in plain language, verifies contacts, proposes corrections and reaches related visits, equipment and history safely.</p>
        <div class="cover-personas">
          <div class="cover-persona">${U.avatar("meera")}<div><strong>Meera Iyer</strong><span>Master data admin · read, verify &amp; propose corrections</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.avatar("arjun")}<div><strong>Arjun Deshmukh</strong><span>Reporting manager · read-only lookup</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.icon("directory", 18)}<div><strong>Approved centre record</strong><span>Changes only through approval</span></div></div>
        </div></div>
      <div class="cover-body">
        <div class="cover-section-label">The lookup journey you are approving</div>
        <div class="journey-grid">
          <div class="journey-card"><span class="j-num">1</span><h3>Directory search</h3><p>Filter by centre name, district, PIN and status with server-side sorting and paging.</p></div>
          <div class="journey-card"><span class="j-num">2</span><h3>Contact first</h3><p>Open a centre: phone, contact person, then address with map link and services.</p></div>
          <div class="journey-card"><span class="j-num">3</span><h3>Plain-language record</h3><p>Version, approval and address verification explained with simple help text.</p></div>
          <div class="journey-card"><span class="j-num">4</span><h3>Contact verification</h3><p>Send a verification code and confirm the contact phone before service coordination.</p></div>
          <div class="journey-card"><span class="j-num">5</span><h3>Propose correction</h3><p>Master data / system admins propose a correction with a reason; it goes to Centre approvals.</p></div>
          <div class="journey-card"><span class="j-num">6</span><h3>Related records</h3><p>Visits, equipment, change requests and audit links — only where the current role can open them.</p></div>
        </div>
        <div class="cover-foot"><div><h4>What you are approving</h4><ul class="cover-list">
          <li>The existing filters, server sort and cursor paging, polished for clarity (only phone search needs backend work, A1).</li>
          <li>Contact-first layout: phone and contact person before address and services.</li>
          <li>Map link on the address; plain-language explanations for Version, Approved and Verification.</li>
          <li>Existing contact verification and propose-correction flows, with the correction routed to Centre approvals.</li>
          <li>Role-safe related-record links (visits, equipment, change requests, audit) with plain-text fallback where a role cannot open a parent.</li>
        </ul></div>
        <div class="cover-note"><span class="sample-tag">Sample data</span><br><br>Story: Sunrise Diagnostic Centre (CEN-PUN-0142), Pune · Contact Dr. Meera Joshi · +91 98765 43210.<br><br>Design mockup only — nothing is saved or sent.</div></div>
      </div>
    </div></div>`;
  }

  function directoryScreen() {
    var rows = [
      ["Sunrise Diagnostic Centre", "CEN-PUN-0142", "Pune", "+91 98765 43210", "v2", "01 Jan 2027", "01 Jan 2027"],
      ["Metro Diagnostics Andheri", "CEN-MUM-0107", "Mumbai", "+91 22 2678 1120", "v1", "14 Dec 2026", "14 Dec 2026"],
      ["LifeCare Diagnostics", "CEN-NGP-0031", "Nagpur", "+91 712 664 2210", "v3", "22 Dec 2026", "20 Dec 2026"],
      ["Apex Imaging Centre", "CEN-PUN-0110", "Pune", "+91 20 4001 8890", "v1", "05 Dec 2026", "05 Dec 2026"]
    ].map(function (r, i) {
      return `<tr class="${i === 0 ? "row-focus" : ""}">
        <td><span class="cell-main inline-link">${r[0]}</span><span class="cell-sub mono">${r[1]}</span></td>
        <td>${r[2]}</td><td class="mono">${r[3]}</td><td class="mono">${r[4]}</td><td>${r[5]}</td><td>${r[6]}</td>
        <td><span class="inline-link">Open</span></td></tr>`;
    }).join("");
    var body = `
      ${U.pageHead("Centre directory", "Search centres used by field service. Open a centre to review its address, contact verification, correction history and approved record.", `<span class="pill pill-neutral">${U.icon("info", 11)}<span>4 centres in scope</span></span>`)}
      <div class="banner banner-info">${U.icon("info", 14)}<span>Centre records change through approval. Corrections proposed here by Master data admin or System admin go to <strong>Centre approvals</strong>; the centre stays unchanged until they are approved.</span></div>
      <div class="form-card" style="padding:10px 11px">
        <div class="filters" style="margin:0">
          <div class="filter-field grow"><label for="cd-q">Centre name</label><div class="input-with-icon">${U.icon("search", 13)}<input id="cd-q" type="search" value="" placeholder="Search by centre name"></div></div>
          <div class="filter-field"><label for="cd-district">District</label><input id="cd-district" type="text" placeholder="District"></div>
          <div class="filter-field"><label for="cd-pin">PIN code</label><input id="cd-pin" type="text" placeholder="PIN code"></div>
          <div class="filter-field"><label for="cd-status">Status</label><select id="cd-status"><option>All statuses</option><option>Active</option><option>Inactive</option></select></div>
          <div class="filter-field"><label for="cd-sort">Sort</label><select id="cd-sort"><option>Name A–Z</option><option>Name Z–A</option><option>District</option><option>Phones</option><option>Version</option><option>Approved</option><option>Updated</option></select></div>
          <div class="filters-actions">${U.btn("Apply filters", "btn-primary")}${U.btn("Clear")}</div>
        </div>
        <div class="field-hint" style="margin-top:6px">Phone search is not yet supported — planned as backend item A1. District, PIN, status, sort and paging are already server-side.</div>
      </div>
      ${U.panel("Centres", "4 of 12 centres · sorted by Name A–Z", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact">
        <thead><tr><th>Centre ↑</th><th>District</th><th>Phones</th><th>Version</th><th>Approved</th><th>Updated</th><th><span class="sr-only">Open</span></th></tr></thead>
        <tbody>${rows}</tbody></table></div>
        <div class="panel-footer" style="margin:10px -13px -12px;padding:8px 13px"><span class="field-hint" style="margin:0">Showing 4 of 12 centres</span><span class="inline-link">Next page →</span></div>`)}
    `;
    return appPage('<span>Master data</span><span class="sep">/</span><span class="current">Centre directory</span>', body);
  }

  function centreHead(extra) {
    return `
      <div class="crumb-line"><span>Centre directory</span><span>/</span><span class="current">CEN-PUN-0142</span></div>
      ${U.pageHead("Sunrise Diagnostic Centre", "CEN-PUN-0142 · Diagnostic centre · Pune, Maharashtra", U.pill("success", "Active", "check") + ' <span class="id-chip">Version 2</span>')}
      ${extra || ""}`;
  }

  function detailScreen() {
    var body = centreHead() + `
      <div class="case-grid">
        <div class="case-main">
          ${U.panel("Contact", "Call before visiting", U.kv([
            ["Contact person", "Dr. Meera Joshi"],
            ["Primary phone", '<span class="mono">+91 98765 43210</span> <span class="tag tag-teal">Primary</span>'],
            ["Alternate phone", '<span class="mono">+91 20 2612 4455</span>'],
            ["Email", "frontdesk@sunrisediag.example"]
          ], "two-col"))}
          ${U.panel("Address", "Verified 14 Dec 2026", U.kv([
            ["Address", "2nd Floor, Sunrise Plaza, MG Road, Pune 411001"],
            ["District · State", "Pune · Maharashtra"],
            ["PIN code", '<span class="mono">411001</span>'],
            ["Coordinates", '18.5204° N, 73.8567° E <span class="inline-link" style="margin-left:8px">Open in Maps ' + U.icon("external", 11) + "</span>"]
          ], "two-col") + '<div class="field-hint" style="margin-top:7px">' + U.icon("check", 11) + " Address verification: <strong>Confirmed</strong> — confirmed from the shop-board photo on 14 Dec 2026. Verification explains how the address was checked, not how recently someone called.</div>")}
          ${U.panel("Services offered", "Used on tickets and quotations", '<div class="tag-list"><span class="tag tag-teal">X-Ray</span><span class="tag tag-teal">Ultrasound</span><span class="tag tag-teal">ECG</span><span class="tag tag-teal">Preventive maintenance</span></div>')}
        </div>
        <aside class="case-side">
          ${U.panel("Record", "Plain-language record facts", `
            <div class="list-card" style="margin-bottom:7px"><div class="list-card-title">Version 2 · Updated once</div><div class="list-card-sub">Created 14 Dec 2026. Latest update 01 Jan 2027 — contact phone corrected through an approved request.</div></div>
            <div class="list-card" style="margin-bottom:7px"><div class="list-card-title">Approved 01 Jan 2027 by Arjun Deshmukh</div><div class="list-card-sub">Approval means this record is the trusted centre master used by tickets and inventory deliveries.</div></div>
            <div class="list-card"><div class="list-card-title">Address verification: Confirmed</div><div class="list-card-sub">Confirmed from a field photo on 14 Dec 2026. This describes how the address was checked — not a recent phone call.</div></div>
          `)}
          ${U.panel("Next steps", "", `<div class="decision-actions">${U.btn("Verify contact", "", "phone")}${U.btn("Propose correction", "", "edit")}</div><span class="field-hint">Verification and correction actions are only available to Master data admin and System admin roles.</span>`)}
        </aside>
      </div>`;
    return appPage('<span>Master data</span><span class="sep">/</span><span class="current">Centre directory</span><span class="sep">/</span><span class="current">Sunrise Diagnostic Centre</span>', body);
  }

  function verificationScreen() {
    var body = centreHead() + `
      <div class="case-grid">
        <div class="case-main">
          ${U.panel("Contact verification", "Confirm the centre contact before coordination", `
            <div class="info-grid" style="margin-bottom:10px">
              <div class="info-block"><h4>Current contact</h4><p><strong>Dr. Meera Joshi</strong><br><span class="mono">+91 98765 43210</span><br>Address verification: <strong>Confirmed</strong> · 14 Dec 2026</p></div>
              <div class="info-block"><h4>Why verify?</h4><p>Confirms the centre phone belongs to the right contact person before the team uses it for service coordination or delivery calls.</p></div>
            </div>
            <div class="field-row">
              <div class="field"><label>Phone to verify</label><select><option>+91 98765 43210 · Dr. Meera Joshi (primary)</option><option>+91 20 2612 4455 · alternate</option></select></div>
              <div class="field"><label>Step 1 · Send code</label><div>${U.btn("Send verification code", "", "phone")}</div></div>
            </div>
            <div class="form-section" style="border-top:1px solid var(--line-soft);padding-top:10px;margin-top:2px">
              <div class="form-section-title"><span class="step-dot">2</span> Enter the code received by the contact</div>
              <div class="field-row">
                <div class="field"><label for="cv-code">Verification code</label><input id="cv-code" type="text" value="482913" placeholder="6-digit code"><span class="field-hint">Code sent a few seconds ago to +91 98765 43210.</span></div>
                <div class="field"><label>Step 2 · Verify</label><div>${U.btn("Verify contact", "btn-primary", "check")}</div></div>
              </div>
              <div class="callout">${"<strong>After verification</strong><p>The contact phone is marked verified for this centre and the event is recorded in the centre’s audit history. If the code is wrong or the contact cannot confirm, the record stays unchanged — try again or propose a correction."}</div>
            </div>
          `)}
        </div>
        <aside class="case-side">
          ${U.panel("Verification record", "Audit trail", U.timeline([
            { title: "Verification code sent", meta: "Today, 10:42 IST · Meera Iyer (Master data admin)" },
            { title: "Address verification confirmed", meta: "14 Dec 2026 · from shop-board photo" }
          ]))}
          ${U.panel("What this does not change", "", '<p class="panel-note">Verification confirms the contact; it does not edit the centre name, address or phones. Use Propose correction for changes.</p>')}
        </aside>
      </div>`;
    return appPage('<span>Master data</span><span class="sep">/</span><span class="current">Centre directory</span><span class="sep">/</span><span class="current">Sunrise Diagnostic Centre</span>', body);
  }

  function correctionScreen() {
    var body = centreHead() + `
      <div class="case-grid">
        <div class="case-main">
          ${U.panel("Propose correction", "Sent to Centre approvals · centre stays unchanged until approved", `
            <div class="callout"><strong>How corrections work</strong><p>Only Master data admin and System admin can propose corrections. Saving creates a change request for Centre approvals with your reason; the centre master updates only after a reviewer approves it.</p></div>
            <div class="field-row">
              <div class="field"><label for="corr-field">Field to correct</label><select id="corr-field"><option>Contact person</option><option>Phone</option><option>Email</option><option>Address</option><option>Services</option></select></div>
              <div class="field"><label for="corr-current">Current value</label><input id="corr-current" type="text" value="Dr. Meera Joshi" readonly></div>
            </div>
            <div class="field"><label for="corr-new">Proposed value <span class="req">*</span></label><input id="corr-new" type="text" value="Dr. Meera Joshi-Kulkarni"><span class="field-hint">Enter the corrected value exactly as it should appear in the centre master.</span></div>
            <div class="field"><label for="corr-reason">Reason for correction <span class="req">*</span></label><textarea id="corr-reason" rows="3">Shop board shows the updated spelling of the contact name — Dr. Meera Joshi → Dr. Meera Joshi-Kulkarni.</textarea><span class="field-hint">Required — the approver and audit record need to know why this change is requested.</span></div>
            <div class="decision-actions">${U.btn("Submit correction request", "btn-primary", "check")}${U.btn("Cancel")}</div>
          `)}
        </div>
        <aside class="case-side">
          ${U.panel("What happens next", "", '<ol class="timeline" style="padding-left:0">' +
            '<li class="tl-item"><span class="tl-dot"></span><div class="tl-body"><div class="tl-title">1. Change request created</div><div class="tl-meta">Appears in Centre approvals as an update for this centre.</div></div></li>' +
            '<li class="tl-item"><span class="tl-dot"></span><div class="tl-body"><div class="tl-title">2. Approver reviews evidence</div><div class="tl-meta">Approves (centre updates, version increments) or returns/rejects with a note.</div></div></li>' +
            '<li class="tl-item"><span class="tl-dot muted"></span><div class="tl-body"><div class="tl-title">3. History updated</div><div class="tl-meta">The correction, reviewer and time are recorded on the centre.</div></div></li></ol>')}
          ${U.panel("Pending request", "What the requester sees after submit", '<p class="panel-note" style="margin-bottom:8px">No pending change request for this centre right now. Submitting this form creates one.</p>' + U.pendingBox({
            title: "After submit: waiting with Centre approvals",
            stage: "Step 1 of 1 · Approval decision · Reporting manager / Master data admin / System admin approvers",
            rows: [
              ["Submitted", "Creates an update change request for this centre · centre stays unchanged"],
              ["Current holder", "Centre approvals queue · sample reviewer Arjun Deshmukh (Reporting manager)"],
              ["If approved", "Centre updates, version increments, history records the change"],
              ["If returned / rejected", "Reviewer note explains why; centre unchanged"]
            ],
            note: "If urgent, contact the Centre approvals reviewer (Reporting manager or Master data admin) and share the request ID. UX rule (A24): named reviewer + role when available, otherwise role queue; dev team decides data/API approach."
          }))}
        </aside>
      </div>`;
    return appPage('<span>Master data</span><span class="sep">/</span><span class="current">Centre directory</span><span class="sep">/</span><span class="current">Sunrise Diagnostic Centre</span>', body);
  }

  function relatedScreen() {
    var body = centreHead() + `
      <div class="case-grid">
        <div class="case-main">
          ${U.panel("Related records", "Links shown only where your role can open them", `
            <div class="role-section-label" style="margin-top:0">Visits</div>
            <div class="card-list" style="margin-bottom:10px">
              <div class="list-card" style="padding:8px 10px"><div class="list-card-head"><div><div class="list-card-title inline-link">TKT-2027-0042 · Preventive maintenance — X-ray suite</div><div class="list-card-sub">Rohan Mehta · 28 Dec 2026 · Completed</div></div>${U.pill("success", "Completed", "check")}</div></div>
              <div class="list-card" style="padding:8px 10px"><div class="list-card-head"><div><div class="list-card-title inline-link">TKT-2027-0039 · Cooling fan replacement</div><div class="list-card-sub">Rohan Mehta · 20 Dec 2026 · Completed</div></div>${U.pill("success", "Completed", "check")}</div></div>
            </div>
            <div class="role-section-label">Equipment</div>
            <div class="card-list" style="margin-bottom:10px">
              <div class="list-card" style="padding:8px 10px"><div class="list-card-head"><div><div class="list-card-title inline-link">Prestige X-Ray 500 · Serial XR-500-8821</div><div class="list-card-sub">Installed 14 Dec 2026 · 2 visits</div></div><span class="inline-link">Open</span></div></div>
              <div class="list-card" style="padding:8px 10px"><div class="list-card-head"><div><div class="list-card-title inline-link">Siemens Ultrasound 300 · Serial US-300-4410</div><div class="list-card-sub">Installed 14 Dec 2026 · 1 visit</div></div><span class="inline-link">Open</span></div></div>
            </div>
            <div class="role-section-label">Change history</div>
            <div class="card-list">
              <div class="list-card" style="padding:8px 10px"><div class="list-card-head"><div><div class="list-card-title inline-link">CR-1001 · New centre approved</div><div class="list-card-sub">Approved 01 Jan 2027 by Arjun Deshmukh</div></div>${U.pill("success", "Approved", "check")}</div></div>
              <div class="list-card" style="padding:8px 10px"><div class="list-card-head"><div><div class="list-card-title inline-link">CR-0988 · Contact phone corrected</div><div class="list-card-sub">Approved 14 Dec 2026 by Arjun Deshmukh</div></div>${U.pill("success", "Approved", "check")}</div></div>
            </div>
          `)}
        </div>
        <aside class="case-side">
          ${U.panel("Role-safe links", "", '<p class="panel-note">Links to Visits, Equipment, Change requests and Audit are rendered only when the current role can open them. If a role cannot open a related page, the reference appears as plain text instead of a link to “No access”.</p>')}
          ${U.panel("Opening a related record", "", '<p class="panel-note">These links use existing filtered endpoints (tickets?centre_id=, equipment?centre_id=, change-requests?centre_id=, audit) — frontend work only, no new backend API is required (A7 verify).</p>')}
        </aside>
      </div>`;
    return appPage('<span>Master data</span><span class="sep">/</span><span class="current">Centre directory</span><span class="sep">/</span><span class="current">Sunrise Diagnostic Centre</span>', body);
  }

  function approvalSheet() {
    var checks = [
      "<strong>Directory search:</strong> name search, district, PIN, status, server sort headers and cursor paging; phone search clearly marked as future backend work (A1).",
      "<strong>Contact first detail:</strong> Contact panel before Address; primary phone highlighted; map link on address; services shown as tags.",
      "<strong>Plain-language record:</strong> Version, Approved and Address verification explained with helper text — no unexplained internal terms.",
      "<strong>Contact verification:</strong> send code → enter code → verify contact; explains that verification confirms contact without editing the centre record.",
      "<strong>Propose correction:</strong> field, current value, proposed value and required reason; creates a change request that goes to Centre approvals; centre unchanged until approved.",
      "<strong>Related records:</strong> Visits, Equipment, Change history and Audit links only where the role can open them — plain-text reference otherwise.",
      "<strong>Where it is pending (new):</strong> propose-correction side panel shows an after-submit card: waiting with Centre approvals, Step 1 of 1, current holder (Reporting manager / Master data admin / System admin; sample reviewer), what happens on approval or return, and who to contact if urgent. UX rule (A24): named reviewer + role when available, otherwise role queue."
    ];
    return `<div class="site-page"><div class="approval-sheet">
      <div class="approval-hero"><span class="eyebrow">Flow 05 · Centre directory</span>
        <h1>Approval summary — centre directory</h1>
        <p>Please confirm these design decisions for Meera Iyer (Master data admin) and the read-only manager/inventory roles who look up centres.</p></div>
      <div class="approval-body">
        <div class="approval-grid">
          <div class="approval-card"><h3>${U.icon("check", 13)} Design to approve</h3>
            <ul class="check-list">${checks.map(function (c) { return '<li><span class="check-box"></span><span>' + c + "</span></li>"; }).join("")}</ul></div>
          <div>
            <div class="approval-card" style="margin-bottom:10px"><h3>${U.icon("shield", 13)} Decisions needed from Product Owner</h3>
              <div class="decision-row"><strong>Phone search (A1)</strong><span>The directory search matches centre name only. Phone search needs backend work — confirm if it is in scope for this version or stays a later backlog item.</span></div>
              <div class="decision-row"><strong>Related links (A7)</strong><span>Existing APIs support centre-filtered tickets, equipment, change requests and audit. Mockup treats related links as frontend-only pending role-gate verification. Confirm.</span></div>
              <div class="decision-row"><strong>Contact-first order</strong><span>Confirm Contact before Address and Services on the centre page (today Address appears first).</span></div>
              <div class="decision-row"><strong>Record wording</strong><span>Confirm plain-language labels: “Version 2 · Updated once”, “Address verification: Confirmed”, and the explanation that verification is not a recent phone call.</span></div>
              <div class="decision-row"><strong>Pending approver display (A24 — UX decided)</strong><span>UX rule: show the named approver and role when the system knows an assigned or eligible approver; otherwise show the role queue. Never show a bare “Pending”. Dev team decides how to supply and map the approver data.</span></div>
            </div>
            <div class="approval-card"><h3>${U.icon("info", 13)} Scope check</h3><p class="field-hint" style="margin:0">No new routes, field names, validation or permission changes. Correction and verification actions remain limited to existing permitted roles. External map link opens in a new tab; no new dependency.</p></div>
          </div>
        </div>
        <div class="approval-card" style="margin-top:12px"><h3>${U.icon("edit", 13)} Sign-off / changes requested</h3>
          <div class="signoff-grid"><div><div class="signoff-line"></div><div class="signoff-label">Approved / changes requested by</div></div><div><div class="signoff-line"></div><div class="signoff-label">Role</div></div><div><div class="signoff-line"></div><div class="signoff-label">Date</div></div></div>
          <div style="margin-top:8px"><div class="signoff-line"></div><div class="signoff-label">Comments / changes requested</div></div>
          <div class="print-note">${U.icon("printer", 12)} Use Print / Save PDF to share comments. Feedback log: flow-05-centre-directory/feedback.md.</div></div>
      </div>
    </div></div>`;
  }

  window.ANITA_FLOW = {
    id: "flow-05-centre-directory",
    shortTitle: "Centre directory",
    title: "Flow 05 — Centre directory",
    persona: "meera",
    personasNote: "SAMPLE DATA: fictional centre details — design mockup only, nothing is saved.",
    steps: [
      {
        id: "cover", shortTitle: "Overview", title: "Centre directory — find, understand and trust a centre record", route: "Flow overview", chapter: "Overview", persona: "meera",
        screen: coverScreen(),
        see: "A one-page map of the centre lookup and maintenance journey.",
        do: "Read the journey and press Next to search the directory, open a centre, verify contact, propose correction and inspect related records.",
        next: "Step 2 opens the Centre directory list.",
        why: "Staff need to call the right person, reach the right address and know how fresh and verified the record is.",
        ask: "Does this cover how your team looks up and corrects centre records?",
        tech: "Grounded in /centres, /centres/[id], CentreCorrectionForm, ContactVerificationPanel; existing backend q/district/pin/status/sort/cursor/total_count."
      },
      {
        id: "directory", shortTitle: "Directory", title: "Centre directory — search, filter, sort and page", route: "/centres", chapter: "Find a centre", persona: "meera",
        screen: directoryScreen(),
        see: [
          "Page header <strong>Centre directory</strong> with count; a banner explains that centre changes go through Centre approvals.",
          "Filters: Centre name, District, PIN code, Status and Sort, with Apply filters / Clear. Server sort headers on the table (sorted by Name A–Z).",
          "Table rows: centre name + code, district, phones, version, approved date, updated date and Open. Cursor paging shows “Showing 4 of 12 centres”."
        ],
        do: "Filter to find a centre, change the sort if needed, then open the row to view its full record.",
        next: "Step 3 opens Sunrise Diagnostic Centre with contact information first.",
        why: "Existing filters and sorting already work server-side; clearer labels, active sort indicators and result counts make them easier to use.",
        changed: "Filters, server sort and cursor paging are existing features — polished for clarity. Phone search is not yet available (A1 backend) and is labelled honestly instead of pretending to work.",
        ask: "Is the filter set right? Should phone search (A1) be included in this version or later?",
        tech: "centres/page.tsx + GET /v1/centres (q name only, district, pin, status, sort allow-list, cursor, total_count). No backend change except A1 if approved."
      },
      {
        id: "detail", shortTitle: "Centre detail", title: "Open a centre — contact first, then address, services and record", route: "/centres/CEN-PUN-0142", chapter: "Understand the centre", persona: "meera",
        screen: detailScreen(),
        see: [
          "Header: centre name, code, type, district/state, Active pill and version chip.",
          "<strong>Contact</strong> appears before Address: contact person, primary phone highlighted, alternate phone and email.",
          "<strong>Address</strong> includes a map link and a plain explanation of Address verification.",
          "<strong>Services offered</strong> as readable tags; the right column explains Version, Approved and Address verification in plain language and shows the available next steps by role."
        ],
        do: "Call or visit using Contact first; use the map link for directions; check the record facts to understand how fresh and verified the record is.",
        next: "Step 4 shows contact verification; Step 5 shows proposing a correction.",
        why: "Most users open a centre to contact it — putting phone and contact person first saves time and avoids scrolling past the address.",
        changed: "Contact moved before Address; map link added; Version/Approved/Verification rewritten in plain language with helper text; role-appropriate actions shown.",
        ask: "Is Contact-before-Address the right order? Is the plain-language record wording clear?",
        tech: "centres/[id]/page.tsx: existing Contact, Address, Services, Record panels. Map link opens an external maps URL in a new tab — no new dependency. No field changes."
      },
      {
        id: "verification", shortTitle: "Contact verification", title: "Verify a contact — send code, enter code, confirm", route: "/centres/CEN-PUN-0142#contact-verification", chapter: "Maintain trust", persona: "meera",
        screen: verificationScreen(),
        see: [
          "Current contact summary and why verification matters.",
          "Step 1: choose the phone to verify and Send verification code.",
          "Step 2: enter the code received by the contact and choose Verify contact.",
          "The side panel explains that verification confirms the contact and is audited; it does not edit the centre record."
        ],
        do: "Send the code to the contact, enter the code they receive and verify. If they cannot confirm, try again or propose a correction instead.",
        next: "Step 5 shows how to propose a correction when a record value itself is wrong.",
        why: "Verification reduces wrong-number calls and delivery mistakes and leaves an auditable record of when contact was confirmed.",
        changed: "Clear two-step layout, explanation of purpose and what verification does not change. Existing verification API and role gates preserved.",
        ask: "Is the two-step verify flow clear and safe for master data staff?",
        tech: "Existing GET/POST /v1/centres/{id}/contact-verification and POST .../verify; ContactVerificationPanel preserved. No API change."
      },
      {
        id: "correction", shortTitle: "Propose correction", title: "Propose a correction — reason required, approval before change", route: "/centres/CEN-PUN-0142#propose-correction", chapter: "Maintain trust", persona: "meera",
        screen: correctionScreen(),
        see: [
          "Form fields: Field to correct, Current value (read-only), Proposed value (required) and Reason for correction (required).",
          "A callout explains that saving creates a change request for Centre approvals and the centre stays unchanged until approval.",
          "The side panel shows the three-step path (change request created → approver reviews → history updated) and an after-submit card: waiting with Centre approvals · Step 1 of 1 · sample reviewer Arjun Deshmukh · what happens on approval/return · who to contact if urgent."
        ],
        do: "Choose the field, enter the corrected value and why, then submit. The request appears in Centre approvals for a reviewer.",
        next: "Step 6 shows related visits, equipment and change history on the centre page.",
        why: "Going through approval keeps the centre master trustworthy and preserves an audit trail of who changed what and why.",
        changed: "Form grouped clearly with current vs proposed value and required reason; explains the approval path and where the request will be pending, with holder and contact hint. Existing CentreCorrectionForm fields/actions preserved.",
        ask: "Is the correction form clear about who can submit and what happens after submission?",
        tech: "CentreCorrectionForm + POST change-request API (existing); request enters /queue. Role gate MASTER_DATA_ROLES preserved. No API change."
      },
      {
        id: "related", shortTitle: "Related records", title: "Related visits, equipment and history — only links the role can open", route: "/centres/CEN-PUN-0142#related", chapter: "Understand the centre", persona: "meera",
        screen: relatedScreen(),
        see: [
          "Grouped <strong>Visits</strong>, <strong>Equipment</strong> and <strong>Change history</strong> cards with status and summary metadata.",
          "Every related link opens only if the current role can open the destination page; otherwise the reference is plain text.",
          "A side note confirms these use existing centre-filtered endpoints — no new backend API."
        ],
        do: "Open a visit, equipment record or change request when you need more context; links respect your role automatically.",
        next: "Step 7 summarises decisions for approval.",
        why: "A centre record is more useful when you can jump to its visits and equipment without hitting No access.",
        changed: "Added related-record links using existing filtered APIs (tickets?centre_id=, equipment?centre_id=, change-requests?centre_id=, audit) with role-safe rendering; bounded fetches/graceful failure.",
        ask: "Are Visits, Equipment and Change history the right related records to show on a centre?",
        tech: "A7 frontend-only pending role-gate verification; existing APIs. No new queries/API. Role check server-side; breadcrumbs plain-text fallback for inaccessible parents."
      },
      {
        id: "approval", shortTitle: "Approval", title: "Approval summary & questions", route: "Approval summary", chapter: "Approve the flow", persona: "meera",
        screen: approvalSheet(),
        see: "A printable summary of seven design points and the product decisions for the centre directory.",
        do: "Use Print / Save PDF or record comments in flow-05-centre-directory/feedback.md.",
        next: "Once approved, this directory layout is reused wherever a centre reference appears.",
        why: "Approving the flow avoids rework and keeps centre information consistent everywhere.",
        ask: "Do you approve Flow 05 as shown, or what should change?",
        tech: "No implementation before sign-off. A1 phone search backend and A7 related links frontend verify decisions remain open."
      }
    ]
  };
})();

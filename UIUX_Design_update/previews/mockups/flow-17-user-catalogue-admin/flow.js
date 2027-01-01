/* Flow 17 — User & catalogue administration forms (clickable mockup). SAMPLE DATA only. */
(function () {
  "use strict";
  var U = window.MockUI;

  var ROLE_BADGES = {
    system_admin: { queue: 2, tickets: 1, commercialApprovals: 1, inventory: 3, modelReview: 1, notifications: "dot" },
    master_data_admin: { queue: 2, modelReview: 1, inventory: 3, notifications: "dot" }
  };

  function crumb(path) {
    return path.split(" / ").map(function (p, i, arr) {
      return i === arr.length - 1 ? '<span class="current">' + p + "</span>" : "<span>" + p + "</span>";
    }).join('<span class="sep">/</span>');
  }
  function appPage(active, path, body, opts) {
    opts = opts || {};
    var role = opts.role || "system_admin";
    var persona = opts.persona || (role === "system_admin" ? "neha" : "meera");
    return U.webApp({ role: role, persona: persona, active: active, crumb: crumb(path), badges: ROLE_BADGES[role], body: body });
  }
  function field(label, control, hint, req, opt) {
    return '<div class="field"><label>' + label + (req ? ' <span class="req">*</span>' : "") + (opt ? ' <span class="opt">' + opt + "</span>" : "") + "</label>" + control + (hint ? '<span class="field-hint">' + hint + "</span>" : "") + "</div>";
  }
  function invalidField(label, control, hint, error, req) {
    return '<div class="field invalid"><label>' + label + (req ? ' <span class="req">*</span>' : "") + "</label>" + control + (hint ? '<span class="field-hint">' + hint + "</span>" : "") + '<span class="field-error">' + U.icon("alert", 11) + "<span>" + error + "</span></span></div>";
  }
  function check(label, checked) {
    return '<label class="field-check"><input type="checkbox"' + (checked ? " checked" : "") + "> " + label + "</label>";
  }
  function checklistRows(items) {
    return items.map(function (t, i) {
      return '<div class="checklist-row"><span class="checklist-num">' + (i + 1) + '</span><input type="text" value="' + t + '"><span class="cl-controls"><span class="cl-btn" title="Move up">↑</span><span class="cl-btn" title="Move down">↓</span><span class="cl-btn cl-remove">Remove</span></span></div>';
    }).join("");
  }

  /* ------------------------------------------------------------------ cover */

  function coverScreen() {
    return `<div class="site-page"><div class="cover">
      <div class="cover-top"><span class="eyebrow">Flow 17 · User &amp; catalogue administration forms</span>
        <h1>Create and edit accounts, teams and catalogue records safely — with clear fields, errors and role gates</h1>
        <p class="cover-sub">How Neha Kulkarni (System admin) manages staff accounts and teams, and how Meera Iyer (Master data admin) maintains service types, the billable services catalogue and catalogue models — with the real form fields, live validation messages, saved confirmations and role boundaries.</p>
        <div class="cover-personas">
          <div class="cover-persona">${U.avatar("neha")}<div><strong>Neha Kulkarni</strong><span>System admin · users &amp; teams</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.avatar("meera")}<div><strong>Meera Iyer</strong><span>Master data admin · service types, services, models</span></div></div>
        </div></div>
      <div class="cover-body">
        <div class="cover-section-label">The administration forms you are approving</div>
        <div class="journey-grid">
          <div class="journey-card"><span class="j-num">1</span><h3>Users</h3><p>New staff account form, approval coverage panel, per-user edit card with status, team and roles.</p></div>
          <div class="journey-card"><span class="j-num">2</span><h3>Teams</h3><p>Create or edit a team with a manager chosen from active users only; clear created/updated outcomes.</p></div>
          <div class="journey-card"><span class="j-num">3</span><h3>Service types</h3><p>Label, lower-case code with live preview, checklist editor with ordering and a manager-approval toggle.</p></div>
          <div class="journey-card"><span class="j-num">4</span><h3>Services</h3><p>Billable catalogue: SAC/HSN, standard charge in rupees and GST % — the server prices every quotation line.</p></div>
          <div class="journey-card"><span class="j-num">5</span><h3>Catalogue models</h3><p>Permanent product code, brand, family, public description, active state and the website-published rule.</p></div>
          <div class="journey-card"><span class="j-num">6</span><h3>Errors, saves &amp; role gates</h3><p>Exact messages in the A24 error anatomy, saved confirmations, and who can open or change each page.</p></div>
        </div>
        <div class="cover-foot"><div><h4>What you are approving</h4><ul class="cover-list">
          <li>Existing admin forms shown with their real fields, hints and inline validation — no new fields, routes or rules.</li>
          <li>Exact server-side messages for duplicates, approver coverage, an inactive manager, the publish rule and role refusal.</li>
          <li>Live saved pattern kept: redirect banner (“User created.”, “Team updated.”, “<label> created/updated.”) plus the saved row or card.</li>
          <li>Role boundaries stated plainly: System admin for Users and Teams; Master data admin or System admin for Service types, Services and Models.</li>
        </ul></div>
        <div class="cover-note"><span class="sample-tag">Sample data</span><br><br>People: Neha Kulkarni (System admin), Meera Iyer (Master data admin), Priya Nair (Inventory user), Arjun Deshmukh (Reporting manager), Rohan Mehta (Field visitor). All names, phones, codes, charges and messages are sample data.<br><br>Design mockup only — nothing is saved or connected to the live app.</div></div>
      </div>
    </div></div>`;
  }

  /* ------------------------------------------------------------------ users */

  function usersCreateScreen() {
    var accounts = [
      ["Neha Kulkarni", "+91 98555 66778", "System admin", "—", "active"],
      ["Priya Nair", "+91 98111 22334", "Inventory user", "Inventory Operations", "active"],
      ["Arjun Deshmukh", "+91 98222 33445", "Reporting manager", "Pune Service Team", "active"],
      ["Meera Iyer", "+91 98333 44556", "Master data admin", "—", "active"],
      ["Rohan Mehta", "+91 98666 77889", "Field visitor", "Pune Service Team", "active"],
      ["Sana Khan", "+91 98555 66778", "Website admin", "—", "active"]
    ].map(function (r) {
      return `<tr><td><span class="cell-main">${r[0]}</span><span class="cell-sub mono">${r[1]}</span></td><td><span class="tag">${r[2]}</span><span class="cell-sub">${r[3]}</span></td><td>${U.statusPill(r[4])}</td></tr>`;
    }).join("");

    var body = `
      ${U.pageHead("Users", "Staff accounts, roles and team membership. Role changes apply to the next request.", "")}
      ${U.panel("Approval coverage", U.pill("success", "Covered", "check"), `
        <p class="field-hint" style="margin-top:0">Inventory approval roles are global. At least two active approvers are required in each group because a submitter can never approve their own movement.</p>
        ${U.kv([
          ["Normal movements", "2 active inventory approvers — covered"],
          ["Negative-stock overrides", "2 active override approvers — covered"]
        ], "two-col kv-small")}
        <p class="field-hint" style="margin-top:8px">Active inventory approvers eligible to decide movements: <strong>Priya Nair</strong> <span class="queue-sub" style="display:inline">Inventory user</span> · <strong>Meera Iyer</strong> <span class="queue-sub" style="display:inline">Master data admin</span> · <strong>Neha Kulkarni</strong> <span class="queue-sub" style="display:inline">System admin</span></p>
      `)}
      <div class="split-2">
        <div>
          ${U.panel("New staff account", "Creates an active account", `
            <div class="field-row">
              ${field("Phone", '<input type="text" value="+91 98777 11223" placeholder="+9198...">', "Digits with country code; 7–15 digits are accepted.", true)}
              ${field("Name", '<input type="text" value="Sneha Kulkarni" maxlength="200">', "", true)}
            </div>
            <div class="field-row">
              ${field("Email", '<input type="email" value="sneha.kulkarni@example.test" maxlength="320">', "Optional. Must be unique when entered.", false)}
              ${field("Employee code", '<input type="text" value="EMP-0142" maxlength="50">', "Optional. Must be unique when entered.", false)}
            </div>
            ${field("Team", '<select><option>No team</option><option>Pune Service Team</option><option>Mumbai Service Team</option><option selected>Nagpur Service Team</option><option>Inventory Operations</option></select>', "Controls which team the user belongs to; team scope decides which tickets a manager sees.", false)}
            <fieldset class="field-group">
              <legend>Roles</legend>
              ${check("Field visitor / service engineer", false)}
              ${check("Reporting manager", true)}
              ${check("Master-data administrator", false)}
              ${check("Inventory / store user", false)}
              ${check("Website / content administrator", false)}
              ${check("System administrator", false)}
              <span class="field-hint" style="margin-top:4px">Choose one or more roles. If no role is ticked, the account is created as Field visitor.</span>
            </fieldset>
            <div class="decision-actions">${U.btn("Create user", "btn-primary", "plus")}${U.btn("Cancel")}</div>
          `)}
        </div>
        <aside class="case-side">
          ${U.panel("Accounts", "6 accounts · excerpt · each row opens its edit card", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact"><thead><tr><th>Account</th><th>Role · team</th><th>Status</th></tr></thead><tbody>${accounts}</tbody></table></div>`)}
          ${U.panel("Before you create", "", `
            <div class="callout"><strong>Role changes apply from the next request</strong><p>The dashboard reads role claims from the session; the API re-reads the user's roles from the database on each call. Changes are recorded in the audit trail.</p></div>
            <div class="callout" style="margin-top:7px"><strong>Keep coverage covered</strong><p>At least two active inventory approvers and two active override approvers must stay active. Check Approval coverage before you suspend an account or remove an inventory role.</p></div>
            <div class="callout" style="margin-top:7px"><strong>Accounts user is not in this list</strong><p>The live role list on this form has six options. Confirm whether the Accounts user role is assigned elsewhere by design.</p></div>
          `)}
        </aside>
      </div>`;
    return appPage("admin-users", "Administration / Users", body);
  }

  function usersSavedScreen() {
    var body = `
      ${U.pageHead("Users", "Staff accounts, roles and team membership. Role changes apply to the next request.", "")}
      <div class="banner banner-ok" role="status">${U.icon("check", 14)}<span><strong>User created.</strong></span></div>
      <div class="split-2">
        <div>
          ${U.panel("Sneha Kulkarni", U.statusPill("active"), `
            <p class="muted" style="margin:0 0 9px;font-size:12px">+91 98777 11223 · sneha.kulkarni@example.test · EMP-0142</p>
            ${field("Name", '<input type="text" value="Sneha Kulkarni" maxlength="200">', "", true)}
            <div class="field-row">
              ${field("Status", '<select><option selected>active</option><option>suspended</option><option>pending verification</option></select>', "Set to suspended to deactivate the account.", false)}
              ${field("Team", '<select><option>No team</option><option>Pune Service Team</option><option>Mumbai Service Team</option><option selected>Nagpur Service Team</option><option>Inventory Operations</option></select>', "", false)}
            </div>
            <fieldset class="field-group">
              <legend>Roles</legend>
              ${check("Field visitor / service engineer", false)}
              ${check("Reporting manager", true)}
              ${check("Master-data administrator", false)}
              ${check("Inventory / store user", false)}
              ${check("Website / content administrator", false)}
              ${check("System administrator", false)}
            </fieldset>
            <div class="decision-actions">${U.btn("Save changes", "btn-primary", "check")}</div>
          `)}
        </div>
        <aside class="case-side">
          ${U.panel("What saving does", "", U.kv([
            ["Applies from", "The user's next request"],
            ["Recorded in", "Audit trail — actor, before → after"],
            ["Your own account", "You cannot change your own roles or status"],
            ["Coverage guard", "Blocked if fewer than two active approvers would remain"]
          ], "one-col kv-small"))}
          ${U.panel("After an edit", "Saved message", '<div class="banner banner-ok" role="status">' + U.icon("check", 14) + '<span><strong>User updated.</strong></span></div><p class="panel-note" style="margin-top:6px">The page reloads with the same banner pattern and the account card shows the new values. Status “suspended” is how an account is deactivated.</p>')}
          ${U.panel("Deactivate vs delete", "", '<p class="panel-note">There is no delete on this page. Suspending the account keeps its history, tickets and audit references intact while blocking new sign-ins.</p>')}
        </aside>
      </div>`;
    return appPage("admin-users", "Administration / Users", body);
  }

  function usersErrorsScreen() {
    var body = `
      ${U.pageHead("Users", "Staff accounts, roles and team membership. Role changes apply to the next request.", "")}
      <div class="split-2">
        <div>
          ${U.panel("Create — duplicate phone, email or employee code", "Error anatomy (A24)", `
            <div class="banner banner-error" role="alert">${U.icon("alert", 14)}<span><strong>A user with this phone number already exists.</strong> The account was not created; everything you typed is kept.</span></div>
            ${U.kv([
              ["What happened", "The new staff account was not created."],
              ["Why", "The phone number +91 98111 22334 already belongs to Priya Nair. Email and employee code must also be unique."],
              ["What to do", "Search the list and edit the existing account, or enter a different phone number and Create user again."]
            ], "one-col kv-small")}
          `)}
          ${U.panel("Edit — approver coverage would drop below two", "Blocked until fixed", U.pendingBox({
            warn: true, icon: "alert",
            title: "Roles not saved — at least two active inventory approvers are required",
            stage: "APPROVER_COVERAGE_REQUIRED · shown as the page error banner",
            rows: [
              ["What happened", "Priya Nair's Inventory user role was not removed (or the account was not suspended)."],
              ["Why", "Only one other active inventory approver would remain, and nobody can approve their own movement."],
              ["What to do", "Assign another eligible approver first, then make this change."],
              ["Override group", "At least two active override approvers (inventory user or system admin) must also remain."]
            ],
            note: "Two exact messages: ‘At least two active inventory approvers are required so another person can approve every movement. Assign another eligible approver before removing this role or suspending this account.’ and the matching override-approver message."
          }))}
          ${U.panel("Edit — your own account", "Blocked", `
            <div class="banner banner-error" role="alert">${U.icon("alert", 14)}<span><strong>You cannot change your own roles or status.</strong> Name, team and other fields can still be saved.</span></div>
            ${U.kv([
              ["What happened", "The change to roles or status was rejected."],
              ["Why", "You are signed in as this account — self-approval and self-elevation are not allowed."],
              ["What to do", "Ask another system administrator to change your roles or status."]
            ], "one-col kv-small")}
          `)}
        </div>
        <aside class="case-side">
          ${U.panel("Exact messages you may see", "Server copy", `<ul class="msg-list">
            <li><span class="msg-tag">Blank</span><code>Enter a phone number and a name.</code></li>
            <li><span class="msg-tag">Phone</span><code>Phone number is not valid.</code> (7–15 digits after normalising)</li>
            <li><span class="msg-tag">Duplicate</span><code>A user with this phone number already exists.</code></li>
            <li><span class="msg-tag">Duplicate</span><code>A user with this email already exists.</code></li>
            <li><span class="msg-tag">Duplicate</span><code>A user with this employee code already exists.</code></li>
            <li><span class="msg-tag">Name</span><code>Enter the user name.</code></li>
            <li><span class="msg-tag">Own account</span><code>You cannot change your own roles or status.</code></li>
            <li><span class="msg-tag">Coverage</span><code>At least two active inventory approvers are required …</code></li>
            <li><span class="msg-tag">Coverage</span><code>At least two active override approvers …</code></li>
          </ul>`)}
          ${U.panel("How errors behave here", "", `
            <div class="callout"><strong>Input is always kept</strong><p>After a rejected create or edit, the page reloads with your values still in the form so you only fix the one field named.</p></div>
            <div class="callout" style="margin-top:7px"><strong>No Retry button</strong><p>Validation, duplicate and coverage errors are not transient — the fix is a field change or another approver, so the action is to correct and save again.</p></div>
          `)}
        </aside>
      </div>`;
    return appPage("admin-users", "Administration / Users", body);
  }

  /* ------------------------------------------------------------------ teams */

  function teamsScreen() {
    var teams = [
      ["Pune Service Team", "Manager: Arjun Deshmukh · 4 members"],
      ["Mumbai Service Team", "Manager: Sneha Kulkarni · 3 members"],
      ["Inventory Operations", "Manager: Priya Nair · 2 members"],
      ["Nagpur Service Team", "No manager · 0 members"]
    ].map(function (t) {
      return `<div class="list-card"><div class="list-card-head"><div><div class="list-card-title">${t[0]}</div><div class="list-card-sub">${t[1]}</div></div><span class="row-action">Edit team</span></div></div>`;
    }).join("");
    var body = `
      ${U.pageHead("Teams", "Teams and the manager whose approvals and scope apply to their members.", "")}
      <div class="banner banner-ok" role="status">${U.icon("check", 14)}<span><strong>Team updated.</strong></span></div>
      <div class="split-2">
        <div>
          ${U.panel("Pune Service Team", "4 members · edit", `
            ${field("Team name", '<input type="text" value="Pune Service Team" maxlength="120">', "", true)}
            ${field("Manager", '<select><option>No manager</option><option selected>Arjun Deshmukh · Reporting manager</option><option>Sneha Kulkarni · Reporting manager</option><option>Priya Nair · Inventory user</option></select>', "Only active users appear in this list. Leave as No manager if the team has no manager yet.", false)}
            <div class="decision-actions">${U.btn("Save changes", "btn-primary", "check")}${U.btn("Cancel")}</div>
          `)}
          ${U.panel("New team", "Creates an empty team", `
            ${field("Name", '<input type="text" value="Nagpur Service Team" maxlength="120" placeholder="Team name">', "", true)}
            ${field("Manager", '<select><option selected>No manager</option><option>Arjun Deshmukh · Reporting manager</option><option>Sneha Kulkarni · Reporting manager</option><option>Priya Nair · Inventory user</option></select>', "The list contains active users only — a suspended user cannot be chosen.", false)}
            <div class="decision-actions">${U.btn("Create team", "btn-primary", "plus")}${U.btn("Cancel")}</div>
          `)}
        </div>
        <aside class="case-side">
          ${U.panel("Teams", "4 teams", '<div class="card-list">' + teams + "</div>")}
          ${U.panel("Outcomes &amp; errors", "Exact copy", `
            <div class="banner banner-ok" role="status">${U.icon("check", 14)}<span><strong>Team created.</strong></span></div>
            <div class="banner banner-error" role="alert">${U.icon("alert", 14)}<span><strong>Enter a team name.</strong> The team was not saved — type the name and choose Create team again.</span></div>
            <div class="banner banner-error" role="alert">${U.icon("alert", 14)}<span><strong>Choose an active user as the team manager.</strong> The selected manager is suspended or no longer available. Pick an active user or No manager, then save again.</span></div>
            <p class="panel-note" style="margin-top:6px">A successful create also shows “Team created.”; a successful edit shows “Team updated.” — the page reloads with the banner at the top.</p>
          `)}
          ${U.panel("Members are not added here", "", '<p class="panel-note">Team membership is set on each person: open <strong>Users</strong>, edit the account and choose the <strong>Team</strong>. The member count on each team card updates from those assignments — creating a team does not add members.</p>')}
        </aside>
      </div>`;
    return appPage("admin-teams", "Administration / Teams", body);
  }

  /* ------------------------------------------------------------ service types */

  function serviceTypeCreateScreen() {
    var list = [
      ["st_pm_xray", "Preventive maintenance — X-ray suite", "active", "Approval required", "4 items"],
      ["st_pm_usg", "Preventive maintenance — Ultrasound", "active", "Approval required", "3 items"],
      ["st_install", "Installation &amp; commissioning", "active", "No approval", "5 items"],
      ["st_cal_inst", "Calibration — on-site", "active", "Approval required", "2 items"]
    ].map(function (r) {
      return `<tr><td><span class="cell-main">${r[1]}</span><span class="cell-sub"><span class="mono">${r[0]}</span> · ${r[4]}</span></td><td>${U.statusPill(r[2])}</td><td>${r[3] === "Approval required" ? U.pill("warning", "Required", "clock") : U.pill("neutral", "Not required", "dash")}</td></tr>`;
    }).join("");
    var items = ["Confirm scanner power-off procedure completed", "Run image quality test", "Clean gantry and check indicator lights"];
    var body = `
      ${U.pageHead("Service types", "The visit purposes a field user can choose, and whether they need approval.", "")}
      <div class="banner banner-info">${U.icon("info", 14)}<span><strong>Service types</strong> are visit purposes on tickets (approval + checklist, no price). Billable quotation items live in <strong>Services</strong>.</span></div>
      <div class="split-2" style="grid-template-columns:1.25fr 1fr">
        <div>
          ${U.panel("New service type", "Used as visit purpose on tickets", `
            ${field("Label", '<input type="text" value="Preventive maintenance — CT scanner">', "Shown to field engineers in the visit-purpose picker.", true)}
            ${field("Code", '<input type="text" value="PM-CT-SCAN">', "Permanent identifier used in tickets and reports; saved lower-case with spaces and hyphens converted to underscores.", true)}
            <div class="code-preview" style="margin:-6px 0 10px">${U.icon("arrowRight", 11)}<span>Saved as</span> <code>pm_ct_scan</code></div>
            <div class="field">
              <label>Checklist items</label>
              <span class="field-hint" style="margin:0 0 5px">Engineers tick these items before completing a visit. Up to 50 items, 200 characters each.</span>
              <div class="checklist-editor">
                ${checklistRows(items)}
                <div class="m-row" style="justify-content:flex-start;gap:8px;margin-top:6px"><span class="cl-add">${U.icon("plus", 11)} Add item</span><span class="field-hint" style="margin:0">3 items · max 50 items</span></div>
                <div class="checklist-preview"><span class="field-hint" style="margin:0">Engineers will see:</span><ol>${items.map(function (t) { return "<li>" + t + "</li>"; }).join("")}</ol></div>
              </div>
            </div>
            <div class="field">
              ${check("Requires manager approval", true)}
              <span class="field-hint">On: new tickets start as Pending approval and wait for a manager. Off: new tickets start Approved — unless an active approval rule still applies.</span>
              <span class="field-hint">Effective for new tickets: Pending approval until a manager decides. An active approval rule may still require approval when this is Off.</span>
            </div>
            <div class="decision-actions">${U.btn("Create service type", "btn-primary", "plus")}${U.btn("Cancel")}</div>
          `)}
        </div>
        <aside class="case-side">
          ${U.panel("Service types", "Excerpt · label + code + checklist, status, approval", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact"><thead><tr><th>Service type</th><th>Status</th><th>Approval</th></tr></thead><tbody>${list}</tbody></table></div>`)}
          ${U.panel("Code rules", "Permanent identifier", `<ul class="cover-list" style="font-size:12px">
            <li>Saved lower-case; spaces and hyphens become underscores — <code class="mono">PM-CT-SCAN</code> becomes <code class="mono">pm_ct_scan</code>.</li>
            <li>2–40 characters: lower-case letters, digits or underscores; first character is a letter or digit.</li>
            <li>The preview updates as you type; the server still checks for duplicates on save.</li>
          </ul>`)}
          ${U.panel("After you save", "", '<div class="banner banner-ok" role="status">' + U.icon("check", 14) + '<span><strong>Preventive maintenance — CT scanner created.</strong></span></div><p class="panel-note" style="margin-top:6px">The saved message uses the label: “&lt;label&gt; created.” for a new service type and “&lt;label&gt; updated.” after an edit.</p>')}
        </aside>
      </div>`;
    return appPage("admin-service-types", "Master data / Service types", body, { role: "master_data_admin", persona: "meera" });
  }

  function serviceTypeEditScreen() {
    var items = ["Confirm scanner power-off procedure completed", "Run image quality test", "Clean gantry and check indicator lights"];
    var body = `
      ${U.pageHead("Service types", "The visit purposes a field user can choose, and whether they need approval.", "")}
      <div class="split-2" style="grid-template-columns:1.25fr 1fr">
        <div>
          ${U.panel("Preventive maintenance — CT scanner", "Edit · validation example", `
            <div class="banner banner-error" role="alert">${U.icon("alert", 14)}<span><strong>Changes not saved — 1 field needs attention.</strong> Fix the highlighted field below and save again. Your other edits are kept.</span></div>
            ${field("Code (cannot be changed)", '<input type="text" value="pm_ct_scan" readonly>', "The code is locked after creation so tickets and reports keep their reference.", false)}
            ${invalidField("Label", '<input type="text" value="" aria-invalid="true">', "Shown to field engineers in the visit-purpose picker.", "Enter a service type label.", true)}
            <div class="field">
              <label>Checklist items</label>
              <span class="field-hint" style="margin:0 0 5px">Engineers tick these items before completing a visit. Up to 50 items, 200 characters each.</span>
              <div class="checklist-editor">
                ${checklistRows(items)}
                <div class="m-row" style="justify-content:flex-start;gap:8px;margin-top:6px"><span class="cl-add">${U.icon("plus", 11)} Add item</span><span class="field-hint" style="margin:0">3 items · max 50 items</span></div>
              </div>
            </div>
            <div class="field-row">
              ${field("Status", '<select><option selected>Active</option><option>Inactive</option></select>', "Inactive hides this service type from the field app\u2019s visit-purpose picker; existing tickets keep their service type.", false)}
              <div class="field" style="padding-top:20px">${check("Requires manager approval", true)}<span class="field-hint">An active approval rule may still require approval when this is Off.</span></div>
            </div>
            <div class="decision-actions">${U.btn("Save changes", "btn-primary", "check")}${U.btn("Cancel")}</div>
          `)}
        </div>
        <aside class="case-side">
          ${U.panel("Exact messages you may see", "Server copy", `<ul class="msg-list">
            <li><span class="msg-tag">Label</span><code>Enter a service type label.</code></li>
            <li><span class="msg-tag">Label</span><code>Label must be 2-120 characters.</code></li>
            <li><span class="msg-tag">Code</span><code>Enter a service type code.</code></li>
            <li><span class="msg-tag">Code</span><code>Use 2-40 lower-case letters, digits or underscores; spaces and hyphens become underscores.</code></li>
            <li><span class="msg-tag">Duplicate</span><code>Code already exists — choose another.</code></li>
            <li><span class="msg-tag">Checklist</span><code>Keep each item to 200 characters or fewer.</code></li>
            <li><span class="msg-tag">Checklist</span><code>Keep 50 checklist items or fewer.</code></li>
            <li><span class="msg-tag">Role</span><code>Your role cannot manage service types.</code></li>
          </ul>`)}
          ${U.panel("Saved", "", '<div class="banner banner-ok" role="status">' + U.icon("check", 14) + '<span><strong>Preventive maintenance — CT scanner updated.</strong></span></div><p class="panel-note" style="margin-top:6px">Status Inactive hides the service type from the field app picker; existing tickets keep their service type.</p>')}
          ${U.panel("Checklist editor behaviour", "", '<p class="panel-note">Each item can be moved up or down, removed, or added with <strong>Add item</strong>; the count reads “N items · max 50 items” and the preview shows exactly what engineers will tick. Blank rows are ignored.</p>')}
        </aside>
      </div>`;
    return appPage("admin-service-types", "Master data / Service types", body, { role: "master_data_admin", persona: "meera" });
  }

  /* ---------------------------------------------------------------- services */

  function servicesScreen() {
    var list = [
      ["SRV-PM-XRAY", "Annual preventive maintenance — X-ray suite", "998719", "₹1,17,500.00", "18%", "active"],
      ["SRV-PM-USG", "Preventive maintenance — Ultrasound", "998719", "₹45,000.00", "18%", "active"],
      ["SRV-CAL-INST", "Calibration — on-site", "998719", "₹8,500.00", "18%", "active"],
      ["SRV-INSTALL", "Installation &amp; commissioning", "998719", "₹25,000.00", "18%", "active"],
      ["SRV-AMC-ANNUAL", "Annual maintenance contract — full suite", "998719", "₹2,40,000.00", "18%", "inactive"]
    ].map(function (r) {
      return `<tr><td><span class="cell-main">${r[1]}</span><span class="cell-sub"><span class="mono">${r[0]}</span> · SAC ${r[2]}</span></td><td class="num money">${r[3]}</td><td class="num mono">${r[4]}</td><td>${U.statusPill(r[5])}</td></tr>`;
    }).join("");
    var body = `
      ${U.pageHead("Services", "Billable services engineers can add to a quotation. The server applies the standard charge and GST rate to every line.", "")}
      <div class="banner banner-info">${U.icon("info", 14)}<span><strong>Services</strong> are the billable catalogue used on quotations (SAC/HSN, standard charge, GST). <strong>Service types</strong> are visit purposes on tickets — a different page.</span></div>
      <div class="split-2" style="grid-template-columns:1.15fr 1fr">
        <div>
          ${U.panel("CT scanner calibration", "Edit · validation example", `
            <div class="banner banner-error" role="alert">${U.icon("alert", 14)}<span><strong>Changes not saved — 1 field needs attention.</strong> Fix the GST rate below and save again. Your other edits are kept.</span></div>
            ${field("Name", '<input type="text" value="CT scanner calibration" maxlength="200">', "Shown to field engineers in the service picker and copied onto the quotation line description.", true)}
            ${field("Code (cannot be changed)", '<input type="text" value="SRV-CAL-CT" readonly>', "The code is locked after creation.", false)}
            ${field("Description", '<textarea rows="2">On-site CT scanner calibration and image quality check.</textarea>', "Optional detail for this admin list; up to 2000 characters.", false)}
            <div class="field-row">
              ${field("SAC / HSN code", '<input type="text" value="998719" maxlength="20">', "Copied onto every quotation line for this service (up to 20 characters).", false)}
              ${field("Status", '<select><option selected>Active</option><option>Inactive</option></select>', "Inactive hides this service from the field app picker; existing quotation lines keep their snapshot.", false)}
            </div>
            <div class="field-row">
              ${field("Standard charge (rupees)", '<input type="text" value="12500.00">', "Standard charge in rupees. The server prices every service line from this value; field users never see or enter it.", true)}
              ${invalidField("GST rate (%)", '<input type="text" value="150" aria-invalid="true">', "GST rate applied to service lines. The server fills it from this value; field users never see or enter it.", "GST rate must be between 0% and 100%.", true)}
            </div>
            <div class="decision-actions">${U.btn("Save changes", "btn-primary", "check")}${U.btn("Cancel")}</div>
          `)}
        </div>
        <aside class="case-side">
          ${U.panel("Services catalogue", "Excerpt · service + code + SAC, charge, GST, status", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact"><thead><tr><th>Service</th><th class="num">Charge</th><th class="num">GST</th><th>Status</th></tr></thead><tbody>${list}</tbody></table></div>`)}
          ${U.panel("Exact messages you may see", "Server copy", `<ul class="msg-list">
            <li><span class="msg-tag">Name</span><code>Enter a service name.</code> · <code>Name must be 2-200 characters.</code></li>
            <li><span class="msg-tag">Code</span><code>Enter a service code.</code> · <code>Use 2-40 characters for the service code.</code></li>
            <li><span class="msg-tag">Duplicate</span><code>Code already exists — choose another.</code></li>
            <li><span class="msg-tag">Charge</span><code>Enter a standard charge.</code> · <code>The standard charge is too large.</code></li>
            <li><span class="msg-tag">GST</span><code>Enter a GST rate.</code> · <code>GST rate must be between 0% and 100%.</code></li>
            <li><span class="msg-tag">SAC</span><code>Keep the SAC/HSN code to 20 characters or fewer.</code></li>
            <li><span class="msg-tag">Role</span><code>Your role cannot manage the Service Master.</code></li>
          </ul>`)}
          ${U.panel("Saved", "", '<div class="banner banner-ok" role="status">' + U.icon("check", 14) + '<span><strong>CT scanner calibration updated.</strong></span></div><p class="panel-note" style="margin-top:6px">The new-service form has the same fields except Status — a new service starts Active, and status is changed on edit. Saved message: “&lt;name&gt; created.” / “&lt;name&gt; updated.”</p>')}
        </aside>
      </div>`;
    return appPage("admin-services", "Master data / Services", body, { role: "master_data_admin", persona: "meera" });
  }

  /* ------------------------------------------------------------------ models */

  function modelsScreen() {
    var list = [
      ["Prestige X-Ray 500", "MOD-XR-0500", "Prestige Medical", "X-Ray", "active", "Used by 3 equipment records"],
      ["Siemens Ultrasound 300", "MOD-US-0300", "Siemens Healthineers", "Ultrasound", "active", "Used by 2 equipment records"],
      ["CT Scanner 128", "MOD-CT-0128", "MedTech Imaging", "CT", "active", "Used by 1 equipment record"],
      ["Prestige X-Ray 400", "MOD-XR-0400", "Prestige Medical", "X-Ray", "inactive", "Used by 4 equipment records"]
    ].map(function (m) {
      return `<tr><td><span class="cell-main">${m[0]}</span><span class="cell-sub mono">${m[1]}</span></td><td>${m[2]}</td><td>${m[3]}</td><td>${U.statusPill(m[4])}</td><td>${m[5]}</td></tr>`;
    }).join("");
    var body = `
      ${U.pageHead("Catalogue models", "Approved equipment reference list used to link field-captured equipment and keep service history consistent.", "")}
      <div class="split-2" style="grid-template-columns:1.1fr 1fr">
        <div>
          ${U.panel("New model", "Create · validation example", `
            <div class="banner banner-error" role="alert">${U.icon("alert", 14)}<span><strong>Changes not saved — 1 field needs attention.</strong> Unpublish the website flag or keep the model active, then save again.</span></div>
            <div class="field-row">
              ${field("Product code", '<input type="text" value="PRESTIGE-XR-505" maxlength="80">', "Permanent identifier; appears as Name · Code in pickers and cannot be edited later.", true)}
              ${field("Name", '<input type="text" value="Prestige X-Ray 505" maxlength="200">', "", true)}
            </div>
            <div class="field-row">
              ${field("Brand", '<input type="text" value="Prestige Medical" maxlength="120">', "Used as equipment Make when linking when Make is blank; an existing Make is kept.", false)}
              ${field("Family", '<input type="text" value="Prestige X-Ray" maxlength="120">', "Optional grouping shown in admin lists and pickers.", false)}
            </div>
            <div class="field">
              <label>Public description</label>
              <textarea rows="2" maxlength="2000">Floor-standing X-ray system — 500 mA series.</textarea>
              <span class="field-hint">Shown on the website only when the model is published. <span style="display:inline-block;margin-left:4px">36 / 2000 characters</span></span>
            </div>
            <div class="field-row">
              ${field("Status", '<select><option>Active</option><option selected>Inactive</option></select>', "Inactive hides this model from equipment entry and the model-review link picker; existing equipment stays linked.", false)}
              <div class="field" style="padding-top:20px">
                ${check("Website published", true)}
                <span class="field-hint">Saves the flag and description for the website catalogue; the public catalogue is not live yet.</span>
              </div>
            </div>
            <div class="field invalid" style="margin-top:-2px">
              <span class="field-error">${U.icon("alert", 11)}<span><strong>An inactive model cannot be published to the website.</strong> Unpublish it or keep it active.</span></span>
            </div>
            <div class="decision-actions" style="margin-top:9px">${U.btn("Create model", "btn-primary", "plus")}${U.btn("Cancel")}</div>
          `)}
        </div>
        <aside class="case-side">
          ${U.panel("Catalogue models", "Excerpt", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact"><thead><tr><th>Model</th><th>Brand</th><th>Family</th><th>Status</th><th>Usage</th></tr></thead><tbody>${list}</tbody></table></div>`)}
          ${U.panel("Outcomes &amp; messages", "Exact copy", `<ul class="msg-list">
            <li><span class="msg-tag">Saved</span><code>Prestige X-Ray 505 created.</code> · <code>Prestige X-Ray 500 updated.</code></li>
            <li><span class="msg-tag">Duplicate</span><code>A model with this product code already exists.</code></li>
            <li><span class="msg-tag">Publish</span><code>An inactive model cannot be published to the website. Unpublish it or keep it active.</code></li>
            <li><span class="msg-tag">Length</span><code>Product code must be 80 characters or fewer.</code> · <code>Model name must be 200 characters or fewer.</code></li>
            <li><span class="msg-tag">Role</span><code>Your role cannot manage catalogue models.</code></li>
          </ul>`)}
          ${U.panel("Editing a model", "", '<p class="panel-note">On edit the heading reads <strong>Product code (cannot be changed)</strong> and the code is read-only. The website-published checkbox is saved for the future public catalogue; the catalogue is not live yet. The full capture → review → model-creation journey is in Flow 11.</p>')}
        </aside>
      </div>`;
    return appPage("admin-models", "Master data / Catalogue models", body, { role: "master_data_admin", persona: "meera" });
  }

  /* ------------------------------------------------------------ access rules */

  function accessScreen() {
    var roles = ["System admin", "Master data admin", "Reporting manager", "Inventory user", "Accounts user", "Website admin", "Field visitor"];
    var matrix = [
      ["Users", 1, 0, 0, 0, 0, 0, 0],
      ["Teams", 1, 0, 0, 0, 0, 0, 0],
      ["Service types", 1, 1, 0, 0, 0, 0, 0],
      ["Services", 1, 1, 0, 0, 0, 0, 0],
      ["Catalogue models", 1, 1, 0, 0, 0, 0, 0]
    ].map(function (r) {
      var cells = r.slice(1).map(function (v) {
        return '<td style="text-align:center">' + (v ? '<span class="spec-allowed">✓</span>' : '<span class="spec-denied">—</span>') + "</td>";
      }).join("");
      return `<tr><td><span class="cell-main">${r[0]}</span></td>${cells}</tr>`;
    }).join("");
    var body = `
      ${U.pageHead("Who can open and change these pages", "Dashboard page guards and API role checks both apply. Hiding a navigation link is not a security control.", "")}
      <div class="banner banner-info">${U.icon("info", 14)}<span><strong>Two layers:</strong> each page calls its role guard and redirects to <strong>No access</strong> when the role does not match; the API repeats the role check on every write, so calling an action directly is refused with a plain message.</span></div>
      ${U.panel("Role access matrix", "✓ = allowed · — = blocked", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact"><thead><tr><th>Area</th>${roles.map(function (r) { return '<th style="text-align:center">' + r + "</th>"; }).join("")}</tr></thead><tbody>${matrix}</tbody></table></div>`)}
      <div class="split-2">
        <div>
          ${U.panel("API role messages", "Shown if a refused role reaches the API", `<ul class="msg-list">
            <li><span class="msg-tag">Service types</span><code>Your role cannot manage service types.</code></li>
            <li><span class="msg-tag">Services</span><code>Your role cannot manage the Service Master.</code></li>
            <li><span class="msg-tag">Models</span><code>Your role cannot manage catalogue models.</code></li>
            <li><span class="msg-tag">Users / Teams</span>System administrator role required — the dashboard page guard redirects before any form loads.</li>
          </ul>`)}
          ${U.panel("No access page", "Page guard outcome", '<p class="panel-note"><strong>No access.</strong> “Your account cannot open this page.” — names the required role and the role you have, with <strong>Go to your workspace</strong> and <strong>Sign in with another account</strong>. It never reveals whether a hidden record exists.</p>')}
        </div>
        <aside class="case-side">
          ${U.panel("Rules that go with the gates", "", `
            <div class="callout"><strong>Roles are re-read from the database</strong><p>The dashboard session carries the role claims; the API reads the roles from the user record on each call. A role change applies from the user's next request.</p></div>
            <div class="callout" style="margin-top:7px"><strong>Every change is audited</strong><p>User create/update, team create/update, service type, service and model create/update are written to the audit trail with the actor and before → after values.</p></div>
            <div class="callout" style="margin-top:7px"><strong>Role errors are not retried</strong><p>They are not transient. Tell the person which role is needed and who can grant it; never show raw status codes.</p></div>
          `)}
        </aside>
      </div>`;
    return appPage("admin-users", "Administration / Access rules", body);
  }

  /* ------------------------------------------------------- approval sheet */

  function approvalSheet() {
    var checks = [
      "<strong>Users — new staff account:</strong> Phone, Name, Email, Employee code, Team and six role checkboxes (Field visitor, Reporting manager, Master-data administrator, Inventory / store user, Website / content administrator, System administrator) with the Approval coverage panel (two active inventory approvers, two active override approvers). Saved message: “User created.”",
      "<strong>Users — edit and errors:</strong> edit card with Name, Status (active / suspended / pending verification), Team and Roles; “User updated.”; exact messages for duplicate phone/email/employee code, invalid phone, blank name, own roles/status change and the approver-coverage block; typed input kept and no Retry.",
      "<strong>Teams:</strong> create and edit with Name and Manager chosen from active users only (or No manager); “Team created.” / “Team updated.”; “Enter a team name.”; “Choose an active user as the team manager.”; members are assigned on the user account, not on this page.",
      "<strong>Service types:</strong> Label, Code with lower-case underscore preview (PM-CT-SCAN → pm_ct_scan), checklist editor (add, move up/down, remove; 50 items max; 200 characters each; engineers preview) and “Requires manager approval” with the effective hint; edit locks the code; saved “<label> created/updated.” and exact validation copy.",
      "<strong>Services:</strong> Name, Code (locked on edit), Description, SAC/HSN, Status (edit), Standard charge in rupees and GST % (0–100); server prices every quotation line and field users never see charge or GST; exact validation copy; saved “<name> created/updated.”",
      "<strong>Catalogue models:</strong> Product code (permanent), Name, Brand, Family, Public description (2000 characters), Status, Website published checkbox; “An inactive model cannot be published to the website. Unpublish it or keep it active.”; duplicate code blocked; full model review journey remains Flow 11.",
      "<strong>Role gates:</strong> Users and Teams are System admin only; Service types, Services and Models are Master data admin or System admin; API messages match; blocked page visits redirect to No access with the role explanation."
    ];
    return `<div class="site-page"><div class="approval-sheet">
      <div class="approval-hero"><span class="eyebrow">Flow 17 · User &amp; catalogue administration forms</span>
        <h1>Approval summary — user &amp; catalogue administration forms</h1>
        <p>Please confirm these design decisions for Neha Kulkarni (System admin) and Meera Iyer (Master data admin). Existing fields, validation rules, role sets and API behaviour are preserved — this flow only makes the forms, messages and gates clear.</p></div>
      <div class="approval-body">
        <div class="approval-grid">
          <div class="approval-card"><h3>${U.icon("check", 13)} Design to approve</h3>
            <ul class="check-list">${checks.map(function (c) { return '<li><span class="check-box"></span><span>' + c + "</span></li>"; }).join("")}</ul></div>
          <div>
            <div class="approval-card" style="margin-bottom:10px"><h3>${U.icon("shield", 13)} Confirmations for Product Owner / Backend</h3>
              <div class="decision-row"><strong>Accounts user role option</strong><span>The live New staff account form lists six roles and does not offer “Accounts user”, although the accounts role exists for commercial approvals. Confirm whether that is intentional; the mockup follows the live list.</span></div>
              <div class="decision-row"><strong>Team manager rule</strong><span>The API accepts any active user as team manager (active check only). Flow 08 copy said “must hold a manager role”; this flow follows the live rule — confirm whether a manager-role check is wanted.</span></div>
              <div class="decision-row"><strong>New account status</strong><span>The create form has no status field; new accounts are created as active. Confirm no pending-verification option is needed at creation.</span></div>
              <div class="decision-row"><strong>Service code normalisation</strong><span>Codes save lower-case with spaces/hyphens converted to underscores (PM-CT-SCAN → pm_ct_scan). Mockup shows the live preview; confirm field-engineer-facing labels accept this.</span></div>
              <div class="decision-row"><strong>Service create without Status</strong><span>The new-service form has no Status field; status is set on edit. Confirm this matches the intended create experience.</span></div>
              <div class="decision-row"><strong>Approval coverage minimums</strong><span>Two active normal approvers (Inventory user, Master data admin, System admin) and two active override approvers (Inventory user, System admin). Mockup mirrors the live backend messages.</span></div>
            </div>
            <div class="approval-card"><h3>${U.icon("info", 13)} Scope check</h3><p class="field-hint" style="margin:0">No new routes, fields, validation rules or permissions. Uses the existing pages /admin/users, /admin/teams, /admin/service-types, /admin/services and /admin/models with their current fields, hints, role sets and messages. No API change. Success feedback keeps the live redirect banner pattern.</p></div>
          </div>
        </div>
        <div class="approval-card" style="margin-top:12px"><h3>${U.icon("edit", 13)} Sign-off / changes requested</h3>
          <div class="signoff-grid"><div><div class="signoff-line"></div><div class="signoff-label">Approved / changes requested by</div></div><div><div class="signoff-line"></div><div class="signoff-label">Role</div></div><div><div class="signoff-line"></div><div class="signoff-label">Date</div></div></div>
          <div style="margin-top:8px"><div class="signoff-line"></div><div class="signoff-label">Comments / changes requested</div></div>
          <div class="print-note">${U.icon("printer", 12)} Use Print / Save PDF to share comments. Feedback log: flow-17-user-catalogue-admin/feedback.md.</div></div>
      </div>
    </div></div>`;
  }

  window.ANITA_FLOW = {
    id: "flow-17-user-catalogue-admin",
    shortTitle: "User & catalogue admin forms",
    title: "Flow 17 — User & catalogue administration forms",
    persona: "neha",
    personasNote: "SAMPLE DATA: fictional staff accounts, teams, service types, services, models and validation examples — design mockup only, nothing is saved.",
    steps: [
      { id: "cover", shortTitle: "Overview", title: "User & catalogue administration forms — accounts, teams, service types, services and models", route: "Flow overview", chapter: "Overview", persona: "neha", screen: coverScreen(),
        see: "A one-page map of the six administration form areas: Users, Teams, Service types, Services, Catalogue models and Errors/saves/role gates.",
        do: "Read the journey and press Next.", next: "Step 2 opens Users with the new staff account form.", why: "Administration forms change access and prices — they must be clear, validated honestly and limited to the right roles.", ask: "Does this cover the admin form screens you expect?", tech: "Grounded in dashboard /admin/users, /admin/teams, /admin/service-types, /admin/services, /admin/models pages and components, with backend rules from app/services/identity.py and admin validation libs; extends Flow 08 lists and Flow 11 models." },
      { id: "users-create", shortTitle: "New staff account", title: "Users — approval coverage and new staff account form", route: "/admin/users", chapter: "Users", persona: "neha", screen: usersCreateScreen(),
        see: ["Header Users with subtitle “Role changes apply to the next request”; Approval coverage panel with Covered pill, normal movements and negative-stock overrides rows, and the active inventory approvers list.", "New staff account form: Phone*, Name*, Email, Employee code, Team select, Roles checkboxes (six options) and Create user / Cancel; role hint that no role ticked creates Field visitor.", "Accounts table excerpt with name and phone, role tag and team, and the Active pill; each account's edit card is below the list."],
        do: "Enter phone and name, add optional email and employee code, choose a team and roles, then Create user.",
        next: "Step 3 shows the saved confirmation and the account's edit card.", why: "Creating an account is how access starts; roles and team decide what the person can open and which tickets their manager sees.", changed: "Live fields and hints presented clearly; Approval coverage and role notes placed beside the form; no new fields or rules.", ask: "Are the role labels and the Approval coverage panel clear enough for a busy administrator?", tech: "Page /admin/users (ROLE_OPTIONS has 6 codes; accounts is not listed), createUserAction → POST /v1/users with status active. Backend: phone normalised to 7–15 digits, unique phone/email/employee code, blank roles default to field_visitor. No API change." },
      { id: "users-saved", shortTitle: "User edit & saved", title: "Users — saved outcome and edit card for status, team and roles", route: "/admin/users?created=1", chapter: "Users", persona: "neha", screen: usersSavedScreen(),
        see: ["Success banner “User created.” above the list (role=status).", "New account card “Sneha Kulkarni” with Active pill, phone · email · employee code line, Name field, Status select (active / suspended / pending verification), Team select, Roles checkboxes and Save changes.", "Rules panel: applies from the next request; audit trail before → after; cannot change own roles or status; coverage guard; “User updated.” after an edit; deactivate = set Status to suspended."],
        do: "Check the created account; change name, status, team or roles and Save changes. To deactivate an account, set Status to suspended and save.",
        next: "Step 4 shows what happens when a rule blocks a user change.", why: "Administrators need to confirm the account exists with the right role and team; status is the safe deactivate control with no delete.", changed: "Saved outcome keeps the live redirect banner + card pattern; rules that will reject a change are visible beside the form.", ask: "Is the edit card clear enough to change a role or suspend an account without breaking approval coverage?", tech: "Page redirects to ?created=1 / ?updated=1 and renders the banner; updateUserAction → PATCH /v1/users/{id} {name, status, roles, team_id}. Backend also refuses changing your own roles or status and enforces approver coverage (minimum 2)." },
      { id: "users-errors", shortTitle: "User errors", title: "Users — duplicate, coverage-blocked and own-account errors", route: "/admin/users?error=…", chapter: "Users", persona: "neha", screen: usersErrorsScreen(),
        see: ["Left: three error examples — duplicate phone on create (“A user with this phone number already exists.”), approver coverage blocked on edit (would leave fewer than two active inventory approvers), and own-account change (“You cannot change your own roles or status.”). Each has What happened / Why / What to do.", "Right: the exact server messages list and how errors behave here — input kept, no Retry for validation, duplicate or coverage errors."],
        do: "Read what happened and why, correct the field or assign another approver first, then save again.",
        next: "Step 5 moves to Teams.", why: "Coverage and self-change rules protect second-person approval; plain messages tell the admin exactly what to fix or who to ask.", changed: "Live messages wrapped in the A24 What happened → Why → What to do anatomy; no new rules.", ask: "Is the approver-coverage explanation clear enough to tell an admin why the change is blocked?", tech: "Messages from dashboard actions and backend identity.py: normalize_phone, _unique_email, _unique_employee_code, _enforce_approver_coverage (APPROVER_COVERAGE_REQUIRED, minimum 2 normal and 2 override approvers), update_user_admin self-change forbidden. No new validation." },
      { id: "teams", shortTitle: "Teams", title: "Teams — create or edit a team and choose an active manager", route: "/admin/teams", chapter: "Teams", persona: "neha", screen: teamsScreen(),
        see: ["Success banner “Team updated.”; edit panel for Pune Service Team (Team name, Manager select of active users, Save changes).", "New team panel: Name and Manager (default No manager) with Create team.", "Teams list cards with manager and member count; Outcomes panel with “Team created.”, “Enter a team name.” and “Choose an active user as the team manager.”; note that members are assigned on the user account."],
        do: "Type the team name, pick an active manager or No manager, and save. Add members afterwards by editing each person's Team on the Users page.",
        next: "Step 6 shows the Service types create form.", why: "Team membership and manager drive ticket visibility; choosing a suspended manager would leave approvals and scope undefined.", changed: "Live form, banners and errors shown; member assignment clarified as living on Users; no new fields.", ask: "Is it clear that teams are created here but members are assigned on each user account?", tech: "Page /admin/teams is System admin only; createTeamAction POST /v1/teams, updateTeamAction PATCH /v1/teams/{id}; backend _validate_manager requires an active user; banners from ?created=1 / ?updated=1 / ?error=. No member endpoint on this page." },
      { id: "service-type-create", shortTitle: "New service type", title: "Service types — label, normalised code, checklist editor and approval toggle", route: "/admin/service-types", chapter: "Service types", persona: "meera", screen: serviceTypeCreateScreen(),
        see: ["Header Service types; info banner separating Service types (visit purposes) from Services (billable).", "New service type form: Label*, Code* with “Saved as pm_ct_scan” preview, Checklist items editor with three rows (move up/down, Remove), Add item, “3 items · max 50 items” and Engineers will see preview; Requires manager approval checkbox with effective hint; Create service type.", "Right: service type list excerpt (label with code and checklist count, status, approval), code rules and the saved message “Preventive maintenance — CT scanner created.”"],
        do: "Enter the label, check the code preview, build the checklist in order, choose whether manager approval is required, and create the service type.",
        next: "Step 7 shows the edit form with a validation error and the exact messages.", why: "Service types shape every ticket: engineers pick the visit purpose and tick the checklist; the normalised code is permanent in reports.", changed: "Live checklist editor, normalised code preview and approval hints shown accurately; list and messages beside the form; no new fields.", ask: "Is the checklist editor and code preview clear enough to create a service type without mistakes?", tech: "Page /admin/service-types (MASTER_DATA_ROLES) and ServiceTypeCreateForm: label 2–120, code normalised to lower-case underscores (pattern ^[a-z0-9][a-z0-9_]{1,39}$), ChecklistEditor (50 × 200), requires_approval checkbox with effective hint; saved message “<label> created.”; copy constants from lib/service-types-admin.ts." },
      { id: "service-type-edit", shortTitle: "Service type edit", title: "Service types — locked code, inline validation and exact messages", route: "/admin/service-types", chapter: "Service types", persona: "meera", screen: serviceTypeEditScreen(),
        see: ["Edit panel with validation summary banner “Changes not saved — 1 field needs attention.”, Code (cannot be changed) read-only, Label invalid with inline error “Enter a service type label.”, checklist editor, Status Active/Inactive and Requires manager approval.", "Exact messages list (label, code format, duplicate code, checklist length/count, role refusal) and saved banner “Preventive maintenance — CT scanner updated.”", "Checklist editor behaviour note (move, remove, add, count, engineers preview, blanks ignored)."],
        do: "Fix the highlighted field and save again. On an existing service type, status Inactive hides it from the field picker while existing tickets keep their service type.",
        next: "Step 8 shows the billable Services form.", why: "The permanent code links tickets and reports; clear inline errors with kept input make edits safe.", changed: "Live validation states and messages shown in A24 anatomy; no validation change.", ask: "Are the error messages and the locked code field clear on the edit form?", tech: "ServiceTypeEditForm + serviceTypeValidation: “Enter a service type label.”, “Label must be 2-120 characters.”, “Use 2-40 lower-case letters, digits or underscores; spaces and hyphens become underscores.”, “Code already exists — choose another.”, “Keep each item to 200 characters or fewer.”, “Keep 50 checklist items or fewer.”, “Your role cannot manage service types.”; saved “<label> updated.”." },
      { id: "services", shortTitle: "Services form", title: "Services — SAC/HSN, standard charge and GST with inline validation", route: "/admin/services", chapter: "Services", persona: "meera", screen: servicesScreen(),
        see: ["Edit panel for CT scanner calibration: validation summary, Name, Code (cannot be changed), Description, SAC/HSN, Status, Standard charge (rupees), and GST rate showing 150 with inline error “GST rate must be between 0% and 100%.”.", "Services catalogue table excerpt with service name, code and SAC, charge, GST and status.", "Exact messages list and saved banner “CT scanner calibration updated.”; note that the new-service form has the same fields except Status and starts Active."],
        do: "Correct the GST rate to a value between 0 and 100 and save again. The server converts rupees to paise and GST % to basis points.",
        next: "Step 9 shows the catalogue model form and the publish rule.", why: "These values price every quotation line; field users never see or enter charge or GST, so mistakes here surface on customer documents.", changed: "Live fields, hints and validation messages shown clearly; no pricing rule change.", ask: "Is it clear which values are server-priced and where each validation message comes from?", tech: "ServiceCatalogueCreateForm / EditForm + lib/service-catalogue-admin.ts + material-pricing parseGstPercentToBasisPoints; create form has no Status; saved “<name> created/updated.”; backend: “Your role cannot manage the Service Master.”" },
      { id: "models", shortTitle: "Catalogue models", title: "Catalogue models — permanent code and the inactive/published rule", route: "/admin/models", chapter: "Catalogue models", persona: "meera", screen: modelsScreen(),
        see: ["New model panel: validation banner, Product code*, Name*, Brand, Family, Public description with counter, Status (Inactive selected), Website published checked and inline error “An inactive model cannot be published to the website. Unpublish it or keep it active.”; Create model.", "Catalogue models excerpt with model, brand, family, status and usage (Used by N equipment records).", "Exact messages list, editing rules (Product code cannot be changed, inactive hides from equipment entry, public catalogue not live yet) and pointer to Flow 11 for the review journey."],
        do: "Either set Status to Active or untick Website published, then create or save the model.",
        next: "Step 10 summarises who can open and change these pages.", why: "The product code is the permanent equipment reference; publishing an inactive model would create a broken public catalogue entry.", changed: "Live form and publish-rule message shown; brand/family/description consequences explained; full model review stays in Flow 11.", ask: "Is the publish rule and its fix clear to a master data admin?", tech: "ModelCreateForm / ModelEditForm + lib/model-admin.ts: MODEL_PUBLICATION_ERROR, duplicate “A model with this product code already exists.”, code/name/brand/family/description limits, edit code read-only “Product code (cannot be changed)”; saved “<name> created/updated.”; “Your role cannot manage catalogue models.”" },
      { id: "access", shortTitle: "Access rules", title: "Role gates — page guards, API role checks and the access matrix", route: "Access rules", chapter: "Role gates", persona: "neha", screen: accessScreen(),
        see: ["Role access matrix: Users and Teams System admin only; Service types, Services and Catalogue models Master data admin or System admin; all other roles blocked.", "API role messages for refused roles; No access page explanation (required role, current role, Go to your workspace, Sign in with another account).", "Rules: roles re-read from the database on each API call, every change audited, role errors not retried."],
        do: "Use the matrix to confirm who should have each role before granting it on the Users page.",
        next: "Step 11 summarises decisions for approval.", why: "Administration screens change access and pricing; both the page guard and the API must refuse the wrong role, and blocked users need a plain explanation.", changed: "Access matrix and gate behaviour documented in one frame; no permission change.", ask: "Does the role access matrix match your intended permission model?", tech: "dashboard requireRole: /admin/users and /admin/teams SYSTEM_ADMIN_ROLES; /admin/service-types, /admin/services, /admin/models MASTER_DATA_ROLES (master_data_admin, system_admin). Backend role messages from service-types-admin, service-catalogue-admin, model-admin error mappers. No change." },
      { id: "approval", shortTitle: "Approval", title: "Approval summary & questions", route: "Approval summary", chapter: "Approve the flow", persona: "neha", screen: approvalSheet(),
        see: "A printable summary of seven design areas, Product Owner confirmations (accounts role option, team manager rule, new account status, code normalisation, service create status, coverage minimums) and scope check.",
        do: "Use Print / Save PDF or record comments in flow-17-user-catalogue-admin/feedback.md.",
        next: "Once approved, the admin form refinements can be implemented with Flows 08 and 11.",
        why: "Approving the forms, messages and role gates keeps access and catalogue administration safe and consistent.",
        ask: "Do you approve Flow 17 as shown, or what should change?", tech: "No implementation before sign-off. Existing routes, fields, validation, role sets and messages preserved." }
    ]
  };
})();

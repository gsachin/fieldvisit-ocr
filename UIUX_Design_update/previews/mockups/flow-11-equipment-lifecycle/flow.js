/* Flow 11 — Equipment capture, model review & equipment history (clickable mockup). SAMPLE DATA only. */
(function () {
  "use strict";
  var U = window.MockUI;

  /* ------------------------------- Shared helpers ------------------------------- */

  function crumb(path) {
    return path.split(" / ").map(function (p, i, arr) {
      return i === arr.length - 1 ? '<span class="current">' + p + "</span>" : "<span>" + p + "</span>";
    }).join('<span class="sep">/</span>');
  }

  function webPage(active, crumbPath, body, opts) {
    opts = opts || {};
    return U.webApp({
      role: "master_data_admin", persona: "meera", active: active,
      crumb: crumb(crumbPath),
      badges: { modelReview: opts.modelReview === undefined ? 1 : opts.modelReview, queue: 2, inventory: 3, notifications: "dot" },
      body: body
    });
  }

  function statusBar() {
    return `<div class="m-status"><span>9:41</span><span class="m-status-icons">${U.icon("phone", 10)} ${U.icon("chart", 10)} ${U.icon("check", 10)}</span></div>`;
  }

  function topBar(o) {
    o = o || {};
    return `<div class="m-topbar">
      ${o.back === false ? '<span style="width:32px"></span>' : '<span class="m-back">' + U.icon("arrowLeft", 15) + "</span>"}
      <div style="flex:1;min-width:0">
        <div class="m-topbar-title">${o.title || ""}</div>
        ${o.subtitle ? `<div class="m-topbar-sub">${o.subtitle}</div>` : ""}
      </div>
      ${o.action || ""}
    </div>`;
  }

  function phone(inner) {
    return `<div class="phone"><div class="phone-screen">${statusBar()}${inner}</div></div>`;
  }

  function screenPhone(inner, caption) {
    return `<div class="phone-stage"><div>${phone(inner)}${caption ? `<div class="phone-caption">${caption}</div>` : ""}</div></div>`;
  }

  function pairPhones(leftInner, rightInner, leftCaption, rightCaption) {
    return `<div class="phone-pair">
      <div>${phone(leftInner)}${leftCaption ? `<div class="phone-caption">${leftCaption}</div>` : ""}</div>
      <div>${phone(rightInner)}${rightCaption ? `<div class="phone-caption">${rightCaption}</div>` : ""}</div>
    </div>`;
  }

  /* ------------------------------- Android screens ------------------------------- */

  function serviceCentrePhone() {
    return screenPhone(`
      ${topBar({ title: "Sunrise Diagnostic Centre", subtitle: "Approved centre · Pune", action: '<span class="inline-link" style="font-size:12px">Refresh</span>' })}
      <div class="m-body">
        <div class="m-card">
          <div class="m-kv">
            <div><dt>Centre code</dt><dd>CEN-PUN-0142</dd></div>
            <div><dt>Status</dt><dd><span class="m-pill pill-success">Approved</span></dd></div>
            <div><dt>Phone</dt><dd>+91 98765 43210</dd></div>
            <div><dt>District</dt><dd>Pune</dd></div>
          </div>
          <div class="m-hint" style="margin-top:6px">MG Road, Pune 411001</div>
          <div class="m-chip-row" style="margin-top:7px"><span class="m-chip active">X-Ray</span><span class="m-chip active">Ultrasound</span><span class="m-chip active">ECG</span></div>
        </div>
        <div class="m-section-label">Equipment at this centre</div>
        <div class="m-card">
          <div class="m-list-item">
            <div class="m-list-main"><strong>Prestige X-Ray 500</strong><span>Serial XR-500-8821 · model linked</span></div>
            <span class="m-pill pill-success">In service</span>
          </div>
          <div class="m-hint" style="margin-top:4px">Tap an equipment row to raise a ticket for it.</div>
        </div>
        <div class="m-btn">${U.icon("plus", 14)} Add equipment</div>
        <div class="m-hint" style="text-align:center;margin-top:6px">Photograph the nameplate to add another machine at this centre.</div>
        <div class="m-card" style="margin-top:10px">
          <div class="m-row"><div class="m-list-main"><strong>Create a ticket without equipment</strong><span>Use only when the visit is not for a specific machine.</span></div><span class="m-chev">${U.icon("arrowRight", 15)}</span></div>
        </div>
      </div>`, "Service centre detail — approved centre, existing equipment and Add equipment entry");
  }

  function nameplateCapturePhone() {
    return screenPhone(`
      ${topBar({ title: "Capture nameplate", subtitle: "Serial tag or manufacturer plate", action: '<span class="m-icon-btn">' + U.icon("x", 14) + "</span>" })}
      <div class="m-body">
        <div class="m-camera">
          <div class="m-cam-top"><span>NAMEPLATE</span><span>Auto flash</span></div>
          <div class="cam-frame"></div>
          <div style="position:absolute;left:16px;right:16px;top:34px;z-index:1;text-align:center;font-size:12px;color:#eaf4f0;background:rgba(0,0,0,0.45);border-radius:6px;padding:4px 6px"><strong>Place the nameplate inside the frame</strong><br>Keep the make, model and serial number readable.</div>
          <div class="m-cam-bottom"><span class="m-cam-side">${U.icon("eye", 15)}</span><span class="m-shutter"></span><span class="m-cam-side">${U.icon("upload", 15)}</span></div>
        </div>
        <div class="m-card" style="margin-top:9px">
          <div class="m-section-label" style="margin-top:0">After you capture</div>
          <div class="m-ocr-steps">
            <div class="m-ocr-step done"><span class="m-ocr-dot">${U.icon("check", 11)}</span><span>Nameplate photo uploaded</span></div>
            <div class="m-ocr-step done"><span class="m-ocr-dot">${U.icon("check", 11)}</span><span>Reading the nameplate</span></div>
            <div class="m-ocr-step"><span class="m-ocr-dot">3</span><span>Saving the nameplate photo</span></div>
            <div class="m-ocr-step todo"><span class="m-ocr-dot">4</span><span>Check the nameplate before saving</span></div>
          </div>
          <div class="m-banner m-banner-info" style="margin:9px 0 0">${U.icon("info", 12)}<span>If automatic extraction fails, the app opens the form and asks you to enter the nameplate details manually.</span></div>
        </div>
      </div>`, "Capture nameplate — same camera component with nameplate-specific guidance");
  }

  function equipmentReviewPhone() {
    return screenPhone(`
      ${topBar({ title: "Check the nameplate", subtitle: "Sunrise Diagnostic Centre · new equipment" })}
      <div class="m-body">
        <div class="m-card">
          <div class="m-evidence">
            <div class="m-thumb">${U.slipSvg()}</div>
            <div class="m-list-main"><strong>Nameplate photo</strong><span>Uploaded · extracted make, model and serial</span></div>
          </div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Nameplate</div>
          <div class="m-field"><label>Make</label><input type="text" value="Prestige Medical"></div>
          <div class="m-field"><label>Model</label><input type="text" value="Prestige X-Ray 500"></div>
          <div class="m-field-row" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div class="m-field"><label>Serial number <span class="req">*</span></label><input type="text" value="XR-500-2291"></div>
            <div class="m-field"><label>Asset ref <span class="opt">(optional)</span></label><input type="text" value="SUN-XR-02"></div>
          </div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Catalogue model <span class="opt" style="text-transform:none;letter-spacing:0">(optional)</span></div>
          <div class="m-row" style="gap:8px;margin-bottom:7px"><div class="m-field" style="flex:1;margin:0"><input type="search" value="Prestige X-Ray 500" placeholder="Search models"></div><div class="m-btn m-btn-secondary" style="min-height:40px;width:74px">${U.icon("search", 13)} Find</div></div>
          <div class="m-card" style="margin:0;background:#f0f6f4;border-color:#b9d9d1;padding:9px 10px">
            <div class="m-row"><div><strong style="font-size:12px">Prestige X-Ray 500</strong><span class="m-hint" style="display:block">Prestige Medical · X-Ray · MOD-XR-0500</span></div><span class="inline-link" style="font-size:12px">Select</span></div>
          </div>
          <div class="m-where">
            <div class="m-where-head"><span class="m-where-ico">${U.icon("clock", 13)}</span><div><strong>No catalogue model selected yet</strong><span class="m-where-sub">You can save with the printed model text — the office will review it.</span></div></div>
            <div class="m-where-hint">Selecting the wrong catalogue model splits this machine's service history. If you are not sure, leave it unselected and let the master-data team decide.</div>
          </div>
        </div>
        <div class="m-btn">Save equipment</div>
        <div class="m-hint" style="text-align:center;margin-top:5px">If no model is selected, equipment is marked <strong>Model pending review</strong> for the web master-data team.</div>
      </div>`, "Equipment review — nameplate fields, optional catalogue model search, pending-review rule");
  }

  function equipmentSavedPhone() {
    return screenPhone(`
      ${topBar({ title: "Sunrise Diagnostic Centre", subtitle: "Approved centre · Pune", action: '<span class="inline-link" style="font-size:12px">Refresh</span>' })}
      <div class="m-body">
        <div class="m-banner m-banner-ok">${U.icon("check", 12)}<span><strong>Equipment added — Prestige X-Ray 500.</strong> Serial XR-500-2291 was saved with the printed model text.</span></div>
        <div class="m-section-label">Equipment at this centre</div>
        <div class="m-card">
          <div class="m-list-item">
            <div class="m-list-main"><strong>Prestige X-Ray 500</strong><span>Serial XR-500-8821 · model linked</span></div>
            <span class="m-pill pill-success">In service</span>
          </div>
          <div class="m-list-item">
            <div class="m-list-main"><strong>Prestige X-Ray 500 · new</strong><span>Serial XR-500-2291 · asset ref SUN-XR-02</span></div>
            <span class="m-pill pill-warning">Model pending review</span>
          </div>
        </div>
        <div class="m-where m-where--warn">
          <div class="m-where-head"><span class="m-where-ico">${U.icon("clock", 13)}</span><div><strong>Waiting with Model review (web office)</strong><span class="m-where-sub">Prestige X-Ray 500 printed text · submitted 01 Jan 2027, 10:25 IST</span></div></div>
          <div class="m-where-steps"><span class="done">Equipment saved ✓</span> → <span class="now">Model pending review</span> → <span>Linked to catalogue model</span></div>
          <div class="m-where-hint">The master-data team will link the printed model to a catalogue model. You can raise tickets for this equipment; its history follows the catalogue model once linked.</div>
        </div>
        <div class="m-row" style="gap:8px;margin-top:10px"><div class="m-btn m-btn-secondary" style="flex:1">${U.icon("plus", 13)} Add equipment</div><div class="m-btn" style="flex:1.1">Raise service ticket</div></div>
      </div>`, "Equipment saved — Model pending review status with where-it-is-pending card");
  }

  /* ------------------------------- Web screens ------------------------------- */

  function reviewQueueScreen(opts) {
    opts = opts || {};
    var rows = [
      { model: "Prestige X-Ray 500", centre: "Sunrise Diagnostic Centre", serial: "XR-500-2291", age: "2 days ago", by: "Rohan Mehta", focus: true },
      { model: "Prestige X-Ray 500", centre: "Sunrise Diagnostic Centre", serial: "XR-500-8821", age: "5 days ago", by: "Rohan Mehta", focus: false }
    ];
    var list = opts.empty ? "" : rows.map(function (r) {
      return `<div class="list-card${r.focus ? " selected" : ""}" style="display:flex;align-items:center;justify-content:space-between;gap:12px">
        <div>
          <div class="list-card-title">${r.model} — printed text</div>
          <div class="list-card-sub">${r.centre} · Serial <span class="mono">${r.serial}</span> · captured ${r.age} by ${r.by}</div>
          <div style="margin-top:5px">${U.pill("warning", "Pending review", "clock")} <span class="field-hint" style="display:inline;margin-left:6px">Free-text model saved on equipment</span></div>
        </div>
        <div class="decision-actions" style="margin:0">${U.btn("Review nameplate", r.focus ? "btn-primary" : "", "arrowRight")}</div>
      </div>`;
    }).join("");
    var body = `
      ${U.pageHead("Model review", "Equipment saved with a free-text model waits here for a master-data decision.", U.btn("Catalogue models", "", "models"))}
      ${opts.banner || ""}
      ${U.panel("Review queue", "1 pending · individual review",
        `<div class="filters">
          <div class="filter-field grow"><label>Search</label><div class="input-with-icon">${U.icon("search", 13)}<input type="search" placeholder="Model text, centre or serial"></div></div>
          <div class="filters-actions">${U.btn("Apply", "btn-primary")}${U.btn("Clear")}</div>
        </div>
        <div class="tab-row"><span class="tab active">Pending <span class="count">1</span></span><span class="tab">Approved</span><span class="tab">Rejected</span><span class="tab">All</span></div>
        <div class="card-list">${list || '<div class="list-card"><div class="list-card-title">No pending model reviews</div><div class="list-card-sub">Equipment saved with a free-text model appears here.</div></div>'}</div>
        <div class="callout" style="margin-top:10px"><strong>Why review stays individual</strong><p>Linking a machine to the wrong catalogue model splits its service history and reports. Each pending item is reviewed on its nameplate evidence before a decision.</p></div>`)}`;
    return webPage("equipment-review", "Master data / Model review", body, { modelReview: opts.modelReview === undefined ? 1 : opts.modelReview });
  }

  function reviewDecisionScreen() {
    var body = `
      <div class="crumb-line"><span class="inline-link">Master data</span><span>/</span><span class="inline-link">Model review</span><span>/</span><span class="current">Prestige X-Ray 500 · XR-500-2291</span></div>
      ${U.pageHead("Review captured model", "Prestige X-Ray 500 · Sunrise Diagnostic Centre · Serial XR-500-2291", U.pill("warning", "Pending review", "clock"))}
      <div class="case-grid">
        <div class="case-main">
          ${U.panel("Captured nameplate", "Submitted by Rohan Mehta · 2 days ago", `
            <div class="file-grid" style="grid-template-columns:160px 1fr;align-items:start">
              <div class="file-thumb"><div class="thumb-art" style="height:86px">${U.icon("inventory", 20)}</div>nameplate-photo.jpg</div>
              <div>${U.kv([
                ["Printed make", "Prestige Medical"],
                ["Printed model text", "<strong>Prestige X-Ray 500</strong>"],
                ["Serial number", '<span class="mono">XR-500-2291</span>'],
                ["Asset reference", '<span class="mono">SUN-XR-02</span>'],
                ["Centre", '<span class="inline-link">Sunrise Diagnostic Centre</span>'],
                ["Captured", "01 Jan 2027, 10:24 IST · Rohan Mehta"]
              ], "two-col")}</div>
            </div>
            <div class="field-hint" style="margin-top:8px">Compare the printed text with the photo. Ask the field team to re-capture if the photo is unreadable.</div>`)}
          ${U.panel("Possible catalogue match", "Suggestion based on exact name", U.pendingBox({
            title: "Catalogue model found — Prestige X-Ray 500",
            stage: "MOD-XR-0500 · Prestige Medical · X-Ray · Active",
            rows: [
              ["Name / code", "Prestige X-Ray 500 · " + "MOD-XR-0500"],
              ["Manufacturer", "Prestige Medical"],
              ["Category", "X-Ray"],
              ["Why suggested", "Printed model text exactly matches catalogue model name"]
            ],
            note: "A suggestion is not a decision. Confirm it matches the nameplate photo before linking."
          }))}
        </div>
        <aside class="case-side">
          ${U.panel("Review decision", "Choose one outcome", `
            <div class="radio-card active"><strong>Link to catalogue model — replace printed text</strong><br>Replaces the printed model text with the selected catalogue model and marks review approved.</div>
            <div class="radio-card"><strong>Approve printed text — keep free text, no catalogue link</strong><br>Keeps the free-text nameplate model and approves it; no catalogue model is linked.</div>
            <div class="radio-card"><strong>Reject printed text — flag for correction</strong><br>Flags the printed model as rejected so the field team must correct it; a reason is required.</div>
            <div class="field" style="margin-top:8px"><label>Catalogue model <span class="req">*</span> <span class="opt">(for Link)</span></label><input type="text" value="Prestige X-Ray 500 · MOD-XR-0500" readonly><span class="field-hint">Selected from the suggested match. Clear or search to choose a different model.</span></div>
            <div class="field"><label>Review note <span class="opt">(required for Reject)</span></label><textarea rows="2" placeholder="What did you check on the nameplate?"></textarea><span class="field-hint">Recorded on the review history. Required when rejecting printed text.</span></div>
            <div class="decision-actions">${U.btn("Link catalogue model &amp; approve", "btn-primary", "check")}${U.btn("Cancel")}</div>
            <div class="callout"><strong>What happens next</strong><p>Linking updates the equipment record and starts its service history under Prestige X-Ray 500. The field app stops showing “Model pending review”.</p></div>
          `)}
          ${U.panel("Equipment history risk", "", '<p class="panel-note">If this machine is linked to the wrong model, its tickets and reports will appear under the wrong service history. When unsure, use “Approve printed text” or ask the engineer to re-capture the nameplate.</p>')}
        </aside>
      </div>`;
    return webPage("equipment-review", "Master data / Model review / Review captured model", body, { modelReview: 1 });
  }

  function reviewOutcomeScreen() {
    var banner = `<div class="banner banner-ok">${U.icon("check", 14)}<span><strong>Model review approved — “Prestige X-Ray 500” linked to catalogue model Prestige X-Ray 500 (MOD-XR-0500).</strong> Equipment history now follows the catalogue model; the field app no longer shows “Model pending review”.<div class="banner-actions"><span class="inline-link">Open equipment history</span><span class="inline-link">View catalogue models</span></div></span></div>`;
    return reviewQueueScreen({ banner: banner, modelReview: 0 });
  }

  function equipmentHistoryScreen() {
    var tickets = [
      ["TKT-2027-0042", "Preventive maintenance — X-ray suite", "Rohan Mehta", "Completed · 28 Dec 2026", "success", "check"],
      ["TKT-2026-1187", "Tube fuse replacement", "Rohan Mehta", "Completed · 14 Dec 2026", "success", "check"]
    ].map(function (t) {
      return `<tr><td class="mono">${t[0]}</td><td><span class="cell-main">${t[1]}</span></td><td>${t[2]}</td><td>${U.pill(t[4], t[3], t[5])}</td></tr>`;
    }).join("");
    var body = `
      <div class="crumb-line"><span class="inline-link">Master data</span><span>/</span><span class="inline-link">Model review</span><span>/</span><span class="current">Equipment history</span></div>
      ${U.pageHead("Equipment &amp; service history", "Prestige Medical Prestige X-Ray 500 · Serial XR-500-2291 · Sunrise Diagnostic Centre", U.btn("Back to centre", "", "arrowLeft") + U.btn("Catalogue models", "", "models"))}
      <div class="case-grid">
        <div class="case-main">
          ${U.panel("Equipment", "Model review approved", U.kv([
            ["Centre", '<span class="inline-link">Sunrise Diagnostic Centre</span> · CEN-PUN-0142'],
            ["Model", "Prestige X-Ray 500 · " + '<span class="mono">MOD-XR-0500</span>'],
            ["Manufacturer / category", "Prestige Medical · X-Ray"],
            ["Serial number", '<span class="mono">XR-500-2291</span>'],
            ["Asset reference", '<span class="mono">SUN-XR-02</span>'],
            ["Status", U.pill("success", "In service", "check") + " " + U.pill("success", "Model review approved", "check")],
            ["Install date", "14 Dec 2026"],
            ["Warranty until", "13 Dec 2027"],
            ["Captured", "01 Jan 2027, 10:24 IST · Rohan Mehta"],
            ["Model linked", "01 Jan 2027, 11:05 IST · Meera Iyer"]
          ], "two-col"))}
          ${U.panel("Service history", "2 linked tickets", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact">
            <thead><tr><th>Ticket</th><th>Service type</th><th>Engineer</th><th>Status</th></tr></thead>
            <tbody>${tickets}</tbody></table></div>
            <div class="field-hint" style="margin-top:8px">${U.icon("shield", 12)} Ticket codes appear as plain text for roles that cannot open service tickets. Reporting managers and System admins see them as links.</div>`)}
        </div>
        <aside class="case-side">
          ${U.panel("Why model linking matters", "History accuracy", '<div class="callout"><strong>Wrong model = split history</strong><p>If this equipment had been linked to a different catalogue model, these tickets and service reports would sit under that model. Linking is reviewed once and then follows the machine.</p></div><div class="callout"><strong>What the field team sees</strong><p>Rohan’s app now shows Prestige X-Ray 500 as the model with no “Model pending review” warning when he opens this centre or raises a ticket for this machine.</p></div>')}
          ${U.panel("Related actions", "", '<div class="decision-actions">' + U.btn("Open centre record", "", "directory") + U.btn("View model in catalogue", "", "models") + "</div>")}
        </aside>
      </div>`;
    return webPage("equipment-review", "Master data / Equipment & service history", body, { modelReview: 0 });
  }

  function modelsAdminScreen() {
    var models = [
      ["Prestige X-Ray 500", "MOD-XR-0500", "Prestige Medical", "X-Ray", "active"],
      ["Siemens Ultrasound 300", "MOD-US-0300", "Siemens Healthineers", "Ultrasound", "active"],
      ["CT Scanner 128", "MOD-CT-0128", "MedTech Imaging", "CT", "active"]
    ].map(function (m) {
      return `<tr><td><span class="cell-main">${m[0]}</span><span class="cell-sub mono">${m[1]}</span></td><td>${m[2]}</td><td>${m[3]}</td><td>${U.statusPill(m[4])}</td><td><span class="row-action">Edit</span></td></tr>`;
    }).join("");
    var body = `
      ${U.pageHead("Catalogue models", "Approved equipment reference list used to link field-captured equipment and keep service history consistent.", "")}
      <div class="split-2">
        <div>
          ${U.panel("Create model", "Add a catalogue model before linking", `
            <div class="field-row">
              <div class="field"><label>Product code <span class="req">*</span></label><input type="text" value="MOD-XR-0505"><span class="field-hint">Unique code used in reports and equipment records.</span></div>
              <div class="field"><label>Name <span class="req">*</span></label><input type="text" value="Prestige X-Ray 505"></div>
            </div>
            <div class="field-row">
              <div class="field"><label>Brand / manufacturer</label><input type="text" value="Prestige Medical"></div>
              <div class="field"><label>Family</label><input type="text" value="Prestige X-Ray"></div>
            </div>
            <div class="field"><label>Public description</label><textarea rows="2">Floor-standing X-ray system — 500 mA series.</textarea><span class="field-hint">Shown to field engineers when picking a model during equipment review.</span></div>
            <div class="field-row">
              <div class="field"><label>Status</label><select><option>Active</option><option>Inactive</option></select></div>
              <div class="field"><label>Website published</label><select><option>No</option><option>Yes</option></select></div>
            </div>
            <div class="decision-actions">${U.btn("Create model", "btn-primary", "plus")}${U.btn("Cancel")}</div>
            <div class="callout"><strong>When no catalogue model matches</strong><p>Create the model here first, then return to Model review and choose “Link to catalogue model” for the waiting equipment. Do not link to a near match.</p></div>
          `)}
          ${U.panel("Catalogue models", "3 shown · 28 total", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact"><thead><tr><th>Model</th><th>Manufacturer</th><th>Category</th><th>Status</th><th>Actions</th></tr></thead><tbody>${models}</tbody></table></div>`)}
        </div>
        <aside class="case-side">
          ${U.panel("Model review link", "Individual decisions", '<p class="panel-note">Pending equipment waits in Model review until a master-data admin links it to a catalogue model, approves the printed text, or rejects it for correction.</p><div style="margin-top:8px">' + U.btn("Open Model review", "", "arrowRight") + "</div>")}
          ${U.panel("Editing models", "", '<p class="panel-note">Select a model and choose Edit to update its name, description, active or website-published state. Code changes follow existing validation rules and are recorded in history.</p>')}
        </aside>
      </div>`;
    return webPage("admin-models", "Master data / Catalogue models", body, { modelReview: 1 });
  }

  function coverScreen() {
    return `<div class="site-page"><div class="cover">
      <div class="cover-top"><span class="eyebrow">Flow 11 · Equipment capture, model review &amp; history</span>
        <h1>From a nameplate photo to trusted equipment history — across Android and web</h1>
        <p class="cover-sub">How Rohan Mehta (Field engineer) adds a machine from the Android service centre screen, captures its nameplate, checks the extracted fields and optionally picks a catalogue model; then how Meera Iyer (Master data admin) reviews the printed model in the web Model review queue and keeps equipment history accurate.</p>
        <div class="cover-personas">
          <div class="cover-persona">${U.avatar("rohan")}<div><strong>Rohan Mehta</strong><span>Field engineer · Android capture &amp; equipment review</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.avatar("meera")}<div><strong>Meera Iyer</strong><span>Master data admin · web model review &amp; history</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.icon("models", 18)}<div><strong>Catalogue model</strong><span>One linked model keeps service history together</span></div></div>
        </div></div>
      <div class="cover-body">
        <div class="cover-section-label">The equipment journey you are approving</div>
        <div class="journey-grid">
          <div class="journey-card"><span class="j-num">1</span><h3>Android service centre</h3><p>Approved centre detail lists existing equipment and offers Add equipment; ticket without equipment stays available.</p></div>
          <div class="journey-card"><span class="j-num">2</span><h3>Nameplate capture</h3><p>Same camera component with nameplate-specific frame guidance and OCR stages; manual entry fallback.</p></div>
          <div class="journey-card"><span class="j-num">3</span><h3>Equipment review</h3><p>Check Make, Model, Serial and Asset ref; optional catalogue model search warns that wrong links split history.</p></div>
          <div class="journey-card"><span class="j-num">4</span><h3>Model pending review</h3><p>Saved with printed text; app shows Waiting with Model review (web office) using the A24 pending card.</p></div>
          <div class="journey-card"><span class="j-num">5</span><h3>Web model review</h3><p>Individual review of the captured nameplate: link to catalogue model, approve printed text, or reject with reason.</p></div>
          <div class="journey-card"><span class="j-num">6</span><h3>Equipment history</h3><p>Facts and linked tickets sit under the approved model; catalogue models create/edit handles the no-match path.</p></div>
        </div>
        <div class="cover-foot"><div><h4>What you are approving</h4><ul class="cover-list">
          <li>Cross-platform handoff: Android phone screens for capture/review followed by web master-data screens for review, outcome, equipment history and catalogue models.</li>
          <li>Real review outcomes only: Link to catalogue model (replace printed text), Approve printed text (keep free text), Reject printed text (reason required). Review stays individual.</li>
          <li>Where-it-is-pending card after saving equipment with printed model text — the engineer knows who holds the model review.</li>
          <li>Equipment history shows facts and linked service tickets; ticket codes stay plain text for roles that cannot open tickets.</li>
        </ul></div>
        <div class="cover-note"><span class="sample-tag">Sample data</span><br><br>People: Rohan Mehta (Field engineer) · Meera Iyer (Master data admin). Equipment: Prestige X-Ray 500 · Serial XR-500-2291 · Sunrise Diagnostic Centre.<br><br>Design mockup only — nothing is saved, uploaded or connected to the live app.</div></div>
      </div>
    </div></div>`;
  }

  function approvalSheet() {
    var checks = [
      "<strong>Android service centre detail:</strong> approved centre info, existing equipment list, prominent Add equipment action, optional “Create a ticket without equipment” — existing ServiceCentreScreen behaviour.",
      "<strong>Android nameplate capture &amp; equipment review:</strong> reuse the existing CaptureScreen with nameplate-specific title/frame guidance; EquipmentReviewScreen fields Make, Model (free text), Serial number, Asset reference; optional catalogue model search with explicit warning that a wrong link splits service history; saving without a model marks <strong>Model pending review</strong>.",
      "<strong>Android equipment saved status:</strong> where-is-it-pending card shows Waiting with Model review (web office), stuck-free tracker, and reassures the engineer that tickets can still be raised.",
      "<strong>Web model review queue:</strong> existing tabs Pending / Approved / Rejected / All, search and review button; individual review only, with reason why bulk is unsafe.",
      "<strong>Web review decision:</strong> captured nameplate evidence + possible match + three real decisions — <strong>Link to catalogue model</strong> (replace printed text), <strong>Approve printed text</strong> (keep free text), <strong>Reject printed text</strong> (reason required); consequence of each decision shown before submitting. Action label changes with choice.",
      "<strong>Web outcome &amp; equipment history:</strong> approval banner names linked model; equipment history page shows facts + service history tickets, with ticket links only for roles that can open them; catalogue model create/edit form shown for the no-match path.",
      "<strong>Consistency note:</strong> Flow 08 model review queue is updated to use the same three real decisions instead of simplified Link / Create new / Reject wording."
    ];
    return `<div class="site-page"><div class="approval-sheet">
      <div class="approval-hero"><span class="eyebrow">Flow 11 · Equipment capture, model review &amp; history</span>
        <h1>Approval summary — equipment lifecycle</h1>
        <p>Please confirm these design decisions for the field-to-office equipment loop: Rohan Mehta (Field engineer, Android) captures the nameplate, Meera Iyer (Master data admin, web) reviews the model, and equipment history stays accurate.</p></div>
      <div class="approval-body">
        <div class="approval-grid">
          <div class="approval-card"><h3>${U.icon("check", 13)} Design to approve</h3>
            <ul class="check-list">${checks.map(function (c) { return '<li><span class="check-box"></span><span>' + c + "</span></li>"; }).join("")}</ul></div>
          <div>
            <div class="approval-card" style="margin-bottom:10px"><h3>${U.icon("shield", 13)} Decisions / confirmations for Product Owner</h3>
              <div class="decision-row"><strong>Model review stays individual</strong><span>No bulk approve for model review: choosing the wrong catalogue model splits equipment history and service reports. Confirm this remains individual.</span></div>
              <div class="decision-row"><strong>Three review outcomes</strong><span>Confirm the live decisions are Link to catalogue model — replace printed text, Approve printed text — keep free text, no catalogue link, and Reject printed text — flag for correction (reason required). “Create new model” is done in Catalogue models before linking, not inside the review form.</span></div>
              <div class="decision-row"><strong>Engineer can still raise a ticket</strong><span>Mockup states a ticket can be raised while model review is pending; confirm this matches current ServiceCentreScreen behaviour. If not allowed, status copy must change to “Ticket unlocks after review”.</span></div>
              <div class="decision-row"><strong>Pending status wording</strong><span>“Waiting with Model review (web office)” follows A24 pattern (stage, holder, next step). Dev team confirms whether web office/team is the right holder wording.</span></div>
              <div class="decision-row"><strong>Model create/edit UI</strong><span>Live <code>/admin/models</code> has ModelCreateForm/ModelEditForm; mockup shows create fields (product code, name, brand, family, public description, active, website published). Verify exact live field list before implementation (older docs said create UI was missing).</span></div>
            </div>
            <div class="approval-card"><h3>${U.icon("info", 13)} Scope check</h3><p class="field-hint" style="margin:0">No new Android routes or permissions. Existing CaptureScreen/EquipmentDraftViewModel/EquipmentReviewScreen and web equipment/review, equipment/[id], admin/models routes and APIs are used. No ViewModel/API/OCR changes proposed; error copy follows A24 standard; no new dependencies (A19).</p></div>
          </div>
        </div>
        <div class="approval-card" style="margin-top:12px"><h3>${U.icon("edit", 13)} Sign-off / changes requested</h3>
          <div class="signoff-grid"><div><div class="signoff-line"></div><div class="signoff-label">Approved / changes requested by</div></div><div><div class="signoff-line"></div><div class="signoff-label">Role</div></div><div><div class="signoff-line"></div><div class="signoff-label">Date</div></div></div>
          <div style="margin-top:8px"><div class="signoff-line"></div><div class="signoff-label">Comments / changes requested</div></div>
          <div class="print-note">${U.icon("printer", 12)} Use Print / Save PDF to share comments. Feedback log: flow-11-equipment-lifecycle/feedback.md.</div></div>
      </div>
    </div></div>`;
  }

  window.ANITA_FLOW = {
    id: "flow-11-equipment-lifecycle",
    shortTitle: "Equipment lifecycle",
    title: "Flow 11 — Equipment capture, model review & history",
    persona: "rohan",
    personasNote: "SAMPLE DATA: fictional centre, equipment, nameplate and review — design mockup only, nothing is saved.",
    steps: [
      {
        id: "cover", shortTitle: "Overview", title: "Equipment lifecycle — Android capture to web history", route: "Flow overview", chapter: "Overview", persona: "rohan",
        screen: coverScreen(),
        see: "A one-page map of the cross-platform equipment loop: service centre equipment list → nameplate capture → equipment review → web model review → equipment history.",
        do: "Read the journey and press Next. Phone screens cover Android steps; desktop screens cover the web master-data side.",
        next: "Step 2 opens the Android service centre detail.",
        why: "Accurate equipment identity keeps every future ticket, service report and history under the right machine.",
        ask: "Does this explain how field equipment capture reaches the office and history?",
        tech: "Grounded in Android routes service-centre/{centreId}, nameplate-capture/{centreId}, equipment-review/{centreId}; web /equipment/review, /equipment/[id], /admin/models. Android steps use light phone frames; web steps use role-driven shell (Meera — Master data admin)."
      },
      {
        id: "service-centre", shortTitle: "Service centre", title: "Android — approved centre detail and equipment list", route: "Android · Service centre", chapter: "Android capture", persona: "rohan",
        screen: serviceCentrePhone(),
        see: [
          "Centre header: Sunrise Diagnostic Centre, approved status, code, phone, district, address and service chips.",
          "Equipment at this centre: existing Prestige X-Ray 500 with serial and linked model status.",
          "Primary Add equipment action; helper explains photographing the nameplate; secondary “Create a ticket without equipment” link."
        ],
        do: "Check the centre and existing machines, then tap Add equipment to capture the nameplate of a machine not listed yet.",
        next: "Step 3 opens the nameplate camera.",
        why: "Adding equipment starts from the approved centre where the machine is installed, so serials and history stay tied to that centre.",
        changed: "Equipment list, Add equipment primary action and the optional no-equipment ticket link are grouped clearly; existing centre detail behaviour preserved.",
        ask: "Is Add equipment easy to find from the centre screen?",
        tech: "ServiceScreens.kt ServiceCentreScreen + ServiceViewModel.loadCentre(centreId). Existing approved-centre scope and routes unchanged."
      },
      {
        id: "nameplate-capture", shortTitle: "Nameplate capture", title: "Android — capture the equipment nameplate with clear guidance", route: "Android · Capture nameplate", chapter: "Android capture", persona: "rohan",
        screen: nameplateCapturePhone(),
        see: [
          "Top bar: Capture nameplate · Serial tag or manufacturer plate.",
          "Camera frame with NAMEPLATE label and guidance: “Place the nameplate inside the frame. Keep the make, model and serial number readable.”",
          "Shutter, gallery and upload controls; OCR stages card: Nameplate photo uploaded ✓ → Reading the nameplate ✓ → Saving the nameplate photo → Check the nameplate before saving.",
          "Info note: if automatic extraction fails, the app opens the form and asks for nameplate details manually."
        ],
        do: "Point at the machine's nameplate or serial tag, keep make/model/serial readable and tap the shutter. Use the gallery if the photo was already taken.",
        next: "Step 4 opens the equipment review form with extracted fields.",
        why: "The same camera component and stage messaging as centre capture reduces learning; clear frame guidance produces readable nameplate photos for OCR.",
        changed: "Nameplate-specific title/frame guidance/labels configured over existing CaptureScreen; OCR stage copy mirrors EquipmentDraftViewModel stages; failure path to manual entry stated.",
        ask: "Is the nameplate guidance clear enough for a technician who has never captured equipment before?",
        tech: "MainActivity nameplate-capture route reuses CaptureScreen(title='Capture nameplate', subtitle='Serial tag or manufacturer plate', frameLabel='NAMEPLATE', frameTitle=..., frameBody=...); EquipmentDraftViewModel stages 'Reading the nameplate', 'Saving the nameplate photo', extraction failure message. No CameraX/OCR change."
      },
      {
        id: "equipment-review", shortTitle: "Equipment review", title: "Android — review nameplate fields and optionally pick a catalogue model", route: "Android · Equipment review", chapter: "Android capture", persona: "rohan",
        screen: equipmentReviewPhone(),
        see: [
          "Nameplate photo thumbnail; section Nameplate with Make, Model (free text), Serial number (required), Asset reference (optional).",
          "Optional Catalogue model section: Search models + Find, result Prestige Medical · X-Ray · MOD-XR-0500 with Select.",
          "Pending-review card when no model is selected: explains the office will review the printed text, and warns that choosing the wrong catalogue model splits service history.",
          "Save equipment button; helper says equipment saved without a model is marked Model pending review for the web master-data team."
        ],
        do: "Check the fields against the nameplate photo. Select a catalogue model only if you are sure it is the exact model; otherwise leave it unselected and Save equipment.",
        next: "Step 5 shows the centre screen after saving with Model pending review.",
        why: "Field engineers see the OCR result before it becomes equipment master data; making the catalogue model optional prevents wrong guesses while still allowing quick linking when obvious.",
        changed: "Fields grouped into Nameplate and optional Catalogue model cards; explicit wrong-model warning; pending-review outcome explained before saving. Existing EquipmentReviewScreen behaviours preserved.",
        ask: "Is it clear that leaving the catalogue model empty is safe and sends it for office review?",
        tech: "ServiceScreens.kt EquipmentReviewScreen + EquipmentForm (Make, Model, Serial, Asset reference; model search/select); EquipmentDraftViewModel extraction fallback. 'Model pending review' from ServiceCentreScreen line 310 when modelReviewState == 'pending'."
      },
      {
        id: "equipment-saved", shortTitle: "Saved / pending", title: "Android — equipment saved with Model pending review", route: "Android · Service centre", chapter: "Android capture", persona: "rohan",
        screen: equipmentSavedPhone(),
        see: [
          "Success banner: Equipment added — Prestige X-Ray 500; serial XR-500-2291 saved with printed model text.",
          "Equipment list now includes the new row with warning pill “Model pending review”.",
          "Where-is-it-pending card (A24): Waiting with Model review (web office), submitted time, tracker Equipment saved ✓ → Model pending review → Linked to catalogue model, and what the engineer should do.",
          "Actions: Add equipment and Raise service ticket."
        ],
        do: "Note that the printed model is waiting for office review; the engineer can continue with Add equipment or raise a ticket for this machine.",
        next: "Step 6 moves to the web Model review queue as Meera Iyer (Master data admin).",
        why: "The engineer needs to know the equipment is saved and that the pending model review does not block normal work.",
        changed: "New where-pending status card after saving equipment; warning pill on the new row; action buttons remain available. Follows A24 pending-status pattern.",
        ask: "Should raising a ticket remain available while the model is pending review?",
        tech: "ServiceCentreScreen equipment row modelReviewState pending; onSaved reloads centre and pops back. Ticket eligibility to be confirmed against current code — noted in approval sheet. No API change."
      },
      {
        id: "review-queue", shortTitle: "Model review queue", title: "Web — model review queue for field-captured equipment", route: "/equipment/review", chapter: "Web review", persona: "meera",
        screen: reviewQueueScreen({}),
        see: [
          "Header Model review · Equipment saved with a free-text model waits here for a master-data decision; Catalogue models button.",
          "Search, tabs Pending / Approved / Rejected / All, and list cards showing printed model text, centre, serial, captured age/engineer and Pending review pill.",
          "Callout: review stays individual because linking the wrong model splits service history and reports."
        ],
        do: "Find the pending item and click Review nameplate to compare the photo with the printed model.",
        next: "Step 7 opens the review decision screen.",
        why: "Free-text models from the field are a risk to equipment history until someone checks the nameplate photo and decides.",
        changed: "Queue cards show the exact evidence (centre, serial, age, who captured) and a single primary Review action; tabs and search preserved.",
        ask: "Is anything missing from the queue row to prioritise review?",
        tech: "equipment/review page: ModelReviewQueue with tabs (pending/approved/rejected/all), search, order, review links; ModelReviewForm on detail. No API change."
      },
      {
        id: "review-decision", shortTitle: "Review decision", title: "Web — compare nameplate evidence and choose a review outcome", route: "/equipment/review/[equipmentId]", chapter: "Web review", persona: "meera",
        screen: reviewDecisionScreen(),
        see: [
          "Left: Captured nameplate panel with photo, printed make/model text, serial, asset ref, centre and capture details; Possible catalogue match panel with suggested Prestige X-Ray 500 (MOD-XR-0500) and note that a suggestion is not a decision.",
          "Right: Review decision with three real outcomes — Link to catalogue model (replace printed text), Approve printed text (keep free text, no link), Reject printed text (flag for correction, reason required).",
          "Model picker shows selected catalogue model; review note optional for Link, required for Reject; primary button “Link catalogue model & approve” changes with choice; consequence callout explains what happens next.",
          "Side note warns wrong model splits service history; if unsure approve printed text or re-capture."
        ],
        do: "Check the photo and printed text, choose the correct outcome, select the catalogue model if linking, add a note, then submit the decision.",
        next: "Step 8 shows the approved outcome.",
        why: "This is the single moment that decides which service history the machine will follow. Showing evidence, the three real choices and their consequences prevents silent mistakes.",
        changed: "Evidence and decision arranged side by side; radio options explain consequences in plain language; action label reflects choice; reject requires a reason. Matches live ModelReviewForm options.",
        ask: "Are the three outcomes and the wrong-link warning clear enough for a non-technical reviewer?",
        tech: "ModelReviewForm + lib/model-review.ts MODEL_REVIEW_OPTIONS: link ('Link catalogue model & approve'), approve_text, reject ('Reject printed text…', note required); obviousModelMatch suggestion; reviewModelAction. No API/validation change."
      },
      {
        id: "review-outcome", shortTitle: "Approved outcome", title: "Web — review approved and linked to the catalogue model", route: "/equipment/review?reviewed=1", chapter: "Web review", persona: "meera",
        screen: reviewOutcomeScreen(),
        see: [
          "Success banner names printed model, catalogue model and code: “Prestige X-Ray 500” linked to Prestige X-Ray 500 (MOD-XR-0500).",
          "Explains equipment history now follows the catalogue model and the field app stops showing “Model pending review”; links to equipment history and catalogue models.",
          "Queue count drops to zero pending; empty review queue state is clear."
        ],
        do: "Open equipment history to confirm the linked model and service history, or return to other tasks.",
        next: "Step 9 opens the equipment history page.",
        why: "The reviewer needs proof of what the decision changed and where to verify it.",
        changed: "Outcome banner names both printed text and linked model with consequence; empty queue state readable.",
        ask: "Is the outcome message clear about what changed on the equipment?",
        tech: "equipment/review reviewed_token banner (verifyReviewFeedback) + queue reload. No API change."
      },
      {
        id: "equipment-history", shortTitle: "Equipment history", title: "Web — equipment facts and linked service history", route: "/equipment/[id]", chapter: "Verify history", persona: "meera",
        screen: equipmentHistoryScreen(),
        see: [
          "Header Equipment & service history · Prestige Medical Prestige X-Ray 500 · Serial XR-500-2291 · Sunrise Diagnostic Centre.",
          "Equipment panel: centre, model + code, serial, asset ref, status and Model review approved pills, install date, warranty until, captured and model linked who/when.",
          "Service history (2) table of linked tickets; note explains ticket codes are plain text for roles that cannot open tickets (e.g. Master data admin) and links only for ticket approver roles.",
          "Side panels: why model linking matters (wrong model splits history) and what the field team sees now."
        ],
        do: "Verify the linked model and the service history attached to this machine; advise if evidence shows a wrong link.",
        next: "Step 10 shows the Catalogue models create/edit path when no model matches.",
        why: "Equipment history is the payoff of correct model review — the reviewer and future managers must see the machine's tickets under the right model.",
        changed: "Facts and service history grouped clearly; role-safe ticket references explained; review state shown as icon + text pill. Existing equipment/[id] page data preserved.",
        ask: "Is the role-safe ticket reference (plain text for master data admins) acceptable, or should they get read-only links?",
        tech: "equipment/[id]/page.tsx: Equipment facts, linkedModel, Service history(ticket_count), canOpenTickets = hasRole(TICKET_APPROVER_ROLES). No API change."
      },
      {
        id: "catalogue-models", shortTitle: "Catalogue models", title: "Web — create/edit catalogue model when no match exists", route: "/admin/models", chapter: "Catalogue", persona: "meera",
        screen: modelsAdminScreen(),
        see: [
          "Header Catalogue models; split layout with Create model form and Catalogue models table.",
          "Create form fields from live ModelCreateForm: Product code (required), Name (required), Brand/manufacturer, Family, Public description, Status Active/Inactive, Website published.",
          "Callout: when no catalogue model matches, create the model here first, then return to Model review and choose Link to catalogue model.",
          "Catalogue models table with model name/code, manufacturer, category, status and Edit action; side panel links to Model review and explains editing."
        ],
        do: "Create a new catalogue model only when the approved reference list genuinely lacks it; then return to Model review to link the waiting equipment.",
        next: "Step 11 summarises decisions for approval.",
        why: "Creating a model is a separate master-data action; keeping it here prevents ad-hoc models being invented inside a review decision.",
        changed: "Create form grouped in fields, status and website publishing visibility clear, path back to Model review explained; table Edit action consistent. Existing ModelCreateForm/ModelEditForm behaviour preserved.",
        ask: "Should reviewers be able to create a catalogue model directly from the review screen, or keep creation in Catalogue models as shown?",
        tech: "admin/models/page.tsx with ModelCreateForm (product_code, name, brand, family, public_description, active, website_published) and ModelEditForm. Older CLAUDE.md note that models lack create UI is stale; verify exact field/validation list against live code before implementation."
      },
      {
        id: "approval", shortTitle: "Approval", title: "Approval summary & questions", route: "Approval summary", chapter: "Approve the flow", persona: "meera",
        screen: approvalSheet(),
        see: "A printable summary of seven design points and the confirmations needed for the equipment lifecycle across Android and web.",
        do: "Use Print / Save PDF or record comments in flow-11-equipment-lifecycle/feedback.md.",
        next: "Once approved, Flow 08's model review wording should be aligned to these three real outcomes.",
        why: "Approving the cross-platform handoff avoids rework across Android and web teams.",
        ask: "Do you approve Flow 11 as shown, or what should change?",
        tech: "No implementation before sign-off. No new routes/permissions; preserve CaptureScreen, EquipmentDraftViewModel, EquipmentReviewScreen, equipment/review, equipment/[id], admin/models APIs and validation. Confirm ticket eligibility while model pending and catalogue model field list."
      }
    ]
  };
})();

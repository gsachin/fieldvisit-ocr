/* Preview C — Design system & component specimen (web + Android). SAMPLE DATA only. */
(function () {
  "use strict";
  var U = window.MockUI;

  var STATUS_KEYS = ["proposed", "pending", "pending_approval", "approved", "posted", "rejected", "active", "inactive", "in_stock", "below_minimum", "out_of_stock", "no_minimum_set", "negative_exception", "draft", "in_progress", "submitted", "closed", "created", "dispatched", "received", "cancelled", "expired", "released", "counted", "not_counted", "match", "variance", "issued", "accepted", "sent", "commercial_approved", "inventory_verified", "ready", "not_generated"];

  function crumb(path) {
    return path.split(" / ").map(function (p, i, arr) {
      return i === arr.length - 1 ? '<span class="current">' + p + "</span>" : "<span>" + p + "</span>";
    }).join('<span class="sep">/</span>');
  }
  function webPage(active, path, body, opts) {
    opts = opts || {};
    return U.webApp({ role: opts.role || "system_admin", persona: opts.persona || "neha", active: active, crumb: crumb(path), badges: opts.badges || { queue: 2, tickets: 1, commercialApprovals: 1, inventory: 3, modelReview: 1, notifications: "dot" }, body: body });
  }
  function statusBar() { return `<div class="m-status"><span>9:41</span><span class="m-status-icons">${U.icon("phone", 10)} ${U.icon("chart", 10)} ${U.icon("check", 10)}</span></div>`; }
  function topBar(o) { o = o || {}; return `<div class="m-topbar"><span class="m-back">${U.icon("arrowLeft", 15)}</span><div style="flex:1;min-width:0"><div class="m-topbar-title">${o.title || ""}</div>${o.subtitle ? `<div class="m-topbar-sub">${o.subtitle}</div>` : ""}</div></div>`; }
  function phone(inner) { return `<div class="phone"><div class="phone-screen">${statusBar()}${inner}</div></div>`; }
  function pairPhones(l, r, lc, rc) { return `<div class="phone-pair"><div>${phone(l)}${lc ? `<div class="phone-caption">${lc}</div>` : ""}</div><div>${phone(r)}${rc ? `<div class="phone-caption">${rc}</div>` : ""}</div></div>`; }
  function swatch(name, hex, use) {
    return '<div class="swatch-tile"><div class="swatch-color" style="background:' + hex + '"></div><div class="swatch-meta"><strong>' + name + '</strong><code>' + hex + '</code><span>' + use + "</span></div></div>";
  }
  function dot(hex) { return '<span class="spec-swatch-inline" style="background:' + hex + '"></span>'; }

  /* ------------------------------------------------------------------ cover */

  function coverScreen() {
    return `<div class="site-page"><div class="cover">
      <div class="cover-top"><span class="eyebrow">Preview C · Design system &amp; component specimen</span>
        <h1>The tokens, components and rules behind every approved flow</h1>
        <p class="cover-sub">A developer hand-off reference: colour and status tokens with the Android dark-theme map, typography and spacing, all status pills, buttons, inputs and validation, banners, callouts and pending blocks, tables and overlays, the web shell, the Android component kit, accessibility rules and do / don't examples.</p>
        <div class="cover-personas">
          <div class="cover-persona">${U.icon("eye", 18)}<div><strong>Tokens</strong><span>Pine / teal / paper + semantic tones</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.icon("config", 18)}<div><strong>Components</strong><span>Buttons · inputs · pills · tables · overlays</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.icon("phone", 18)}<div><strong>Platforms</strong><span>Web console + Android .m-* + dark parity</span></div></div>
        </div></div>
      <div class="cover-body">
        <div class="cover-section-label">What this specimen contains</div>
        <div class="journey-grid">
          <div class="journey-card"><span class="j-num">1</span><h3>Colour &amp; dark map</h3><p>Brand, surface, line and semantic tokens with hex values; Android light → dark token map.</p></div>
          <div class="journey-card"><span class="j-num">2</span><h3>Type, spacing &amp; layout</h3><p>Type scale, font stacks, 4–24px spacing rhythm, radii, elevation and grid patterns.</p></div>
          <div class="journey-card"><span class="j-num">3</span><h3>Statuses &amp; pills</h3><p>Every status as an icon + text pill, plus tags, nav badges, steppers and unread markers.</p></div>
          <div class="journey-card"><span class="j-num">4</span><h3>Controls &amp; validation</h3><p>Buttons, inputs, selects, checkboxes, chips, radio cards, the checklist editor and error anatomy.</p></div>
          <div class="journey-card"><span class="j-num">5</span><h3>Feedback &amp; pending</h3><p>Banners, callouts, pending-status blocks, the optional toast specimen and delivery rules.</p></div>
          <div class="journey-card"><span class="j-num">6</span><h3>Data display &amp; shell</h3><p>Panels, compact tables, stat and list cards, timeline, confirm dialog, web shell and Android kit.</p></div>
        </div>
        <div class="cover-foot"><div><h4>How to use this preview</h4><ul class="cover-list">
          <li>Reference companion to the approved flows — reuse these components and copy patterns instead of designing each screen from scratch.</li>
          <li>Light tokens and web components mirror <code>_shared/mockup.css</code> and <code>_shared/ui.js</code>; Android sizes and tokens follow Material 3 + Manrope with <code>AnitaTheme</code> / <code>LocalAnitaColors</code>.</li>
          <li>Reference only — no new routes, components, dependencies (A19) or behaviour. Where an approved flow differs, the approved flow wins.</li>
        </ul></div>
        <div class="cover-note"><span class="sample-tag">Sample data</span><br><br>Component specimen only — fictional records, no real data. Design mockup only; nothing is saved or connected to the live app.</div></div>
      </div>
    </div></div>`;
  }

  /* ------------------------------------------------------------------ tokens */

  function tokensScreen() {
    var brand = [
      swatch("Teal", "#0b5d4f", "Primary actions, active states"),
      swatch("Teal deep", "#094d42", "Hover, links, pressed"),
      swatch("Teal soft", "#dcece7", "Chips, icon tiles"),
      swatch("Teal tint", "#eef6f3", "Selected rows, info panels"),
      swatch("Teal line", "#b9d9d1", "Borders on teal surfaces"),
      swatch("Sidebar", "#10201b", "Navigation background"),
      swatch("Sidebar ink", "#e9f1ed", "Navigation text"),
      swatch("App background", "#edf1ef", "Page canvas"),
      swatch("Surface", "#ffffff", "Panels, cards, inputs"),
      swatch("Surface soft", "#f5f8f6", "Inset areas"),
      swatch("Line", "#d5dfda", "Default borders"),
      swatch("Line strong", "#b9c7c1", "Input borders"),
      swatch("Ink", "#0f1a17", "Primary text"),
      swatch("Ink 2", "#1f312b", "Body text"),
      swatch("Muted", "#5b6b66", "Secondary text"),
      swatch("Muted 2", "#7a8a84", "Faint text")
    ].join("");
    var semantic = [
      swatch("Amber", "#8a5200", "Warning text · pill #fdf3e3"),
      swatch("Amber soft", "#f8ecd7", "Warning fill"),
      swatch("Amber tint", "#fdf8ef", "Warning panel"),
      swatch("Amber line", "#e6cfa8", "Warning border"),
      swatch("Red", "#9b2f2f", "Danger text"),
      swatch("Red soft", "#f6e1e0", "Error fill"),
      swatch("Red tint", "#fdf4f3", "Error panel"),
      swatch("Red line", "#e7c0be", "Error border"),
      swatch("Green", "#1c6b45", "Success text"),
      swatch("Green soft", "#ddeee4", "Success fill"),
      swatch("Green line", "#bcdcc9", "Success border"),
      swatch("Blue", "#1f5f8b", "Informational accent"),
      swatch("Blue soft", "#e4eff6", "Info fill"),
      swatch("Blue line", "#c2d8e6", "Info border")
    ].join("");
    var darkRows = [
      ["Screen background", "#f6f8f4", "#0c1512"],
      ["Card surface / border", "#ffffff / #d9e2dd", "#15231f / #294039"],
      ["Title text", "#0a1f1a", "#f0f7f4"],
      ["Body text", "#10231f", "#e7f0ec"],
      ["Hint / secondary text", "#5c6b66", "#9fb3ab"],
      ["Input fill / border", "#ffffff / #b9c7c1", "#0f1c18 / #36524a"],
      ["Primary button", "#0b5d4f · white text", "#2e9d85 · text #06110e"],
      ["Secondary button", "#ffffff / #0b5d4f", "transparent / #8fd9c5 · border #3c6f61"],
      ["Pending card (default)", "#eef6f3 / #bcdcd5", "#11231f / #2b5a50"],
      ["Pending card (warning)", "#fdf8ef / #e6cfa8", "#2a2113 / #5c4a26"],
      ["Error card", "#fffafa / #ecc5c2", "#331716 / #6b3330"],
      ["Banner info / ok", "#e7f2f3 / #e9f4ed", "#102a2b / #123023"],
      ["Banner warn / error", "#fdf3e2 / #fceceb", "#2f2615 / #331716"],
      ["Pill warning / success", "#fdf3e3 / #e9f4ed", "#3a2c12 / #123023"],
      ["Pill info / danger", "#e7f2f3 / #fceceb", "#102a2b / #331716"]
    ].map(function (r) {
      var parts = r[1].split(" / ");
      var l = parts.map(function (h) { return dot(h) + "<code>" + h + "</code>"; }).join("<br>");
      var dparts = r[2].split(" / ");
      var d = dparts.map(function (p) {
        var hexes = p.match(/#[0-9a-f]{6}/gi) || [];
        return hexes.map(function (h) { return dot(h); }).join("") + "<code>" + p.replace(/\//g, "/ ") + "</code>";
      }).join("<br>");
      return `<tr><td><span class="cell-main">${r[0]}</span></td><td>${l}</td><td>${d}</td></tr>`;
    }).join("");
    var body = `
      ${U.pageHead("Colour tokens &amp; dark map", "Light tokens come from the approved pine / teal / paper palette. Use tokens (CSS variables / theme values) — never hard-code hex in screens.", "")}
      ${U.panel("Brand, surface & line tokens", "Web CSS custom properties", '<div class="swatch-row">' + brand + "</div>")}
      ${U.panel("Semantic status tokens", "Pair with an icon and text — never colour alone", '<div class="swatch-row">' + semantic + "</div>")}
      ${U.panel("Android dark theme map", "Light → dark (AnitaTheme / LocalAnitaColors)", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact"><thead><tr><th>Element</th><th>Light</th><th>Dark</th></tr></thead><tbody>${darkRows}</tbody></table></div><div class="field-hint" style="margin-top:8px">Dark values are the preview approximations used in Preview B. The implementation source is the existing AnitaTheme / LocalAnitaColors token set (values-night) — no hardcoded colour literals, same components, contrast AA in both themes.</div>`)}`;
    return webPage("admin-config", "Design system / Colour tokens", body);
  }

  /* ---------------------------------------------------- typography & spacing */

  function typeLayoutScreen() {
    var typeRows = [
      ['<span style="font-size:23px;font-weight:750;letter-spacing:-0.015em;line-height:1.18;color:#0b1f1a">Reports</span>', ".page-title · 23px / 1.18 · 750"],
      ['<span style="font-size:17px;font-weight:700;line-height:1.28;color:#0b1f1a">Waiting with Reporting manager</span>', ".explain-title · 17px / 1.28 · 700"],
      ['<span style="font-size:12.5px;font-weight:700;color:#0f1a17">Material usage report</span>', ".panel-title · 12.5px · 700"],
      ['<span style="font-size:12px;color:#1f312b">12 rows match these filters · newest first</span>', "Body · 11.8–12.8px"],
      ['<span style="font-size:12px;font-weight:650;color:#1f312b">Standard charge (rupees)</span>', ".field label · 11px · 650"],
      ['<span style="font-size:12px;color:#1f312b">X-Ray Tube Fuse 5A · Used 2 pcs</span>', "Table cell · 11.5px · compact 10.9px"],
      ['<span style="font-size:12px;color:#5b6b66">The server prices every service line from this value.</span>', ".field-hint · 10.4px"],
      ['<span style="font-size:12px;text-transform:uppercase;letter-spacing:0.05em;font-weight:700;color:#5b6b66">Normal movements</span>', "Micro label · 9.4px · 700 · +.05em"],
      ['<span class="mono" style="font-size:12px;color:#094d42">MAT-XR-001 · ₹1,250.00 · TX-2027-0194</span>', ".mono · IBM Plex Mono"]
    ].map(function (r) {
      return '<div class="type-row"><span>' + r[0] + '</span><span class="type-meta">' + r[1] + "</span></div>";
    }).join("");
    var spaces = [4, 6, 8, 10, 12, 14, 20, 24].map(function (n) {
      return '<div class="space-row"><span class="space-bar" style="width:' + n + 'px"></span><span>' + n + "px</span></div>";
    }).join("");
    var radii = [["6", "--r-sm"], ["8", "--r-md"], ["10", "--r-lg"], ["12", "--r-xl"]].map(function (r) {
      return '<div class="radius-box" style="border-radius:' + r[0] + 'px">' + r[1] + "</div>";
    }).join("") + '<div class="radius-box" style="border-radius:99px">pill</div>';
    var shadows = [["xs", "--shadow-xs"], ["sm", "--shadow-sm"], ["md", "--shadow-md"], ["lg", "--shadow-lg"]].map(function (s) {
      return '<div class="spec-card" style="box-shadow:var(' + s[1] + ');height:50px;display:grid;place-items:center;margin-bottom:6px"><span class="spec-token-val">' + s[1] + "</span></div>";
    }).join("");
    var layout = `
      <div class="spec-label">.split-2 — form / detail + aside (1.1fr : 1fr)</div>
      <div style="display:grid;grid-template-columns:1.1fr 1fr;gap:6px;margin-bottom:10px"><div style="height:34px;border:1px solid var(--teal-line);background:var(--teal-tint);border-radius:6px;display:grid;place-items:center;font-size:12px;color:var(--teal-deep)">Main content</div><div style="height:34px;border:1px solid var(--line);background:var(--surface-soft);border-radius:6px;display:grid;place-items:center;font-size:12px;color:var(--muted)">Aside / summary</div></div>
      <div class="spec-label">.case-grid — main (1.42fr) + case-side (1fr)</div>
      <div style="display:grid;grid-template-columns:1.42fr 1fr;gap:6px;margin-bottom:10px"><div style="height:34px;border:1px solid var(--teal-line);background:var(--teal-tint);border-radius:6px;display:grid;place-items:center;font-size:12px;color:var(--teal-deep)">Case detail / decision</div><div style="height:34px;border:1px solid var(--line);background:var(--surface-soft);border-radius:6px;display:grid;place-items:center;font-size:12px;color:var(--muted)">Evidence / rules</div></div>
      <div class="spec-label">.form-layout — long form (1.55fr) + sticky summary (1fr)</div>
      <div style="display:grid;grid-template-columns:1.55fr 1fr;gap:6px;margin-bottom:10px"><div style="height:34px;border:1px solid var(--teal-line);background:var(--teal-tint);border-radius:6px;display:grid;place-items:center;font-size:12px;color:var(--teal-deep)">Sectioned form card</div><div style="height:34px;border:1px solid var(--line);background:var(--surface-soft);border-radius:6px;display:grid;place-items:center;font-size:12px;color:var(--muted)">Edit summary</div></div>
      <div class="spec-label">.priority-grid — 2 columns of priority / stat cards</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:10px"><div style="height:28px;border:1px solid var(--line);border-left:3px solid var(--teal);background:#fff;border-radius:6px"></div><div style="height:28px;border:1px solid var(--line);border-left:3px solid #c58a2a;background:#fff;border-radius:6px"></div></div>
      <div class="spec-label">.journey-grid — 3 columns of overview cards (cover screens)</div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px"><div style="height:26px;border:1px solid var(--line);background:#fff;border-radius:6px"></div><div style="height:26px;border:1px solid var(--line);background:#fff;border-radius:6px"></div><div style="height:26px;border:1px solid var(--line);background:#fff;border-radius:6px"></div></div>`;
    var body = `
      ${U.pageHead("Typography, spacing &amp; layout", "The type scale, spacing rhythm, radii, elevation and grid patterns used across the console.", "")}
      <div class="split-2">
        <div>
          ${U.panel("Type scale", "Instrument Sans → Inter → Segoe UI → system-ui", typeRows)}
          ${U.panel("Spacing rhythm", "4 · 6 · 8 · 10 · 12 · 14 · 20 · 24 px", '<p class="panel-note" style="margin-bottom:7px">Used for padding and gaps. Panels use 12–13px padding; page content uses 20–24px; card gaps are 8–14px.</p>' + spaces)}
          ${U.panel("Radii", "Small surfaces, no full-rounded cards", '<div class="radius-row">' + radii + "</div>")}
        </div>
        <aside class="case-side">
          ${U.panel("Layout patterns", "From the approved flows", layout)}
          ${U.panel("Elevation", "White surfaces, restrained shadows", shadows + '<p class="panel-note" style="margin-top:5px">Most panels use a 1px line and no shadow. Shadows are reserved for overlays and raised cards.</p>')}
          ${U.panel("Type rules", "", '<ul class="cover-list" style="font-size:12px"><li>Font stack: Instrument Sans → Inter → Segoe UI → system-ui, sans-serif; mono: IBM Plex Mono → ui-monospace → Cascadia Mono → Menlo → Consolas.</li><li>Codes, amounts, references and dates use <code>.mono</code> with tabular numerals.</li><li>Hints explain consequences; labels stay short and sentence case.</li><li>Body text minimum 10.4px in mockups; real UI stays at existing dashboard sizes.</li></ul>')}
        </aside>
      </div>`;
    return webPage("admin-config", "Design system / Type & layout", body);
  }

  /* ------------------------------------------------------- statuses & pills */

  function pillsScreen() {
    var grid = STATUS_KEYS.map(function (k) { return U.statusPill(k); }).join("");
    var body = `
      ${U.pageHead("Status pills, badges &amp; vocabulary", "Every status is shown as an icon + text pill. These map to the shared status set used across the flows.", "")}
      ${U.panel("All status pills", STATUS_KEYS.length + " statuses · icon + text", '<div class="spec-row" style="gap:7px 6px">' + grid + "</div><div class=\"field-hint\" style=\"margin-top:9px\">Status names and colours follow D1 (status colour names) and D2 (terminology) in the plan register; D1 colours await Product Owner confirmation, so treat the pill tones here as the proposed mapping. The status list is shared from <code>_shared/ui.js</code>.</div>")}
      <div class="split-2">
        <div>
          ${U.panel("Pill tones", "Five semantic tones", '<div class="spec-row">' + U.pill("success", "Active", "check") + U.pill("warning", "Pending approval", "clock") + U.pill("danger", "Rejected", "x") + U.pill("info", "In progress", "clock") + U.pill("neutral", "Inactive", "dash") + "</div>")}
          ${U.panel("Tags & identifiers", "Non-status metadata", '<div class="spec-row"><span class="tag">Reports</span><span class="tag tag-teal">Service tickets</span><span class="tag tag-amber">Approval required</span><span class="tag tag-red">Overdue</span><span class="id-chip">MAT-XR-001</span><span class="mono" style="font-size:12px">Q-2027-0042</span></div>')}
          ${U.panel("Stepper pills", "Multi-step progress", '<div class="stepper-pills" style="margin-bottom:0"><span class="stepper-pill done">✓ 1. Upload CSV</span><span class="stepper-pill done">✓ 2. Dry run — 0 errors</span><span class="stepper-pill active">3. Confirm import</span><span class="stepper-pill">4. Result</span></div>')}
        </div>
        <aside class="case-side">
          ${U.panel("Badges & indicators", "Count · dot · unread", '<div class="spec-row" style="margin-bottom:7px"><span style="display:inline-flex;align-items:center;gap:6px;background:var(--sidebar);border-radius:6px;padding:5px 8px;color:#e9f1ed;font-size:12px">Centre approvals <span class="nav-badge">2</span></span><span style="display:inline-flex;align-items:center;gap:6px;background:var(--sidebar);border-radius:6px;padding:5px 8px;color:#e9f1ed;font-size:12px">Notifications <span class="nav-dot"></span></span></div><div class="list-card" style="border-left:3px solid var(--teal);background:var(--teal-tint)"><div class="list-card-title">' + U.icon("bell", 12) + ' <span style="font-size:12px;color:var(--teal);font-weight:750">UNREAD</span> · New centre request waiting</div><div class="list-card-sub">Unread is marked with a bell icon + UNREAD text, never colour alone. Nav badges show counts; a dot means “something new”.</div></div>')}
          ${U.panel("Pill rules", "", '<ul class="cover-list" style="font-size:12px"><li>Always icon + text — never colour alone or a bare dot.</li><li>Never show a bare “Pending”: pair the pill with the pending-status block (stage, holder, waiting time, next step, contact).</li><li>Use the shared status helper so labels and tones stay identical across screens.</li><li>Do not invent new statuses or colours outside this set.</li></ul>')}
        </aside>
      </div>`;
    return webPage("admin-config", "Design system / Status pills", body);
  }

  /* ------------------------------------------------- controls & validation */

  function controlsScreen() {
    var body = `
      ${U.pageHead("Buttons, inputs &amp; validation", "Controls used in every form. One primary action per view; errors say What happened → Why → What to do.", "")}
      <div class="split-2">
        <div>
          ${U.panel("Buttons", "Variants", `
            <div class="spec-label">Primary — one per view</div>
            <div class="spec-row">${U.btn("Save changes", "btn-primary", "check")}${U.btn("Create user", "btn-primary", "plus")}${U.btn("Export CSV", "btn-primary", "external")}</div>
            <div class="spec-label">Secondary, danger, ghost, small, disabled</div>
            <div class="spec-row">${U.btn("Cancel")}${U.btn("Reject movement", "btn-danger")}${U.btn("Reject movement", "btn-danger-solid")}${U.btn("View history", "btn-ghost")}<span class="btn btn-sm">Edit</span><span class="btn btn-primary btn-disabled">Creating…</span></div>
            <p class="panel-note" style="margin-top:7px">While a form submits, the primary button text changes to the continuous form (“Creating…”, “Saving…”) and is disabled to stop double submits.</p>
          `)}
          ${U.panel("Inputs &amp; selection", "Labels, hints, states", `
            <div class="field-row">
              <div class="field"><label>Phone <span class="req">*</span></label><input type="text" value="+91 98777 11223"><span class="field-hint">Digits with country code; 7–15 digits are accepted.</span></div>
              <div class="field"><label>Status</label><select><option>Active</option><option>Inactive</option></select><span class="field-hint">Secondary text explains the consequence.</span></div>
            </div>
            <div class="field"><label>Public description</label><textarea rows="2" placeholder="Optional description"></textarea></div>
            <div class="field"><label>Search</label><div class="input-with-icon">${U.icon("search", 13)}<input type="search" placeholder="Name, code or SAC"></div></div>
            <div class="field-row">
              <div class="field"><label>Code (cannot be changed)</label><input type="text" value="SRV-CAL-CT" readonly></div>
              <div class="field"><label>Unit (locked)</label><input type="text" value="pcs" disabled></div>
            </div>
            <div class="field-row">
              <div><label class="field-check"><input type="checkbox" checked> Requires manager approval</label></div>
              <div class="chip-row"><span class="chip chip-active">Active</span><span class="chip">Inactive</span></div>
            </div>
            <div class="radio-cards"><div class="radio-card active"><strong>Used</strong>Fitted on the visit</div><div class="radio-card"><strong>Replaced</strong>Old part removed</div><div class="radio-card"><strong>Returned</strong>Back to store</div></div>
          `)}
        </div>
        <aside class="case-side">
          ${U.panel("Validation states", "Summary + inline", `
            <div class="banner banner-error" role="alert">${U.icon("alert", 14)}<span><strong>Changes not saved — 1 field needs attention.</strong> Fix the standard charge below and save again. Your other edits are kept.</span></div>
            <div class="field invalid"><label>Standard charge (rupees) <span class="req">*</span></label><input type="text" value="" aria-invalid="true"><span class="field-error">${U.icon("alert", 11)}<span><strong>Enter a standard charge.</strong> The server prices every service line from this value — enter a charge above ₹0 to continue.</span></span></div>
            <div class="field invalid"><label>GST rate (%) <span class="req">*</span></label><input type="text" value="150" aria-invalid="true"><span class="field-error">${U.icon("alert", 11)}<span><strong>GST rate must be between 0% and 100%.</strong> Correct the rate and save again.</span></span></div>
          `)}
          ${U.panel("Checklist editor", "Composite control", `
            <div class="checklist-editor">
              <div class="checklist-row"><span class="checklist-num">1</span><input type="text" value="Confirm scanner power-off procedure completed"><span class="cl-controls"><span class="cl-btn">↑</span><span class="cl-btn">↓</span><span class="cl-btn cl-remove">Remove</span></span></div>
              <div class="checklist-row"><span class="checklist-num">2</span><input type="text" value="Run image quality test"><span class="cl-controls"><span class="cl-btn">↑</span><span class="cl-btn">↓</span><span class="cl-btn cl-remove">Remove</span></span></div>
              <div class="m-row" style="justify-content:flex-start;gap:8px;margin-top:6px"><span class="cl-add">${U.icon("plus", 11)} Add item</span><span class="field-hint" style="margin:0">2 items · max 50 items</span></div>
            </div>
          `)}
          ${U.panel("Form rules", "", '<ul class="cover-list" style="font-size:12px"><li>Keep typed values on every error; highlight only the fields that failed.</li><li>Summary banner at the top + inline error under the field; move focus to the summary or first invalid field.</li><li>Labels are always visible; placeholders are examples, never the only label.</li><li>Hints explain consequences (what changes, who sees it) — not just formatting.</li><li>Use <code>role="alert"</code> for errors; no Retry button for validation errors.</li></ul>')}
        </aside>
      </div>`;
    return webPage("admin-config", "Design system / Controls", body);
  }

  /* ------------------------------------------------------ feedback patterns */

  function feedbackScreen() {
    var body = `
      ${U.pageHead("Banners, callouts, pending status &amp; feedback", "Feedback components for waiting, success, warnings and errors — the visible side of the A24 standard.", "")}
      <div class="split-2">
        <div>
          ${U.panel("Banners", "Page or section level", `
            <div class="banner banner-ok" role="status">${U.icon("check", 14)}<span><strong>Material updated — X-Ray Tube Fuse 5A saved.</strong> 2 changes recorded in Material history.</span></div>
            <div class="banner banner-warn" role="status">${U.icon("alert", 14)}<span><strong>Couldn’t refresh.</strong> Showing the last loaded list. <strong>Why:</strong> the server didn’t respond in time. <span class="inline-link">Retry</span></span></div>
            <div class="banner banner-error" role="alert">${U.icon("alert", 14)}<span><strong>Export couldn’t be prepared.</strong> No file was downloaded; filters are kept. <strong>Why:</strong> the server did not respond in time. <strong>What to do:</strong> try Export CSV again or narrow the date range.</span></div>
            <div class="banner banner-info">${U.icon("info", 14)}<span><strong>Service types</strong> are visit purposes on tickets; billable quotation items live in <strong>Services</strong>.</span></div>
          `)}
          ${U.panel("Callouts", "Explaining a rule or consequence", `
            <div class="callout"><strong>Stock is not editable here</strong><p>Quantities change only through receipts, transfers, holds, cycle counts or approved movements.</p></div>
            <div class="callout callout-warn"><strong>Mismatch steps are never bulk-approved</strong><p>An explicit exception reason must be recorded first.</p></div>
            <div class="callout callout-danger" style="margin-top:7px"><strong>This cannot be undone</strong><p>Reversing a release creates a compensating stock record; the original stays in history.</p></div>
          `)}
        </div>
        <aside class="case-side">
          ${U.panel("Pending status blocks", "Never show a bare Pending", U.pendingBox({
            title: "Waiting with Reporting manager approval queue",
            stage: "Step 1 of 1 · Approval decision · sample approver Arjun Deshmukh (Reporting manager)",
            rows: [["Submitted", "01 Jan 2027, 09:12 IST · Rohan Mehta · 2 days ago"], ["Current holder", "Reporting manager / Master data admin / System admin approvers"], ["Next after approval", "Centre record created · requester notified"], ["If urgent", "Contact Arjun Deshmukh · Reporting manager and share CR-1001"]],
            note: "Default teal variant. Holder is named approver + role when known; otherwise the role queue."
          }) + U.pendingBox({
            warn: true,
            title: "Waiting with Accounts user approval",
            stage: "Step 1 of 1 · PO approval · 5 h in this step",
            rows: [["Submitted", "PO-2027-0018 · linked to Q-2027-0042"], ["Current holder", "Accounts user approvers"], ["If approved", "PO approved · parts release becomes available"], ["If urgent", "Contact Accounts team and share PO-2027-0018"]],
            note: "Warning amber variant for blocked or mismatch states."
          }) + U.pendingBox({
            warn: true, icon: "alert",
            title: "No other inventory approver is available",
            stage: "The request cannot be approved by you — a different active inventory approver is required",
            rows: [["What happened", "Movement is proposed but waiting for an eligible approver"], ["Why", "You cannot approve your own request and no other active inventory approver exists"], ["What to do", "Contact your system admin to add another inventory approver"], ["Stock", "Stock will not change until someone can approve"]]
          }))}
          ${U.panel("Toast / snackbar (specimen only)", "Not required for the current flows", `<div class="spec-stack"><div class="toast toast-ok">${U.icon("check", 14)}<span><strong>Saved.</strong> Changes recorded in the audit trail.</span></div><div class="toast toast-error">${U.icon("alert", 14)}<span><strong>Couldn’t save.</strong> Your entries are kept — try again when the connection returns.</span></div></div><p class="panel-note" style="margin-top:7px">Specimen only: the console currently confirms with inline banners and the saved row. Use a toast only for non-blocking background confirmation if later approved.</p>`)}
          ${U.panel("Delivery rules", "", '<ul class="cover-list" style="font-size:12px"><li><strong>Banner</strong> — success, warning, error or info for a page or section.</li><li><strong>Inline field error</strong> — under the exact field that failed.</li><li><strong>Pending block</strong> — anything waiting for approval (stage, holder, waiting time, next step, contact).</li><li><strong>Live regions</strong> — success and pending use <code>role="status"</code> (polite); errors use <code>role="alert"</code> and move focus.</li><li>No raw codes, stack traces or tokens on screen; calm, specific wording.</li></ul>')}
        </aside>
      </div>`;
    return webPage("admin-config", "Design system / Feedback", body);
  }

  /* --------------------------------------------------------- data display */

  function dataDisplayScreen() {
    var rows = [
      ["MAT-XR-001", "X-Ray Tube Fuse 5A", "CENTRAL-STORE", "12 pcs", "Approved"],
      ["MAT-XR-014", "Cooling Fan Assembly", "CENTRAL-STORE", "2 pcs", "Pending approval"],
      ["MAT-US-014", "Ultrasound Probe Gel", "KIT-ROHAN", "3 bottle", "Approved"]
    ].map(function (r, i) {
      var tone = r[4] === "Approved" ? U.statusPill("approved") : U.statusPill("pending_approval");
      return `<tr class="${i === 1 ? "row-warn" : ""}"><td class="mono">${r[0]}</td><td><span class="cell-main">${r[1]}</span></td><td class="mono">${r[2]}</td><td class="num mono">${r[3]}</td><td>${tone}</td></tr>`;
    }).join("");
    var tl = U.timeline([
      { title: "Material updated — sale price", meta: "01 Jan 2027, 12:20 IST · Priya Nair · Inventory user", body: "₹1,200.00 → ₹1,250.00 (GST 18%).", tone: "" },
      { title: "Approval requested — movement TX-2027-0194", meta: "01 Jan 2027, 10:05 IST · Rohan Mehta · Field engineer", tone: "warn" },
      { title: "Material created", meta: "20 Nov 2026, 15:02 IST · Priya Nair · Inventory user", tone: "muted" }
    ]);
    var modal = U.modal({
      icon: "alert", iconClass: "modal-icon--warn",
      title: "Reject this material movement?",
      body: '<p>The movement <strong>TX-2027-0194</strong> (X-Ray Tube Fuse 5A · Used 2 pcs) will be rejected and stock will not change.</p>' + U.kv([["Ticket", "TKT-2027-0042"], ["Submitted by", "Rohan Mehta · Field engineer"], ["Reason required", "Explain why so the engineer can correct it"]], "one-col kv-small"),
      actions: U.btn("Cancel") + U.btn("Reject movement", "btn-danger-solid")
    });
    var body = `
      ${U.pageHead("Tables, cards, panels, timeline &amp; overlays", "Data-display components for lists, records and confirmations.", "")}
      <div class="split-2">
        <div>
          ${U.panel("Panels", "Title · aside meta · body", '<p class="panel-note">The panel is the unit of grouping on every page: a title, optional right-aligned meta (counts, filters, status), a body, and an optional footer for hints or links.</p><div class="panel-footer" style="margin:8px -13px -12px;padding:8px 13px;border-radius:0 0 var(--r-md) var(--r-md)"><span class="field-hint" style="margin:0">Footer hint or paging</span><span class="inline-link">Next page →</span></div>')}
          ${U.panel("Compact table", "Icon + text status · wrap long text inside cells", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact"><thead><tr><th>Code</th><th>Material</th><th>Location</th><th class="num">Qty</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table></div><div class="field-hint" style="margin-top:8px">Rows can carry a warning tint (<code>.row-warn</code>) or focus tint (<code>.row-focus</code>) — always paired with a status pill and text.</div>`)}
          ${U.panel("Stat cards", "Priority / summary numbers", '<div class="priority-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:0"><div class="stat-card stat-ok"><span class="stat-label">Approved today</span><span class="stat-value">14</span><span class="stat-hint">Materials &amp; services</span></div><div class="stat-card"><span class="stat-label">Waiting</span><span class="stat-value">3</span><span class="stat-hint">Pending approval</span></div><div class="stat-card stat-warn"><span class="stat-label">Below minimum</span><span class="stat-value">2</span><span class="stat-hint">Low-stock items</span></div></div>')}
        </div>
        <aside class="case-side">
          ${U.panel("List card", "Title · description · actions", '<div class="list-card"><div class="list-card-head"><div><div class="list-card-title">Sunrise Diagnostic Centre</div><div class="list-card-sub">New centre · Pune · submitted by Rohan Mehta · 2 h ago</div></div><span class="row-actions"><span class="row-action">Approve</span><span class="row-action row-action-danger">Reject</span></span></div></div>')}
          ${U.panel("Timeline", "Audit and history rows", tl)}
          ${U.panel("Confirm dialog", "Destructive or high-impact actions", '<div style="position:relative;height:440px;border-radius:var(--r-md);overflow:hidden;border:1px solid var(--line);background:var(--surface-soft)">' + modal + "</div><p class=\"panel-note\" style=\"margin-top:7px\">Dialogs name the exact record and effect, ask for a reason when one is required, and keep the destructive action as the only solid-red button.</p>")}
        </aside>
      </div>`;
    return webPage("admin-config", "Design system / Data display", body);
  }

  /* ----------------------------------------------------------- web shell */

  function shellScreen() {
    var nav = [
      ["Work", "Centre approvals · Service tickets · Commercial register · Commercial approvals"],
      ["Inventory", "Inventory · Materials · Supplier receipts · Stock transfers · Cycle counts · Stock locations · Stock holds"],
      ["Master data", "Centre directory · Catalogue models · Service types · Services · Model review · Bulk import"],
      ["Insight", "Reports · Audit · Notifications"],
      ["Administration", "Users · Teams · Configuration (System admin only)"]
    ].map(function (r) {
      return `<div class="decision-row"><strong>${r[0]}</strong><span>${r[1]}</span></div>`;
    }).join("");
    var body = `
      ${U.pageHead("Web navigation shell &amp; page anatomy", "Role-filtered sidebar, topbar, breadcrumbs and page head — the frame every console page sits in.", U.btn("Primary action", "btn-primary", "plus"))}
      <div class="banner banner-info">${U.icon("info", 14)}<span><strong>Navigation links are filtered by role, but hiding a link is not a security control.</strong> Each page repeats its role guard and the API checks roles on every call.</span></div>
      <div class="split-2">
        <div>
          ${U.panel("Sidebar", "Brand · role-filtered groups · active item · user block", nav + '<div class="field-hint" style="margin-top:8px">Badges show counts (e.g. 2) or a dot for “something new”. The active item is filled teal-tinted; the user block shows name, role and Sign out. Every group appears only when the signed-in role can open at least one page in it.</div>')}
          ${U.panel("Topbar &amp; breadcrumbs", "Orientation", '<div class="crumbs" style="font-size:12px"><span>Master data</span><span class="sep">/</span><span>Service types</span><span class="sep">/</span><span class="current">Preventive maintenance</span></div><p class="panel-note" style="margin-top:7px">Breadcrumbs show the path in plain words; the current page is bold. The topbar also carries the notification bell and the user avatar. Page head = page title + one-line purpose + actions on the right.</p>')}
        </div>
        <aside class="case-side">
          ${U.panel("Page anatomy", "From top to bottom", '<ul class="cover-list" style="font-size:12px"><li><strong>Breadcrumbs</strong> — where am I?</li><li><strong>Page head</strong> — title, purpose line, primary action.</li><li><strong>Scope / safety banner</strong> — who sees what, limits, role notes.</li><li><strong>Summary panel(s)</strong> — coverage, counts, pending state.</li><li><strong>Main panels or split layout</strong> — forms and lists.</li><li><strong>Feedback</strong> — banners and inline errors next to the action that caused them.</li></ul>')}
          ${U.panel("Player chrome (mockups only)", "", '<p class="panel-note">The dark bar, persona chip, step rail, browser frame and the guide panel on the right are part of the clickable mockup viewer — they are not application UI and must not be implemented in the product.</p>')}
        </aside>
      </div>`;
    return webPage("admin-users", "Design system / Web shell", body);
  }

  /* ----------------------------------------------------------- android kit */

  function androidKitScreen() {
    var left = `${topBar({ title: "Kit · controls", subtitle: "Inputs, buttons, chips and choice cards" })}
      <div class="m-body">
        <div class="m-card">
          <div class="m-field"><label>Serial number <span class="req">*</span></label><input type="text" value="XR-500-2291"><span class="m-hint">Found on the equipment nameplate.</span></div>
          <div class="m-field"><label>Notes</label><textarea rows="2">Tubing replaced with approved spare.</textarea></div>
          <div class="m-field"><label>Replacement photo <span class="req">*</span></label><input class="m-invalid" type="text" value=""><div class="m-field-error">${U.icon("alert", 11)}<span><strong>Replacement photo required.</strong> Attach a photo of the replaced part to continue.</span></div></div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Buttons — 48dp targets</div>
          <div class="m-btn">Save changes</div>
          <div class="m-btn m-btn-secondary" style="margin-top:7px">Sign in with identity provider</div>
          <div class="m-btn m-btn-danger" style="margin-top:7px">Reject material</div>
          <div class="m-btn m-btn-ghost" style="margin-top:5px">Keep working offline</div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Chips &amp; choice cards</div>
          <div class="m-chip-row"><span class="m-chip active">Used</span><span class="m-chip">Replaced</span><span class="m-chip">Returned</span><span class="m-chip">Damaged</span></div>
          <div style="margin-top:8px"><div class="m-radio active"><span class="m-radio-dot"></span><div><strong>Complete</strong><span>Work finished; everything on site is working.</span></div></div></div>
          <div class="m-radio"><span class="m-radio-dot"></span><div><strong>Parts awaited</strong><span>Visit done; a part must be ordered.</span></div></div>
        </div>
      </div>`;
    var right = `${topBar({ title: "Kit · feedback", subtitle: "Pills, banners, list rows and pending" })}
      <div class="m-body">
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Status pills — icon + text</div>
          <div class="m-row" style="justify-content:flex-start;flex-wrap:wrap;gap:5px"><span class="m-pill pill-success">${U.icon("check", 9)} Approved</span><span class="m-pill pill-warning">${U.icon("clock", 9)} Pending approval</span><span class="m-pill pill-info">${U.icon("clock", 9)} In progress</span><span class="m-pill pill-danger">${U.icon("x", 9)} Rejected</span><span class="m-pill pill-neutral">${U.icon("dash", 9)} Inactive</span></div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Banners</div>
          <div class="m-banner m-banner-ok">${U.icon("check", 12)}<span><strong>Saved.</strong> Changes are on the server.</span></div>
          <div class="m-banner m-banner-warn">${U.icon("alert", 12)}<span><strong>Pending sync.</strong> Saved on this device — not yet submitted.</span></div>
          <div class="m-banner m-banner-error">${U.icon("alert", 12)}<span><strong>Couldn’t save. Why:</strong> no internet connection. <strong>What to do:</strong> reconnect and try again — your draft is kept.</span></div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">List rows</div>
          <div class="m-list-item"><div class="m-list-main"><strong>X-Ray Tube Fuse 5A</strong><span>Used 2 pcs · MAT-XR-001 · TX-2027-0194</span></div><span class="m-pill pill-warning">Pending</span></div>
          <div class="m-list-item"><div class="m-list-main"><strong>Cooling Fan Assembly</strong><span>Used 1 pc · MAT-XR-014</span></div><span class="m-pill pill-success">${U.icon("check", 9)} Approved</span></div>
          <div class="m-list-item" style="border-bottom:0"><div class="m-list-main"><strong>Ultrasound Probe Gel</strong><span>Returned 1 bottle · MAT-US-014</span></div><span class="m-pill pill-neutral">${U.icon("dash", 9)} Inactive</span></div>
        </div>
        <div class="m-where">
          <div class="m-where-head"><span class="m-where-ico">${U.icon("clock", 13)}</span><div><strong>Waiting with Reporting manager</strong><span class="m-where-sub">Arjun Deshmukh · Reporting manager · Step 1 of 1</span></div></div>
          <div class="m-where-steps"><span class="done">Submitted ✓</span> → <span class="now">Pending approval</span> → <span>Approved</span></div>
          <div class="m-where-hint">If it is urgent, contact your reporting manager and share TKT-2027-0042.</div>
        </div>
        <div class="m-card"><div class="m-section-label" style="margin-top:0">Empty state</div><div class="m-hint" style="text-align:center;padding:4px 0">No service tickets yet. Tickets you raise will appear here.</div></div>
      </div>`;
    return pairPhones(left, right, "Android kit — inputs, buttons, chips and choice cards (light theme)", "Android kit — pills, banners, list rows, pending card and empty state (light theme)");
  }

  /* ---------------------------------------------- accessibility & sign-off */

  function accessibilityScreen() {
    var pairs = [
      ["Pending status", "Waiting with Reporting manager · Arjun Deshmukh · Step 1 of 1 · submitted 2 days ago · next: centre created · urgent: share CR-1001", "“Pending” with no holder, step or next action."],
      ["Error messages", "“Changes not saved — 1 field needs attention. Why: GST must be 0–100%. What to do: correct the rate and save again.”", "“Something went wrong.” or “Error 500 / validation failed.”"],
      ["Status display", "Icon + text pill: ✓ Approved · ⏱ Pending approval · ✕ Rejected", "A colour dot or coloured row alone with no text."],
      ["Saved feedback", "“Preventive maintenance — CT scanner created.” — names the saved record.", "“Success!” with no record name or next step."],
      ["Offline & sync", "“Pending sync — saved on this device, not yet submitted.” Queued shown separately from Submitted.", "Showing “Submitted” or an approval status before the server accepts the record."],
      ["Copy & privacy", "Plain role labels and reference codes; contact guidance only where the role can already see the details.", "Raw status codes, stack traces, tokens, fake phone numbers or invented SLAs."]
    ].map(function (p) {
      return '<div class="spec-label">' + p[0] + '</div><div class="do-dont"><div class="do-card"><h5>Do</h5>' + p[1] + '</div><div class="dont-card"><h5>Don’t</h5>' + p[2] + "</div></div>";
    }).join("");
    var a11y = [
      "<strong>Status updates</strong> use <code>role=\"status\"</code> / a polite live region; <strong>errors</strong> use <code>role=\"alert\"</code> / assertive and move focus to the summary or first invalid field.",
      "<strong>Icon + text</strong> for every status and error — never colour alone. Contrast AA: 4.5:1 for text, 3:1 for large text and UI borders.",
      "<strong>Touch targets</strong>: Android minimum 48dp; web controls keep visible focus rings and keyboard operability.",
      "<strong>Labels</strong>: every input has a programmatic label, hints are referenced, and placeholders are never the only label.",
      "<strong>Motion &amp; loading</strong>: respect reduced motion; spinners always have text (“Loading service tickets…”); no flashing content.",
      "<strong>Dark theme parity</strong>: same components and tokens in both themes; check contrast in both; no hardcoded colours.",
      "<strong>Error copy</strong>: What happened → Why → What to do; retry only for transient causes; keep typed input and drafts."
    ].map(function (c) { return '<li><span class="check-box"></span><span>' + c + "</span></li>"; }).join("");
    return `<div class="site-page"><div class="approval-sheet">
      <div class="approval-hero"><span class="eyebrow">Preview C · Design system &amp; component specimen</span>
        <h1>Accessibility, do / don’t &amp; hand-off sign-off</h1>
        <p>Reference rules for implementing every approved flow. This specimen adds no new components, routes, APIs or dependencies (A19); where an approved flow differs, the approved flow wins.</p></div>
      <div class="approval-body">
        <div class="approval-grid">
          <div class="approval-card"><h3>${U.icon("check", 13)} Accessibility rules</h3>
            <ul class="check-list">${a11y}</ul></div>
          <div>
            <div class="approval-card" style="margin-bottom:10px"><h3>${U.icon("info", 13)} Hand-off notes</h3>
              <p class="field-hint" style="margin:0 0 6px">Light tokens and web components mirror <code>_shared/mockup.css</code> and <code>_shared/ui.js</code>; Android uses Material 3 + Manrope with the existing <code>AnitaTheme</code> / <code>LocalAnitaColors</code> tokens (light + dark). Reuse existing dashboard components and tokens — do not copy mockup CSS into the product. Status names/colours follow D1/D2 in the plan register; D1 colours await Product Owner confirmation.</p>
              <p class="field-hint" style="margin:0">Preview-only chrome (dark top bar, persona chip, step rail, browser frame, guide panel) is part of the mockup viewer, not the product.</p></div>
            <div class="approval-card"><h3>${U.icon("shield", 13)} Scope</h3><p class="field-hint" style="margin:0">Documentation and specimen only. No new routes, components, permissions or dependencies. Companion to the A24 developer instruction and Preview B state patterns.</p></div>
          </div>
        </div>
        <div class="approval-card" style="margin-top:12px"><h3>${U.icon("edit", 13)} Do / don’t</h3>${pairs}</div>
        <div class="approval-card" style="margin-top:12px"><h3>${U.icon("edit", 13)} Sign-off / changes requested</h3>
          <div class="signoff-grid"><div><div class="signoff-line"></div><div class="signoff-label">Approved / changes requested by</div></div><div><div class="signoff-line"></div><div class="signoff-label">Role</div></div><div><div class="signoff-line"></div><div class="signoff-label">Date</div></div></div>
          <div style="margin-top:8px"><div class="signoff-line"></div><div class="signoff-label">Comments / changes requested</div></div>
          <div class="print-note">${U.icon("printer", 12)} Use Print / Save PDF to share comments. Feedback log: preview-c-design-system/feedback.md.</div></div>
      </div>
    </div></div>`;
  }

  window.ANITA_FLOW = {
    id: "preview-c-design-system",
    shortTitle: "Design system & components",
    title: "Preview C — Design system & component specimen",
    persona: "neha",
    personasNote: "SAMPLE DATA: component specimen only — no real records; design mockup only.",
    steps: [
      { id: "cover", shortTitle: "Overview", title: "Design system & component specimen — tokens, controls, states and rules", route: "Preview overview", chapter: "Overview", persona: "neha", screen: coverScreen(),
        see: "A one-page map of the specimen: colour & dark map, type/spacing/layout, statuses & pills, controls & validation, feedback & pending, data display, web shell, Android kit and accessibility.",
        do: "Read the map and step through the specimen frames in order.", next: "Step 2 shows colour tokens and the Android dark-theme map.", why: "Shared tokens and components keep every approved flow consistent and speed up implementation.", ask: "Is this the right level of component detail for the development hand-off?", tech: "Reference companion to the approved flows (01–17), Preview B and the A24 dev instruction; mirrors _shared/mockup.css and _shared/ui.js. Specimen only." },
      { id: "tokens", shortTitle: "Colour & dark map", title: "Colour tokens, semantic tones and Android dark-theme map", route: "Specimen · Colour tokens", chapter: "Tokens", persona: "neha", screen: tokensScreen(),
        see: ["Brand, surface and line tokens with hex values (teal, sidebar, canvas, surfaces, lines, ink, muted).", "Semantic status tokens (amber warning, red danger, green success, blue info) with their fills and borders.", "Android dark theme map: light → dark for background, cards, text, inputs, buttons, pending cards, error cards, banners and pills."],
        do: "Use the named tokens in code — CSS variables on web, AnitaTheme / LocalAnitaColors on Android; never hardcode hex in screens.", next: "Step 3 shows the type scale, spacing rhythm and layout patterns.", why: "Tokens are how light/dark parity and status consistency survive future changes.", changed: "Documents tokens already in use; dark values mirror the Preview B companion and existing Android tokens.", ask: "Are the token names and dark map complete for hand-off?", tech: "CSS custom properties from _shared/mockup.css; Android theme values follow existing AnitaTheme / LocalAnitaColors; contrast AA; no new deps (A19)." },
      { id: "type-layout", shortTitle: "Type & layout", title: "Typography, spacing rhythm, radii, elevation and layout patterns", route: "Specimen · Type & layout", chapter: "Foundations", persona: "neha", screen: typeLayoutScreen(),
        see: ["Type scale from 23px page title to 9.4px micro labels plus the monospace row for codes and amounts.", "Spacing bars 4–24px, radius boxes (6, 8, 10, 12 and pill) and elevation tiles xs–lg.", "Layout pattern diagrams: split-2, case-grid, form-layout, priority-grid and journey-grid."],
        do: "Pick the layout pattern by content: form + aside (split-2), case + evidence (case-grid), long form + sticky summary (form-layout), cover cards (journey-grid).", next: "Step 4 shows every status pill and non-status badge.", why: "A consistent type and spacing rhythm makes dense operational screens readable.", changed: "Reference documentation of existing styles; no new styles beyond the specimen.", ask: "Are the type sizes and layout patterns clear for implementation?", tech: "Sizes mirror the dashboard CSS and _shared/mockup.css; font stacks are local system fallbacks; no external fonts." },
      { id: "pills", shortTitle: "Status pills", title: "Status pills, tags, stepper and indicators — icon + text always", route: "Specimen · Status pills", chapter: "Vocabulary", persona: "neha", screen: pillsScreen(),
        see: [STATUS_KEYS.length + " status pills, each with an icon and a text label — proposed, approved, pending approval, in stock, below minimum, dispatched, issued, accepted, variance and the rest.", "Five pill tones (success, warning, danger, info, neutral), tags, id chips, stepper pills, nav count badge, nav dot and the unread bell + UNREAD label.", "Pill rules: icon + text, never a bare Pending, shared status helper, no invented statuses."],
        do: "Use the shared status helper; pair a waiting status with the pending-status block so the holder, step and next action are visible.", next: "Step 5 shows buttons, inputs and validation states.", why: "One status vocabulary across web and Android prevents colour-only meaning and mislabelled states.", changed: "Consolidates the status mapping used in the flows; D1 status colour names await PO confirmation.", ask: "Is any status missing or mislabelled for your operations?", tech: "Status map from _shared/ui.js (MockUI.STATUS); D1/D2 tracked in the plan register. No new statuses." },
      { id: "controls", shortTitle: "Buttons & inputs", title: "Buttons, inputs, selection controls and validation states", route: "Specimen · Controls", chapter: "Controls", persona: "neha", screen: controlsScreen(),
        see: ["Buttons: primary, default, danger, danger-solid, ghost, small and disabled/loading text (“Creating…”).", "Inputs: text, select, textarea, search with icon, readonly and disabled, checkbox, chips and radio cards, each with labels and hints.", "Validation: summary banner + invalid fields with What happened → Why → What to do errors; checklist editor specimen and form rules."],
        do: "Use one primary button per view; keep typed values on error; highlight only failed fields; move focus to the summary or first invalid field.", next: "Step 6 shows banners, callouts, pending blocks and the optional toast specimen.", why: "Consistent controls and validation make forms fast and predictable; clear error anatomy reduces support calls.", changed: "Reference consolidating control styles already used in Flows 01–17.", ask: "Are the control states and validation pattern complete for the forms being built?", tech: "Mirrors dashboard form CSS classes (.field, .field-error, .banner-error, .field-check, .chips, .radio-cards) and checklist editor; ARIA guidance included." },
      { id: "feedback", shortTitle: "Feedback & pending", title: "Banners, callouts, pending status blocks, toast specimen and delivery rules", route: "Specimen · Feedback", chapter: "Feedback", persona: "neha", screen: feedbackScreen(),
        see: ["Banners: success, warning, error and info with icon + text and the What happened → Why → What to do wording.", "Callouts: default, warning and danger for rules and consequences.", "Pending blocks: default (teal), warning (amber) and no-approver-available (blocked with what/why/what to do/stock).", "Toast/snackbar specimen marked specimen-only, plus delivery rules (banner vs inline vs pending; role=status vs role=alert)."],
        do: "Choose the component by role: banner for page/section feedback, inline error under the field, pending block for anything awaiting approval; use a toast only if later approved for background confirmations.", next: "Step 7 shows tables, cards, panels, timeline and the confirm dialog.", why: "Consistent feedback tells people whether work succeeded, is waiting, or failed and what to do next.", changed: "Consolidates the A24 pending and error components; toast is a specimen only, not a current requirement.", ask: "Are the pending and feedback patterns complete for every waiting and error state?", tech: "Pending box and banner classes from _shared/mockup.css; A24 dev instruction; toasts not currently used by the dashboard (banners are the live pattern)." },
      { id: "data-display", shortTitle: "Tables & overlays", title: "Panels, compact tables, stat cards, list cards, timeline and confirm dialog", route: "Specimen · Data display", chapter: "Data display", persona: "neha", screen: dataDisplayScreen(),
        see: ["Panel anatomy with title, aside meta and footer.", "Compact table with status pills, warning row tint and the note that long text wraps inside cells.", "Stat cards, list card with row actions, timeline rows and a confirm dialog example (reject movement) with record details and required reason."],
        do: "Use panels as the grouping unit, compact tables for queues and lists, and confirm dialogs for destructive or high-impact actions with the exact record named.", next: "Step 8 shows the web navigation shell and page anatomy.", why: "Clear data display and safe confirmations keep operational screens scannable and hard to misuse.", changed: "Reference of existing table, card, timeline and modal components.", ask: "Are the table and dialog patterns clear enough for implementation?", tech: "Classes from _shared/mockup.css (.panel, .table-compact, .stat-card, .list-card, .timeline, .modal); no new components required." },
      { id: "shell", shortTitle: "Web shell", title: "Web navigation shell — sidebar groups, topbar, breadcrumbs and page anatomy", route: "/admin/users", chapter: "Web shell", persona: "neha", screen: shellScreen(),
        see: ["The specimen rendered inside the real shell: dark sidebar with role-filtered groups (Work, Inventory, Master data, Insight, Administration), active item and user block.", "Topbar with breadcrumbs, bell and avatar; page head with title, purpose line and primary action; info banner.", "Sidebar group contents, page anatomy order, and the note that mockup player chrome is not product UI."],
        do: "Follow the page anatomy order and role-filtered navigation; rely on page guards and API checks, never on hidden links, for security.", next: "Step 9 shows the Android .m-* component kit.", why: "The shell is the frame every page shares; consistent orientation and navigation reduce confusion.", changed: "Documents the existing shell and page anatomy.", ask: "Is the navigation grouping and page anatomy aligned with the approved flows?", tech: "MockUI.webApp / sidebar / topbar / pageHead; role-filtered NAV_LINKS; dashboard page guards remain the security control." },
      { id: "android-kit", shortTitle: "Android kit", title: "Android .m-* component kit — controls, pills, banners, list rows, pending and empty state", route: "Specimen · Android kit", chapter: "Android kit", persona: "rohan", screen: androidKitScreen(),
        see: ["Left phone: text input with hint, textarea, invalid input with inline field error, primary/secondary/danger/ghost buttons at 48dp, movement chips, radio choice cards.", "Right phone: status pills with icon + text, ok/warn/error banners, list rows with pills, the pending “where is it” card with tracker and contact line, and an empty state."],
        do: "Use the existing .m-* patterns (Material 3 + Manrope); every interactive target is at least 48dp; every status and error uses icon + text.", next: "Step 10 shows accessibility rules, do / don't examples and sign-off.", why: "Field engineers use the same component language across light and dark; consistency reduces mistakes in the field.", changed: "Reference kit; dark theme companion was shown in Preview B step 5 and the dark token map is in step 2.", ask: "Does the Android kit cover the controls and states used by the approved Android flows?", tech: "Classes from _shared/mockup.css (.m-card, .m-btn, .m-field, .m-pill, .m-banner, .m-where, .m-radio, .m-chip); Android implementation uses Material 3 + Manrope; no new deps (A19)." },
      { id: "accessibility", shortTitle: "A11y & sign-off", title: "Accessibility rules, do / don’t and hand-off sign-off", route: "Specimen · Usage rules", chapter: "Hand-off", persona: "neha", screen: accessibilityScreen(),
        see: ["Six do / don’t pairs: pending status, error messages, status display, saved feedback, offline & sync, copy & privacy.", "Accessibility rules (live regions, contrast, touch targets, labels, motion, dark parity, error copy).", "Hand-off notes (tokens mirror _shared CSS; Android AnitaTheme; mockup chrome is not product UI) and sign-off."],
        do: "Use Print / Save PDF or record approval in preview-c-design-system/feedback.md.", next: "Once approved, reuse this specimen across implementation of all approved flows.", why: "Approving the specimen once avoids re-deciding component details on every screen.", ask: "Do you approve Preview C as the component and token reference for implementation?", tech: "Reference only; no new routes, components, APIs or dependencies. Aligns with A24 dev instruction and Preview B." }
    ]
  };
})();

/* Flow 10 — Material master lifecycle (clickable mockup). SAMPLE DATA only. */
(function () {
  "use strict";
  var U = window.MockUI;

  function appPage(active, crumb, body) {
    return U.webApp({ role: "inventory_user", persona: "priya", active: active, crumb: crumb, body: body });
  }

  function crumb(path) {
    return path.split(" / ").map(function (p, i, arr) {
      return i === arr.length - 1 ? '<span class="current">' + p + "</span>" : "<span>" + p + "</span>";
    }).join('<span class="sep">/</span>');
  }

  function stat(label, value, hint, cls) {
    return '<div class="stat-card ' + (cls || "") + '"><span class="stat-label">' + label + '</span><span class="stat-value">' + value + '</span><span class="stat-hint">' + hint + "</span></div>";
  }

  function field(label, control, hint, error, req, opt) {
    return (
      '<div class="field' + (error ? " invalid" : "") + '">' +
        "<label>" + label + (req ? ' <span class="req">*</span>' : "") + (opt ? ' <span class="opt">' + opt + "</span>" : "") + "</label>" +
        control +
        (error ? '<span class="field-error">' + U.icon("alert", 11) + "<span>" + error + "</span></span>" : hint ? '<span class="field-hint">' + hint + "</span>" : "") +
      "</div>"
    );
  }

  /* ------------------------------- Screens ------------------------------- */

  function coverScreen() {
    return `<div class="site-page"><div class="cover">
      <div class="cover-top"><span class="eyebrow">Flow 10 · Material master lifecycle</span>
        <h1>One trusted record for every part — identity, stock, price and history</h1>
        <p class="cover-sub">How Priya Nair (Inventory user) opens a material from the master list, checks its stock across locations, pricing and tax, reviews its history, and edits the record safely — without ever editing stock quantities directly.</p>
        <div class="cover-personas">
          <div class="cover-persona">${U.avatar("priya")}<div><strong>Priya Nair</strong><span>Inventory user · maintains the part master</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.icon("inventory", 18)}<div><strong>Stock truth</strong><span>On hand, held, proposed, available by location</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.icon("commercial", 18)}<div><strong>Price &amp; tax</strong><span>Sale price, GST and HSN feed new quotation lines</span></div></div>
        </div></div>
      <div class="cover-body">
        <div class="cover-section-label">The material master journey you are approving</div>
        <div class="journey-grid">
          <div class="journey-card"><span class="j-num">1</span><h3>Find the part</h3><p>Search by name, code or part number from the Materials list — filters and status stay unchanged.</p></div>
          <div class="journey-card"><span class="j-num">2</span><h3>Read the record</h3><p>Identity, stock summary, stock by location, pricing &amp; tax, description, stock rules and image in one place.</p></div>
          <div class="journey-card"><span class="j-num">3</span><h3>Check history</h3><p>Material history tab shows who changed the record and when — separate from stock movement ledger.</p></div>
          <div class="journey-card"><span class="j-num">4</span><h3>Edit safely</h3><p>Sectioned edit form with locked unit rule, chargeable price rule and inline validation reasons.</p></div>
          <div class="journey-card"><span class="j-num">5</span><h3>Know the impact</h3><p>Saved changes show what changed; existing quotations keep their saved rates while new lines use the new price.</p></div>
          <div class="journey-card"><span class="j-num">6</span><h3>Stock is never edited here</h3><p>Quantities change only through receipts, transfers, counts or approved movements (Flows 01/02).</p></div>
        </div>
        <div class="cover-foot"><div><h4>What you are approving</h4><ul class="cover-list">
          <li>Material detail layout: stock summary first, then identity, stock by location, pricing &amp; tax, description, stock rules and image.</li>
          <li>History tab separated from Overview tab; clear empty and error states.</li>
          <li>Edit form uses existing MaterialForm sections and rules: unit locked once stock/movements exist, chargeable price &gt; 0, cost visible only to permitted roles.</li>
          <li>Inline validation with what happened, why and how to fix; saved summary explains price impact on quotations vs existing documents.</li>
          <li>Role-aware price/cost visibility preserved; no API or permission change.</li>
        </ul></div>
        <div class="cover-note"><span class="sample-tag">Sample data</span><br><br>Person: Priya Nair (Inventory user) · Material X-Ray Tube Fuse 5A (MAT-XR-001) · CENTRAL-STORE · KIT-ROHAN.<br><br>Design mockup only — nothing is saved or connected to the live app.</div></div>
      </div>
    </div></div>`;
  }

  function materialsListScreen() {
    var rows = [
      { name: "X-Ray Tube Fuse 5A", code: "MAT-XR-001", cat: "Spares", part: "XR-FUSE-5A", stock: "12 pcs on hand", sub: "10 available · Min 5 pcs", price: "₹1,250.00", tax: "incl. 18% GST · HSN 8536", status: "in_stock", active: "active", focus: true },
      { name: "Ultrasound Probe Gel", code: "MAT-US-014", cat: "Consumables", part: "US-GEL-250", stock: "4 bottle on hand", sub: "4 available · Min 6 bottle", price: "₹420.00", tax: "incl. 12% GST · HSN 3006", status: "below_minimum", active: "active" },
      { name: "Digital Detector Panel", code: "MAT-DR-003", cat: "Spares", part: "DR-PANEL-14", stock: "0 pcs on hand", sub: "0 available · Min 1 pc", price: "₹1,85,000.00", tax: "incl. 18% GST · HSN 9022", status: "out_of_stock", active: "active" },
      { name: "Cooling Fan Assembly", code: "MAT-XR-014", cat: "Spares", part: "XR-FAN-24V", stock: "8 pcs on hand", sub: "8 available · Min 2 pcs", price: "₹3,450.00", tax: "incl. 18% GST · HSN 8414", status: "in_stock", active: "active" },
      { name: "Thermal Printer Paper Roll", code: "MAT-US-021", cat: "Consumables", part: "US-ROLL-110", stock: "9 roll on hand", sub: "7 available · Min 10 roll", price: "₹180.00", tax: "incl. 12% GST · HSN 4811", status: "below_minimum", active: "active" }
    ].map(function (r) {
      return `<div class="queue-row queue--materials${r.focus ? " is-focus" : ""}">
        <span><span class="queue-title inline-link">${r.name}</span><span class="queue-sub mono">${r.code} · ${r.cat} · Part ${r.part}</span></span>
        <span><span class="mono">${r.stock}</span><span class="queue-sub">${r.sub}</span></span>
        <span><span class="mono">${r.price}</span><span class="queue-sub">${r.tax}</span></span>
        <span style="display:flex;flex-direction:column;gap:3px;align-items:flex-start">${U.statusPill(r.status)}${U.statusPill(r.active)}</span>
        <span><span class="inline-link">View</span> · <span class="inline-link">Edit</span></span>
      </div>`;
    }).join("");
    var body = `
      ${U.pageHead("Materials", "The part master used by field visits: identity, pricing, thresholds, location and image.", U.btn("Back to inventory") + U.btn("Add material", "btn-primary", "plus"))}
      ${U.invNav("materials")}
      ${U.panel("Material master", "16 materials · 14 active · 2 inactive",
        `<div class="filters">
          <div class="filter-field grow"><label>Search material</label><div class="input-with-icon">${U.icon("search", 13)}<input type="search" placeholder="Scan barcode or search code, name or part number"></div></div>
          <div class="filter-field" style="max-width:150px"><label>Category</label><select><option>All categories</option><option>Spares</option><option>Consumables</option><option>Tools</option></select></div>
          <div class="filters-actions">${U.btn("Apply", "btn-primary")}${U.btn("Clear")}</div>
        </div>
        <div class="chip-row"><span class="chip chip-active">All stock</span><span class="chip">In stock</span><span class="chip">Below minimum</span><span class="chip">Out of stock</span><span class="chip">No minimum</span><span style="width:8px"></span><span class="chip chip-active">All</span><span class="chip">Active</span><span class="chip">Inactive</span></div>
        <div class="queue" style="margin:-6px -13px -12px">
          <div class="queue-head queue--materials"><span>Material</span><span>Stock</span><span>Pricing</span><span>Status</span><span>Actions</span></div>
          ${rows}
        </div>`)}
    `;
    return appPage("materials", crumb("Inventory / Materials"), body);
  }

  function detailOverviewScreen() {
    var locationRows = [
      ["CENTRAL-STORE · Central Warehouse", "12 pcs", "0 pcs", "0 pcs", "12 pcs", "Min 5 pcs · In stock"],
      ["KIT-ROHAN · Rohan's Field Kit", "0 pcs", "0 pcs", "0 pcs", "0 pcs", "Default minimum 5 pcs"]
    ].map(function (r) {
      return `<tr><td><span class="cell-main">${r[0].split(" · ")[0]}</span><span class="cell-sub">${r[0].split(" · ")[1]}</span></td><td class="num mono">${r[1]}</td><td class="num mono">${r[2]}</td><td class="num mono">${r[3]}</td><td class="num mono">${r[4]}</td><td>${r[5]}</td></tr>`;
    }).join("");
    var body = `
      <div class="crumb-line"><span class="inline-link">Inventory</span><span>/</span><span class="inline-link">Materials</span><span>/</span><span class="current">X-Ray Tube Fuse 5A</span></div>
      ${U.pageHead("X-Ray Tube Fuse 5A", "MAT-XR-001 · Part XR-FUSE-5A · Spares · Active", U.btn("Back to materials", "", "arrowLeft") + U.btn("Edit", "", "edit"))}
      <div class="priority-grid" style="grid-template-columns:repeat(4,1fr)">
        ${stat("On hand", "12 pcs", "Physical stock across locations")}
        ${stat("Available", "10 pcs", "On hand − held − proposed", "stat-ok")}
        ${stat("Held", "0 pcs", "Active stock holds", "")}
        ${stat("Proposed", "0 pcs", "Waiting for inventory approval", "")}
      </div>
      <div class="tab-row"><span class="tab active">Overview</span><span class="tab">History</span></div>
      <div class="case-grid">
        <div class="case-main">
          ${U.panel("Identity", "Core part details", U.kv([
            ["Name", "X-Ray Tube Fuse 5A"],
            ["Code", '<span class="mono">MAT-XR-001</span>'],
            ["Category", "Spares"],
            ["Unit", "pcs"],
            ["Part number", '<span class="mono">XR-FUSE-5A</span>'],
            ["Barcode", '<span class="mono">8901234567890</span>']
          ], "two-col"))}
          ${U.panel("Stock by location", "2 locations · quantities are read-only here",
            `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact">
              <thead><tr><th>Location</th><th class="num">On hand</th><th class="num">Held</th><th class="num">Proposed</th><th class="num">Available</th><th>Minimum</th></tr></thead>
              <tbody>${locationRows}</tbody></table></div>
            <div class="callout" style="margin-top:10px"><strong>Stock is never typed directly on this page</strong><p>Quantities change only through supplier receipts, transfers, holds, cycle counts or stock movements. Adjustments need another inventory approver (Flow 01).</p></div>`)}
          ${U.panel("Material history", "Last 3 events", U.timeline([
            { title: "Sale price updated", meta: "14 Dec 2026, 11:20 IST · Priya Nair · Inventory user", body: "Sale price changed from ₹1,200.00 to ₹1,250.00 (GST 18%)." },
            { title: "Minimum level changed", meta: "02 Dec 2026, 09:40 IST · Meera Iyer · Master data admin", body: "CENTRAL-STORE override set to 5 pcs." },
            { title: "Material created", meta: "20 Nov 2026, 15:10 IST · Priya Nair · Inventory user", body: "Part added to Spares with opening stock posted at CENTRAL-STORE." }
          ]) + '<div style="margin-top:8px"><span class="inline-link">Open full history tab</span></div>')}
        </div>
        <aside class="case-side">
          ${U.panel("Pricing & tax", "Role-aware visibility", U.kv([
            ["Sale price", '<span class="mono">₹1,250.00</span>'],
            ["GST rate", "18%"],
            ["HSN/SAC", '<span class="mono">8536</span>'],
            ["Cost price", '<span class="mono">₹980.00</span> · visible to cost roles'],
            ["Stock valuation", '<span class="mono">₹11,760.00</span> (12 pcs × cost)']
          ], "one-col kv-small") + '<div class="callout"><strong>Price visibility</strong><p>Cost price and stock valuation appear only for roles with cost visibility; sale price appears only when pricing is visible to the role. Ask an admin if a value is hidden.</p></div>')}
          ${U.panel("Stock rules", "", U.kv([
            ["Minimum level", '<span class="mono">5 pcs</span>'],
            ["Default location", "CENTRAL-STORE · Central Warehouse"],
            ["Location overrides", "KIT-ROHAN: none (uses global 5 pcs)"],
            ["Serialised", "No"]
          ], "one-col kv-small"))}
          ${U.panel("Description & image", "", '<p class="panel-note">5A ceramic tube fuse for the Prestige X-Ray 500 generator. Replace only with the approved spare.</p><div class="file-thumb" style="margin-top:8px;width:120px"><div class="thumb-art">' + U.icon("inventory", 18) + '</div>material image</div>')}
        </aside>
      </div>`;
    return appPage("materials", crumb("Inventory / Materials / X-Ray Tube Fuse 5A"), body);
  }

  function detailHistoryScreen() {
    var events = [
      { title: "Sale price updated", meta: "14 Dec 2026, 11:20 IST · Priya Nair · Inventory user", body: "Old ₹1,200.00 → New ₹1,250.00 · GST 18% · HSN 8536.", tone: "warn" },
      { title: "Minimum level changed", meta: "02 Dec 2026, 09:40 IST · Meera Iyer · Master data admin", body: "CENTRAL-STORE override set to 5 pcs; global default remains 5 pcs." },
      { title: "Description updated", meta: "28 Nov 2026, 16:05 IST · Priya Nair · Inventory user", body: "Added approved spare note for field engineers." },
      { title: "Opening stock posted", meta: "20 Nov 2026, 15:10 IST · Priya Nair · Inventory user", body: "12 pcs posted once at CENTRAL-STORE. Ledger reference TX-2026-0412." },
      { title: "Material created", meta: "20 Nov 2026, 15:02 IST · Priya Nair · Inventory user", body: "Created MAT-XR-001 in category Spares, unit pcs." }
    ].map(function (e) { return { title: e.title, meta: e.meta, body: e.body, tone: e.tone }; });
    var body = `
      <div class="crumb-line"><span class="inline-link">Inventory</span><span>/</span><span class="inline-link">Materials</span><span>/</span><span class="inline-link">X-Ray Tube Fuse 5A</span><span>/</span><span class="current">History</span></div>
      ${U.pageHead("X-Ray Tube Fuse 5A", "MAT-XR-001 · Part XR-FUSE-5A · Spares · Active", U.btn("Back to overview", "", "arrowLeft") + U.btn("Edit", "", "edit"))}
      <div class="tab-row"><span class="tab">Overview</span><span class="tab active">History</span></div>
      <div class="case-grid">
        <div class="case-main">
          ${U.panel("Material history", "Read-only audit trail · newest first", U.timeline(events) +
            `<div class="panel-footer" style="margin:10px -13px -12px;padding:8px 13px"><span class="field-hint" style="margin:0">5 events shown · older history loads with Next</span><span class="inline-link">Next →</span></div>`)}
        </div>
        <aside class="case-side">
          ${U.panel("History vs stock ledger", "Two different questions", '<div class="callout"><strong>This history</strong><p>Who changed the material record — price, tax, description, minimum levels, active status — and when.</p></div><div class="callout"><strong>Stock movements</strong><p>What changed the quantity — receipts, transfers, holds, counts and approved transactions — open from the movement ledger or Stock impact.</p></div>')}
          ${U.panel("Nothing to hide", "", '<p class="panel-note">History is read-only. Values are masked for roles without cost or pricing visibility. No edit or delete action is offered on audit events.</p>')}
        </aside>
      </div>`;
    return appPage("materials", crumb("Inventory / Materials / History"), body);
  }

  function editFormScreen(opts) {
    opts = opts || {};
    var err = !!opts.error;
    var body = `
      <div class="crumb-line"><span class="inline-link">Inventory</span><span>/</span><span class="inline-link">Materials</span><span>/</span><span class="inline-link">X-Ray Tube Fuse 5A</span><span>/</span><span class="current">Edit</span></div>
      ${U.pageHead("Edit material", "MAT-XR-001 · Part XR-FUSE-5A · Spares · Active", U.btn("Cancel"))}
      ${err ? '<div class="banner banner-error" role="alert">' + U.icon("alert", 14) + '<span><strong>Changes not saved — 1 field needs attention.</strong> Fix the sale price below and save again. Your other edits are kept.</span></div>' : ""}
      <div class="form-layout">
        <div>
          <div class="form-card">
            <div class="form-section-title">Identity</div>
            <div class="field-row">
              ${field("Code", '<input type="text" value="MAT-XR-001" readonly>', "Code cannot be changed after creation.", null, false)}
              ${field("Name", '<input type="text" value="X-Ray Tube Fuse 5A">', "", null, true)}
            </div>
            <div class="field-row">
              ${field("Unit", '<input type="text" value="pcs" disabled>', "Unit is locked because stock and movements already exist for this material. Create a new material if the unit is different.", null, true)}
              ${field("Category", '<select><option selected>Spares</option><option>Consumables</option><option>Tools</option></select>', "", null, true)}
            </div>
            <div class="field-row">
              ${field("Part number", '<input type="text" value="XR-FUSE-5A">', "", null, false)}
              ${field("Barcode", '<input type="text" value="8901234567890">', "Used by USB/Bluetooth scanners in stock screens.", null, false)}
            </div>
          </div>
          <div class="form-card">
            <div class="form-section-title">Pricing &amp; tax</div>
            <label class="field-check" style="display:flex;align-items:center;gap:6px;margin-bottom:8px"><input type="checkbox" checked> Chargeable part</label>
            <div class="field-row">
              ${field("Sale price (₹)", '<input type="text" value="' + (err ? "" : "1,250.00") + '"' + (err ? ' aria-invalid="true"' : "") + '>', !err ? "Shown to customers on quotation lines. Chargeable parts need a sale price above ₹0." : "", err ? "<strong>Sale price is required.</strong> This part is chargeable, so a price above ₹0 is needed before saving. Enter the sale price to continue." : "", true)}
              ${field("GST rate (%)", '<input type="number" value="18">', "", null, true)}
            </div>
            <div class="field-row">
              ${field("HSN/SAC", '<input type="text" value="8536">', "", null, true)}
              ${field("Cost price (₹)", '<input type="text" value="980.00">', "Visible only to roles with cost visibility. Used for stock valuation.", null, false, "internal")}
            </div>
          </div>
          <div class="form-card">
            <div class="form-section-title">Stock rules</div>
            <div class="field-row">
              ${field("Minimum level", '<input type="number" value="5">', "Global low-stock threshold for this material.", null, false)}
              ${field("Default location", '<select><option selected>CENTRAL-STORE · Central Warehouse</option><option>KIT-ROHAN · Rohan\'s Field Kit</option></select>', "", null, false)}
            </div>
            ${field("Location override — CENTRAL-STORE", '<input type="number" value="5">', "Leave blank to use the global minimum of 5 pcs.", null, false, "optional")}
            <div class="callout"><strong>Changing the minimum never changes stock</strong><p>It only changes when the low-stock warning appears on the stock overview and materials list.</p></div>
          </div>
          <div class="form-card">
            <div class="form-section-title">Description &amp; image</div>
            ${field("Description", '<textarea rows="3">5A ceramic tube fuse for the Prestige X-Ray 500 generator. Replace only with the approved spare.</textarea>', "Shown in material detail and used by engineers when picking parts.", null, false)}
            <div class="decision-actions">${U.btn("Save changes", "btn-primary", "check")}${U.btn("Cancel")}</div>
          </div>
        </div>
        <aside class="side-sticky">
          ${U.panel("Edit summary", "Preview from current values", '<div class="summary-line"><span>Sale price</span><strong>' + (err ? "Missing" : "₹1,250.00") + '</strong></div><div class="summary-line"><span>GST rate</span><strong>18%</strong></div><div class="summary-line"><span>HSN/SAC</span><strong>8536</strong></div><div class="summary-line"><span>Cost price</span><strong>₹980.00</strong></div><div class="callout"><strong>Stock is not editable here</strong><p>On hand 12 pcs at CENTRAL-STORE is unchanged by saving this form. Use Record stock movement, transfers or cycle counts for quantity changes.</p></div>')}
          ${U.panel("Before you save", "", '<p class="panel-note">Saving records the change in Material history. Existing quotations keep the rates already saved on them; quotations created or amended afterwards use the updated sale price and GST.</p>')}
        </aside>
      </div>`;
    return appPage("materials", crumb("Inventory / Materials / Edit"), body);
  }

  function savedScreen() {
    var body = `
      <div class="crumb-line"><span class="inline-link">Inventory</span><span>/</span><span class="inline-link">Materials</span><span>/</span><span class="current">X-Ray Tube Fuse 5A</span></div>
      ${U.pageHead("X-Ray Tube Fuse 5A", "MAT-XR-001 · Part XR-FUSE-5A · Spares · Active", U.btn("Back to materials", "", "arrowLeft") + U.btn("Edit", "", "edit"))}
      <div class="banner banner-ok">${U.icon("check", 14)}<span><strong>Material updated — X-Ray Tube Fuse 5A saved.</strong> 2 changes recorded in Material history by Priya Nair.<div class="banner-actions"><span class="inline-link">View history</span><span class="inline-link">Back to materials</span></div></span></div>
      <div class="split-2">
        <div>
          ${U.panel("What changed", "Saved 01 Jan 2027, 12:20 IST", '<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact"><thead><tr><th>Field</th><th>Before</th><th>After</th></tr></thead><tbody><tr><td>Sale price</td><td class="money">₹1,200.00</td><td class="money"><strong>₹1,250.00</strong></td></tr><tr><td>Description</td><td>Fuse for X-ray generator.</td><td>5A ceramic tube fuse for the Prestige X-Ray 500 generator. Replace only with the approved spare.</td></tr></tbody></table></div>')}
          ${U.panel("What did not change", "", U.kv([["On hand", "12 pcs at CENTRAL-STORE"], ["Available", "10 pcs"], ["GST / HSN", "18% · 8536"], ["Minimum level", "5 pcs"], ["Default location", "CENTRAL-STORE"]], "two-col kv-small") + '<div class="callout"><strong>Stock untouched by this edit</strong><p>Quantity changes only through receipts, transfers, holds, cycle counts or approved movements.</p></div>')}
        </div>
        <aside class="case-side">
          ${U.panel("Price impact", "Quotations &amp; valuation", '<div class="callout"><strong>New quotations use the new price</strong><p>Quotation lines created or amended from now use the sale price ₹1,250.00 and GST 18%.</p></div><div class="callout"><strong>Existing quotations keep their saved rates</strong><p>Q-2027-0042 already saved with the previous rate stays unchanged until amended through the normal quotation flow.</p></div><div class="callout"><strong>Valuation recalculated</strong><p>12 pcs × cost ₹980.00 = ₹11,760.00; selling value 12 × ₹1,250.00 = ₹15,000.00.</p></div>')}
          ${U.panel("Next actions", "", '<div class="decision-actions">' + U.btn("View material", "btn-primary", "arrowRight") + U.btn("View history") + "</div>")}
        </aside>
      </div>`;
    return appPage("materials", crumb("Inventory / Materials / X-Ray Tube Fuse 5A"), body);
  }

  function approvalSheet() {
    var checks = [
      "<strong>Materials list entry:</strong> existing search, category/stock/active filters, sale price incl. GST/HSN, stock status and View/Edit actions preserved; the row opens the material detail.",
      "<strong>Material detail — overview:</strong> stock summary (On hand, Available, Held, Proposed), then Identity, Stock by location, Pricing &amp; tax, Material history preview, Stock rules, Description &amp; image; Stock is read-only with a clear note that quantities change only through receipts/transfers/counts/approved movements.",
      "<strong>Role-aware pricing:</strong> sale price shown only when pricing is visible; cost price and stock valuation only for cost-visible roles; masked values are not silently shown as zero.",
      "<strong>History tab:</strong> read-only audit timeline separate from stock ledger, with empty/error states; explains the difference between record history and stock movements.",
      "<strong>Edit form:</strong> existing MaterialForm sections — Identity, Pricing &amp; tax, Stock rules, Description &amp; image; unit locked when stock/movements exist; chargeable parts require sale price above ₹0; inline error explains what is wrong, why and how to fix.",
      "<strong>Saved outcome:</strong> before/after summary of changed fields, explicit stock-unchanged message, and plain-language price impact (new quotation lines use new price; existing quotations keep saved rates)."
    ];
    return `<div class="site-page"><div class="approval-sheet">
      <div class="approval-hero"><span class="eyebrow">Flow 10 · Material master lifecycle</span>
        <h1>Approval summary — material master lifecycle</h1>
        <p>Please confirm these design decisions for Priya Nair (Inventory user) maintaining the material master. Existing fields, validators, role visibility and API behaviour are preserved.</p></div>
      <div class="approval-body">
        <div class="approval-grid">
          <div class="approval-card"><h3>${U.icon("check", 13)} Design to approve</h3>
            <ul class="check-list">${checks.map(function (c) { return '<li><span class="check-box"></span><span>' + c + "</span></li>"; }).join("")}</ul></div>
          <div>
            <div class="approval-card" style="margin-bottom:10px"><h3>${U.icon("shield", 13)} Decisions / confirmations for Product Owner</h3>
              <div class="decision-row"><strong>Stock is read-only on material pages</strong><span>Confirm users must change quantities only via receipts, transfers, holds, counts or approved movements — no direct quantity edit on the material form (consistent with live MaterialForm and audit rules).</span></div>
              <div class="decision-row"><strong>Unit locked rule</strong><span>When stock or movements exist, the unit field is locked and shows why; new material required for a different unit. Confirm wording.</span></div>
              <div class="decision-row"><strong>Price impact copy</strong><span>Mockup states existing quotations keep saved rates while new/amended lines use the updated price. Confirm this matches finance expectation; no quotation rewriting happens from material edit.</span></div>
              <div class="decision-row"><strong>History contents</strong><span>History tab shows record-change audit events (who/when/old→new) and links conceptually to stock ledger. Confirm audit scope visible to inventory users.</span></div>
              <div class="decision-row"><strong>Deactivate / Reactivate</strong><span>Mockup keeps the existing Deactivate action in the header without adding new rules. Keep current backend behavior; confirm whether a confirmation dialog is desired (flow does not invent blockers).</span></div>
            </div>
            <div class="approval-card"><h3>${U.icon("info", 13)} Scope check</h3><p class="field-hint" style="margin:0">No new fields, routes, permissions or validation rules. MaterialForm sections and rules (chargeable price &gt; 0, cost visibility, unit lock, location overrides) are reused; detail page panels mirror live material detail tabs (Overview/History) and role-masked pricing. No API change.</p></div>
          </div>
        </div>
        <div class="approval-card" style="margin-top:12px"><h3>${U.icon("edit", 13)} Sign-off / changes requested</h3>
          <div class="signoff-grid"><div><div class="signoff-line"></div><div class="signoff-label">Approved / changes requested by</div></div><div><div class="signoff-line"></div><div class="signoff-label">Role</div></div><div><div class="signoff-line"></div><div class="signoff-label">Date</div></div></div>
          <div style="margin-top:8px"><div class="signoff-line"></div><div class="signoff-label">Comments / changes requested</div></div>
          <div class="print-note">${U.icon("printer", 12)} Use Print / Save PDF to share comments. Feedback log: flow-10-material-master/feedback.md.</div></div>
      </div>
    </div></div>`;
  }

  window.ANITA_FLOW = {
    id: "flow-10-material-master",
    shortTitle: "Material master lifecycle",
    title: "Flow 10 — Material master lifecycle",
    persona: "priya",
    personasNote: "SAMPLE DATA: fictional material, prices, stock and history — design mockup only, nothing is saved.",
    steps: [
      {
        id: "cover", shortTitle: "Overview", title: "Material master — identity, stock, price and history", route: "Flow overview", chapter: "Overview", persona: "priya",
        screen: coverScreen(),
        see: "A one-page map of the material master journey from the Materials list to detail, history, edit and saved outcome.",
        do: "Read the journey and press Next to step through the list, material detail, history, edit form, validation and saved confirmation.",
        next: "Step 2 shows the Materials list entry point.",
        why: "Stock, quotation pricing and tax all start from one material record; people need to read it with confidence and change it safely.",
        ask: "Does this cover what you expect when maintaining a material?",
        tech: "Grounded in dashboard /inventory/materials, /inventory/materials/[id] (Overview/History tabs), MaterialForm, MaterialDetail; Flow 02 already covers the list and Add material form."
      },
      {
        id: "list", shortTitle: "Materials list", title: "Materials list — find the part and open its record", route: "/inventory/materials", chapter: "Find the part", persona: "priya",
        screen: materialsListScreen(),
        see: [
          "Header Materials with Back to inventory and Add material; existing inventory sub-navigation.",
          "Search by barcode/code/name/part number, Category filter, stock-status and Active/Inactive chips — existing filters unchanged.",
          "Rows show material name, code/category/part number, stock on hand + available/minimum, sale price incl. GST/HSN, stock and active status pills, View/Edit actions. X-Ray Tube Fuse 5A is the selected row."
        ],
        do: "Search or filter, read stock and pricing at a glance, then click the row or View to open the material detail.",
        next: "Step 3 opens the material detail overview for X-Ray Tube Fuse 5A.",
        why: "Priya needs to find the right part quickly and see whether it is in stock or below minimum before opening it.",
        changed: "Consistent icon + text status pills, pricing and HSN grouped, clear View/Edit actions; existing search, filters and sort behavior preserved.",
        ask: "Is anything a storekeeper needs missing from the list row?",
        tech: "inventory/materials page; existing MaterialList and filters. No API change."
      },
      {
        id: "detail", shortTitle: "Detail overview", title: "Material detail — stock summary, locations, pricing and rules", route: "/inventory/materials/MAT-XR-001", chapter: "Read the record", persona: "priya",
        screen: detailOverviewScreen(),
        see: [
          "Header: material name, code/part/category/status, Back to materials and Edit actions.",
          "Summary cards: On hand 12 pcs, Available 10 pcs, Held 0, Proposed 0, each with a plain-language hint.",
          "Tabs Overview / History. Overview panels: Identity, Stock by location (CENTRAL-STORE and KIT-ROHAN with on hand/held/proposed/available/minimum), Material history preview.",
          "Right column: Pricing & tax (sale price, GST, HSN, cost price and stock valuation for cost-visible roles, visibility note), Stock rules (minimum, default location, overrides, serialised), Description & image.",
          "Callout: stock is never typed directly on this page — changes only through receipts, transfers, holds, counts or approved movements."
        ],
        do: "Read the stock position and location breakdown, check price/tax and rules, and use Edit only for record fields.",
        next: "Step 4 shows the History tab.",
        why: "Before changing anything, users need to know the current stock truth, where it sits, and which fields affect pricing or warnings.",
        changed: "Overview rearranged stock-first with summary cards and plain-language hints; pricing visibility stated instead of hidden silently; history preview links to full tab. Existing panels and fields preserved.",
        ask: "Is the overview clear about what can be edited here and what cannot?",
        tech: "inventory/materials/[id]/page.tsx: Overview and History tabs, Identity, Stock by location, Pricing & tax (price_visible, cost visibility), Description, Stock rules, Image, Actions (Deactivate/Reactivate). No new data."
      },
      {
        id: "history", shortTitle: "History tab", title: "Material history — who changed what and when", route: "/inventory/materials/MAT-XR-001?tab=history", chapter: "Read the record", persona: "priya",
        screen: detailHistoryScreen(),
        see: [
          "History tab active on the same material header and tabs.",
          "Read-only timeline newest first: sale price changed (old → new), minimum changed, description updated, opening stock posted, material created — with actor, role, timestamp and short detail.",
          "Pager shows '5 events shown · older history loads with Next'; side panel explains history vs stock ledger and role masking."
        ],
        do: "Scan record changes to answer who changed price, minimum or description and when; open movement impact from the ledger for quantity changes.",
        next: "Step 5 shows the Edit form.",
        why: "When a price or minimum looks different, users need a trustworthy audit trail rather than guesswork; separating it from stock movements avoids confusion.",
        changed: "History tab given scannable timeline with meaning and old → new values; empty and load-error states reuse existing patterns; read-only emphasis clear.",
        ask: "Should inventory users see the full history timeline, or a summary with admin-only detail?",
        tech: "inventory/materials/[id]?tab=history; AuditHistory + history events, cursor paging, empty/error handling already in page. Role masking unchanged."
      },
      {
        id: "edit", shortTitle: "Edit form", title: "Edit material — sectioned form with safe rules visible", route: "/inventory/materials/MAT-XR-001/edit", chapter: "Edit safely", persona: "priya",
        screen: editFormScreen({}),
        see: [
          "Same material header with Cancel. Sections match MaterialForm: Identity, Pricing & tax, Stock rules, Description & image.",
          "Identity: Code read-only, Name, locked Unit with reason ('Unit is locked because stock and movements already exist'), Category, Part number, Barcode.",
          "Pricing & tax: Chargeable part checkbox, Sale price (required), GST rate, HSN/SAC, Cost price marked internal/role-visible.",
          "Stock rules: Minimum level, Default location, Location override; callout says changing minimum never changes stock.",
          "Side panel: Edit summary preview and callouts explaining stock is not editable here and how price changes affect quotations."
        ],
        do: "Change the fields you need; notice the locked unit and required sale price for chargeable parts; then Save changes.",
        next: "Step 6 shows what happens when a required field is invalid.",
        why: "A long material form is easy to misread; sections, locked fields with reasons and live summary prevent incorrect price or unit changes.",
        changed: "Form grouped into clear cards with helpful hints and a side summary; locked unit and stock-not-editable rule explained before saving. Existing MaterialForm fields and validation kept.",
        ask: "Are the locked-unit rule and stock-not-editable rule clear on this form?",
        tech: "MaterialForm.tsx: Identity (code, name, unit, category, part_number, barcode), Pricing & tax (chargeable, sale_price, gst_rate_percent, hsn_sac, cost_price with canViewCost), Stock rules (minimum_level, default_location_id, location minimum overrides, serialised), Description & image. Unit lock existing. No API change."
      },
      {
        id: "edit-error", shortTitle: "Validation error", title: "Edit error — say what is wrong, why and how to fix it", route: "/inventory/materials/MAT-XR-001/edit", chapter: "Edit safely", persona: "priya",
        screen: editFormScreen({ error: true }),
        scrollTo: ".banner-error",
        see: [
          "Top summary banner (error style): “Changes not saved — 1 field needs attention. Fix the sale price below and save again. Your other edits are kept.”",
          "Sale price field outlined/red with inline error: “Sale price is required. This part is chargeable, so a price above ₹0 is needed before saving. Enter the sale price to continue.”",
          "All other entered values (name, description, cost, minimum) stay intact; summary panel shows Sale price Missing."
        ],
        do: "Read which field failed and why, enter a sale price above ₹0, then Save changes again.",
        next: "Step 7 shows the saved outcome after fixing the price.",
        why: "A generic 'validation failed' leaves users guessing; naming the field, the rule and the fix gets the edit finished in one pass.",
        changed: "Error summary + inline field error follow the A24 What happened → Why → What to do standard; typed values preserved; focus stays near the invalid field.",
        ask: "Is the sale price error clear enough to fix without asking someone?",
        tech: "Existing MaterialForm chargeable rule (sale_price > 0 when chargeable) and field errors; banner/inline presentation follows Dev_Handoff error standard. No validation change."
      },
      {
        id: "saved", shortTitle: "Saved", title: "Saved — what changed, what stayed, and price impact", route: "/inventory/materials/MAT-XR-001?updated=1", chapter: "Confirm", persona: "priya",
        screen: savedScreen(),
        scrollTo: ".banner-ok",
        see: [
          "Success banner: “Material updated — X-Ray Tube Fuse 5A saved.” 2 changes recorded in Material history by Priya Nair; links to history and materials.",
          "What changed table: Sale price ₹1,200.00 → ₹1,250.00; Description before → after.",
          "What did not change: On hand 12 pcs at CENTRAL-STORE, Available 10 pcs, GST/HSN 18% · 8536, Minimum 5 pcs, Default location; callout says stock untouched.",
          "Price impact panel: new/amended quotation lines use new price; existing quotations keep saved rates; valuation recalculated (12 × cost ₹980 = ₹11,760; selling 12 × ₹1,250 = ₹15,000)."
        ],
        do: "Review what changed and the price impact, open history if needed, or return to materials.",
        next: "Step 8 summarises decisions for approval.",
        why: "Material edits affect quotation prices and stock warnings; showing exact before/after and what did not change prevents surprises.",
        changed: "New saved summary with before/after changes, explicit stock-unchanged message and plain-language quotation price impact.",
        ask: "Is the price-impact explanation (existing vs new quotations) correct for your business?",
        tech: "Post-update presentation using existing Material + audit data; no quotation rewriting. Price impact copy requires PO confirmation (documented in approval sheet)."
      },
      {
        id: "approval", shortTitle: "Approval", title: "Approval summary & questions", route: "Approval summary", chapter: "Approve the flow", persona: "priya",
        screen: approvalSheet(),
        see: "A printable summary of six design decisions and the confirmations needed for the material master lifecycle.",
        do: "Use Print / Save PDF or record comments in flow-10-material-master/feedback.md.",
        next: "Once approved, this pattern can be reused for material detail/edit refinements in Flow 02 and admin tables.",
        why: "Approving the record layout avoids rework and keeps stock/pricing terminology consistent.",
        ask: "Do you approve Flow 10 as shown, or what should change?",
        tech: "No implementation before sign-off. Existing routes, MaterialForm, validators, role visibility and API preserved. Deactivate rule and history visibility confirmed by PO/backend."
      }
    ]
  };
})();

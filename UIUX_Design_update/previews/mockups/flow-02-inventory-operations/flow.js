/* Flow 02 — Inventory: stock overview & operations (clickable mockup data). SAMPLE DATA only. */
(function () {
  "use strict";
  var U = window.MockUI;

  function invPage(active, crumb, body) {
    return U.webApp({ active: active, crumb: crumb, body: body });
  }

  function crumbs(path) {
    return path;
  }

  function statCard(label, value, hint, cls) {
    return (
      '<div class="stat-card ' + (cls || "") + '">' +
        '<span class="stat-label">' + (cls === "stat-warn" ? U.icon("alert", 10) : cls === "stat-danger" ? U.icon("x", 10) : cls === "stat-ok" ? U.icon("check", 10) : "") + label + "</span>" +
        '<span class="stat-value">' + value + "</span>" +
        '<span class="stat-hint">' + hint + "</span>" +
      "</div>"
    );
  }

  function priorityGrid() {
    return (
      '<div class="priority-grid">' +
        '<div class="priority-card priority-card--teal">' +
          '<div class="priority-top"><span class="priority-label">Pending approvals</span>' + U.icon("clock", 15) + "</div>" +
          '<div class="priority-value">3</div>' +
          '<div class="priority-hint">Oldest waiting 6 h 12 min · 1 needs override</div>' +
        "</div>" +
        '<div class="priority-card priority-card--amber">' +
          '<div class="priority-top"><span class="priority-label">Below minimum</span>' + U.icon("alert", 15) + "</div>" +
          '<div class="priority-value">3</div>' +
          '<div class="priority-hint">Out of stock or below threshold</div>' +
        "</div>" +
      "</div>"
    );
  }

  /* ------------------------------- Flow 02 screens ------------------------------- */

  function coverScreen() {
    return (
      '<div class="site-page">' +
      '<div class="cover">' +
        '<div class="cover-top">' +
          '<span class="eyebrow">Flow 02 · Inventory — stock overview &amp; operations</span>' +
          "<h1>Know what stock you have — and keep every movement accurate and traceable</h1>" +
          '<p class="cover-sub">How Priya Nair (Inventory user) checks stock on hand, maintains the material master, records supplier receipts, moves stock between locations, runs a blind cycle count, reserves stock with holds and locations, and records stock movements.</p>' +
          '<div class="cover-personas">' +
            '<div class="cover-persona">' + U.avatar("priya") + "<div><strong>Priya Nair</strong><span>Inventory user · runs daily stock tasks</span></div></div>" +
            '<span class="cover-arrow">' + U.icon("arrowRight", 16) + "</span>" +
            '<div class="cover-persona">' + U.icon("inventory", 18) + "<div><strong>Accurate stock</strong><span>Every change explained and traceable</span></div></div>" +
            '<span class="cover-arrow">' + U.icon("arrowRight", 16) + "</span>" +
            '<div class="cover-persona">' + U.icon("shield", 18) + "<div><strong>Second approver</strong><span>Adjustments and count variances wait for approval (Flow 01)</span></div></div>" +
          "</div>" +
        "</div>" +
        '<div class="cover-body">' +
          '<div class="cover-section-label">The inventory journey you are approving</div>' +
          '<div class="journey-grid">' +
            '<div class="journey-card"><span class="j-num">1</span><h3>Stock overview</h3><p>On hand, available, proposed, held and low-stock summary in one place — with plain-language definitions.</p></div>' +
            '<div class="journey-card"><span class="j-num">2</span><h3>Materials master</h3><p>Search or scan a material, see its stock status, pricing and threshold; add or edit in clear sections.</p></div>' +
            '<div class="journey-card"><span class="j-num">3</span><h3>Supplier receipts</h3><p>Record a delivery in guided steps; stock posts immediately with a clear before → after balance.</p></div>' +
            '<div class="journey-card"><span class="j-num">4</span><h3>Stock transfers</h3><p>Move stock between warehouse, van and engineer kits; dispatch removes from source, receive adds at destination.</p></div>' +
            '<div class="journey-card"><span class="j-num">5</span><h3>Cycle counts</h3><p>Blind count, variance summary, then proposed adjustments — another inventory user approves; stock never posts directly.</p></div>' +
            '<div class="journey-card"><span class="j-num">6</span><h3>Holds, locations &amp; movements</h3><p>Reserve stock without consuming it, manage the location master safely, and record opening stock or adjustment proposals.</p></div>' +
          "</div>" +
          '<div class="cover-foot">' +
            "<div><h4>What you are approving</h4>" +
              '<ul class="cover-list">' +
                "<li>One consistent inventory header and tabs across all inventory pages.</li>" +
                "<li>Stock overview with clear summary cards, plain-language metric definitions and readable stock table.</li>" +
                "<li>Material list and sectioned material form with pricing, tax, thresholds and stock status in view.</li>" +
                "<li>Guided supplier receipt and stock transfer forms with impact summaries and confirmation before dispatch.</li>" +
                "<li>Blind cycle count, variance confirmation and proposed adjustments that link back to Flow 01.</li>" +
                "<li>Holds, stock locations and stock movement forms that explain the effect on available stock before saving.</li>" +
              "</ul>" +
            "</div>" +
            '<div class="cover-note">' +
              '<span class="sample-tag">Sample data</span><br><br>' +
              "Story: Central Warehouse (CENTRAL-STORE), Rohan's Field Kit (KIT-ROHAN), Service Van 01 (VAN-01) · Materials MAT-XR-001, MAT-US-014, MAT-DR-003 and others.<br><br>" +
              "Design mockup only. Nothing is saved or connected to the live app. Variance adjustments created in the cycle count appear in the pending approvals queue shown in Flow 01 — Materials." +
            "</div>" +
          "</div>" +
        "</div>" +
      "</div>" +
      "</div>"
    );
  }

  function stockTable() {
    var rows = [
      { name: "X-Ray Tube Fuse 5A", code: "MAT-XR-001", loc: "CENTRAL-STORE", on: "12 pcs", avail: "10 pcs", min: "5 pcs", prop: "2 pcs", held: "0 pcs", reorder: "—", status: "in_stock", last: "2 min ago", warn: false },
      { name: "Ultrasound Probe Gel", code: "MAT-US-014", loc: "CENTRAL-STORE", on: "4 bottle", avail: "4 bottle", min: "6 bottle", prop: "0 bottle", held: "0 bottle", reorder: "2 bottle", status: "below_minimum", last: "12 min ago", warn: true },
      { name: "Digital Detector Panel", code: "MAT-DR-003", loc: "KIT-ROHAN", on: "0 pcs", avail: "0 pcs", min: "1 pcs", prop: "0 pcs", held: "0 pcs", reorder: "1 pcs", status: "out_of_stock", last: "Yesterday", warn: true },
      { name: "Cooling Fan Assembly", code: "MAT-XR-014", loc: "CENTRAL-STORE", on: "8 pcs", avail: "8 pcs", min: "2 pcs", prop: "0 pcs", held: "0 pcs", reorder: "—", status: "in_stock", last: "2 days ago", warn: false },
      { name: "Thermal Printer Paper Roll", code: "MAT-US-021", loc: "CENTRAL-STORE", on: "9 roll", avail: "7 roll", min: "10 roll", prop: "2 roll", held: "0 roll", reorder: "3 roll", status: "below_minimum", last: "3 days ago", warn: true },
      { name: "Alcohol Swab Pack", code: "MAT-CN-007", loc: "CENTRAL-STORE", on: "40 box", avail: "36 box", min: "20 box", prop: "0 box", held: "4 box", reorder: "—", status: "in_stock", last: "4 days ago", warn: false },
      { name: "Isolation Transformer 2kVA", code: "MAT-XR-022", loc: "CENTRAL-STORE", on: "3 pcs", avail: "3 pcs", min: null, prop: "0 pcs", held: "0 pcs", reorder: "—", status: "no_minimum_set", last: "5 days ago", warn: false }
    ];
    var body = rows.map(function (r) {
      return (
        '<tr class="' + (r.warn ? "row-warn" : "") + '">' +
          '<td><span class="cell-main">' + r.name + '</span><span class="cell-sub mono">' + r.code + "</span></td>" +
          '<td><span class="mono">' + r.loc + "</span></td>" +
          '<td class="num"><span class="mono">' + r.on + "</span></td>" +
          '<td class="num"><span class="mono">' + r.avail + '</span><span class="cell-sub">' + (r.min ? "Min " + r.min : "No minimum") + "</span></td>" +
          '<td class="num"><span class="mono">' + r.prop + "</span></td>" +
          '<td class="num"><span class="mono">' + r.held + "</span></td>" +
          '<td class="num"><span class="mono">' + (r.reorder === "—" ? '<span class="muted">—</span>' : r.reorder) + "</span></td>" +
          "<td>" + U.statusPill(r.status) + "</td>" +
          '<td><span class="muted">' + r.last + "</span></td>" +
        "</tr>"
      );
    }).join("");
    return (
      '<div class="table-wrap"><table class="table table-compact">' +
        "<thead><tr>" +
          "<th>Material</th><th>Location</th><th class=\"num\">On hand</th><th class=\"num\">Available / Min</th><th class=\"num\">Proposed</th><th class=\"num\">Held</th><th class=\"num\">Reorder</th><th>Status</th><th>Last movement</th>" +
        "</tr></thead>" +
        "<tbody>" + body + "</tbody>" +
      "</table></div>"
    );
  }

  function stockOverviewScreen() {
    var body =
      U.pageHead(
        "Inventory",
        "Material movements waiting for approval, stock on hand and the current stock ledger.",
        U.btn("Record stock movement", "btn-primary", "plus")
      ) +
      U.invNav("inventory") +
      U.panel(
        "Stock on hand",
        "Availability read model · includes zero-stock materials",
        '<div class="filters">' +
          '<div class="filter-field grow"><label for="so-search">Material search</label>' +
            '<div class="input-with-icon">' + U.icon("search", 13) + '<input id="so-search" type="search" placeholder="Code, name, barcode"></div></div>' +
          '<div class="filter-field"><label for="so-loc">Location</label><select id="so-loc"><option>All locations</option><option>CENTRAL-STORE · Central Warehouse</option><option>KIT-ROHAN · Rohan\'s Field Kit</option><option>VAN-01 · Service Van 01</option></select></div>' +
          '<div class="filter-field"><label for="so-status">Status</label><select id="so-status"><option>All statuses</option><option>Below minimum</option><option>Out of stock</option><option>Below threshold only</option><option>In stock</option><option>No minimum set</option></select></div>' +
          '<div class="filter-field"><label for="so-view">Stock view</label><select id="so-view"><option>All stock</option><option>Needs replenishment</option><option>Inactive materials</option></select></div>' +
          '<div class="filters-actions">' + U.btn("Apply stock filters", "btn-primary") + U.btn("Clear") + "</div>" +
        "</div>" +
        '<div class="stock-summary-grid">' +
          statCard("Below minimum", "3", "Out of stock or below threshold", "stat-warn") +
          statCard("Out of stock", "1", "Available at or below zero", "stat-danger") +
          statCard("Below threshold only", "2", "Between zero and threshold", "") +
          statCard("In stock", "3", "At or above threshold", "stat-ok") +
          statCard("No minimum set", "1", "No threshold configured", "") +
          statCard("Reorder total", "6", "Sum of per-location shortfall", "") +
        "</div>" +
        '<details class="metric-help"><summary>' + U.icon("info", 12) + " How to read stock metrics</summary>" +
          '<div class="metric-grid">' +
            "<div><dt>On hand</dt><dd>Quantity recorded at this location; active holds do not reduce it.</dd></div>" +
            "<div><dt>Available</dt><dd>On hand minus pending outgoing (Proposed) and active holds (Held), never below zero. Pending incoming is not counted until approved.</dd></div>" +
            "<div><dt>Proposed</dt><dd>Pending outgoing quantity awaiting approval — already deducted from Available.</dd></div>" +
            "<div><dt>Held</dt><dd>Quantity reserved by active holds — reduces Available but not On hand.</dd></div>" +
            "<div><dt>Reorder</dt><dd>Shortfall to the effective minimum: minimum minus Available, never below zero.</dd></div>" +
            "<div><dt>Status</dt><dd>Out of stock, Below threshold only, In stock or No minimum set — based on Available vs the effective minimum.</dd></div>" +
          "</div>" +
        "</details>" +
        stockTable() +
        '<div class="panel-footer" style="margin:10px -13px -12px;padding:8px 13px">' +
          '<span class="field-hint" style="margin:0">Showing 7 of 14 material-location pairs · newest first</span>' +
          '<span class="field-hint" style="margin:0">Available = On hand − Proposed − Held (never below zero)</span>' +
        "</div>"
      );
    return invPage("inventory", '<span>Inventory</span><span class="sep">/</span><span class="current">Stock on hand</span>', body);
  }

  function materialRows() {
    var rows = [
      { name: "X-Ray Tube Fuse 5A", code: "MAT-XR-001", cat: "Spares", part: "XR-FUSE-5A", stock: "12 pcs on hand", sub: "10 available · Min 5 pcs", price: "₹1,250.00", tax: "incl. 18% GST · HSN&nbsp;8536", status: "in_stock", active: "active" },
      { name: "Ultrasound Probe Gel", code: "MAT-US-014", cat: "Consumables", part: "US-GEL-250", stock: "4 bottle on hand", sub: "4 available · Min 6 bottle", price: "₹420.00", tax: "incl. 12% GST · HSN&nbsp;3006", status: "below_minimum", active: "active" },
      { name: "Digital Detector Panel", code: "MAT-DR-003", cat: "Spares", part: "DR-PANEL-14", stock: "0 pcs on hand", sub: "0 available · Min 1 pc", price: "₹1,85,000.00", tax: "incl. 18% GST · HSN&nbsp;9022", status: "out_of_stock", active: "active" },
      { name: "Cooling Fan Assembly", code: "MAT-XR-014", cat: "Spares", part: "XR-FAN-24V", stock: "8 pcs on hand", sub: "8 available · Min 2 pcs", price: "₹3,450.00", tax: "incl. 18% GST · HSN&nbsp;8414", status: "in_stock", active: "active" },
      { name: "Thermal Printer Paper Roll", code: "MAT-US-021", cat: "Consumables", part: "US-ROLL-110", stock: "9 roll on hand", sub: "7 available · Min 10 roll", price: "₹180.00", tax: "incl. 12% GST · HSN&nbsp;4811", status: "below_minimum", active: "active" },
      { name: "Isolation Transformer 2kVA", code: "MAT-XR-022", cat: "Spares", part: "XR-ISO-2K", stock: "3 pcs on hand", sub: "3 available · No minimum", price: "₹12,500.00", tax: "incl. 18% GST · HSN&nbsp;8504", status: "no_minimum_set", active: "inactive" }
    ];
    return rows.map(function (r) {
      return (
        '<div class="queue-row queue--materials">' +
          '<span><span class="queue-title">' + r.name + '</span><span class="queue-sub mono">' + r.code + " · " + r.cat + " · Part " + r.part + "</span></span>" +
          '<span><span class="mono">' + r.stock + '</span><span class="queue-sub">' + r.sub + "</span></span>" +
          '<span><span class="mono">' + r.price + '</span><span class="queue-sub">' + r.tax + "</span></span>" +
          '<span style="display:flex;flex-direction:column;gap:3px;align-items:flex-start">' + U.statusPill(r.status) + U.statusPill(r.active) + "</span>" +
          '<span><span class="inline-link">View</span> · <span class="inline-link">Edit</span></span>' +
        "</div>"
      );
    }).join("");
  }

  function materialsListScreen() {
    var body =
      U.pageHead(
        "Materials",
        "The part master used by field visits: identity, pricing, thresholds, location and image.",
        U.btn("Back to inventory") + U.btn("Add material", "btn-primary", "plus")
      ) +
      U.invNav("materials") +
      U.panel(
        "Material master",
        "16 materials · 14 active · 2 inactive",
        '<div class="filters">' +
          '<div class="filter-field grow"><label for="mat-search">Search material</label>' +
            '<div class="input-with-icon">' + U.icon("search", 13) + '<input id="mat-search" type="search" placeholder="Scan barcode or search code, name or part number"></div></div>' +
          '<div class="filter-field" style="max-width:150px"><label for="mat-cat">Category</label><select id="mat-cat"><option>All categories</option><option>Spares</option><option>Consumables</option><option>Tools</option></select></div>' +
          '<div class="filters-actions">' + U.btn("Apply", "btn-primary") + U.btn("Clear") + "</div>" +
        "</div>" +
        '<div class="field-hint" style="margin:-2px 0 7px">' + U.icon("barcode", 12) + " Use a USB/Bluetooth barcode scanner to scan into the search box — it types the barcode and Enter submits.</div>" +
        '<div class="chip-row"><span class="chip chip-active">All stock</span><span class="chip">In stock</span><span class="chip">Below minimum</span><span class="chip">Out of stock</span><span class="chip">No minimum</span>' +
          '<span style="width:8px"></span><span class="chip chip-active">All</span><span class="chip">Active</span><span class="chip">Inactive</span></div>' +
        '<div class="queue" style="margin:-6px -13px -12px">' +
          '<div class="queue-head queue--materials"><span>Material</span><span>Stock</span><span>Pricing</span><span>Status</span><span>Actions</span></div>' +
          materialRows() +
        "</div>"
      );
    return invPage("materials", '<span>Inventory</span><span class="sep">/</span><span class="current">Materials</span>', body);
  }

  function field(label, control, hint, error, req) {
    return (
      '<div class="field' + (error ? " invalid" : "") + '">' +
        "<label>" + label + (req ? ' <span class="req">*</span>' : "") + "</label>" +
        control +
        (error ? '<span class="field-error">' + U.icon("alert", 11) + "<span>" + error + "</span></span>" : "") +
        (hint ? '<span class="field-hint">' + hint + "</span>" : "") +
      "</div>"
    );
  }

  function materialFormScreen() {
    var main =
      U.panel(
        "Identity",
        "",
        '<div class="field-row">' +
          field("Code", '<input type="text" value="MAT-XR-030" readonly>', "Short unique code. It cannot be changed after saving.", null, true) +
          field("Category", '<select><option>Spares</option><option>Consumables</option><option>Tools</option></select>', "", null, false) +
        "</div>" +
        '<div class="field-row">' +
          field("Name", '<input type="text" value="X-Ray Collimator Lamp">', "", null, true) +
          field("Unit", '<select><option>pcs</option><option>bottle</option><option>box</option><option>roll</option></select>', "", null, true) +
        "</div>" +
        '<div class="field-row">' +
          field("Part number", '<input type="text" value="XR-LAMP-12">', "", null, false) +
          field("Barcode", '<input type="text" value="8901234567999">', "Leave blank if the part has no barcode.", null, false) +
        "</div>"
      ) +
      U.panel(
        "Pricing &amp; tax",
        "",
        '<div class="field-row-3">' +
          field("Sale price (₹)", '<input type="text" value="2,400.00">', "", null, true) +
          field("GST rate (%)", '<input type="number" value="18">', "", null, true) +
          field("HSN/SAC", '<input type="text" value="8539">', "", null, false) +
        "</div>" +
        '<div class="field-row">' +
          field("Cost price (₹)", '<input type="text" value="1,680.00">', "Optional — used for internal margin reference only.", null, false) +
          "<div></div>" +
        "</div>"
      ) +
      U.panel(
        "Stock rules",
        "",
        '<div class="field-row">' +
          field("Minimum level", '<input type="number" value="4">', "Used to flag low stock when available falls below this number.", null, false) +
          field("Default location", '<select><option>CENTRAL-STORE · Central Warehouse</option><option>KIT-ROHAN · Rohan’s Field Kit</option><option>VAN-01 · Service Van 01</option></select>', "Pre-selected when recording stock for this material.", null, false) +
        "</div>" +
        '<div class="callout">' + "<strong>Why these rules matter</strong><p>Available stock below the minimum shows as “Below minimum” on the stock overview and can be filtered for replenishment. A material with no minimum is shown as “No minimum set” and is never treated as out of stock.</p></div>"
      ) +
      U.panel(
        "Description &amp; image",
        "",
        field("Description", '<textarea rows="2">Replacement collimator lamp for X-ray suite. Fit only on models listed in the service manual.</textarea>', "", null, false) +
        '<label class="field-label">Image</label>' +
        '<div class="dropzone">' + U.icon("upload", 18) + '<div><strong>Choose image</strong> · JPG or PNG · up to 2 MB</div><div class="field-hint">Preview appears here before saving.</div></div>'
      );

    var side =
      '<div class="side-sticky">' +
      U.panel(
        "Material summary",
        "Live preview",
        '<div class="summary-line"><span>Name</span><strong>X-Ray Collimator Lamp</strong></div>' +
        '<div class="summary-line"><span>Code</span><strong class="mono">MAT-XR-030</strong></div>' +
        '<div class="summary-line"><span>Category · Unit</span><strong>Spares · pcs</strong></div>' +
        '<div class="summary-line"><span>Sale price</span><strong>₹2,400.00</strong></div>' +
        '<div class="summary-line"><span>GST</span><strong>18%</strong></div>' +
        '<div class="summary-line"><span>Price incl. tax</span><strong>₹2,832.00</strong></div>' +
        '<div class="summary-line"><span>Minimum level</span><strong>4 pcs</strong></div>' +
        '<div class="summary-line"><span>Default location</span><strong>CENTRAL-STORE</strong></div>' +
        '<div class="decision-actions" style="margin-top:10px">' + U.btn("Save material", "btn-primary", "check") + U.btn("Cancel") + "</div>" +
        '<span class="field-hint" style="margin-top:7px">Fields marked * are required. Inline errors appear under the field and the first invalid field gets focus.</span>'
      ) +
      U.panel(
        "What happens next",
        "",
        '<p class="field-hint" style="margin:0">After saving, you can <span class="inline-link">record opening stock</span> or a stock adjustment from the material page. New active materials appear in the stock overview at zero stock until stock is recorded.</p>'
      ) +
      "</div>";

    var body =
      U.pageHead(
        "Add material",
        "Create a material in the part master used by field visits and stock movements.",
        U.btn("Back to materials")
      ) +
      U.invNav("materials") +
      '<div class="form-layout"><div>' + main + "</div>" + side + "</div>";
    return invPage("materials", '<span>Inventory</span><span class="sep">/</span><span class="current">Materials</span><span class="sep">/</span><span class="current">Add material</span>', body);
  }

  function receiptFormScreen() {
    var main =
      U.panel(
        "Record a receipt",
        "Step 2 · Posts immediately · no approval needed",
        '<div class="stepper-pills" style="margin-bottom:10px">' +
          '<span class="stepper-pill done">✓ 1. Find material</span>' +
          '<span class="stepper-pill active">2. Supplier + GRN/invoice</span>' +
          '<span class="stepper-pill">3. Check impact &amp; save</span>' +
        "</div>" +
        '<div class="form-section">' +
          '<div class="form-section-title"><span class="step-dot">1</span> Material &amp; location</div>' +
          '<div class="selected-card" style="margin-bottom:8px">' + U.icon("package", 16) + "<div><strong>X-Ray Tube Fuse 5A</strong><span>MAT-XR-001 · pcs · Spares · Current on hand 12 pcs</span></div></div>" +
          '<div class="field-row">' +
            field("Stock location", '<select><option>CENTRAL-STORE · Central Warehouse</option><option>KIT-ROHAN · Rohan’s Field Kit</option><option>VAN-01 · Service Van 01</option></select>', "", null, true) +
            field("Part serial", '<input type="text" placeholder="e.g. SN-4821-0091">', "Optional — enter a serial only when the receipt is for one serialised unit.", null, false) +
          "</div>" +
        "</div>" +
        '<div class="form-section">' +
          '<div class="form-section-title"><span class="step-dot">2</span> Quantity</div>' +
          '<div class="field-row">' +
            field("Quantity (pcs)", '<input type="number" value="20">', "Adds 20 pcs to on hand at the selected location.", null, true) +
            "<div></div>" +
          "</div>" +
        "</div>" +
        '<div class="form-section">' +
          '<div class="form-section-title"><span class="step-dot">3</span> Supplier &amp; document reference</div>' +
          '<div class="field-row">' +
            field("Supplier name", '<input type="text" value="MedSupply India Pvt. Ltd.">', "", null, true) +
            field("GRN reference", '<input type="text" value="GRN-2027-018">', "", null, false) +
          "</div>" +
          field("Invoice reference", '<input type="text" value="INV-88214">', "", null, false) +
        "</div>" +
        '<div class="form-section">' +
          '<div class="form-section-title"><span class="step-dot">4</span> Optional details</div>' +
          '<div class="field-row-3">' +
            field("Invoice date", '<input type="text" value="2027-01-02">', "", null, false) +
            field("GRN line no.", '<input type="text" value="1">', "", null, false) +
            field("Received cost (₹)", '<input type="text" value="820.00">', "", null, false) +
          "</div>" +
          field("Note", '<textarea rows="2">Bulk order for January replenishment.</textarea>', "", null, false) +
        "</div>" +
        '<div class="decision-actions" style="margin-top:4px">' + U.btn("Save receipt", "btn-primary", "check") + U.btn("Save &amp; add another") + U.btn("Cancel", "btn-ghost") + "</div>"
      );

    var side =
      '<div class="side-sticky">' +
      U.panel(
        "Receipt impact",
        "Live preview",
        '<div class="summary-line"><span>Material</span><strong>X-Ray Tube Fuse 5A</strong></div>' +
        '<div class="summary-line"><span>Location</span><strong>CENTRAL-STORE</strong></div>' +
        '<div class="summary-line"><span>On hand</span><strong class="mono">12 → 32 pcs</strong></div>' +
        '<div class="summary-line"><span>Pending outgoing</span><strong class="mono">2 pcs</strong></div>' +
        '<div class="summary-line"><span>Available after posting</span><strong class="mono">30 pcs</strong></div>' +
        '<div class="summary-line"><span>Status after posting</span><strong>' + U.pill("success", "In stock", "check") + "</strong></div>" +
        '<div class="callout"><strong>Posts immediately — no approval needed</strong><p>A receipt increases stock on hand and is written to the movement ledger straight away.</p></div>' +
        '<span class="field-hint">Figures use the same stock availability data and are re-checked when you save.</span>'
      ) +
      U.panel(
        "Posted entries are protected",
        "",
        '<p class="field-hint" style="margin:0">Posted receipts are not edited or deleted. If something is wrong, record a correction as an adjustment proposal — another inventory approver must approve it (Flow 01).</p>'
      ) +
      "</div>";

    var body =
      U.pageHead(
        "Supplier receipts",
        "Record parts received from a supplier. Posting a receipt updates stock immediately and creates a ledger entry."
      ) +
      U.invNav("receipts") +
      '<div class="form-layout"><div>' + main + "</div>" + side + "</div>";
    return invPage("receipts", '<span>Inventory</span><span class="sep">/</span><span class="current">Supplier receipts</span>', body);
  }

  function receiptPostedScreen() {
    function row(date, supplier, doc, material, loc, qty, focus) {
      return (
        '<tr class="' + (focus ? "row-focus" : "") + '">' +
          '<td class="nowrap">' + date + "</td>" +
          "<td><span class=\"cell-main\">" + supplier + '</span><span class="cell-sub">' + doc + "</span></td>" +
          "<td><span class=\"cell-main\">" + material + '</span><span class="cell-sub mono">' + loc + "</span></td>" +
          '<td class="num"><span class="mono">' + qty + "</span></td>" +
          "<td>" + U.statusPill("posted") + "</td>" +
        "</tr>"
      );
    }
    var table =
      '<div class="table-wrap"><table class="table table-compact">' +
        "<thead><tr><th>Date (IST)</th><th>Supplier &amp; document</th><th>Material &amp; location</th><th class=\"num\">Quantity</th><th>Status</th></tr></thead>" +
        "<tbody>" +
          row("01 Jan 2027, 11:20", "MedSupply India Pvt. Ltd.", "GRN GRN-2027-018 · Invoice INV-88214", "X-Ray Tube Fuse 5A (MAT-XR-001)", "CENTRAL-STORE", "20 pcs", true) +
          row("31 Dec 2026, 16:05", "MedSupply India Pvt. Ltd.", "GRN GRN-2027-017 · Invoice INV-88090", "Ultrasound Probe Gel (MAT-US-014)", "CENTRAL-STORE", "6 bottle", false) +
          row("30 Dec 2026, 10:12", "LabCare Supplies", "GRN GRN-2027-016", "Thermal Printer Paper Roll (MAT-US-021)", "CENTRAL-STORE", "10 roll", false) +
        "</tbody>" +
      "</table></div>";

    var stockAfter =
      '<div class="split-2">' +
        "<div>" +
          '<div class="impact-result"><span>Receipt posted</span><strong>12 → 32 pcs</strong></div>' +
          '<div class="impact-flow">' +
            '<div class="impact-cell"><span class="impact-label">Before</span><span class="impact-val">12 pcs</span></div>' +
            '<span class="impact-arrow">' + U.icon("arrowRight", 15) + "</span>" +
            '<div class="impact-cell impact-cell--projected"><span class="impact-label">Receipt</span><span class="impact-val">+20 pcs</span></div>' +
            '<span class="impact-arrow">' + U.icon("arrowRight", 15) + "</span>" +
            '<div class="impact-cell impact-cell--projected"><span class="impact-label">Now on hand</span><span class="impact-val">32 pcs</span></div>' +
          "</div>" +
          '<div class="impact-hint">' + U.icon("info", 12) + "<span>X-Ray Tube Fuse 5A at CENTRAL-STORE · Central Warehouse. This receipt is now in the movement ledger and visible in stock on hand.</span></div>" +
        "</div>" +
        "<div>" +
          U.kv([
            ["Location", "CENTRAL-STORE · Central Warehouse"],
            ["Pending outgoing (proposed)", '<span class="mono">2 pcs</span>'],
            ["Available", '<span class="mono">30 pcs</span>'],
            ["Minimum level", '<span class="mono">5 pcs</span>'],
            ["Status", U.statusPill("in_stock")]
          ], "two-col kv-small") +
        "</div>" +
      "</div>";

    var body =
      U.pageHead(
        "Supplier receipts",
        "Record parts received from a supplier. Posting a receipt updates stock immediately and creates a ledger entry."
      ) +
      U.invNav("receipts") +
      '<div class="banner banner-ok">' + U.icon("check", 14) +
        "<span><strong>Supplier receipt recorded — MedSupply India Pvt. Ltd., GRN GRN-2027-018: 20 pcs of X-Ray Tube Fuse 5A at Central Warehouse.</strong> New balance: on hand 32 pcs, available 30 pcs." +
        '<div class="banner-actions"><span class="inline-link">Record another receipt</span><span class="inline-link">View inventory</span><span class="inline-link">View material</span></div></span></div>' +
      U.panel("Stock after receipt", "as of 01 Jan 2027, 11:20 IST", stockAfter) +
      U.panel("Recorded receipts", "3 shown · newest first · times in IST", table) +
      U.panel("Posted entries are protected", "", '<p class="field-hint" style="margin:0">Posted receipts are not edited or deleted. To fix a mistake, record a correction as an adjustment proposal — a different inventory approver must approve it (Flow 01).</p>');
    return invPage("receipts", '<span>Inventory</span><span class="sep">/</span><span class="current">Supplier receipts</span>', body);
  }

  function transferRow(o) {
    return (
      '<div class="queue-row queue--transfers">' +
        '<span><span class="queue-title inline-link">' + o.code + '</span><span class="queue-sub">View transfer · ' + o.created + "</span></span>" +
        '<span><span class="mono">' + o.route + '</span><span class="queue-sub">' + o.kinds + "</span></span>" +
        "<span>" + U.statusPill(o.status) + "</span>" +
        '<span><span>' + o.lines + '</span><span class="queue-sub">' + o.items + "</span></span>" +
        '<span><span>' + o.updated + '</span><span class="queue-sub">' + o.by + "</span></span>" +
      "</div>"
    );
  }

  function transfersListScreen() {
    var body =
      U.pageHead(
        "Stock transfers",
        "Move stock between central store, vans and engineer kits. Dispatch removes stock from the source; receive adds it to the destination.",
        U.btn("New stock transfer", "btn-primary", "plus")
      ) +
      U.invNav("transfers") +
      U.panel(
        "Transfers",
        "4 transfers · newest first",
        '<div class="chip-row" style="margin:0 0 8px"><span class="chip chip-active">All</span><span class="chip">Dispatched</span><span class="chip">Received</span><span class="chip">Cancelled</span></div>' +
        '<div class="queue" style="margin:0 -13px -12px">' +
          '<div class="queue-head queue--transfers"><span>Transfer</span><span>Route</span><span>Status</span><span>Items</span><span>Latest update</span></div>' +
          transferRow({ code: "TR-2027-0008", created: "Created 01 Jan 2027, 09:05 IST", route: "CENTRAL-STORE → KIT-ROHAN", kinds: "Stores → Engineer kit", status: "dispatched", lines: "2 lines · 3 pcs", items: "X-Ray Tube Fuse 5A × 2 pcs · Alcohol Swab Pack × 1 box", updated: "Dispatched 01 Jan 2027, 09:15 IST", by: "Priya Nair" }) +
          transferRow({ code: "TR-2027-0007", created: "Created 31 Dec 2026, 17:25 IST", route: "CENTRAL-STORE → VAN-01", kinds: "Stores → Van", status: "dispatched", lines: "1 line · 5 bottle", items: "Ultrasound Probe Gel × 5 bottle", updated: "Dispatched 31 Dec 2026, 17:40 IST", by: "Priya Nair" }) +
          transferRow({ code: "TR-2027-0006", created: "Created 30 Dec 2026, 11:50 IST", route: "CENTRAL-STORE → KIT-ROHAN", kinds: "Stores → Engineer kit", status: "received", lines: "1 line · 2 pcs", items: "X-Ray Tube Fuse 5A × 2 pcs", updated: "Received 30 Dec 2026, 12:10 IST", by: "Rohan Mehta" }) +
          transferRow({ code: "TR-2027-0005", created: "Created 29 Dec 2026, 14:50 IST", route: "VAN-01 → CENTRAL-STORE", kinds: "Van → Stores", status: "cancelled", lines: "1 line · 1 pc", items: "Cooling Fan Assembly × 1 pc", updated: "Cancelled 29 Dec 2026, 15:02 IST", by: "Priya Nair" }) +
        "</div>"
      );
    return invPage("transfers", '<span>Inventory</span><span class="sep">/</span><span class="current">Stock transfers</span>', body);
  }

  function newTransferScreen(opts) {
    opts = opts || {};
    var main =
      U.panel(
        "Transfer details",
        "Draft · not dispatched yet",
        '<div class="form-section">' +
          '<div class="form-section-title"><span class="step-dot">1</span> Source &amp; destination</div>' +
          '<div class="field-row">' +
            field("Source location", '<select><option>CENTRAL-STORE · Central Warehouse</option><option>VAN-01 · Service Van 01</option></select>', "Search by code, name, kind, owner or warehouse on the real form.", null, true) +
            field("Destination location", '<select><option>KIT-ROHAN · Rohan’s Field Kit</option><option>VAN-01 · Service Van 01</option></select>', "", null, true) +
          "</div>" +
        "</div>" +
        '<div class="form-section">' +
          '<div class="form-section-title"><span class="step-dot">2</span> Items to move</div>' +
          '<div class="filters" style="margin-bottom:8px"><div class="filter-field grow"><div class="input-with-icon">' + U.icon("barcode", 13) + '<input type="search" placeholder="Scan barcode or type code, name or part number"></div></div><div class="filters-actions">' + U.btn("Add item", "", "plus") + "</div></div>" +
          '<div class="line-item">' +
            '<div class="line-item-head"><span><strong>X-Ray Tube Fuse 5A</strong> <span class="mono muted">MAT-XR-001</span></span><span class="remove-x">' + U.icon("x", 11) + "</span></div>" +
            '<div class="line-grid">' +
              field("Material", '<input type="text" value="X-Ray Tube Fuse 5A" readonly>', "", null, true) +
              field("Quantity (pcs)", '<input type="number" value="2">', "", null, true) +
              field("Condition", '<select><option>New</option><option>Used</option></select>', "", null, false) +
            "</div>" +
          "</div>" +
          '<div class="line-item">' +
            '<div class="line-item-head"><span><strong>Alcohol Swab Pack</strong> <span class="mono muted">MAT-CN-007</span></span><span class="remove-x">' + U.icon("x", 11) + "</span></div>" +
            '<div class="line-grid">' +
              field("Material", '<input type="text" value="Alcohol Swab Pack" readonly>', "", null, true) +
              field("Quantity (box)", '<input type="number" value="1">', "", null, true) +
              field("Condition", '<select><option>New</option><option>Used</option></select>', "", null, false) +
            "</div>" +
          "</div>" +
          '<div class="field-hint">' + U.icon("plus", 11) + " Add another item · Serials optional unless the material is serialised.</div>" +
        "</div>" +
        '<div class="form-section">' +
          '<div class="form-section-title"><span class="step-dot">3</span> Reason <span class="opt" style="text-transform:none;letter-spacing:0">(optional)</span></div>' +
          '<textarea rows="2">Replenish Rohan\'s field kit for scheduled preventive maintenance visits.</textarea>' +
        "</div>" +
        '<div class="decision-actions" style="margin-top:10px">' + U.btn("Dispatch transfer", "btn-primary", "transfer") + U.btn("Cancel") + "</div>"
      );

    var side =
      '<div class="side-sticky">' +
      U.panel(
        "Dispatch summary",
        "Check before dispatch",
        '<div class="summary-line"><span>From</span><strong>CENTRAL-STORE · Central Warehouse</strong></div>' +
        '<div class="summary-line"><span>To</span><strong>KIT-ROHAN · Rohan’s Field Kit</strong></div>' +
        '<div class="summary-line"><span>Items</span><strong>2 lines · 2 pcs · 1 box</strong></div>' +
        '<div class="summary-line"><span>X-Ray Tube Fuse 5A</span><strong class="mono">32 → 30 pcs</strong></div>' +
        '<div class="summary-line"><span>Alcohol Swab Pack</span><strong class="mono">40 → 39 box</strong></div>' +
        '<div class="callout callout-warn"><strong>Dispatch changes stock immediately</strong><p>Dispatch removes stock from the source and cannot be undone. The destination receives it when they mark it received; until then it shows as in transit.</p></div>' +
        '<span class="field-hint">A confirmation dialog opens before dispatch — this is the final check.</span>'
      ) +
      "</div>";

    var body =
      U.pageHead(
        "New stock transfer",
        "Move stock from one location to another. Stock moves out on dispatch and is received at the destination.",
        U.btn("Cancel")
      ) +
      U.invNav("transfers") +
      '<div class="form-layout"><div>' + main + "</div>" + side + "</div>";
    var modal = opts.modal || "";
    return '<div class="app-wrap">' + invPage("transfers", '<span>Inventory</span><span class="sep">/</span><span class="current">Stock transfers</span><span class="sep">/</span><span class="current">New transfer</span>', body) + modal + "</div>";
  }

  function dispatchModal() {
    return (
      '<div class="modal-layer">' +
        '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="disp-title">' +
          '<div class="modal-head"><span class="modal-icon modal-icon--primary">' + U.icon("transfer", 15) + "</span>" +
          '<h3 id="disp-title">Dispatch this stock transfer?</h3></div>' +
          '<div class="modal-body">' +
            "<p>Dispatching removes stock from the source immediately and cannot be undone.</p>" +
            U.kv([
              ["From", "CENTRAL-STORE · Central Warehouse"],
              ["To", "KIT-ROHAN · Rohan's Field Kit"],
              ["Items", "X-Ray Tube Fuse 5A × 2 pcs<br>Alcohol Swab Pack × 1 box"],
              ["Totals by unit", "2 pcs · 1 box"],
              ["Source after dispatch", "X-Ray Tube Fuse 5A: 30 pcs<br>Alcohol Swab Pack: 39 box"]
            ], "one-col kv-small") +
            '<p class="field-hint">The destination receives the transfer when they mark it received. Until then it shows as in transit.</p>' +
          "</div>" +
          '<div class="modal-actions">' + U.btn("Cancel") + U.btn("Confirm dispatch", "btn-primary", "transfer") + "</div>" +
        "</div>" +
      "</div>"
    );
  }

  function cycleCountsListScreen() {
    function row(o) {
      return (
        "<tr>" +
          '<td><span class="cell-main inline-link">' + o.code + '</span><span class="cell-sub">' + o.scope + '</span><span class="cell-sub">' + o.when + "</span></td>" +
          '<td><span class="mono">' + o.loc + '</span><span class="cell-sub">' + o.locName + "</span></td>" +
          "<td>" + o.progress + "</td>" +
          "<td>" + o.variances + "</td>" +
          "<td>" + o.adjustments + "</td>" +
          "<td>" + o.status + "</td>" +
          '<td><span class="inline-link">' + o.action + "</span></td>" +
        "</tr>"
      );
    }
    var table =
      '<div class="table-wrap"><table class="table table-compact">' +
        "<thead><tr><th>Count</th><th>Location</th><th>Progress</th><th>Variances</th><th>Adjustments</th><th>Status</th><th>Action</th></tr></thead>" +
        "<tbody>" +
          row({
            code: "CC-2027-0011", scope: "Selected materials (4) · blind", when: "Started 01 Jan 2027, 11:05 IST",
            loc: "CENTRAL-STORE", locName: "Central Warehouse", progress: "4 of 4 counted",
            variances: "Hidden until submit", adjustments: "Not submitted yet",
            status: U.statusPill("in_progress"), action: "Continue counting"
          }) +
          row({
            code: "CC-2027-0010", scope: "Category: Spares · blind", when: "Submitted 30 Dec 2026, 15:20 IST",
            loc: "KIT-ROHAN", locName: "Rohan's Field Kit", progress: "6 of 6 counted",
            variances: "0 variances<br><span class=\"muted\">6 matched</span>", adjustments: "No adjustments",
            status: U.statusPill("closed"), action: "View"
          }) +
          row({
            code: "CC-2027-0009", scope: "All materials · blind", when: "Submitted 29 Dec 2026, 09:40 IST",
            loc: "CENTRAL-STORE", locName: "Central Warehouse", progress: "12 of 12 counted",
            variances: "2 variances<br><span class=\"muted\">1 short · 1 excess</span>", adjustments: "2 approved<br><span class=\"muted\">0 pending</span>",
            status: U.statusPill("closed"), action: "View"
          }) +
        "</tbody>" +
      "</table></div>";

    var body =
      U.pageHead(
        "Cycle counts",
        "Physical stock counts create proposed variance adjustments — another inventory user must approve them; stock never posts directly from a count.",
        U.btn("New cycle count", "btn-primary", "plus")
      ) +
      U.invNav("cycle-counts") +
      U.panel("Count sessions", "3 sessions · newest first", table) +
      '<div class="banner banner-info">' + U.icon("info", 14) +
        "<span><strong>Stock never posts directly from a count.</strong> When a count is submitted, every variance becomes a proposed adjustment movement. A different inventory approver reviews it in Inventory → Pending approvals (Flow 01).</span></div>";
    return invPage("cycle-counts", '<span>Inventory</span><span class="sep">/</span><span class="current">Cycle counts</span>', body);
  }

  function countSheetScreen(opts) {
    opts = opts || {};
    function line(name, code, location, qty, unit) {
      return (
        "<tr>" +
          '<td><span class="cell-main">' + name + '</span><span class="cell-sub mono">' + code + " · " + location + "</span></td>" +
          '<td><div style="display:flex;align-items:center;gap:5px"><input type="number" value="' + qty + '" style="width:78px"><span class="muted">' + unit + "</span></div></td>" +
          "<td>" + U.statusPill("counted") + "</td>" +
        "</tr>"
      );
    }
    var lines =
      line("X-Ray Tube Fuse 5A", "MAT-XR-001", "CENTRAL-STORE", "10", "pcs") +
      line("Cooling Fan Assembly", "MAT-XR-014", "CENTRAL-STORE", "8", "pcs") +
      line("Digital Detector Panel", "MAT-DR-003", "CENTRAL-STORE", "0", "pcs") +
      line("Thermal Printer Paper Roll", "MAT-US-021", "CENTRAL-STORE", "11", "roll");

    var body =
      U.pageHead(
        "Cycle count CC-2027-0011",
        "Central Warehouse · Selected materials (4) · Blind count · Started 01 Jan 2027, 11:05 IST",
        U.statusPill("in_progress") + ' <span class="id-chip">Blind count</span>'
      ) +
      U.invNav("cycle-counts") +
      '<div class="banner banner-info">' + U.icon("info", 14) +
        "<span><strong>Blind count is on.</strong> Expected quantities and live variances are hidden while counting. They are revealed after you submit.</span></div>" +
      '<div class="filters" style="margin-bottom:10px">' +
        '<div class="filter-field grow"><div class="input-with-icon">' + U.icon("barcode", 13) + '<input type="search" placeholder="Scan barcode or search code/name, press Enter"></div></div>' +
        '<div class="filters-actions">' + U.btn("Add", "", "plus") + "</div>" +
      "</div>" +
      U.panel(
        "Count lines",
        "4 of 4 counted · 0 remaining",
        '<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact">' +
          "<thead><tr><th>Material</th><th>Counted quantity</th><th>Line status</th></tr></thead>" +
          "<tbody>" + lines + "</tbody>" +
        "</table></div>" +
        '<div class="field-hint" style="margin-top:9px">Counted quantities are saved as you type. Nobody sees a variance until you submit the count.</div>'
      ) +
      '<div class="count-footer">' +
        '<div><strong>All 4 lines counted</strong> <span>· Submitting reveals variances and creates proposed adjustments — stock does not change yet.</span></div>' +
        U.btn("Submit count", "btn-primary", "check") +
      "</div>";
    var modal = opts.modal || "";
    return '<div class="app-wrap">' + invPage("cycle-counts", '<span>Inventory</span><span class="sep">/</span><span class="current">Cycle counts</span><span class="sep">/</span><span class="current">CC-2027-0011</span>', body) + modal + "</div>";
  }

  function countSubmitModal() {
    return (
      '<div class="modal-layer">' +
        '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="cnt-title">' +
          '<div class="modal-head"><span class="modal-icon modal-icon--primary">' + U.icon("check", 15) + "</span>" +
          '<h3 id="cnt-title">Submit this cycle count?</h3></div>' +
          '<div class="modal-body">' +
            "<p><strong>4 lines counted, 0 uncounted.</strong> After submitting, expected quantities and variances become visible.</p>" +
            '<p style="margin-bottom:4px"><strong>2 variances found:</strong></p>' +
            '<table class="table table-compact" style="margin-bottom:6px">' +
              "<thead><tr><th>Material</th><th class=\"num\">Counted</th><th class=\"num\">Expected</th><th class=\"num\">Difference</th><th>Proposed adjustment</th></tr></thead>" +
              "<tbody>" +
                '<tr><td><span class="cell-main">X-Ray Tube Fuse 5A</span><span class="cell-sub mono">MAT-XR-001</span></td><td class="num mono">10 pcs</td><td class="num mono">12 pcs</td><td class="num mono" style="color:var(--red);font-weight:700">−2 pcs</td><td>Adjustment decrease 2 pcs</td></tr>' +
                '<tr><td><span class="cell-main">Thermal Printer Paper Roll</span><span class="cell-sub mono">MAT-US-021</span></td><td class="num mono">11 roll</td><td class="num mono">9 roll</td><td class="num mono" style="color:var(--green);font-weight:700">+2 roll</td><td>Adjustment increase 2 roll</td></tr>' +
              "</tbody>" +
            "</table>" +
            '<p class="field-hint" style="margin-bottom:8px">2 matching lines need no adjustment (Cooling Fan Assembly, Digital Detector Panel).</p>' +
            '<div class="callout callout-warn"><strong>Stock does not change yet</strong><p>Submitting creates 2 proposed adjustment movements. Another inventory approver must approve them before stock changes — they appear in Inventory → Pending approvals (Flow 01).</p></div>' +
            U.pendingBox({
              title: "After submit: waiting with Inventory approval queue",
              stage: "Step 1 of 1 · Another active inventory approver must decide — you cannot approve your own count adjustments",
              rows: [
                ["Submitted", "Creates 2 proposed adjustments (Fuse −2 pcs · Paper +2 roll)"],
                ["Current holder", "Other active inventory approvers · sample Ravi Kulkarni (Inventory user)"],
                ["If approved", "Stock changes and the movement is recorded in the ledger"],
                ["If rejected", "Stock stays unchanged; the reason is shown to you"],
                ["If urgent", "Contact the inventory approver directly and share cycle count CC-2027-0011"]
              ],
              note: "If no other inventory approver is available, the request is flagged No approver available — contact your system admin to add another inventory approver."
            }) +
          "</div>" +
          '<div class="modal-actions">' + U.btn("Cancel") + U.btn("Submit count", "btn-primary", "check") + "</div>" +
        "</div>" +
      "</div>"
    );
  }

  function holdsScreen() {
    var form =
      '<div class="form-section">' +
        '<div class="form-section-title">Reserve stock</div>' +
        '<div class="field"><label>Find material</label><div class="filters" style="margin:0"><div class="filter-field grow"><div class="input-with-icon">' + U.icon("search", 13) + '<input type="search" placeholder="Find a material by code or name"></div></div><div class="filters-actions">' + U.btn("Search") + "</div></div></div>" +
        '<div class="field-row">' +
          field("Material", '<select><option>Ultrasound Probe Gel · MAT-US-014</option><option>X-Ray Tube Fuse 5A · MAT-XR-001</option></select>', "", null, false) +
          field("Location", '<select><option>CENTRAL-STORE · Central Warehouse</option><option>KIT-ROHAN · Rohan’s Field Kit</option></select>', "", null, false) +
        "</div>" +
        '<div class="field-row">' +
          field("Quantity (bottle)", '<input type="number" value="2">', "", null, false) +
          field("Expires at (optional)", '<input type="text" value="08 Jan 2027, 18:00">', "Left blank, the hold expires after 30 days.", null, false) +
        "</div>" +
        '<div class="field-row">' +
          field("Source type", '<input type="text" value="manual">', "", null, false) +
          field("Source note (optional)", '<input type="text" value="Quotation Q-1042">', "e.g. Quotation Q-1042", null, false) +
        "</div>" +
        '<div class="callout"><strong>Hold preview</strong><p>Ultrasound Probe Gel at CENTRAL-STORE: on hand 4 bottle · hold 2 bottle · <strong>available after hold 2 bottle</strong> — on hand does not change.</p></div>' +
        '<div class="decision-actions" style="margin-top:9px">' + U.btn("Create hold", "btn-primary", "lock") + "</div>" +
      "</div>";

    var list =
      '<div class="queue" style="margin:-12px -13px -12px">' +
        '<div class="queue-head queue--holds"><span>Material</span><span>Location</span><span>Qty</span><span>Status</span><span>Action</span></div>' +
        '<div class="queue-row queue--holds">' +
          '<span><span class="queue-title">Alcohol Swab Pack</span><span class="queue-sub mono">MAT-CN-007 · Ticket TKT-2027-0041</span><span class="queue-sub">Active · expires 05 Jan 2027</span></span>' +
          '<span class="mono">CENTRAL-STORE</span>' +
          '<span class="mono">4 box</span>' +
          "<span>" + U.pill("info", "Active", "lock") + "</span>" +
          '<span>' + U.btn("Release hold", "btn-sm") + "</span>" +
        "</div>" +
        '<div class="queue-row queue--holds">' +
          '<span><span class="queue-title">Ultrasound Probe Gel</span><span class="queue-sub mono">MAT-US-014</span><span class="queue-sub">Released 31 Dec 2026 · Job completed</span></span>' +
          '<span class="mono">CENTRAL-STORE</span>' +
          '<span class="mono">1 bottle</span>' +
          "<span>" + U.statusPill("released") + "</span>" +
          '<span class="muted">—</span>' +
        "</div>" +
      "</div>";

    var body =
      U.pageHead(
        "Stock holds",
        "Reserve stock for a job without consuming it. Holds reduce available stock, never on-hand."
      ) +
      U.invNav("holds") +
      U.panel("Create a hold", "Active holds: 2", form) +
      U.panel("Holds", "2 active", list) +
      U.panel("Releasing a hold", "", '<p class="field-hint" style="margin:0">Release makes the reserved quantity available again. A release reason is optional on the real form; released and expired holds stay in history.</p>');
    return invPage("holds", '<span>Inventory</span><span class="sep">/</span><span class="current">Stock holds</span>', body);
  }

  function locationsScreen() {
    var form =
      '<div class="form-section">' +
        '<div class="field-row">' +
          field("Code", '<input type="text" value="VAN-02">', "", null, true) +
          field("Name", '<input type="text" value="Service Van 02">', "", null, true) +
        "</div>" +
        '<div class="field-row">' +
          field("Kind", '<select><option>Van</option><option>Stores</option><option>Engineer</option></select>', "Engineer field appears only when Kind is Engineer.", null, true) +
          field("Warehouse", '<select><option>CENTRAL-STORE · Central Warehouse</option><option>QC-HOLD · Quarantine Store</option></select>', "The stores location this van replenishes from.", null, false) +
        "</div>" +
        '<div class="decision-actions" style="margin-top:4px">' + U.btn("Create location", "btn-primary", "plus") + "</div>" +
      "</div>";

    var table =
      '<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact">' +
        "<thead><tr><th>Location</th><th>Kind</th><th>Linked to / Warehouse</th><th>Status</th><th>Action</th></tr></thead>" +
        "<tbody>" +
          '<tr><td><span class="cell-main">Central Warehouse</span><span class="cell-sub mono">CENTRAL-STORE</span></td><td>Stores</td><td><span class="muted">Main warehouse</span></td><td>' + U.statusPill("active") + '</td><td><span class="muted">—</span></td></tr>' +
          '<tr><td><span class="cell-main">Rohan\'s Field Kit</span><span class="cell-sub mono">KIT-ROHAN</span></td><td>Engineer</td><td>Rohan Mehta</td><td>' + U.statusPill("active") + '</td><td>' + U.btn("Deactivate", "btn-sm") + "</td></tr>" +
          '<tr><td><span class="cell-main">Service Van 01</span><span class="cell-sub mono">VAN-01</span></td><td>Van</td><td>Warehouse: CENTRAL-STORE</td><td>' + U.statusPill("active") + '</td><td>' + U.btn("Deactivate", "btn-sm") + "</td></tr>" +
          '<tr><td><span class="cell-main">Quarantine Store</span><span class="cell-sub mono">QC-HOLD</span></td><td>Stores</td><td><span class="muted">—</span></td><td>' + U.statusPill("active") + '</td><td>' + U.btn("Deactivate", "btn-sm") + "</td></tr>" +
          '<tr><td><span class="cell-main">Old Service Van</span><span class="cell-sub mono">VAN-00</span></td><td>Van</td><td>Warehouse: CENTRAL-STORE</td><td>' + U.statusPill("inactive") + '</td><td>' + U.btn("Activate", "btn-sm") + "</td></tr>" +
        "</tbody>" +
      "</table></div>" +
      '<div class="field-hint" style="margin-top:9px">Deactivation is blocked while stock, pending movements or in-transit transfers exist. History is preserved and a location can be reactivated later.</div>';

    var body =
      U.pageHead(
        "Stock locations",
        "Location master, engineer kits and the live availability projection."
      ) +
      U.invNav("locations") +
      U.panel("Add a location", "", form) +
      U.panel("Location master", "5 locations", table) +
      U.panel("Availability projection", "", '<p class="field-hint" style="margin:0">The Availability section below the location master shows the live stock projection for each location. Location changes never delete stock history.</p>');
    return invPage("locations", '<span>Inventory</span><span class="sep">/</span><span class="current">Stock locations</span>', body);
  }

  function stockMovementScreen() {
    var main =
      U.panel(
        "Choose material",
        "Active materials only",
        '<div class="filters" style="margin-bottom:8px">' +
          '<div class="filter-field grow"><div class="input-with-icon">' + U.icon("barcode", 13) + '<input type="search" placeholder="Scan barcode or search code, name or part number"></div></div>' +
          '<div class="filters-actions">' + U.btn("Search", "btn-primary") + "</div>" +
        "</div>" +
        '<div class="selected-card">' + U.icon("package", 16) + "<div><strong>X-Ray Tube Fuse 5A</strong><span>MAT-XR-001 · pcs · Spares · Default location CENTRAL-STORE</span></div><span class=\"inline-link\" style=\"margin-left:auto\">Change</span></div>"
      ) +
      U.panel(
        "Stock movement",
        "",
        '<div class="field"><label>Movement kind</label>' +
          '<div class="radio-cards">' +
            '<div class="radio-card"><strong>Opening stock</strong>Posts immediately<br>once per material &amp; location</div>' +
            '<div class="radio-card"><strong>Adjustment increase</strong>Proposed · needs<br>another approver</div>' +
            '<div class="radio-card active"><strong>Adjustment decrease</strong>Proposed · needs<br>another approver</div>' +
          "</div>" +
          '<span class="field-hint">Adjustments always create a proposed movement. Stock changes only after a different inventory approver approves it; you cannot approve your own proposal.</span>' +
        "</div>" +
        '<div class="field-row">' +
          field("Location", '<select><option>CENTRAL-STORE · Central Warehouse · Stores</option><option>KIT-ROHAN · Rohan’s Field Kit · Engineer</option><option>VAN-01 · Service Van 01 · Van</option></select>', "", null, true) +
          field("Quantity (pcs)", '<input type="number" value="3">', "", null, true) +
        "</div>" +
        '<div class="field-row">' +
          field("Condition", '<select><option>Used</option><option>New</option><option>Damaged</option></select>', "", null, false) +
          field("Part serial", '<input type="text" placeholder="Optional">', "Adjustments may cover a bulk quantity; enter a serial only when one applies.", null, false) +
        "</div>" +
        field("Reason", '<textarea rows="2">3 fuses found damaged during stock check.</textarea>', "Required so the approver and audit record know why stock is being adjusted.", null, true) +
        '<div class="decision-actions">' + U.btn("Submit adjustment for approval", "btn-primary", "check") + U.btn("Cancel") + "</div>"
      );

    var side =
      '<div class="side-sticky">' +
      U.panel(
        "Impact preview",
        "Proposed only — stock not changed yet",
        '<div class="impact-flow">' +
          '<div class="impact-cell"><span class="impact-label">On hand</span><span class="impact-val">32 pcs</span></div>' +
          '<span class="impact-arrow">' + U.icon("arrowRight", 15) + "</span>" +
          '<div class="impact-cell impact-cell--move"><span class="impact-label">Adjustment</span><span class="impact-val">−3 pcs</span></div>' +
          '<span class="impact-arrow">' + U.icon("arrowRight", 15) + "</span>" +
          '<div class="impact-cell impact-cell--projected"><span class="impact-label">After approval</span><span class="impact-val">29 pcs</span></div>' +
        "</div>" +
        U.kv([
          ["Material", "X-Ray Tube Fuse 5A"],
          ["Location", "CENTRAL-STORE · Central Warehouse"],
          ["Movement kind", "Adjustment decrease (proposed)"],
          ["Minimum level", '<span class="mono">5 pcs</span>'],
          ["Status after approval", U.statusPill("in_stock")]
        ], "two-col kv-small") +
        U.pendingBox({
          title: "After submit: waiting with Inventory approval queue",
          stage: "Step 1 of 1 · Another active inventory approver must decide — you cannot approve your own request",
          rows: [
            ["Submitted", "Creates proposed adjustment decrease · Fuse 5A · −3 pcs"],
            ["Current holder", "Other active inventory approvers · sample Ravi Kulkarni (Inventory user)"],
            ["If approved", "Stock changes 32 pcs → 29 pcs and ledger updates"],
            ["If rejected", "Stock stays unchanged; the reason is shown to you"],
            ["If urgent", "Contact the inventory approver directly and share this movement with them"]
          ],
          note: "No approver yet? If no other active inventory approver exists, the request is flagged No approver available and you should contact your system admin — stock will not change until someone can approve it."
        })
      ) +
      "</div>";

    var body =
      U.pageHead(
        "Record stock movement",
        "Opening stock posts immediately once per material and location. Adjustments are proposed for a second inventory approver.",
        U.btn("Cancel")
      ) +
      U.invNav("inventory") +
      '<div class="form-layout"><div>' + main + "</div>" + side + "</div>";
    return invPage("inventory", '<span>Inventory</span><span class="sep">/</span><span class="current">Record stock movement</span>', body);
  }

  function approvalSheet() {
    var checks = [
      "<strong>Stock overview:</strong> priority cards, summary cards, plain-language metric definitions and a readable stock table with labelled Proposed/Held/Reorder numbers.",
      "<strong>Materials master:</strong> search/scan, category and status filters, stock + pricing + active status in one row; sectioned Add material form with a live summary.",
      "<strong>Supplier receipts:</strong> guided steps, receipt impact preview, immediate posting note, clear success message with new balance, and protection against editing posted entries.",
      "<strong>Stock transfers:</strong> clear list with route/status/items; dispatch summary and final confirmation listing source stock after dispatch.",
      "<strong>Cycle counts:</strong> blind count sheet with no expected values shown, then a variance summary before submit; proposed adjustments wait for another approver (Flow 01).",
      "<strong>Holds, locations &amp; movements:</strong> hold preview shows available after hold; location deactivation rules explained; adjustment preview explains that stock changes only after approval.",
      "<strong>Where is it pending (new):</strong> cycle-count and adjustment submit screens show an after-submit card: waiting with the Inventory approval queue, Step 1 of 1, that the submitter cannot approve their own request, sample approver, what happens if approved/rejected and who to contact if urgent.",
      "<strong>No approver available (existing backend flag):</strong> if no other active inventory approver exists, the request is flagged No approver available and the user is told to contact the system admin — stock will not change until someone can approve. UX rule (A24): named approver + role when available, otherwise role queue."
    ];
    return (
      '<div class="site-page">' +
      '<div class="approval-sheet">' +
        '<div class="approval-hero">' +
          '<span class="eyebrow">Flow 02 · Inventory — stock overview &amp; operations</span>' +
          "<h1>Approval summary — Inventory operations</h1>" +
          "<p>Please confirm these design decisions for Priya Nair (Inventory user). Flow 01 (Materials) already covers the pending queue, movement detail, stock impact and approve/reject/override decisions these screens feed into.</p>" +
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
                '<div class="decision-row"><strong>Status labels &amp; colours (D1)</strong><span>Mockup shows In progress as info/blue (UX recommendation), Dispatched as amber, Received/Posted as green, Cancelled/Released as neutral. Confirm after the Materials decision.</span></div>' +
                '<div class="decision-row"><strong>Inventory tabs</strong><span>Existing inventory links grouped into tabs (Inventory, Materials, Supplier receipts, Stock transfers, Cycle counts, Stock locations, Stock holds). No new routes. Confirm.</span></div>' +
                '<div class="decision-row"><strong>Receipt impact &amp; movement preview panels</strong><span>Added next to forms using existing availability data so users see before → after before saving. Confirm.</span></div>' +
                '<div class="decision-row"><strong>Terminology</strong><span>“On hand”, “Available”, “Proposed”, “Held”, “Reorder”, “Posted”, “Adjustment decrease/increase”. Confirm wording.</span></div>' +
                '<div class="decision-row"><strong>Pending approver display (A24 — UX decided)</strong><span>UX rule: show the named approver and role when the system knows an assigned or eligible approver; otherwise show the role queue. Never show a bare “Pending”. Dev team decides how to supply and map the approver data.</span></div>' +
              "</div>" +
              '<div class="approval-card">' +
                '<h3>' + U.icon("info", 13) + " Scope check</h3>" +
                '<p class="field-hint" style="margin:0">Inventory user journey. Stock never posts directly from a cycle count; posted receipts/opening stock are not edited or deleted; adjustments and variances need a different approver. No API, validation or permission changes.</p>' +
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
            '<div class="print-note">' + U.icon("printer", 12) + " Use Print / Save PDF to share this page with your comments. Feedback can also be recorded in flow-02-inventory-operations/feedback.md.</div>" +
          "</div>" +
        "</div>" +
      "</div>" +
      "</div>"
    );
  }

  /* ------------------------------- Flow ------------------------------- */

  window.ANITA_FLOW = {
    id: "flow-02-inventory",
    shortTitle: "Inventory — stock overview & operations",
    title: "Flow 02 — Inventory: stock overview & operations",
    persona: "priya",
    personasNote: "SAMPLE DATA: Central Warehouse, Rohan's Field Kit, MAT-XR-001 and related materials — design mockup only, nothing is saved.",
    steps: [
      {
        id: "cover",
        shortTitle: "Overview",
        title: "Inventory — stock overview & operations",
        route: "Flow overview",
        chapter: "Overview",
        persona: "priya",
        screen: coverScreen(),
        see: "A one-page map of the Inventory journey: stock overview, materials master, supplier receipts, stock transfers, cycle counts, holds, locations and stock movements.",
        do: "Read the journey and the design points at the bottom. Then press Next to start with the stock overview.",
        next: "Step 2 shows the Inventory landing page focused on Stock on hand and low-stock signals.",
        why: "Stakeholders can see how day-to-day stock work fits together before reviewing each screen.",
        ask: "Does this cover the Inventory operations you expect? Anything missing or out of scope?",
        tech: "Web flow mapped to existing routes /inventory, /inventory/materials, /inventory/receipts, /inventory/transfers, /inventory/cycle-counts, /inventory/locations, /inventory/holds and /inventory/new. No new routes."
      },
      {
        id: "stock",
        shortTitle: "Stock overview",
        title: "Stock on hand — know what you have and what is low",
        route: "/inventory#stock-on-hand",
        chapter: "Stock overview",
        persona: "priya",
        screen: stockOverviewScreen(),
        see: [
          "A focused <strong>Stock on hand</strong> section (below the page header and inventory tabs) with the primary <strong>Record stock movement</strong> action top-right.",
          "Stock on hand filters: material search, location, status and stock view; primary <strong>Apply stock filters</strong>.",
          "Six summary cards: Below minimum 3, Out of stock 1, Below threshold only 2, In stock 3, No minimum set 1, Reorder total 6.",
          "A collapsible <strong>How to read stock metrics</strong> guide (click to expand plain definitions of On hand, Available, Proposed, Held and Reorder), then the stock ledger table with On hand, Available / Min, Proposed, Held, Reorder, Status and Last movement."
        ],
        do: "Scan the summary cards for low-stock counts. Filter by location/status or search a material. Read across a row to understand exactly how much is on hand, available and reserved.",
        next: "Step 3 opens the Materials master, where each material’s identity, pricing and thresholds live.",
        why: "Stock figures can be confusing when several movements are pending. Plain definitions and labelled columns let the team trust the numbers and act on low stock quickly.",
        changed: "Summary cards, filters and metric definitions use existing availability data. Proposed/Held/Reorder values are labelled clearly in the table, low-stock rows are gently highlighted, and status badges always pair an icon with text.",
        ask: "Are the stock metrics and low-stock summary easy to understand without finance training?",
        tech: "Grounded in dashboard/app/(app)/inventory/page.tsx and /v1/inventory/availability, /v1/inventory/stock-summary. Availability statuses: out_of_stock, below_minimum, in_stock, no_minimum_set. Visual polish only."
      },
      {
        id: "materials",
        shortTitle: "Materials list",
        title: "Materials master — find, scan and see status at a glance",
        route: "/inventory/materials",
        chapter: "Materials master",
        persona: "priya",
        screen: materialsListScreen(),
        see: [
          "Page title <strong>Materials</strong> with <strong>Add material</strong> as the primary action.",
          "Search box with barcode-scanner hint, category filter, and quick filters for stock status and active/inactive.",
          "Each row shows the material name, code, category, part number, stock on hand and available/minimum, sale price incl. GST & HSN, stock status and active status, with View / Edit actions."
        ],
        do: "Search by name/code or scan a barcode, filter to what you need, then open View or Edit. Use Add material to create a new part.",
        next: "Step 4 opens the Add material form with a live summary of what is being entered.",
        why: "Material master is the source of truth for stock, pricing and thresholds; staff can spot out-of-stock or inactive items without opening every record.",
        changed: "Stock status, minimum level and pricing are visible directly in each row, status pills pair icon + text, and filters for stock status and active state are presented as clear chips. All existing fields and actions are preserved.",
        tech: "Grounded in /inventory/materials (materials/page.tsx): existing search, category, stock-status and active filters. Query is client-side on loaded page in current code; no new API."
      },
      {
        id: "material-form",
        shortTitle: "Material form",
        title: "Add material — clear sections and a live summary",
        route: "/inventory/materials/new",
        chapter: "Materials master",
        persona: "priya",
        screen: materialFormScreen(),
        see: [
          "Four clear form sections: <strong>Identity</strong>, <strong>Pricing &amp; tax</strong>, <strong>Stock rules</strong> and <strong>Description &amp; image</strong>.",
          "Required fields marked with *; hints explain what a field is used for (code cannot change, minimum level triggers low-stock flag, cost price is internal).",
          "A sticky <strong>Material summary</strong> panel shows name, code, category/unit, price incl. tax, minimum level and default location, with Save material / Cancel."
        ],
        do: "Fill fields section by section. Errors appear inline under the field and the first invalid field receives focus; the summary updates as you type.",
        next: "After saving, the material joins the master and the user can record opening stock or an adjustment from the material page.",
        why: "Long material forms are easier to complete when grouped by meaning, with the price/tax consequence visible and no hidden required fields.",
        changed: "Existing fields are grouped into four labelled sections; hints are plain language; a live summary shows the price including tax and threshold effect. No new fields or validation rules.",
        ask: "Are the four sections and the live summary the right grouping for material creation?",
        tech: "/inventory/materials/new; MaterialForm.tsx sections already exist (Identity, Pricing & tax, Stock rules, Description & image). Price incl. tax preview derives from existing sale price + GST fields; server validation unchanged."
      },
      {
        id: "receipt",
        shortTitle: "Supplier receipt",
        title: "Record a supplier receipt — and see the stock impact before saving",
        route: "/inventory/receipts",
        chapter: "Supplier receipts",
        persona: "priya",
        screen: receiptFormScreen(),
        see: [
          "Three-step guide: <strong>1. Find material</strong> (done) → <strong>2. Supplier + GRN/invoice</strong> (current) → <strong>3. Check impact &amp; save</strong>.",
          "Form sections: Material &amp; location (selected material, location, optional serial), Quantity, Supplier &amp; document reference (supplier, GRN, invoice) and Optional details (invoice date, GRN line, received cost, note).",
          "Right: <strong>Receipt impact</strong> preview showing on hand 12 → 32 pcs and available after posting 30 pcs, plus a reminder that posted receipts are protected."
        ],
        do: "Check the selected material and location, enter quantity and supplier/GRN details, review the before → after preview, then Save receipt (or Save & add another).",
        next: "Step 6 shows the posted result: success message with the new balance, the recorded receipt row and updated stock.",
        why: "Receipts post stock immediately without approval, so showing the stock impact before saving prevents costly entry mistakes.",
        changed: "The existing 3-step guide is kept and made prominent; a live receipt impact panel explains the before → after balance; the protection rule (no editing/deleting posted entries) is shown before saving.",
        tech: "/inventory/receipts; SupplierReceiptForm fields unchanged. Preview uses existing availability for material+location; server posts receipt immediately. No API change."
      },
      {
        id: "receipt-posted",
        shortTitle: "Receipt posted",
        title: "Receipt posted — new balance is clear",
        route: "/inventory/receipts?received=1",
        chapter: "Supplier receipts",
        persona: "priya",
        screen: receiptPostedScreen(),
        see: [
          "Green success banner naming supplier, GRN, material, quantity, location and new balance: on hand 32 pcs, available 30 pcs.",
          "Stock after receipt panel shows 12 → 32 pcs, pending outgoing 2 pcs, available 30 pcs and status In stock.",
          "Recorded receipts list shows the new row highlighted at the top with Posted status; earlier receipts remain below."
        ],
        do: "Confirm the new balance is right. Continue with Record another receipt, View inventory or View material — or record a correction as an adjustment if something was wrong.",
        next: "The receipt is in the movement ledger and the updated on-hand figure is visible on the stock overview (Step 2).",
        why: "Staff get immediate confirmation of what changed, and a posted entry cannot be silently edited — corrections stay traceable.",
        changed: "Success feedback uses the existing receipt confirmation data and explains the new balance; the stock-after panel summarises the effect; correction path is explained in plain language.",
        tech: "/inventory/receipts?received=1; confirmation banner from saved receipt + availability; Posted entries protected; corrections are proposed adjustments via /inventory/new?kind=adjustment_decrease."
      },
      {
        id: "transfers",
        shortTitle: "Transfers list",
        title: "Stock transfers — see what is moving and where",
        route: "/inventory/transfers",
        chapter: "Stock transfers",
        persona: "priya",
        screen: transfersListScreen(),
        see: [
          "Page title <strong>Stock transfers</strong> with primary action <strong>New stock transfer</strong>.",
          "Status filters All / Dispatched / Received / Cancelled.",
          "Each transfer row shows code, route (source → destination), status pill, items and counts, and latest update with who and when."
        ],
        do: "Scan in-transit transfers (Dispatched) or open a row to receive or cancel a transfer. Use New stock transfer to move stock to a van or engineer kit.",
        next: "Step 8 opens the new transfer form with source, destination and item lines.",
        why: "Stock can be in transit between warehouse, vans and kits; a clear status list prevents duplicate transfers and lost stock.",
        changed: "Route, status, item summary and latest update are aligned in a readable row layout; status pills now include icons; the New stock transfer action is clearly primary.",
        tech: "/inventory/transfers; existing transfers list and TransferWizard routes. Transfer statuses: created, dispatched, received, cancelled. No API change."
      },
      {
        id: "transfer-new",
        shortTitle: "New transfer",
        title: "New stock transfer — pick route, items and review before dispatch",
        route: "/inventory/transfers/new",
        chapter: "Stock transfers",
        persona: "priya",
        screen: newTransferScreen({}),
        see: [
          "Sections: <strong>1 Source &amp; destination</strong>, <strong>2 Items to move</strong> (search + item lines with quantity/condition), <strong>3 Reason (optional)</strong>.",
          "Right: <strong>Dispatch summary</strong> showing route, items and source stock after dispatch (X-Ray Tube Fuse 5A 32 → 30 pcs, Alcohol Swab Pack 40 → 39 box).",
          "A warning explains that dispatch removes stock from the source immediately and cannot be undone."
        ],
        do: "Choose source and destination, add material lines and quantities, check the dispatch summary, then press Dispatch transfer to open the final confirmation dialog.",
        next: "Step 9 shows the confirmation dialog listing route, items, totals and stock remaining at the source.",
        why: "Stock moves are hard to reverse; showing the source stock after dispatch prevents over-sending and accidental transfers.",
        changed: "The form is grouped into three numbered sections; the summary sidebar shows item totals and source-after-dispatch values before any stock changes; the dispatch warning is visible before clicking.",
        ask: "Is the dispatch summary clear enough to prevent mistakes?",
        tech: "/inventory/transfers/new; TransferWizard logic and validation unchanged. Preview values come from existing source-after-dispatch preview. No API change."
      },
      {
        id: "transfer-confirm",
        shortTitle: "Dispatch confirm",
        title: "Confirm dispatch — final check before stock leaves",
        route: "/inventory/transfers/new",
        chapter: "Stock transfers",
        persona: "priya",
        screen: newTransferScreen({ modal: dispatchModal() }),
        see: "A confirmation dialog titled “Dispatch this stock transfer?” with From, To, items, totals by unit and source stock after dispatch.",
        do: "Priya checks the summary and chooses <strong>Confirm dispatch</strong>, or Cancel to return to the form with everything kept.",
        next: "The transfer becomes Dispatched; stock leaves CENTRAL-STORE and shows as in transit until KIT-ROHAN marks it received.",
        why: "A final plain-language summary protects against sending the wrong material or quantity to a van or engineer kit.",
        changed: "Existing dispatch confirmation dialog is kept and made clearer with route, item totals and source-after-dispatch lines. No change to dispatch rules.",
        ask: "Does this confirmation give enough detail before an irreversible dispatch?",
        tech: "Existing TransferWizard confirmation dialog. Dispatch removes stock at source immediately; receive happens on transfer detail. No API change."
      },
      {
        id: "counts",
        shortTitle: "Cycle counts",
        title: "Cycle counts — count physically, adjust through approval",
        route: "/inventory/cycle-counts",
        chapter: "Cycle counts",
        persona: "priya",
        screen: cycleCountsListScreen(),
        see: [
          "Page title <strong>Cycle counts</strong> with subtitle explaining that counts create proposed adjustments and stock never posts directly.",
          "Sessions table: Count (scope, blind/visible, dates), Location, Progress, Variances, Adjustments, Status, Action.",
          "In-progress count CC-2027-0011 shows variances hidden until submit; closed counts show variances and adjustment outcomes."
        ],
        do: "Continue an in-progress count or start a new cycle count. Review closed sessions to see how many variances became adjustments.",
        next: "Step 11 opens the in-progress blind count sheet for CC-2027-0011.",
        why: "Regular physical counts catch shrinkage and errors; separating the count from stock posting prevents one person from changing stock unchecked.",
        changed: "Status pills include icons; progress, variances and adjustment outcomes are clearly separated; the rule that stock never posts directly from a count is visible on the page, not only in help docs.",
        tech: "/inventory/cycle-counts; existing table columns from cycle-counts/page.tsx: Count, Location, Progress, Variances, Adjustments, Status, Created/submitted, Action. No API change."
      },
      {
        id: "count-sheet",
        shortTitle: "Blind count",
        title: "Blind count sheet — enter only what you physically count",
        route: "/inventory/cycle-counts/CC-2027-0011",
        chapter: "Cycle counts",
        persona: "priya",
        screen: countSheetScreen({}),
        see: [
          "Header: CC-2027-0011 · Central Warehouse · Selected materials (4) · Blind count.",
          "A blue banner confirms blind count is on: expected quantities and live variances are hidden until submit.",
          "Scan/search bar, then count lines for 4 materials with counted quantity inputs; all 4 show Counted status.",
          "Footer bar: “All 4 lines counted” with primary <strong>Submit count</strong> and a reminder that stock does not change yet."
        ],
        do: "Scan or search each material and enter the physical count. Counts save as you type. When every line is counted, press Submit count.",
        next: "Step 12 shows the variance confirmation dialog: 2 variances found and the adjustments that will be proposed.",
        why: "Blind counts protect accuracy — counters cannot simply copy the system quantity. Showing what will happen before submit builds trust.",
        changed: "Clear blind-count banner, line status pills with icons, scan/search at the top, and a sticky count footer that states all lines are counted and stock will not change yet. Existing CycleCountSheet logic unchanged.",
        tech: "/inventory/cycle-counts/[id]; CycleCountSheet.tsx blind_count behaviour. Counted quantities saved per line; submit reveals variances; stock never posts directly."
      },
      {
        id: "count-submit",
        shortTitle: "Submit count",
        title: "Submit count — see variances before proposing adjustments",
        route: "/inventory/cycle-counts/CC-2027-0011",
        chapter: "Cycle counts",
        persona: "priya",
        screen: countSheetScreen({ modal: countSubmitModal() }),
        see: [
          "A confirmation dialog: “Submit this cycle count?” with 4 lines counted, 0 uncounted.",
          "Variance table: X-Ray Tube Fuse 5A counted 10 vs expected 12 (−2 pcs) → proposes Adjustment decrease 2 pcs; Thermal Printer Paper Roll counted 11 vs expected 9 (+2 roll) → proposes Adjustment increase 2 roll.",
          "A warning explains stock does not change yet: 2 proposed adjustments go to another inventory approver in Pending approvals (Flow 01).",
          "After-submit card names where the request goes: waiting with the Inventory approval queue · Step 1 of 1 · you cannot approve your own request · sample approver · what happens if approved or rejected · contact hint · no-approver-available warning."
        ],
        do: "Priya reviews the variances and chooses <strong>Submit count</strong> (or Cancel to adjust a count). After submit, the session shows submitted status and links to the proposed adjustments.",
        next: "The proposed adjustment movements appear in Inventory → Pending approvals (Flow 01) for a different inventory approver to approve or reject. Only then does stock change.",
        why: "The person counting never approves their own variance; showing the variance summary makes the consequence clear before submitting.",
        changed: "Variance summary before submit is presented as a clean table with counted, expected, difference and proposed adjustment; the second-approver rule and link to Flow 01 are explained in the dialog, plus where-it-is-pending card and no-approver-available warning.",
        ask: "Is the variance summary clear enough for the counter to trust what will be proposed?",
        tech: "Existing cycle count submit confirmation; variance lines computed from counted_quantity − expected_quantity; creates proposed adjustment transactions requiring a different inventory approver (same rules as Flow 01)."
      },
      {
        id: "holds",
        shortTitle: "Stock holds",
        title: "Stock holds — reserve stock without consuming it",
        route: "/inventory/holds",
        chapter: "Holds & locations",
        persona: "priya",
        screen: holdsScreen(),
        see: [
          "Create a hold form (search material, Material, Location, Quantity, Expires at optional with 30-day default, Source type, Source note) with a hold preview showing available after hold.",
          "Holds list with material, location, quantity, status and action; active holds offer Release hold; released holds stay in history.",
          "Preview example: Ultrasound Probe Gel at CENTRAL-STORE — on hand 4 bottle, hold 2 bottle, available after hold 2 bottle. On hand does not change."
        ],
        do: "Search and pick a material and location, enter quantity and optional expiry/source, check the preview, then Create hold. Release a hold when the job no longer needs the reservation.",
        next: "Available stock drops immediately by the held quantity while on hand stays the same; other users see the reduced availability.",
        why: "Holds stop the same stock being promised twice without taking it out of stock; clear before/after prevents over-reserving.",
        changed: "Hold preview shows On hand / Hold / Available after hold in plain language; status pills include icons; release rule and expiry default (30 days) are explained next to the fields.",
        tech: "/inventory/holds; fields and rules from holds/page.tsx: active holds reduce available, never on-hand; blank expiry = 30 days; release keeps history. No API change."
      },
      {
        id: "locations",
        shortTitle: "Locations",
        title: "Stock locations — manage warehouses, vans and engineer kits safely",
        route: "/inventory/locations",
        chapter: "Holds & locations",
        persona: "priya",
        screen: locationsScreen(),
        see: [
          "Add a location form — Code, Name, Kind (Stores / Van / Engineer), Warehouse — with Create location.",
          "Location master table below showing location name/code, kind, linked engineer or warehouse, Active/Inactive status and Deactivate/Activate action.",
          "A note explains deactivation is blocked while stock, pending movements or in-transit transfers exist, and history is preserved."
        ],
        do: "Add a new location or deactivate/reactivate an existing one. Deactivation asks for confirmation and explains what will be hidden from pickers.",
        next: "Inactive locations disappear from pickers and new stock movements but keep all history; they can be reactivated later.",
        why: "Locations define where stock lives; protecting them from accidental deactivation avoids losing visibility of stock or breaking in-transit transfers.",
        changed: "Status pills (icon + text), clear linked-to column, and the deactivation safety rule shown in the panel instead of only in a confirmation dialog. Existing fields and actions preserved.",
        ask: "Is the deactivation rule clear before an administrator clicks Deactivate?",
        tech: "/inventory/locations; LocationCreateForm fields: code, name, kind (stores/van/engineer), engineer/warehouse conditional fields. Deactivation blocked by backend when stock/pending/in-transit exists."
      },
      {
        id: "stock-movement",
        shortTitle: "Stock movement",
        title: "Record stock movement — opening stock or a second-approved adjustment",
        route: "/inventory/new",
        chapter: "Stock movements",
        persona: "priya",
        screen: stockMovementScreen(),
        see: [
          "Top: Choose material (search/scan; selected material card).",
          "Stock movement form: movement kind cards (Opening stock posts immediately; Adjustment increase/decrease are proposed), location, quantity, condition, optional serial, required reason.",
          "Right: Impact preview — On hand 32 pcs → Adjustment −3 pcs → After approval 29 pcs — followed by an after-submit card: waiting with Inventory approval queue · Step 1 of 1 · you cannot approve your own request · sample approver · what happens if approved or rejected · contact hint and no-approver warning."
        ],
        do: "Select the movement kind (here Adjustment decrease), enter quantity and reason, check the impact preview, then Submit adjustment for approval.",
        next: "The adjustment appears in Inventory → Pending approvals (Flow 01) for a different inventory approver. Opening stock, by contrast, posts immediately once per material and location.",
        why: "Opening stock is a one-time direct post; corrections must go through a second approver so stock changes are checked and audited.",
        changed: "Movement kinds are clear radio cards with what happens after saving; the impact preview shows before → after and says stock is unchanged until approved; after-submit card names who holds the request and the no-approver case; reason is marked required.",
        ask: "Is it obvious which movement kinds post immediately and which need another approver?",
        tech: "/inventory/new; StockMovementForm: opening posts once per material+location; adjustments create proposed movements requiring a different inventory approver; impact preview derives projected stock from availability + signed quantity. No API change."
      },
      {
        id: "approval",
        shortTitle: "Approval",
        title: "Approval summary & questions — Inventory",
        route: "Approval summary",
        chapter: "Approve the flow",
        persona: "priya",
        screen: approvalSheet(),
        see: "A printable summary of the six inventory design points and the product decisions still needed from the Product Owner.",
        do: "Use Print / Save PDF or add comments in flow-02-inventory-operations/feedback.md. Confirm decisions so we can lock Flow 02 alongside Flow 01.",
        next: "Once both Materials (Flow 01) and Inventory (Flow 02) are approved, these shared components and patterns will be used for the remaining flows one by one.",
        why: "Approving mockups first avoids rework, aligns technical and non-technical stakeholders, and gives implementation a clear target.",
        ask: "Do you approve Flow 02 as shown, or what should change before implementation?",
        tech: "No implementation until PO and stakeholder sign-off. Pending PO decisions: D1 status tones/names (In progress info vs warning), inventory tabs, preview panels, terminology."
      }
    ]
  };
})();

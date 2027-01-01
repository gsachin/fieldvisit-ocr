/* Flow 12 — Stock transfers & cycle count setup (clickable mockup). SAMPLE DATA only. */
(function () {
  "use strict";
  var U = window.MockUI;

  function invPage(active, crumb, body) {
    return U.webApp({ role: "inventory_user", persona: "priya", active: active, crumb: crumb, body: body });
  }
  function crumbs(path) {
    return path.split(" / ").map(function (p, i, arr) { return i === arr.length - 1 ? '<span class="current">' + p + "</span>" : "<span>" + p + "</span>"; }).join('<span class="sep">/</span>');
  }
  function field(label, control, hint, req, opt) {
    return '<div class="field"><label>' + label + (req ? ' <span class="req">*</span>' : "") + (opt ? ' <span class="opt">' + opt + "</span>" : "") + "</label>" + control + (hint ? '<span class="field-hint">' + hint + "</span>" : "") + "</div>";
  }

  function coverScreen() {
    return `<div class="site-page"><div class="cover">
      <div class="cover-top"><span class="eyebrow">Flow 12 · Stock transfers &amp; cycle count setup</span>
        <h1>Move stock safely and start a count with the right scope</h1>
        <p class="cover-sub">How Priya Nair (Inventory user) receives a dispatched transfer, cancels one before receipt with a required reason, sees exactly where stock returned, and sets up a new blind cycle count at one location.</p>
        <div class="cover-personas">
          <div class="cover-persona">${U.avatar("priya")}<div><strong>Priya Nair</strong><span>Inventory user · transfers &amp; counts</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.icon("transfer", 18)}<div><strong>Transfers</strong><span>Source → in transit → destination</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.icon("cycle", 18)}<div><strong>Cycle counts</strong><span>Location + scope + blind setting</span></div></div>
        </div></div>
      <div class="cover-body">
        <div class="cover-section-label">The document lifecycles you are approving</div>
        <div class="journey-grid">
          <div class="journey-card"><span class="j-num">1</span><h3>Transfer list</h3><p>Existing list with route, status and age; open a dispatched transfer.</p></div>
          <div class="journey-card"><span class="j-num">2</span><h3>Transfer detail</h3><p>Facts, status timeline, lines, history, Receive transfer and Cancel transfer panels.</p></div>
          <div class="journey-card"><span class="j-num">3</span><h3>Receive</h3><p>Confirm receipt adds all lines to destination stock and clears in-transit; mismatch? cancel before receipt.</p></div>
          <div class="journey-card"><span class="j-num">4</span><h3>Cancel with reason</h3><p>Required cancellation reason; in-transit stock and serials return to source; transfer marked Cancelled.</p></div>
          <div class="journey-card"><span class="j-num">5</span><h3>Cycle count setup</h3><p>One active location, scope all/category/materials, blind setting; expected stock snapshotted at start.</p></div>
          <div class="journey-card"><span class="j-num">6</span><h3>Handoff to count sheet</h3><p>Start count opens blind sheet; variances become proposed adjustments needing another approver (Flows 02/01).</p></div>
        </div>
        <div class="cover-foot"><div><h4>What you are approving</h4><ul class="cover-list">
          <li>Transfer detail: status timeline, lines, history, Receive transfer (dispatched) and Cancel transfer with required reason; stock outcomes explained before confirmation.</li>
          <li>Cancel returns in-transit stock and serials to the source location; receive adds lines to the destination and clears in-transit.</li>
          <li>Cycle count setup: Location, Scope (All / Category / Materials), Blind count setting (only System admin can turn blind off), locked recount rules.</li>
          <li>Existing permissions, validations and APIs preserved; no direct stock edits.</li>
        </ul></div>
        <div class="cover-note"><span class="sample-tag">Sample data</span><br><br>Person: Priya Nair (Inventory user) · TR-2027-0008 CENTRAL-STORE → KIT-ROHAN · new count at CENTRAL-STORE, Spares.<br><br>Design mockup only — nothing is saved or connected to the live app.</div></div>
      </div>
    </div></div>`;
  }

  function transfersListScreen() {
    var rows = [
      ["TR-2027-0008", "01 Jan 2027, 09:05 IST", "CENTRAL-STORE → KIT-ROHAN", "Stores → Engineer kit", "dispatched", "Dispatched", "2 lines · 2 pcs"],
      ["TR-2027-0007", "31 Dec 2026, 17:25 IST", "CENTRAL-STORE → VAN-01", "Stores → Van", "dispatched", "Dispatched", "1 line · 4 pcs"],
      ["TR-2027-0006", "30 Dec 2026, 11:50 IST", "CENTRAL-STORE → KIT-ROHAN", "Stores → Engineer kit", "received", "Received", "2 lines · 3 pcs"],
      ["TR-2027-0005", "29 Dec 2026, 14:50 IST", "VAN-01 → CENTRAL-STORE", "Van → Stores", "cancelled", "Cancelled", "1 line · 1 pc"]
    ].map(function (r, i) {
      return `<tr class="${i === 0 ? "row-focus" : ""}"><td class="mono">${r[0]}</td><td>${r[1]}</td><td><span class="cell-main">${r[2]}</span><span class="cell-sub">${r[3]}</span></td><td>${r[6]}</td><td>${U.pill(r[4] === "dispatched" ? "warning" : r[4] === "received" ? "success" : "neutral", r[5], r[4] === "dispatched" ? "clock" : r[4] === "received" ? "check" : "x")}</td><td><span class="inline-link">Open</span></td></tr>`;
    }).join("");
    var body = `
      ${U.pageHead("Stock transfers", "Move stock between warehouses, vans and engineer kits. Dispatch removes from source; receipt adds at destination.", U.btn("New transfer", "btn-primary", "plus"))}
      ${U.invNav("transfers")}
      ${U.panel("Transfers", "12 transfers · 2 dispatched in transit", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact"><thead><tr><th>Transfer</th><th>Created</th><th>Route</th><th>Items</th><th>Status</th><th>Action</th></tr></thead><tbody>${rows}</tbody></table></div>`)}`;
    return invPage("transfers", crumbs("Inventory / Stock transfers"), body);
  }

  function transferDetailScreen(opts) {
    opts = opts || {};
    var isReceived = !!opts.received;
    var isCancelled = !!opts.cancelled;
    var isPendingCancel = !!opts.pendingCancel;
    var isTarget7 = isCancelled || isPendingCancel;
    var statusLabel = isReceived ? "Received" : isCancelled ? "Cancelled" : "Dispatched";
    var statusTone = isReceived ? "success" : isCancelled ? "neutral" : "warning";
    var statusIcon = isReceived ? "check" : isCancelled ? "x" : "clock";
    var banner = isReceived
      ? `<div class="banner banner-ok">${U.icon("check", 14)}<span><strong>Transfer received — TR-2027-0008.</strong> 2 lines added to KIT-ROHAN · Rohan's Field Kit; in-transit cleared.<div class="banner-actions"><span class="inline-link">View destination stock</span><span class="inline-link">Back to transfers</span></div></span></div>`
      : isCancelled
      ? `<div class="banner">${U.icon("undo", 14)}<span><strong>Transfer cancelled — TR-2027-0007.</strong> In-transit stock and serials returned to CENTRAL-STORE. Reason recorded in history.<div class="banner-actions"><span class="inline-link">View source stock</span><span class="inline-link">Back to transfers</span></div></span></div>`
      : isPendingCancel
      ? `<div class="banner banner-info">${U.icon("info", 14)}<span><strong>In transit:</strong> 1 line left CENTRAL-STORE at dispatch and is waiting to be received at VAN-01.</span></div>`
      : `<div class="banner banner-info">${U.icon("info", 14)}<span><strong>In transit:</strong> line quantities left CENTRAL-STORE at dispatch and are waiting to be received at KIT-ROHAN.</span></div>`;
    var timeline = U.timeline(isPendingCancel ? [
      { title: "Dispatched", meta: "31 Dec 2026, 17:40 IST · Priya Nair · Inventory user", body: "In transit from CENTRAL-STORE to VAN-01." },
      { title: "Created", meta: "31 Dec 2026, 17:25 IST · Priya Nair · Inventory user" }
    ] : isCancelled ? [
      { title: "Cancelled", meta: "01 Jan 2027, 10:12 IST · Priya Nair · Inventory user", body: "Reason: Van left without the fuse kit; stock returned to source.", tone: "danger" },
      { title: "Dispatched", meta: "31 Dec 2026, 17:40 IST · Priya Nair · Inventory user", body: "In transit from CENTRAL-STORE to VAN-01." },
      { title: "Created", meta: "31 Dec 2026, 17:25 IST · Priya Nair · Inventory user" }
    ] : [
      { title: isReceived ? "Received" : "Dispatched", meta: (isReceived ? "01 Jan 2027, 10:20 IST · Priya Nair · Inventory user" : "01 Jan 2027, 09:20 IST · Priya Nair · Inventory user"), body: isReceived ? "2 lines received at KIT-ROHAN · Rohan's Field Kit." : "Dispatched from CENTRAL-STORE; in transit to KIT-ROHAN.", tone: isReceived ? "success" : "warn" },
      { title: "Created", meta: "01 Jan 2027, 09:05 IST · Priya Nair · Inventory user", body: "Draft created with 2 lines." }
    ]);
    var lines = [
      ["X-Ray Tube Fuse 5A", "MAT-XR-001", "2 pcs", "Serials: none"],
      ["Thermal Printer Paper Roll", "MAT-US-021", "1 roll", "Serials: none"]
    ].map(function (l) {
      return `<tr><td><span class="cell-main">${l[0]}</span><span class="cell-sub mono">${l[1]}</span></td><td class="num mono">${l[2]}</td><td>${l[3]}</td></tr>`;
    }).join("");
    var side = isReceived || isCancelled
      ? U.panel("Transfer actions", "Final state", '<p class="panel-note">' + (isReceived ? "This transfer is received. Lines cannot be changed; corrections use stock movements or a new transfer." : "This transfer is cancelled. In-transit stock returned to source; history is kept.") + '</p><div class="decision-actions" style="margin-top:8px">' + U.btn("Back to transfers", "btn-primary", "arrowLeft") + "</div>")
      : U.panel("Receive transfer", "Receive all lines", `<p class="panel-note">Confirm the lines, quantities and serials arrived at <strong>KIT-ROHAN · Rohan's Field Kit</strong>.</p><div class="callout"><strong>Mismatch or damage?</strong><p>Cancel the transfer before receipt, or record a separate adjustment after receiving — do not receive short and adjust silently.</p></div><div class="decision-actions" style="margin-top:8px">${U.btn("Receive transfer", "btn-primary", "check")}</div>`)
        + U.panel("Cancel transfer", "Reason required", `<div class="field"><label>Cancellation reason <span class="req">*</span></label><textarea rows="2" placeholder="Why is this transfer being cancelled?">Van left without the fuse kit; stock returned to source.</textarea><span class="field-hint">Cancelling returns the in-transit stock and serials to the source location and marks the transfer cancelled.</span></div><div class="decision-actions">${U.btn("Cancel transfer", "btn-danger", "x")}</div>`);
    var body = `
      <div class="crumb-line"><span class="inline-link">Inventory</span><span>/</span><span class="inline-link">Stock transfers</span><span>/</span><span class="current">TR-2027-0008</span></div>
      ${U.pageHead(isTarget7 ? "TR-2027-0007" : "TR-2027-0008", (isTarget7 ? "CENTRAL-STORE → VAN-01" : "CENTRAL-STORE → KIT-ROHAN") + " · Stores → " + (isTarget7 ? "Van" : "Engineer kit"), U.pill(statusTone, statusLabel, statusIcon))}
      ${banner}
      <div class="case-grid">
        <div class="case-main">
          ${U.panel("Transfer", "Read-only document", U.kv([
            ["Transfer", isTarget7 ? "TR-2027-0007" : "TR-2027-0008"],
            ["Status", U.pill(statusTone, statusLabel, statusIcon)],
            ["Source", "CENTRAL-STORE · Central Warehouse"],
            ["Destination", isTarget7 ? "VAN-01 · Service Van 01" : "KIT-ROHAN · Rohan's Field Kit"],
            ["Created", isTarget7 ? "31 Dec 2026, 17:25 IST · Priya Nair" : "01 Jan 2027, 09:05 IST · Priya Nair"],
            [isCancelled ? "Cancelled by" : isReceived ? "Received by" : "Dispatched by", isReceived ? "Priya Nair · 01 Jan 2027, 10:20 IST" : isCancelled ? "Priya Nair · 01 Jan 2027, 10:12 IST" : isPendingCancel ? "Priya Nair · 31 Dec 2026, 17:40 IST" : "Priya Nair · 01 Jan 2027, 09:20 IST"],
            ["Notes", "Field kit restock for Pune visits"]
          ], "two-col"))}
          ${U.panel("Lines", isTarget7 ? "1 line" : "2 lines", `<div class="table-wrap" style="margin:-12px -13px 0"><table class="table table-compact"><thead><tr><th>Material</th><th class="num">Quantity</th><th>Serials</th></tr></thead><tbody>${isTarget7 ? '<tr><td><span class="cell-main">Cooling Fan Assembly</span><span class="cell-sub mono">MAT-XR-014</span></td><td class="num mono">1 pc</td><td>Serials: none</td></tr>' : lines}</tbody></table></div>`)}
          ${U.panel("History", "Newest first", timeline)}
        </div>
        <aside class="case-side">${opts.modal || side}</aside>
      </div>
      ${opts.modal || ""}`;
    return invPage("transfers", crumbs("Inventory / Stock transfers / " + (isTarget7 ? "TR-2027-0007" : "TR-2027-0008")), opts.modal ? '<div class="app-wrap">' + body + "</div>" : body);
  }

  function receiveModal() {
    return '<div class="modal-layer"><div class="modal modal-wide" role="dialog" aria-modal="true"><div class="modal-head"><span class="modal-icon modal-icon--primary">' + U.icon("check", 15) + "</span><h3>Confirm transfer receipt</h3></div><div class=\"modal-body\"><p>Receive all lines into <strong>KIT-ROHAN · Rohan's Field Kit</strong>? In-transit stock leaves the transfer and is added to the destination.</p>" + U.kv([["Transfer", "TR-2027-0008 · CENTRAL-STORE → KIT-ROHAN"], ["Lines", "2 lines · X-Ray Tube Fuse 5A 2 pcs · Thermal Printer Paper Roll 1 roll"], ["Stock outcome", "CENTRAL-STORE unchanged after dispatch · KIT-ROHAN +2 pcs, +1 roll"]], "one-col kv-small") + '<div class="callout"><strong>Mismatch or damage?</strong><p>Choose Cancel before receiving — cancelling returns in-transit stock to the source with a required reason.</p></div></div><div class="modal-actions">' + U.btn("Cancel") + U.btn("Confirm receive", "btn-primary", "check") + "</div></div></div>";
  }

  function cancelModal() {
    return '<div class="modal-layer"><div class="modal"><div class="modal-head"><span class="modal-icon modal-icon--warn">' + U.icon("undo", 15) + "</span><h3>Confirm transfer cancellation</h3></div><div class=\"modal-body\"><p><strong>TR-2027-0007</strong> · CENTRAL-STORE → VAN-01</p><div class=\"callout callout-warn\"><strong>Stock returns to source</strong><p>Cancelling returns the in-transit stock and serials to CENTRAL-STORE and marks the transfer cancelled. This cannot be undone.</p></div>" + U.kv([["Reason", "Van left without the fuse kit; stock returned to source."]], "one-col kv-small") + "</div><div class=\"modal-actions\">" + U.btn("Keep transfer") + U.btn("Confirm cancellation", "btn-danger-solid", "x") + "</div></div></div>";
  }

  function cycleCountNewScreen() {
    var body = `
      <div class="crumb-line"><span class="inline-link">Inventory</span><span>/</span><span class="inline-link">Cycle counts</span><span>/</span><span class="current">New cycle count</span></div>
      ${U.pageHead("New cycle count", "Choose one location and scope, then start counting. Expected stock is snapshotted at start and variances become proposed adjustments.", U.btn("Back to cycle counts", "", "arrowLeft"))}
      <div class="case-grid">
        <div class="case-main">
          ${U.panel("Count setup", "Inventory roles only · active location and materials", `
            <div class="field"><label>Location <span class="req">*</span></label><select><option>CENTRAL-STORE · Central Warehouse</option><option>KIT-ROHAN · Rohan's Field Kit</option><option>VAN-01 · Service Van 01</option></select><span class="field-hint">Only active stock locations are listed. One location per count.</span></div>
            <div class="field"><label>Scope <span class="req">*</span></label><select><option>All materials at this location</option><option selected>Category — Spares</option><option>Selected materials</option></select><span class="field-hint">Category limits the count to one material category; Selected materials lets you pick specific parts.</span></div>
            <div class="field"><label>Category <span class="req">*</span></label><select><option selected>Spares</option><option>Consumables</option><option>Tools</option></select></div>
            <div class="field"><label>Blind count</label><div class="callout"><strong>Blind count is on</strong><p>Expected quantities stay hidden while counting. Only a System admin can turn blind count off; your role always counts blind so variances cannot be guessed.</p></div></div>
            <div class="callout"><strong>What happens when you start</strong><p>Expected stock is snapshotted now. Count lines open on the blind count sheet; any variance becomes a proposed adjustment needing another inventory approver (Flow 01). Stock never posts directly from a count.</p></div>
            <div class="decision-actions">${U.btn("Start count", "btn-primary", "check")}${U.btn("Cancel")}</div>
          `)}
        </div>
        <aside class="case-side">
          ${U.panel("Setup summary", "Before you start", U.kv([
            ["Location", "CENTRAL-STORE · Central Warehouse"],
            ["Scope", "Category: Spares"],
            ["Estimated lines", "5 active Spares materials"],
            ["Blind setting", U.pill("info", "Blind — expected hidden", "eye")],
            ["Starts as", "In progress · blind count sheet"]
          ], "one-col kv-small"))}
          ${U.panel("Recounts", "Locked when from a previous count", '<p class="panel-note">Starting a recount of a previous count locks location, scope and blind setting to that count. Only a System admin can run a recount of a non-blind count.</p>')}
        </aside>
      </div>`;
    return invPage("cycle-counts", crumbs("Inventory / Cycle counts / New cycle count"), body);
  }

  function approvalSheet() {
    var checks = [
      "<strong>Transfer list &amp; detail:</strong> existing list opens TR-2027-0008; detail shows status header, banner (in transit / received / cancelled), facts, status timeline, lines and history.",
      "<strong>Receive transfer:</strong> dispatched transfer shows Receive transfer panel; confirmation dialog restates lines, destination and stock outcome (destination gains lines, in-transit cleared); mismatch/damage guidance says cancel before receipt.",
      "<strong>Received outcome:</strong> success banner names transfer and destination, links to destination stock/transfers; read-only final state; history updated.",
      "<strong>Cancel transfer:</strong> required cancellation reason (inline hint/callout) and final confirmation dialog restate that in-transit stock and serials return to source and transfer becomes Cancelled; cancelled detail shows reason in history.",
      "<strong>Cycle count setup:</strong> Location (active locations only), Scope (All / Category / Materials), Blind count rule (on for inventory users; only System admin can disable), expected stock snapshotted at start, variances become proposed adjustments.",
      "<strong>Recount rules &amp; permissions:</strong> recount locks location/scope/blind setting; only System admin can recount a non-blind count; existing inventory role gates preserved."
    ];
    return `<div class="site-page"><div class="approval-sheet">
      <div class="approval-hero"><span class="eyebrow">Flow 12 · Stock transfers &amp; cycle count setup</span>
        <h1>Approval summary — transfers &amp; cycle counts</h1>
        <p>Please confirm these design decisions for Priya Nair (Inventory user). These complete the document lifecycles introduced in Flow 02; existing backend rules and permissions are preserved.</p></div>
      <div class="approval-body">
        <div class="approval-grid">
          <div class="approval-card"><h3>${U.icon("check", 13)} Design to approve</h3>
            <ul class="check-list">${checks.map(function (c) { return '<li><span class="check-box"></span><span>' + c + "</span></li>"; }).join("")}</ul></div>
          <div>
            <div class="approval-card" style="margin-bottom:10px"><h3>${U.icon("shield", 13)} Confirmations for Product Owner / Backend</h3>
              <div class="decision-row"><strong>Receive transfer is irreversible</strong><span>Confirm receipt is a final action; corrections happen through separate adjustments/new transfer, not by editing received lines. Copy matches live Receive transfer confirmation.</span></div>
              <div class="decision-row"><strong>Cancel returns in-transit stock to source</strong><span>Wording matches live TransferCancelForm hint and confirmation dialog. Cancellation disabled after receipt. Confirm no additional rule.</span></div>
              <div class="decision-row"><strong>Blind count rule</strong><span>Mockup states only System admin can disable blind count and inventory users always count blind; non-blind recount restricted to System admin. Confirm wording matches CycleCountCreateForm rules.</span></div>
              <div class="decision-row"><strong>Recount lock</strong><span>Recounts follow previous location/scope/blind; confirm error state if previous count unavailable is shown from existing page.</span></div>
            </div>
            <div class="approval-card"><h3>${U.icon("info", 13)} Scope check</h3><p class="field-hint" style="margin:0">No new routes, fields, permissions or validation. Uses existing /inventory/transfers/[id], TransferCancelForm, ConfirmActionForm receive panel, /inventory/cycle-counts/new and CycleCountCreateForm. No API change.</p></div>
          </div>
        </div>
        <div class="approval-card" style="margin-top:12px"><h3>${U.icon("edit", 13)} Sign-off / changes requested</h3>
          <div class="signoff-grid"><div><div class="signoff-line"></div><div class="signoff-label">Approved / changes requested by</div></div><div><div class="signoff-line"></div><div class="signoff-label">Role</div></div><div><div class="signoff-line"></div><div class="signoff-label">Date</div></div></div>
          <div style="margin-top:8px"><div class="signoff-line"></div><div class="signoff-label">Comments / changes requested</div></div>
          <div class="print-note">${U.icon("printer", 12)} Use Print / Save PDF to share comments. Feedback log: flow-12-transfers-cycle-counts/feedback.md.</div></div>
      </div>
    </div></div>`;
  }

  window.ANITA_FLOW = {
    id: "flow-12-transfers-cycle-counts",
    shortTitle: "Transfers & cycle counts",
    title: "Flow 12 — Stock transfers & cycle count setup",
    persona: "priya",
    personasNote: "SAMPLE DATA: fictional transfers, lines and count setup — design mockup only, nothing is saved.",
    steps: [
      { id: "cover", shortTitle: "Overview", title: "Transfers & cycle counts — document lifecycles and count setup", route: "Flow overview", chapter: "Overview", persona: "priya", screen: coverScreen(),
        see: "A one-page map of transfer detail, receive, cancel and cycle count setup.",
        do: "Read the journey and press Next to step through list, detail, receive, cancel and count setup.",
        next: "Step 2 opens the Stock transfers list.", why: "Flow 02 shows the list and new wizard; these screens complete what happens next and how a count begins.",
        ask: "Does this cover the transfer and count setup screens you expect?", tech: "Grounded in /inventory/transfers/[id] with TransferCancelForm + ConfirmActionForm, and /inventory/cycle-counts/new with CycleCountCreateForm." },
      { id: "list", shortTitle: "Transfers list", title: "Stock transfers list — open a dispatched transfer", route: "/inventory/transfers", chapter: "Transfers", persona: "priya", screen: transfersListScreen(),
        see: ["Header Stock transfers with New transfer; inventory sub-navigation.", "Table: Transfer code, Created, Route (source → destination + kind), Items, Status pill and Open action.", "TR-2027-0008 (dispatched, 2 lines · 2 pcs) highlighted as the open row."],
        do: "Filter/scan the list and open TR-2027-0008 to receive it, or open another transfer to cancel.", next: "Step 3 opens transfer TR-2027-0008 detail.", why: "Dispatched transfers represent stock in transit — users need to find them quickly.", changed: "Route and kind grouped, status icon + text pills, line count shown; existing list behavior preserved.", ask: "Is the in-transit status clear on the list?", tech: "inventory/transfers page; existing TransferList data. No API change." },
      { id: "detail", shortTitle: "Transfer detail", title: "Dispatched transfer — facts, timeline, lines and receive/cancel panels", route: "/inventory/transfers/TR-2027-0008", chapter: "Transfers", persona: "priya", screen: transferDetailScreen({}),
        see: ["Header TR-2027-0008 · CENTRAL-STORE → KIT-ROHAN · status Dispatched; info banner explains in-transit quantities.", "Main: Transfer facts (status, source, destination, created/dispatched by, notes), Lines table, History timeline.", "Right: Receive transfer panel (Receive all lines, mismatch/damage guidance) and Cancel transfer panel with required reason field and stock-return hint."],
        do: "Check the lines and destination. If everything arrived, choose Receive transfer; if not, enter a cancellation reason and choose Cancel transfer.", next: "Step 4 shows the receive confirmation dialog.", why: "Receive and cancel are both available before receipt; showing both with their stock outcomes prevents the wrong action.", changed: "Timeline, lines and both action panels grouped; stock outcomes stated before action; existing panels preserved.", ask: "Are the receive and cancel choices clear about what each does to stock?", tech: "inventory/transfers/[id]/page.tsx: Transfer facts, status timeline, Lines, History, Receive transfer ConfirmActionForm, Cancel transfer TransferCancelForm. No API change." },
      { id: "receive-confirm", shortTitle: "Receive confirm", title: "Confirm transfer receipt — restate lines, destination and stock outcome", route: "/inventory/transfers/TR-2027-0008", chapter: "Transfers", persona: "priya", screen: transferDetailScreen({ modal: receiveModal() }),
        see: ["Modal Confirm transfer receipt: receive all lines into KIT-ROHAN · Rohan's Field Kit.", "Summary: Transfer TR-2027-0008 · 2 lines · Stock outcome CENTRAL-STORE unchanged after dispatch · KIT-ROHAN +2 pcs, +1 roll.", "Callout: mismatch or damage? Cancel before receiving; do not receive short and adjust silently."],
        do: "Check the summary and choose Confirm receive (or Cancel to go back).", next: "Step 5 shows the received transfer outcome.", why: "Receipt changes destination stock and clears in-transit; a final summary prevents wrong destination or short receipts.", changed: "Receive confirmation restates destination, line quantities and before/after stock outcome; existing ConfirmActionForm semantics kept.", ask: "Is the stock outcome clear before confirming receipt?", tech: "ConfirmActionForm in Receive transfer panel; existing backend receive action. No validation/API change." },
      { id: "received", shortTitle: "Received", title: "Received — destination stock added and in-transit cleared", route: "/inventory/transfers/TR-2027-0008?received=1", chapter: "Transfers", persona: "priya", screen: transferDetailScreen({ received: true }),
        see: ["Success banner: Transfer received — TR-2027-0008 · 2 lines added to KIT-ROHAN · in-transit cleared; links to destination stock/transfers.", "Status pill Received; facts show Received by Priya Nair 01 Jan 2027, 10:20 IST; timeline complete.", "Lines remain visible read-only; right panel says final state and corrections use stock movements or a new transfer."],
        do: "Confirm receipt and return to transfers; later corrections use separate adjustments/new transfer.", next: "Step 6 shows cancelling a dispatched transfer instead.", why: "Users need proof that destination stock was credited and that received documents cannot be edited.", changed: "Received banner names destination and stock effect; final-state panel replaces action forms. Existing received status preserved.", ask: "Is it clear what to do if something is wrong after receipt?", tech: "Receive result banner from received=1; received transfer read-only; destination stock updated by existing backend. No API change." },
      { id: "cancel", shortTitle: "Cancel transfer", title: "Cancel transfer — required reason and stock return to source", route: "/inventory/transfers/TR-2027-0007", chapter: "Transfers", persona: "priya", screen: transferDetailScreen({ pendingCancel: true, modal: cancelModal() }),
        see: ["Dispatched transfer TR-2027-0007 · CENTRAL-STORE → VAN-01 behind the confirmation dialog; after confirmation the banner and history show cancellation reason and stock return to source.", "Modal Confirm transfer cancellation: warns in-transit stock and serials return to CENTRAL-STORE and this cannot be undone; restates the cancellation reason.", "Buttons Keep transfer / Confirm cancellation."],
        do: "Check the reason and choose Confirm cancellation (or Keep transfer to go back). After confirming, the cancelled outcome shows the reason in history.", next: "Step 7 shows the New cycle count setup form.", why: "Cancelling must explain that stock goes back to source and why the reason is required; accidental cancellation is prevented by a final dialog.", changed: "Cancel panel explains return-to-source rule; confirmation dialog restates reason and irreversibility; cancelled outcome shows reason in history. Existing validation/backend preserved.", ask: "Is the return-to-source outcome and required reason clear before cancelling?", tech: "TransferCancelForm: cancelReasonValidation, confirmation dialog 'Confirm transfer cancellation' text; cancelled state banner cancelled=1. Existing backend action." },
      { id: "count-setup", shortTitle: "New count", title: "New cycle count — location, scope and blind setting before starting", route: "/inventory/cycle-counts/new", chapter: "Cycle counts", persona: "priya", screen: cycleCountNewScreen(),
        see: ["Header New cycle count · Choose one location and scope, then start counting; expected stock snapshotted at start and variances become proposed adjustments.", "Count setup: Location (active locations only), Scope (All materials / Category / Selected materials), Category dropdown for category scope, Blind count rule (on for inventory users; only System admin can turn off).", "Callout: expected stock snapshotted now; count opens on blind sheet; variance becomes proposed adjustment needing another approver (Flow 01).", "Side: Setup summary (location, scope, estimated lines, blind, starts as) and Recount lock rule."],
        do: "Choose the location and scope, confirm blind setting, then Start count to open the blind count sheet.", next: "Step 8 summarises decisions for approval.", why: "A count's location and scope decide which expected stock is snapshotted; blind mode keeps expected quantities hidden so counts stay honest.", changed: "Setup fields grouped with plain-language help; blind rule and snapshot consequence stated; setup summary shown before starting. Existing CycleCountCreateForm fields and rules preserved.", ask: "Are scope and blind-count rules clear before starting a count?", tech: "inventory/cycle-counts/new + CycleCountCreateForm: locationId, scopeType all/category/materials, category, material_ids, blind setting (canDisableBlind = system_admin); recount locks copied settings; backend snapshot at start. No API change." },
      { id: "approval", shortTitle: "Approval", title: "Approval summary & questions", route: "Approval summary", chapter: "Approve the flow", persona: "priya", screen: approvalSheet(),
        see: "A printable summary of six design decisions and confirmations for transfers and cycle-count setup.", do: "Use Print / Save PDF or record comments in flow-12-transfers-cycle-counts/feedback.md.", next: "Once approved, transfer detail and count setup layouts can be implemented with Flow 02.", why: "Approving document outcomes avoids stock mistakes and rework.", ask: "Do you approve Flow 12 as shown, or what should change?", tech: "No implementation before sign-off. Existing routes, forms, validations, permissions and APIs preserved." }
    ]
  };
})();

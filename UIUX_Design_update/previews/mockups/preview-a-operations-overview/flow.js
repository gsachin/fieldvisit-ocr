/* Preview A — Operations overview dashboard concept (brief Phase 1 sample). SAMPLE DATA only. CONCEPT: no route added to the app. */
(function () {
  "use strict";
  var U = window.MockUI;

  function crumb(path) {
    return path.split(" / ").map(function (p, i, arr) { return i === arr.length - 1 ? '<span class="current">' + p + "</span>" : "<span>" + p + "</span>"; }).join('<span class="sep">/</span>');
  }
  function page(body) {
    return U.webApp({
      role: "system_admin", persona: "neha", active: "concept-overview",
      crumb: crumb("Concept / Operations overview"),
      badges: { queue: 4, tickets: 3, commercialApprovals: 2, inventory: 3, modelReview: 1, notifications: "dot" },
      body: body
    });
  }
  function card(iconName, title, value, hint, tone, linkLabel) {
    return `<div class="list-card" style="border-top:3px solid ${tone === "warn" ? "var(--amber)" : tone === "danger" ? "var(--red)" : "var(--teal)"}">
      <div class="list-card-head">
        <div><div class="list-card-title">${U.icon(iconName, 13)} ${title}</div><div class="list-card-sub">${hint}</div></div>
        <span style="font-size:22px;font-weight:750;color:${tone === "warn" ? "var(--amber)" : tone === "danger" ? "var(--red)" : "var(--teal-deep)"}">${value}</span>
      </div>
      <div style="margin-top:7px;display:flex;justify-content:space-between;align-items:center"><span class="field-hint" style="margin:0">Existing data · role scope applies</span><span class="inline-link">${linkLabel} →</span></div>
    </div>`;
  }

  function coverScreen() {
    return `<div class="site-page"><div class="cover">
      <div class="cover-top"><span class="eyebrow">Preview A · Operations overview dashboard — CONCEPT</span>
        <h1>One place to see what needs attention — using only the data the app already has</h1>
        <p class="cover-sub">The original UX brief asked for an operations overview concept using existing pending approvals, commercial inbox, inventory pending/stock summary and notifications — explicitly <strong>without adding a route or menu to the app</strong>. This preview shows the concept; it does not promise a new dashboard page will ship.</p>
        <div class="cover-personas">
          <div class="cover-persona">${U.avatar("neha")}<div><strong>Neha Kulkarni</strong><span>System admin · sees all areas</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.icon("chart", 18)}<div><strong>Existing numbers only</strong><span>Same counts, scopes and role gates as today</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.icon("shield", 18)}<div><strong>CONCEPT badge</strong><span>No route, no menu item, no new API</span></div></div>
        </div></div>
      <div class="cover-body">
        <div class="cover-section-label">What this concept shows</div>
        <div class="journey-grid">
          <div class="journey-card"><span class="j-num">1</span><h3>Pending approvals</h3><p>Centre approvals, ticket approvals and commercial approvals counts with oldest waiting and special flags.</p></div>
          <div class="journey-card"><span class="j-num">2</span><h3>Inventory attention</h3><p>Pending material movements, override-needed, low-stock items and no-approver-available count.</p></div>
          <div class="journey-card"><span class="j-num">3</span><h3>Delivery &amp; notices</h3><p>Unread notifications and failed delivery items visible to roles that can act on them.</p></div>
          <div class="journey-card"><span class="j-num">4</span><h3>Links, not new pages</h3><p>Every card links to the existing page that already handles the work (queue, tickets, commercial approvals, inventory, notifications).</p></div>
          <div class="journey-card"><span class="j-num">5</span><h3>Role-safe by default</h3><p>The dashboard would show only the cards/counts a signed-in role can already open; hiding a card is not security — server gates still apply.</p></div>
          <div class="journey-card"><span class="j-num">6</span><h3>Concept only</h3><p>If later approved for build, it needs a product decision and route/menu change — out of scope for current implementation.</p></div>
        </div>
        <div class="cover-foot"><div><h4>What you are approving</h4><ul class="cover-list">
          <li>Whether this overview concept is useful enough to keep as a future product idea (not for immediate build).</li>
          <li>That all numbers come from existing data and role gates; no new API, route, menu or permission.</li>
          <li>That the CONCEPT label stays visible in the preview so stakeholders are not misled.</li>
        </ul></div>
        <div class="cover-note"><span class="sample-tag">Sample data</span><br><br>Reviewer: UX brief Phase 1 deliverable item 1 (“Web Admin Dashboard — operations overview concept … Do not add a route/menu in the app.”)<br><br>Design mockup only — no live route exists.</div></div>
      </div>
    </div></div>`;
  }

  function overviewScreen() {
    var body = `
      ${U.pageHead("Operations overview", "Concept only — a single attention view assembled from existing pages. No route or menu item exists in the app.", U.pill("warning", "CONCEPT — no app route", "info"))}
      <div class="banner banner-info">${U.icon("info", 14)}<span><strong>Concept preview:</strong> all counts below come from data the app already shows on existing pages. In a real build every card would respect the signed-in role and link to the existing page; nothing here creates a new route or API.</span></div>
      <div class="panel"><div class="panel-head"><h2 class="panel-title">Approvals waiting</h2><span class="panel-aside">3 areas · oldest waiting highlighted</span></div><div class="panel-body">
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:0">
          ${card("directory", "Centre approvals", "4", "Oldest waiting 2 days · 1 possible duplicate needing individual review", "", "Open Centre approvals")}
          ${card("ticket", "Service ticket approvals", "3", "Oldest waiting 1 day · 3 pending manager decisions", "", "Open Service tickets")}
          ${card("commercial", "Commercial approvals", "2", "One quotation step and one PO step · 1 PO has a value mismatch", "warn", "Open Commercial approvals")}
        </div>
      </div></div>
      <div class="panel"><div class="panel-head"><h2 class="panel-title">Inventory attention</h2><span class="panel-aside">Existing inventory data</span></div><div class="panel-body">
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:0">
          ${card("inventory", "Pending material movements", "3", "Oldest waiting 6 h · 1 needs negative-stock override", "", "Open Inventory")}
          ${card("alert", "Low stock items", "3", "1 out of stock · 2 below minimum · 0 no minimum set", "warn", "Open Stock on hand")}
          ${card("shield", "No approver available", "0", "Movements that cannot be approved by the submitter", "", "Open Pending approvals")}
          ${card("lock", "Active stock holds", "2", "Reserved stock · not consumed", "", "Open Stock holds")}
        </div>
      </div></div>
      <div class="split-2">
        <div>${U.panel("Notifications", "Unread and delivery", '<div class="list-card"><div class="list-card-head"><div><div class="list-card-title">' + U.icon("bell", 12) + ' Unread notifications</div><div class="list-card-sub">New centre request waiting · quotation accepted · ticket returned</div></div><span style="font-size:20px;font-weight:750;color:var(--teal-deep)">1</span></div><div class="list-card-sub" style="margin-top:5px">System admin also sees failed verification deliveries in the Notifications delivery monitor.</div><div style="margin-top:7px"><span class="inline-link">Open Notifications →</span></div></div>')}</div>
        <aside class="case-side">${U.panel("Concept rules", "Not for immediate build", '<ul class="cover-list"><li><strong>No new route/menu:</strong> the brief explicitly said do not add a route or menu in the app.</li><li><strong>No new API:</strong> each count/label already exists on its page or existing summary endpoint.</li><li><strong>Role-safe:</strong> a role only sees cards it can already open; server gates remain the security control.</li><li><strong>Action-oriented:</strong> every card links to the existing page where work is done.</li><li><strong>If product wants it later:</strong> treat as a new scope decision (route, nav, role landing, tests).</li></ul>')}</aside>
      </div>`;
    return page(body);
  }

  function approvalSheet() {
    return `<div class="site-page"><div class="approval-sheet">
      <div class="approval-hero"><span class="eyebrow">Preview A · Operations overview concept</span><h1>Concept feedback — operations overview</h1><p>This is a concept from the original UX brief, not a build request. Use this page to record whether the idea is worth pursuing later.</p></div>
      <div class="approval-body">
        <div class="approval-grid">
          <div class="approval-card"><h3>${U.icon("check", 13)} Concept summary</h3><ul class="check-list">
            <li><span class="check-box"></span><span>Single attention view: centre approvals, ticket approvals, commercial approvals, inventory attention, notifications.</span></li>
            <li><span class="check-box"></span><span>Uses existing data, counts, scope and role gates; links only to existing pages.</span></li>
            <li><span class="check-box"></span><span>Clearly labelled CONCEPT — no app route or menu item is added; implementation out of scope.</span></li>
          </ul></div>
          <div>
            <div class="approval-card" style="margin-bottom:10px"><h3>${U.icon("shield", 13)} Product decision (future)</h3><div class="decision-row"><strong>Keep as future idea, or drop?</strong><span>If kept, it requires a separate product scope: route/menu, role landing, API/count reuse, tests and permission verification. Not part of current UI/UX implementation.</span></div><div class="decision-row"><strong>Role variants</strong><span>Concept shows System admin (all areas); future versions would show only cards each role can open (e.g. reporting manager: approvals only; inventory user: inventory only).</span></div></div>
            <div class="approval-card"><h3>${U.icon("info", 13)} Scope check</h3><p class="field-hint" style="margin:0">No new route, menu, API or permission created. Preview only.</p></div>
          </div>
        </div>
        <div class="approval-card" style="margin-top:12px"><h3>${U.icon("edit", 13)} Feedback</h3>
          <div class="signoff-grid"><div><div class="signoff-line"></div><div class="signoff-label">Reviewed by</div></div><div><div class="signoff-line"></div><div class="signoff-label">Role</div></div><div><div class="signoff-line"></div><div class="signoff-label">Date</div></div></div>
          <div style="margin-top:8px"><div class="signoff-line"></div><div class="signoff-label">Keep as future idea / drop / comments</div></div>
          <div class="print-note">${U.icon("printer", 12)} Use Print / Save PDF to share comments. Feedback log: preview-a-operations-overview/feedback.md.</div></div>
      </div>
    </div></div>`;
  }

  window.ANITA_FLOW = {
    id: "preview-a-operations-overview",
    shortTitle: "Operations overview (concept)",
    title: "Preview A — Operations overview dashboard concept",
    persona: "neha",
    personasNote: "SAMPLE DATA: concept numbers only — no real records; concept preview only, no app route.",
    steps: [
      { id: "cover", shortTitle: "Overview", title: "Operations overview concept — existing data only", route: "Concept overview", chapter: "Overview", persona: "neha", screen: coverScreen(),
        see: "A one-page explanation of the operations overview concept from the UX brief.", do: "Read the concept rules and press Next.", next: "Step 2 shows the concept dashboard screen.", why: "The brief asked for an overview concept without adding a route or menu; this previews the idea honestly.", ask: "Is this concept worth keeping as a future idea?", tech: "Brief Phase 1 item 1; concept only. No route, menu or API proposed." },
      { id: "overview", shortTitle: "Concept screen", title: "Operations overview — one attention view using existing counts", route: "CONCEPT — no app route", chapter: "Concept", persona: "neha", screen: overviewScreen(),
        see: ["Page title Operations overview with visible CONCEPT — no app route pill; concept banner explains all counts come from existing data and role gates.", "Approvals waiting: Centre approvals 4 (oldest 2 days, 1 possible duplicate), Service ticket approvals 3 (oldest 1 day), Commercial approvals 2 (1 PO value mismatch).", "Inventory attention: Pending material movements 3 (1 needs override), Low stock items 3 (1 out of stock), No approver available 0, Active stock holds 2.", "Notifications unread 1 with delivery monitor note; side panel Concept rules — no new route/menu, no new API, role-safe, links to existing pages, separate product decision if built."],
        do: "Review whether this combined attention view would help roles prioritize; note that implementation is out of scope.", next: "Step 3 records concept feedback.", why: "A single attention view could reduce hopping between pages, but the brief explicitly forbids adding a route/menu now; keeping it as a labelled concept preserves the idea without scope creep.", changed: "Concept only — assembled from existing pages' data. No new component, route, menu or API.", ask: "Should this concept be kept as a future product idea (requires separate scope), or dropped?", tech: "Reference existing data: centre queue counts, ticket pending counts, commercial inbox count, inventory pending/low-stock/holds/no-approver summary, notifications unread. No API change." },
      { id: "feedback", shortTitle: "Feedback", title: "Concept feedback & scope", route: "Concept feedback", chapter: "Feedback", persona: "neha", screen: approvalSheet(),
        see: "A printable concept summary and product feedback page.", do: "Record Keep as future idea / drop / comments in preview-a-operations-overview/feedback.md.", next: "No implementation follows unless product separately approves a new scope.", why: "Keeps concept feedback separate from flow approvals and avoids implying a new dashboard route.", ask: "Keep this concept for later, or drop it?", tech: "No implementation; concept only per brief." }
    ]
  };
})();

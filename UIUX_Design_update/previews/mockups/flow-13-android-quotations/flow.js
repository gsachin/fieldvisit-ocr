/* Flow 13 — Android quotations & purchase orders on site (clickable mockup). SAMPLE DATA only. */
(function () {
  "use strict";
  var U = window.MockUI;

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

  /* ------------------------------- Screens ------------------------------- */

  function coverScreen() {
    return `<div class="site-page"><div class="cover">
      <div class="cover-top"><span class="eyebrow">Flow 13 · Android quotations &amp; purchase orders</span>
        <h1>Prepare the quotation on site — the office prices, issues and approves the PO</h1>
        <p class="cover-sub">How Rohan Mehta (Field engineer) builds a draft quotation from the ticket's parts and services with quantities only, hands it to the web office for pricing and Accounts approval, records customer acceptance or rejection with a reason, and captures the customer's purchase order with mismatch shown clearly.</p>
        <div class="cover-personas">
          <div class="cover-persona">${U.avatar("rohan")}<div><strong>Rohan Mehta</strong><span>Field engineer · prepares draft, records response, captures PO</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.icon("commercial", 18)}<div><strong>Web office</strong><span>Prices, GST, submits for Accounts approval, issues</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.icon("shield", 18)}<div><strong>Server truth</strong><span>Totals, PO value and mismatch calculated on server</span></div></div>
        </div></div>
      <div class="cover-body">
        <div class="cover-section-label">The on-site commercial journey you are approving</div>
        <div class="journey-grid">
          <div class="journey-card"><span class="j-num">1</span><h3>Open quotations</h3><p>Ticket quotations list with status, total and linked PO; new quotation starts from the visit.</p></div>
          <div class="journey-card"><span class="j-num">2</span><h3>Draft from master data</h3><p>Pick parts from Materials and services from Services; enter quantity only, add note/files for the office.</p></div>
          <div class="journey-card"><span class="j-num">3</span><h3>Office takes over</h3><p>Draft is saved and clearly waiting with the web office for prices, GST, place of supply and Accounts approval.</p></div>
          <div class="journey-card"><span class="j-num">4</span><h3>Customer response</h3><p>Issued quotation shows totals; field records acceptance, rejection with required reason, or amends to a new version.</p></div>
          <div class="journey-card"><span class="j-num">5</span><h3>Capture customer PO</h3><p>PO number, date and lines with rates/GST; server calculates PO value and mismatch against quotation.</p></div>
          <div class="journey-card"><span class="j-num">6</span><h3>Web office approval</h3><p>PO shows waiting with Accounts user approval; mismatch needs exception reason before parts release.</p></div>
        </div>
        <div class="cover-foot"><div><h4>What you are approving</h4><ul class="cover-list">
          <li>Field quotation draft captures identity + quantity only — never rate, discount, GST, HSN or unit; office fills those before issuing.</li>
          <li>After saving, where-is-it-pending card states the next holders (office → Accounts approval → stock verification → issued).</li>
          <li>Issued quotation actions mirror live app: record customer acceptance, reject with required reason (inline error explains why), capture customer PO, amend.</li>
          <li>PO form captures number, date and lines; PO value and mismatch are calculated on save — never on the phone.</li>
          <li>PO saved shows Draft / Pending approval with mismatch amount and waiting-with-Accounts card; role masking and server pricing preserved.</li>
        </ul></div>
        <div class="cover-note"><span class="sample-tag">Sample data</span><br><br>Person: Rohan Mehta (Field engineer) · Ticket TKT-2027-0042 · Sunrise Diagnostic Centre · Q-2027-0042 · PO-2027-0018.<br><br>Design mockup only — nothing is saved, sent or connected to the live app.</div></div>
      </div>
    </div></div>`;
  }

  function listPhone() {
    return screenPhone(`
      ${topBar({ title: "Quotations", subtitle: "TKT-2027-0042 · Sunrise Diagnostic Centre", action: '<span class="inline-link" style="font-size:12px">Refresh</span>' })}
      <div class="m-body">
        <div class="m-banner m-banner-info">${U.icon("info", 12)}<span><strong>Field users prepare drafts only.</strong> The web office fills prices, GST and place of supply, submits for Accounts approval and issues the quotation.</span></div>
        <div class="m-card">
          <div class="m-row"><div><strong style="font-size:12.5px">Q-2027-0042</strong><span class="m-hint" style="display:block">Version 1 · ₹1,42,500.00</span></div><span class="m-pill pill-info">Issued</span></div>
          <div class="m-divider"></div>
          <div class="m-row"><span class="m-hint">PDF ready · valid until 31 Jan 2027</span><span class="inline-link" style="font-size:12px">Open</span></div>
        </div>
        <div class="m-card">
          <div class="m-row"><div><strong style="font-size:12.5px">Q-2027-0041</strong><span class="m-hint" style="display:block">Version 1 · draft lines · prices pending office</span></div><span class="m-pill pill-neutral">Draft</span></div>
          <div class="m-divider"></div>
          <div class="m-row"><span class="m-hint">2 lines · created 01 Jan 2027, 09:40 IST</span><span class="inline-link" style="font-size:12px">Open</span></div>
        </div>
        <div class="m-card">
          <div class="m-row"><div><strong style="font-size:12.5px">Q-2027-0039</strong><span class="m-hint" style="display:block">Version 2 · price hidden for your role</span></div><span class="m-pill pill-neutral">Rejected</span></div>
          <div class="m-divider"></div>
          <div class="m-hint">Customer rejected — reason recorded · amend to new version</div>
        </div>
        <div class="m-btn">New quotation</div>
        <div class="m-hint" style="text-align:center;margin-top:5px">Quotations list is scoped to the visit. Tap one to open detail and available actions.</div>
      </div>`, "Quotations list — issued, draft and rejected states with scope note");
  }

  function newQuotationPhone(opts) {
    opts = opts || {};
    var body = `
      ${topBar({ title: "New quotation", subtitle: "TKT-2027-0042 · Sunrise Diagnostic Centre" })}
      <div class="m-body">
        <div class="m-card">
          <div class="m-kv">
            <div><dt>Ticket</dt><dd>TKT-2027-0042</dd></div>
            <div><dt>Centre</dt><dd>Sunrise Diagnostic Centre</dd></div>
            <div><dt>Valid until</dt><dd>31 Jan 2027</dd></div>
            <div><dt>Prepared by</dt><dd>Rohan Mehta</dd></div>
          </div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Add a part</div>
          <div class="m-row" style="gap:8px;margin-bottom:7px"><div class="m-field" style="flex:1;margin:0"><input type="search" value="X-Ray Tube Fuse 5A" placeholder="Search materials"></div><div class="m-btn m-btn-secondary" style="min-height:40px;width:70px">${U.icon("search", 13)} Find</div></div>
          <div class="m-hint" style="margin-bottom:6px">Choose from the material master. You enter the quantity only.</div>
          <div class="m-card" style="margin:0;background:#f0f6f4;border-color:#b9d9d1;padding:9px 10px">
            <div class="m-row"><div><strong style="font-size:12px">X-Ray Tube Fuse 5A</strong><span class="m-hint" style="display:block">MAT-XR-001 · pcs · Spares</span></div><span class="inline-link" style="font-size:12px">${opts.added ? "Added below" : "Add line"}</span></div>
          </div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Add a service</div>
          <div class="m-row" style="gap:8px;margin-bottom:7px"><div class="m-field" style="flex:1;margin:0"><input type="search" value="Annual preventive maintenance" placeholder="Search services"></div><div class="m-btn m-btn-secondary" style="min-height:40px;width:70px">${U.icon("search", 13)} Find</div></div>
          <div class="m-hint" style="margin-bottom:6px">Choose from the service catalogue. You enter the quantity only.</div>
          <div class="m-card" style="margin:0;background:#f0f6f4;border-color:#b9d9d1;padding:9px 10px">
            <div class="m-row"><div><strong style="font-size:12px">Annual preventive maintenance — X-ray suite</strong><span class="m-hint" style="display:block">SRV-PM-XR · Preventive maintenance</span></div><span class="inline-link" style="font-size:12px">Add line</span></div>
          </div>
        </div>
        ${opts.lines ? "" : `<div class="m-hint" style="text-align:center;margin-bottom:8px">Lines you add appear below with quantity only — the office fills rates, GST and totals.</div>`}
        ${linesCard(opts)}
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Note and files for the office <span class="opt" style="text-transform:none;letter-spacing:0">(optional)</span></div>
          <div class="m-field"><textarea rows="3" placeholder="Anything the office should know before pricing?">Customer asked for an annual maintenance contract covering fuse replacement.</textarea></div>
          <div class="m-row"><div class="m-btn m-btn-secondary" style="min-height:38px;flex:1">${U.icon("upload", 13)} Attach file</div><span class="m-hint">JPG, PNG, WebP, PDF or DOCX</span></div>
        </div>
        <div class="m-banner m-banner-info">${U.icon("info", 12)}<span><strong>The office fills GST, place of supply and prices before issuing the quotation.</strong> You prepare the draft from ticket context and quantities only.</span></div>
        <div class="m-btn">Create draft quotation</div>
        <div class="m-hint" style="text-align:center;margin-top:5px">Creates a Draft quotation visible to the web office. Nothing is priced or sent to the customer yet.</div>
      </div>`;
    return screenPhone(body, "New quotation — master-data pickers, quantities only, office note &amp; files");
  }

  function linesCard(opts) {
    opts = opts || {};
    var qtyErr = !!opts.qtyError;
    return `<div class="m-card">
      <div class="m-section-label" style="margin-top:0">Quotation lines</div>
      ${opts.lines ? `
      <div class="m-list-item">
        <div class="m-list-main"><strong>Line 1 · Service</strong><span>Annual preventive maintenance — X-ray suite</span></div>
        <div style="display:flex;align-items:center;gap:4px"><span class="m-hint">Qty</span><input type="text" value="1" style="width:42px;min-height:34px;text-align:center;border:1px solid #b9c7c1;border-radius:7px;font-size:12px"><span class="m-hint">job</span></div>
      </div>
      <div class="m-list-item">
        <div class="m-list-main"><strong>Line 2 · Part</strong><span>X-Ray Tube Fuse 5A</span></div>
        <div style="display:flex;align-items:center;gap:4px"><span class="m-hint">Qty</span><input type="text" value="${qtyErr ? "0" : "2"}" class="${qtyErr ? "m-invalid" : ""}" style="width:42px;min-height:34px;text-align:center;border:1px solid ${qtyErr ? "#c85650" : "#b9c7c1"};border-radius:7px;font-size:12px;background:${qtyErr ? "#fffafa" : "#fff"}"><span class="m-hint">pcs</span></div>
      </div>
      ${qtyErr ? `<div class="m-field-error">${U.icon("alert", 11)}<span><strong>Enter a quantity greater than 0.</strong> Quantity for X-Ray Tube Fuse 5A is 0 — a quotation line needs at least 1.</span></div>` : ""}
      <div class="m-hint" style="margin-top:7px">Rates, discounts, GST, HSN and units are filled by the web office. Amounts are not calculated on the phone.</div>
      ` : ""}
    </div>`;
  }

  function draftSavedPhone() {
    return screenPhone(`
      ${topBar({ title: "Draft saved", subtitle: "Q-2027-0042 · TKT-2027-0042", action: '<span class="inline-link" style="font-size:12px">Done</span>' })}
      <div class="m-body">
        <div class="m-card" style="text-align:center;padding:13px 12px">
          <div style="width:38px;height:38px;border-radius:50%;background:#ddeee4;color:#15603a;display:grid;place-items:center;margin:0 auto 7px">${U.icon("check", 18)}</div>
          <strong style="font-size:13px">Draft Q-2027-0042 saved</strong>
          <div class="m-hint" style="margin-top:3px">2 lines · saved 01 Jan 2027, 10:08 IST · synced ✓</div>
        </div>
        <div class="m-where">
          <div class="m-where-head"><span class="m-where-ico">${U.icon("clock", 13)}</span><div><strong>Waiting with Web office</strong><span class="m-where-sub">Office fills prices/GST → Accounts approval → stock verification → issued</span></div></div>
          <div class="m-where-steps"><span class="done">Draft saved ✓</span> → <span class="now">Office review</span> → <span>Accounts approval</span> → <span>Issued</span></div>
          <div class="m-where-hint">Field users prepare drafts only. The office submits the draft for Accounts approval, verifies stock and issues it. If the customer is waiting, contact the office and share <strong>Q-2027-0042</strong>.</div>
        </div>
        <div class="m-card" style="margin-top:10px">
          <div class="m-section-label" style="margin-top:0">What happens next</div>
          <div class="m-list-item"><div class="m-list-main"><strong>Office prices &amp; submits</strong><span>Rates, discount, GST, place of supply, totals and PDF are added on web.</span></div><span class="m-pill pill-info">Office</span></div>
          <div class="m-list-item"><div class="m-list-main"><strong>Accounts approves &amp; stock verified</strong><span>Commercial approval chain runs before issue.</span></div><span class="m-pill pill-neutral">Approval</span></div>
          <div class="m-list-item"><div class="m-list-main"><strong>Issued to customer</strong><span>You can then record acceptance or rejection and capture the customer PO.</span></div><span class="m-pill pill-success">Issued</span></div>
        </div>
        <div class="m-banner m-banner-info">${U.icon("info", 12)}<span>You can still edit draft lines while status is Draft. Once the office submits it, editing stops.</span></div>
        <div class="m-row" style="gap:8px"><div class="m-btn m-btn-secondary" style="flex:1">Edit draft lines</div><div class="m-btn" style="flex:1.1">View draft</div></div>
        <div class="m-hint" style="text-align:center;margin-top:6px">Back to quotations</div>
      </div>`, "Draft saved — where it is pending, who has it next and what the field user can do");
  }

  function issuedDetailPhone() {
    return screenPhone(`
      ${topBar({ title: "Q-2027-0042", subtitle: "Issued · Sunrise Diagnostic Centre", action: '<span class="inline-link" style="font-size:12px">Refresh</span>' })}
      <div class="m-body">
        <div class="m-card">
          <div class="m-row"><div><strong style="font-size:12.5px">Quotation summary</strong><span class="m-hint" style="display:block">Version 1 · Valid until 31 Jan 2027</span></div><span class="m-pill pill-info">Issued</span></div>
          <div class="m-divider"></div>
          <div class="m-kv">
            <div><dt>Ticket</dt><dd>TKT-2027-0042</dd></div>
            <div><dt>PDF</dt><dd>Ready</dd></div>
            <div><dt>Total</dt><dd>₹1,42,500.00</dd></div>
            <div><dt>PO</dt><dd>Not captured yet</dd></div>
          </div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Lines</div>
          <div class="m-list-item"><div class="m-list-main"><strong>Annual preventive maintenance — X-ray suite</strong><span>Service · 1 job · GST 18%</span></div><span class="mono" style="font-size:12px">₹1,38,650</span></div>
          <div class="m-list-item"><div class="m-list-main"><strong>X-Ray Tube Fuse 5A</strong><span>Part · 2 pcs · GST 18%</span></div><span class="mono" style="font-size:12px">₹2,950</span></div>
        </div>
        <div class="m-card">
          <div class="m-row"><span style="font-weight:700;font-size:12px">Grand total</span><span class="mono" style="font-size:13px;font-weight:700;color:#0b5e50">₹1,42,500.00</span></div>
          <div class="m-hint">Taxable ₹1,20,000.00 · GST ₹21,600.00 · Contingency ₹900.00. Server-calculated.</div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Customer response</div>
          <div class="m-hint" style="margin-bottom:7px">Ask the customer to accept or reject this issued quotation. Record their response here.</div>
          <div class="m-btn">Field visitor recorded customer acceptance</div>
          <div class="m-btn m-btn-secondary" style="margin-top:7px">Capture customer PO</div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Reject quotation</div>
          <div class="m-field" style="margin-bottom:6px"><label>Reason <span class="req">*</span></label><textarea rows="2" placeholder="Why did the customer reject it?"></textarea><span class="m-hint">Required before the quotation can be marked rejected.</span></div>
          <div class="m-btn m-btn-danger">Reject quotation</div>
          <div style="margin-top:8px"><span class="inline-link" style="font-size:12px">Amend (new version)</span></div>
        </div>
      </div>`, "Issued quotation — actions, lines, totals and customer response recording");
  }

  function rejectedErrorPhone() {
    return screenPhone(`
      ${topBar({ title: "Q-2027-0042", subtitle: "Issued · Sunrise Diagnostic Centre" })}
      <div class="m-body">
        <div class="m-banner m-banner-error">${U.icon("alert", 12)}<span><strong>Couldn’t reject quotation — reason required.</strong> Nothing was changed; the quotation is still Issued.</span></div>
        <div class="m-card m-error-card">
          <div class="m-section-label" style="margin-top:0">Reject quotation</div>
          <div class="m-field" style="margin-bottom:4px"><label>Reason <span class="req">*</span></label><textarea rows="3" class="m-invalid" placeholder="Why did the customer reject it?"></textarea>
            <div class="m-field-error">${U.icon("alert", 11)}<span><strong>A rejection reason is required.</strong> The office and audit record need to know why the customer rejected the quotation — for example price, delivery time or scope. Type the customer’s reason to enable Reject quotation.</span></div>
          </div>
          <div class="m-hint" style="margin:6px 0 8px">Status stays Issued · customer can still accept.</div>
          <div class="m-btn m-btn-secondary" style="opacity:.55">Reject quotation</div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">How this error is written</div>
          <div class="m-hint" style="line-height:1.6"><strong>What happened</strong> — reject was tapped without a reason; nothing changed.<br><strong>Why</strong> — a reason is required for the office and audit.<br><strong>What to do</strong> — type the customer’s reason; the button enables.</div>
        </div>
        <div class="m-row" style="gap:8px"><div class="m-btn" style="flex:1">Record customer acceptance instead</div></div>
      </div>`, "Rejected error — what happened, why and how to fix; quotation stays Issued");
  }

  function acceptedDetailPhone() {
    return screenPhone(`
      ${topBar({ title: "Q-2027-0042", subtitle: "Accepted · Sunrise Diagnostic Centre", action: '<span class="inline-link" style="font-size:12px">Refresh</span>' })}
      <div class="m-body">
        <div class="m-card" style="text-align:center;padding:13px 12px">
          <div style="width:38px;height:38px;border-radius:50%;background:#ddeee4;color:#15603a;display:grid;place-items:center;margin:0 auto 7px">${U.icon("check", 18)}</div>
          <strong style="font-size:13px">Customer acceptance recorded</strong>
          <div class="m-hint" style="margin-top:3px">Version 1 · recorded by Rohan Mehta · 01 Jan 2027, 12:40 IST</div>
        </div>
        <div class="m-card">
          <div class="m-row"><div><strong style="font-size:12.5px">Quotation summary</strong><span class="m-hint" style="display:block">Valid until 31 Jan 2027 · PDF ready</span></div><span class="m-pill pill-success">Accepted</span></div>
          <div class="m-divider"></div>
          <div class="m-kv">
            <div><dt>Ticket</dt><dd>TKT-2027-0042</dd></div>
            <div><dt>Total</dt><dd>₹1,42,500.00</dd></div>
            <div><dt>PO</dt><dd>Not captured yet</dd></div>
            <div><dt>Next step</dt><dd>Capture customer PO</dd></div>
          </div>
        </div>
        <div class="m-where">
          <div class="m-where-head"><span class="m-where-ico">${U.icon("clock", 13)}</span><div><strong>Next: capture the customer’s purchase order</strong><span class="m-where-sub">After acceptance, capture PO number, date and lines</span></div></div>
          <div class="m-where-steps"><span class="done">Issued</span> → <span class="done">Accepted ✓</span> → <span class="now">Capture PO</span> → <span>Accounts approves PO</span></div>
          <div class="m-where-hint">Parts can be released only after the web Accounts team approves the PO. If the PO value differs from the quotation, the office records an exception reason before approving.</div>
        </div>
        <div class="m-btn" style="margin-top:10px">Capture customer PO</div>
        <div class="m-row" style="gap:8px;margin-top:8px"><div class="m-btn m-btn-secondary" style="flex:1">View quotation PDF</div><div class="m-btn m-btn-secondary" style="flex:1">Amend (new version)</div></div>
        <div class="m-hint" style="text-align:center;margin-top:6px">Quotation accepted; no further customer response needed.</div>
      </div>`, "Accepted quotation — acceptance recorded and next step capture customer PO");
  }

  function poFormPhone() {
    return screenPhone(`
      ${topBar({ title: "Capture customer PO", subtitle: "Q-2027-0042 · Sunrise Diagnostic Centre" })}
      <div class="m-body">
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Customer purchase order</div>
          <div class="m-field"><label>PO number <span class="req">*</span></label><input type="text" value="PO-2027-0018"><span class="m-hint">As printed on the customer’s PO.</span></div>
          <div class="m-field"><label>PO date <span class="req">*</span></label><input type="text" value="01 Jan 2027"></div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">PO lines</div>
          <div class="m-hint" style="margin-bottom:6px">Lines start from the quotation; edit them to match the customer’s PO. The server calculates PO value and any mismatch on save.</div>
          <div class="m-card" style="margin:0 0 8px;background:#fafcfb;padding:9px 10px">
            <div class="m-field" style="margin-bottom:6px"><label>Description</label><input type="text" value="Annual preventive maintenance — X-ray suite"></div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px">
              <div class="m-field" style="margin:0"><label>Qty</label><input type="text" value="1"></div>
              <div class="m-field" style="margin:0"><label>Rate (₹)</label><input type="text" value="1,13,400.00"></div>
              <div class="m-field" style="margin:0"><label>GST %</label><input type="text" value="18"></div>
            </div>
          </div>
          <div class="m-btn m-btn-secondary" style="min-height:38px">${U.icon("plus", 13)} Add line</div>
        </div>
        <div class="m-banner m-banner-info">${U.icon("info", 12)}<span><strong>PO value and mismatch are calculated on save.</strong> The web office approves the PO before parts can be released. You do not calculate totals here.</span></div>
        <div class="m-btn">Save purchase order</div>
        <div class="m-hint" style="text-align:center;margin-top:5px">Saves the PO as Draft / Pending approval for the web office. Saved on device if offline and synced when online.</div>
      </div>`, "Capture customer PO — number, date, lines; server calculates value and mismatch");
  }

  function poSavedPhone() {
    return screenPhone(`
      ${topBar({ title: "PO-2027-0018", subtitle: "Purchase order · Sunrise Diagnostic Centre", action: '<span class="inline-link" style="font-size:12px">Refresh</span>' })}
      <div class="m-body">
        <div class="m-card" style="text-align:center;padding:12px 12px">
          <div style="width:36px;height:36px;border-radius:50%;background:#ddeee4;color:#15603a;display:grid;place-items:center;margin:0 auto 6px">${U.icon("check", 17)}</div>
          <strong style="font-size:12.5px">Purchase order saved</strong>
          <div class="m-hint" style="margin-top:2px">PO-2027-0018 · saved 01 Jan 2027, 12:52 IST</div>
        </div>
        <div class="m-card">
          <div class="m-row"><strong style="font-size:12.5px">PO value vs quotation</strong><span class="m-pill pill-warning">Pending approval</span></div>
          <div class="m-divider"></div>
          <div class="m-kv">
            <div><dt>PO value</dt><dd class="mono">₹1,39,800.00</dd></div>
            <div><dt>Quotation total</dt><dd class="mono">₹1,42,500.00</dd></div>
            <div><dt>PO date</dt><dd>01 Jan 2027</dd></div>
            <div><dt>Linked quotation</dt><dd>Q-2027-0042</dd></div>
          </div>
          <div class="m-banner m-banner-warn" style="margin:8px 0 0">${U.icon("alert", 12)}<span><strong>Mismatch −₹2,700.00 (PO lower than quotation).</strong> The web office must record an exception reason before approving this PO.</span></div>
        </div>
        <div class="m-where m-where--warn">
          <div class="m-where-head"><span class="m-where-ico">${U.icon("clock", 13)}</span><div><strong>Waiting with Accounts user approval (web office)</strong><span class="m-where-sub">Step 1 of 1 · PO approval · submitted 01 Jan 2027, 12:52 IST</span></div></div>
          <div class="m-where-steps"><span class="done">PO captured ✓</span> → <span class="now">Accounts approval</span> → <span>Approved</span> → <span>Parts release</span></div>
          <div class="m-where-hint">The office approves the PO in the web console. Because the PO value differs from the quotation, an exception reason is required before approval. Parts cannot be released until the PO is approved. If urgent, contact the Accounts team and share <strong>PO-2027-0018</strong>.</div>
        </div>
        <div class="m-hint" style="margin-top:8px">If the PO is rejected, the office records the reason; you can edit and resubmit the PO from the quotation screen.</div>
        <div class="m-row" style="gap:8px;margin-top:8px"><div class="m-btn m-btn-secondary" style="flex:1">Back to quotation</div><div class="m-btn" style="flex:1">Refresh status</div></div>
      </div>`, "PO saved — server-calculated value/mismatch and waiting-with-Accounts pending card");
  }

  function approvalSheet() {
    var checks = [
      "<strong>Quotations list &amp; new draft:</strong> ticket-scoped list with status pills and totals; new quotation picks parts from Materials and services from Services, enters quantity only (never rate, discount, GST, HSN or unit), valid until, optional office note and files.",
      "<strong>Validation error:</strong> quantity 0/blank or missing required field stops save with inline field error (“Enter a quantity greater than 0.”) plus a summary banner stating what happened, why and how to fix; other entries kept.",
      "<strong>Draft saved — office handoff:</strong> success card plus where-is-it-pending card: Draft saved ✓ → Office review → Accounts approval → Issued; explains field users prepare drafts only and the office fills prices/GST/place of supply, submits for Accounts approval, verifies stock and issues.",
      "<strong>Issued quotation actions:</strong> summary, lines, server totals, PDF ready; record customer acceptance, capture customer PO, reject with required reason, amend to new version. Reject validation follows the A24 error standard and keeps the quotation Issued until a reason is entered.",
      "<strong>Accepted state:</strong> acceptance recorded with who/when; next-step pending card points to Capture customer PO; purchase order capture primary; view PDF/amend secondary.",
      "<strong>Capture customer PO:</strong> PO number, PO date, lines prefilled from quotation with editable description/qty/rate/discount/GST/HSN; add line; note that PO value and mismatch are calculated on save; web office approves before parts release.",
      "<strong>PO saved status:</strong> PO value vs quotation total, mismatch −₹2,700.00 flagged, Pending approval pill, where-pending card Waiting with Accounts user approval (step 1 of 1, submitted time, exception reason for mismatch, parts release after approval, contact with PO reference)."
    ];
    return `<div class="site-page"><div class="approval-sheet">
      <div class="approval-hero"><span class="eyebrow">Flow 13 · Android quotations &amp; purchase orders</span>
        <h1>Approval summary — on-site quotations &amp; POs</h1>
        <p>Please confirm these design decisions for Rohan Mehta (Field engineer). The flow matches the live Android field-draft model and server-authoritative pricing; the web office keeps pricing, approval and release control.</p></div>
      <div class="approval-body">
        <div class="approval-grid">
          <div class="approval-card"><h3>${U.icon("check", 13)} Design to approve</h3>
            <ul class="check-list">${checks.map(function (c) { return '<li><span class="check-box"></span><span>' + c + "</span></li>"; }).join("")}</ul></div>
          <div>
            <div class="approval-card" style="margin-bottom:10px"><h3>${U.icon("shield", 13)} Decisions / confirmations for Product Owner</h3>
              <div class="decision-row"><strong>Field drafts only</strong><span>Confirm field users never price, discount or set GST/HSN/unit on Android; they capture identity + quantity and the office fills pricing before issuing. This matches the current QuotationFormScreen behaviour.</span></div>
              <div class="decision-row"><strong>Customer rejection reason required</strong><span>Mockup shows rejection blocked until a reason is entered and explains why (office + audit). Confirm this rule is enforced in app + backend; existing Android validation expectation is matched.</span></div>
              <div class="decision-row"><strong>PO captured only after issue/acceptance</strong><span>Capture customer PO appears on issued and accepted quotations (live Android actions). Confirm wording where quotation is issued but customer has not accepted yet.</span></div>
              <div class="decision-row"><strong>Role visibility</strong><span>Price/masking by role is preserved; the draft screen shows no money inputs and PO totals are server-calculated. Confirm the field user can see quotation totals after issue as shown in Flow 09/13 sample.</span></div>
              <div class="decision-row"><strong>PO edit after rejection</strong><span>Mockup note says a rejected PO can be edited/resubmitted from the quotation screen; confirm against current PurchaseOrderScreens behaviour before implementation (no new route proposed).</span></div>
            </div>
            <div class="approval-card"><h3>${U.icon("info", 13)} Scope check</h3><p class="field-hint" style="margin:0">23 existing Android routes only — ticket quotations list, new quotation, quotation detail, edit quotation, purchase-order new/detail. No new dependencies (A19), no client-side pricing, no new API fields. Error states follow A24; pending status follows A24 role-queue wording (web office / Accounts user).</p></div>
          </div>
        </div>
        <div class="approval-card" style="margin-top:12px"><h3>${U.icon("edit", 13)} Sign-off / changes requested</h3>
          <div class="signoff-grid"><div><div class="signoff-line"></div><div class="signoff-label">Approved / changes requested by</div></div><div><div class="signoff-line"></div><div class="signoff-label">Role</div></div><div><div class="signoff-line"></div><div class="signoff-label">Date</div></div></div>
          <div style="margin-top:8px"><div class="signoff-line"></div><div class="signoff-label">Comments / changes requested</div></div>
          <div class="print-note">${U.icon("printer", 12)} Use Print / Save PDF to share comments. Feedback log: flow-13-android-quotations/feedback.md.</div></div>
      </div>
    </div></div>`;
  }

  window.ANITA_FLOW = {
    id: "flow-13-android-quotations",
    shortTitle: "Android quotations & PO",
    title: "Flow 13 — Android quotations & purchase orders",
    persona: "rohan",
    personasNote: "SAMPLE DATA: fictional quotation, customer PO and amounts — design mockup only, nothing is saved.",
    steps: [
      {
        id: "cover", shortTitle: "Overview", title: "On-site quotations & purchase orders — field to office", route: "Flow overview", chapter: "Overview", persona: "rohan",
        screen: coverScreen(),
        see: "A one-page map of the Android quotation and PO journey from draft lines to customer response and web office approval.",
        do: "Read the journey and press Next to step through list, new draft, validation, office handoff, issued/response states and PO capture.",
        next: "Step 2 shows the ticket quotations list.",
        why: "Field engineers need to prepare accurate quotations quickly, while pricing, tax and PO approval stay in the web office.",
        ask: "Does this explain how an on-site quotation becomes an approved purchase order?",
        tech: "Grounded in Android routes ticket/{ticketId}/quotations, /new, quotation/{quotationId}, /edit, /purchase-order/new, purchase-order/{poId}; QuotationFormScreen, QuotationsScreens, PurchaseOrderScreens. Complements Flow 09 step 16 (list/detail pair)."
      },
      {
        id: "list", shortTitle: "Quotations list", title: "Ticket quotations — status, total and linked PO at a glance", route: "Android · Ticket quotations", chapter: "Draft", persona: "rohan",
        screen: listPhone(),
        see: [
          "Top bar Quotations · TKT-2027-0042 · Sunrise Diagnostic Centre with Refresh.",
          "Info banner: field users prepare drafts only; web office fills prices/GST/place of supply, submits for Accounts approval and issues.",
          "Cards: Q-2027-0042 Issued (₹1,42,500.00, PDF ready, valid until 31 Jan 2027), Q-2027-0041 Draft (prices pending office), Q-2027-0039 Rejected (price hidden for role, reason recorded).",
          "New quotation button; list scoped to the visit."
        ],
        do: "Open an existing quotation or tap New quotation to prepare a draft for this visit.",
        next: "Step 3 opens the New quotation form.",
        why: "A clear list shows which quote is issued, draft or rejected so the engineer knows whether to create, edit or follow up.",
        changed: "Status pills with icon/text, total/PDF/PO context grouped, draft “prices pending office” explained; existing TicketQuotationsScreen data preserved.",
        ask: "Is the status wording and what-to-do on each card clear?",
        tech: "QuotationsScreens.kt TicketQuotationsScreen + commercialStatusLabel/StatusPill. Prices masked by role. No API change."
      },
      {
        id: "new-quotation", shortTitle: "New quotation", title: "New quotation — pick parts and services, quantity only", route: "Android · New quotation", chapter: "Draft", persona: "rohan",
        screen: newQuotationPhone({}),
        see: [
          "Context card: Ticket TKT-2027-0042, Centre Sunrise Diagnostic Centre, Valid until 31 Jan 2027, Prepared by Rohan Mehta.",
          "Add a part: search materials (X-Ray Tube Fuse 5A · MAT-XR-001 · pcs · Spares) with Find and Add line; helper “Choose from material master. You enter the quantity only.”",
          "Add a service: search services (Annual preventive maintenance — X-ray suite · SRV-PM-XR) with Find and Add line; helper “Choose from service catalogue. You enter the quantity only.”",
          "Info banner: office fills GST, place of supply and prices before issuing; phone never calculates totals."
        ],
        do: "Search the Materials and Services masters and add the parts/services the customer needs to the quotation.",
        next: "Step 4 shows the added lines with quantity and office note.",
        why: "Selecting from masters keeps quotations tied to correct materials and services; separating identification from pricing prevents field pricing mistakes.",
        changed: "Part and service sections grouped with explicit “quantity only” helpers and office pricing note; existing pickers and search behaviour preserved.",
        ask: "Is it clear why the field user cannot type rates or GST here?",
        tech: "QuotationFormScreen.kt: material/service search pickers, QuotationLineForm.fromMaterial/fromService; no rate/discount/GST/HSN/unit inputs on Android. No API change."
      },
      {
        id: "lines", shortTitle: "Lines & note", title: "Quotation lines — quantities, note and files for the office", route: "Android · New quotation", chapter: "Draft", persona: "rohan",
        screen: newQuotationPhone({ lines: true }),
        see: [
          "Quotation lines card: Line 1 · Service Annual preventive maintenance — X-ray suite, Qty 1 job; Line 2 · Part X-Ray Tube Fuse 5A, Qty 2 pcs.",
          "Hint: rates, discounts, GST, HSN and units are filled by the web office; amounts are not calculated on the phone.",
          "Note and files for the office card: textarea note (optional) and Attach file (JPG, PNG, WebP, PDF or DOCX).",
          "Info banner: office fills GST, place of supply and prices before issuing. Button Create draft quotation; helper says nothing is priced or sent to customer yet."
        ],
        do: "Check quantities, optionally add a note and supporting files for the office, then Create draft quotation.",
        next: "Step 5 shows what happens when a quantity is invalid.",
        why: "Quantities and job notes are what the field knows; pricing is office work. Attaching files helps the office handle special customer requests.",
        changed: "Line cards show kind (Service/Part) and editable quantity only; office note/files grouped and file limits stated. Existing form fields and file validation preserved.",
        ask: "Is the note &amp; file section clear about what the office receives?",
        tech: "QuotationFormScreen: lines with quantity validation >0, valid_until, note, file attach constraints (JPG/PNG/WebP/PDF/DOCX, size check existing). Create draft via existing viewModel. No API change."
      },
      {
        id: "validation-error", shortTitle: "Validation error", title: "Draft error — quantity greater than 0, clearly explained", route: "Android · New quotation", chapter: "Draft", persona: "rohan",
        screen: screenPhone(`
          ${topBar({ title: "New quotation", subtitle: "TKT-2027-0042 · Sunrise Diagnostic Centre" })}
          <div class="m-body">
            <div class="m-banner m-banner-error">${U.icon("alert", 12)}<span><strong>Couldn’t save draft — 1 line needs attention.</strong> Nothing was saved; your lines and note are kept. Fix the quantity below and try again.</span></div>
            ${linesCard({ lines: true, qtyError: true })}
            <div class="m-card">
              <div class="m-section-label" style="margin-top:0">How this error is written</div>
              <div class="m-hint" style="line-height:1.6"><strong>What happened</strong> — draft not saved; quantity is 0.<br><strong>Why</strong> — a quotation line needs a quantity of at least 1.<br><strong>What to do</strong> — enter a quantity greater than 0; the line and note stay as entered.</div>
            </div>
            <div class="m-card"><div class="m-section-label" style="margin-top:0">Note and files for the office</div><div class="m-hint">“Customer asked for an annual maintenance contract covering fuse replacement.”</div></div>
            <div class="m-btn">Create draft quotation</div>
          </div>`, "Validation error — inline field reason plus summary banner; input preserved"),
        see: [
          "Top summary banner (error): “Couldn’t save draft — 1 line needs attention. Nothing was saved; your lines and note are kept. Fix the quantity below and try again.”",
          "Line 2 · Part X-Ray Tube Fuse 5A quantity field outlined red with inline error: “Enter a quantity greater than 0. Quantity for X-Ray Tube Fuse 5A is 0 — a quotation line needs at least 1.”",
          "Note and files remain intact; explanation card restates What happened / Why / What to do."
        ],
        do: "Change the quantity to 1 or more and tap Create draft quotation again; no other entry needs to be repeated.",
        next: "Step 6 shows the saved draft and where it goes next.",
        why: "A quantity error should tell the engineer which line is wrong and why, without wiping the draft.",
        changed: "Inline error + summary banner follow A24 error standard; typed values and note preserved; focus moves to first invalid field. Existing validation message text kept.",
        ask: "Is the quantity error easy to fix without leaving the screen?",
        tech: "QuotationFormScreen local line.issues() quantity validation; supportingText 'Enter a quantity greater than 0.' exact existing copy; banner follows A24. No validation change."
      },
      {
        id: "draft-saved", shortTitle: "Draft saved", title: "Draft saved — waiting with the web office for pricing and approval", route: "Android · Draft saved", chapter: "Draft", persona: "rohan",
        screen: draftSavedPhone(),
        see: [
          "Success card: Draft Q-2027-0042 saved · 2 lines · saved time · synced ✓.",
          "Where-is-it-pending card (A24): Waiting with Web office · Office fills prices/GST → Accounts approval → stock verification → issued; tracker Draft saved ✓ → Office review → Accounts approval → Issued.",
          "Contact guidance: if customer is waiting, contact the office and share Q-2027-0042.",
          "What happens next: office prices & submits; Accounts approves & stock verified; issued to customer, then field records acceptance/rejection and captures PO.",
          "Note: Edit draft lines possible while Draft; once office submits, editing stops. Buttons Edit draft lines / View draft."
        ],
        do: "Note where the draft is now; edit draft lines if needed while status is Draft; tell the customer the office is pricing the quotation.",
        next: "Step 7 shows the Issued quotation and available customer-response actions.",
        why: "The engineer must know the draft is saved and who has it next — otherwise they may wait or retype it; matches the A24 pending-status standard.",
        changed: "New saved-draft state and where-pending card; role of office vs field stated; draft edit rule clear. Existing save flow and statuses unchanged.",
        ask: "Is the handoff to the web office clear enough for a field engineer?",
        tech: "After create draft onSaved(id) → quotation/{id}. Status draft actions from QuotationsScreens: Edit draft lines only, field users prepare drafts only; office submits for Accounts approval, stock verification, issues. No API change."
      },
      {
        id: "issued-detail", shortTitle: "Issued quotation", title: "Issued quotation — present totals and record the customer response", route: "Android · Quotation detail", chapter: "Customer response", persona: "rohan",
        screen: issuedDetailPhone(),
        see: [
          "Header Q-2027-0042 · Issued · Sunrise Diagnostic Centre; summary card: Version 1, valid until 31 Jan 2027, PDF ready, total ₹1,42,500.00, PO not captured yet.",
          "Lines and totals: service ₹1,38,650 + part ₹2,950; Taxable ₹1,20,000, GST ₹21,600, Contingency ₹900, Grand total ₹1,42,500 — server-calculated.",
          "Customer response card: “Field visitor recorded customer acceptance” primary, “Capture customer PO” secondary.",
          "Reject quotation card: required Reason textarea and Reject quotation button; Amend (new version) link."
        ],
        do: "Show the issued quotation to the customer. If they accept, record acceptance; if they reject, enter the reason first; capture their PO once accepted.",
        next: "Step 8 shows the rejection error when no reason is entered.",
        why: "Recording the customer's real response on the spot keeps the office pipeline accurate and lets the next step (PO capture) start immediately.",
        changed: "Summary, lines, totals and customer response actions grouped into clear cards; rejection reason marked required; server totals labelled. Existing QuotationDetailScreen actions preserved.",
        ask: "Are the actions on an issued quotation clear about what to do first?",
        tech: "QuotationsScreens.kt QuotationDetailScreen issued actions: record customer acceptance (onAccept), Capture customer PO (onCapturePo), reject reason required (quotationRejectReasonError), Amend new version. Prices masked by role rules; totals server-calculated."
      },
      {
        id: "reject-error", shortTitle: "Reject error", title: "Reject quotation — required reason error explained in place", route: "Android · Quotation detail", chapter: "Customer response", persona: "rohan",
        screen: rejectedErrorPhone(),
        see: [
          "Error banner: “Couldn’t reject quotation — reason required. Nothing was changed; the quotation is still Issued.”",
          "Reject quotation card: Reason textarea outlined red with inline error explaining a reason is required for office + audit and giving examples (price, delivery time, scope).",
          "Button shows disabled while reason empty; helper says status stays Issued and customer can still accept; summary card restates What happened / Why / What to do."
        ],
        do: "Type the customer’s reason for rejection to enable the button, or record acceptance instead if the customer actually accepted.",
        next: "Step 9 shows the accepted state when the customer accepts.",
        why: "Without a reason the office cannot respond, amend or learn why the quote was lost; the error must explain that and preserve the quotation status.",
        changed: "Error uses banner + inline field + explanation; no invalid rejection saved; status remains Issued. Existing reject reason validation preserved.",
        ask: "Is it clear that the quotation stays Issued until a reason is entered?",
        tech: "QuotationsScreens.kt reject reason validation (quotationRejectReasonError) existing; error presentation follows A24. No API change."
      },
      {
        id: "accepted", shortTitle: "Accepted", title: "Customer accepted — record it and move to purchase order", route: "Android · Quotation detail", chapter: "Customer response", persona: "rohan",
        screen: acceptedDetailPhone(),
        see: [
          "Success card: Customer acceptance recorded · Version 1 · recorded by Rohan Mehta · 01 Jan 2027, 12:40 IST.",
          "Quotation summary: Accepted pill, valid until, PDF ready, total ₹1,42,500.00, PO not captured yet, next step Capture customer PO.",
          "Where-next card: Issued → Accepted ✓ → Capture PO (current) → Accounts approves PO; explains parts release only after Accounts approves PO, mismatch needs exception reason.",
          "Primary Capture customer PO; secondary View quotation PDF and Amend (new version)."
        ],
        do: "Record that you captured acceptance; then tap Capture customer PO to enter the customer's PO details.",
        next: "Step 10 opens the Capture customer PO form.",
        why: "Acceptance is a commitment point; the next action must be obvious so the PO and release are not delayed.",
        changed: "New acceptance confirmation state plus next-step pending card; actions follow live accepted-quotation actions (View PO/Capture PO/Amend).",
        ask: "Is the path from acceptance to PO capture obvious?",
        tech: "QuotationsScreens accepted state actions: View purchase order (if linked), Capture customer PO, Amend new version. Acceptance recording existing. No API change."
      },
      {
        id: "po-form", shortTitle: "Capture PO", title: "Capture customer PO — PO details and lines, server-calculated value", route: "Android · Capture customer PO", chapter: "Purchase order", persona: "rohan",
        screen: poFormPhone(),
        see: [
          "Header Capture customer PO · Q-2027-0042 · Sunrise Diagnostic Centre.",
          "Customer purchase order card: PO number PO-2027-0018, PO date 01 Jan 2027.",
          "PO lines card: line prefilled from quotation — Description Annual preventive maintenance — X-ray suite, Qty 1, Rate ₹1,13,400.00, GST 18%; helper says edit to match customer PO; server calculates PO value and mismatch on save; Add line.",
          "Info banner: PO value and mismatch are calculated on save; web office approves PO before parts can be released; totals not calculated on phone. Button Save purchase order; offline saved-on-device note."
        ],
        do: "Enter PO number and date, adjust lines to match the customer's PO, then Save purchase order.",
        next: "Step 11 shows the saved PO with mismatch and pending approval status.",
        why: "Capturing the PO while still with the customer avoids missing attachments or wrong numbers; editable lines handle POs that differ from the quote line-for-line.",
        changed: "PO fields grouped in two clear cards, prefilled lines with editable fields and server-calc note; existing PO form fields and save behaviour preserved.",
        ask: "Are the PO form fields and the server-calculated warning clear?",
        tech: "PurchaseOrderScreens.kt PurchaseOrderFormScreen: PO number, PO date, lines from quotation with description/quantity/rateRupees/discountRupees/gstPercent/hsnSac; server calculates value + mismatch; existing validation. No client totals."
      },
      {
        id: "po-saved", shortTitle: "PO saved", title: "PO saved — mismatch flagged and waiting with Accounts approval", route: "Android · Purchase order detail", chapter: "Purchase order", persona: "rohan",
        screen: poSavedPhone(),
        see: [
          "Success card: Purchase order saved · PO-2027-0018 · 01 Jan 2027, 12:52 IST.",
          "Comparison card: PO value ₹1,39,800.00 vs quotation total ₹1,42,500.00; mismatch −₹2,700.00 (PO lower than quotation); Pending approval pill; warning banner says web office must record an exception reason before approving.",
          "Where-is-it-pending card (A24, warn): Waiting with Accounts user approval (web office) · Step 1 of 1 · submitted time; tracker PO captured ✓ → Accounts approval → Approved → Parts release; exception reason required for mismatch; parts cannot be released until approved; contact Accounts team sharing PO-2027-0018.",
          "Note about rejection and editing/resubmitting; buttons Back to quotation / Refresh status."
        ],
        do: "Tell the office/Accounts team the PO is waiting approval, especially if the customer needs parts urgently; check the quotation/PO status after refresh.",
        next: "Step 12 summarises decisions for approval.",
        why: "The field engineer and customer need to know why parts are not yet released — the PO value differs, so Accounts must approve with an exception reason.",
        changed: "New mismatch + where-pending status after saving; ties to Flow 07 web PO mismatch approval; no new statuses. Follows A24 error/pending standard.",
        ask: "Is the mismatch and pending-approval reason clear enough for the field engineer to explain to the customer?",
        tech: "PurchaseOrderDetailScreen: PO value, quotation total, mismatch, status, lines; server-calculated values from existing APIs. Approval remains web-only (Flow 07). Rejection/edit-resubmit note to verify against live behaviour."
      },
      {
        id: "approval", shortTitle: "Approval", title: "Approval summary & questions", route: "Approval summary", chapter: "Approve the flow", persona: "rohan",
        screen: approvalSheet(),
        see: "A printable summary of seven design points and the confirmations needed for Android quotations and PO capture.",
        do: "Use Print / Save PDF or record comments in flow-13-android-quotations/feedback.md.",
        next: "Once approved, the existing Android quotation and PO routes can be refined to this UX without changing server pricing or approval rules.",
        why: "Approving the field/office boundary avoids rework across Android, web commercial and backend teams.",
        ask: "Do you approve Flow 13 as shown, or what should change?",
        tech: "No implementation before sign-off. Uses existing routes and view models; no new deps (A19), no client pricing, no API change; confirm PO edit-after-reject and reject-reason enforcement noted in approval sheet."
      }
    ]
  };
})();

/* Flow 09 — Android field app (clickable mobile mockup). SAMPLE DATA only. */
(function () {
  "use strict";
  var U = window.MockUI;

  function statusBar(light) {
    return `<div class="m-status"${light ? ' style="color:#fff;position:absolute;left:0;right:0;top:0;z-index:2"' : ""}><span>9:41</span><span class="m-status-icons">${U.icon("phone", 10)} ${U.icon("chart", 10)} ${U.icon("check", 10)}</span></div>`;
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

  function bottomNav(active) {
    var tabs = [
      ["home", "Home", "inventory"],
      ["tickets", "My tickets", "ticket"],
      ["proposals", "Proposals", "receipt"],
      ["settings", "Settings", "config"]
    ];
    return `<div class="m-bottom-nav">` + tabs.map(function (t) {
      return `<div class="m-tab${t[0] === active ? " active" : ""}"><span class="m-tab-ico">${U.icon(t[2], 17)}</span><span>${t[1]}</span></div>`;
    }).join("") + `</div>`;
  }

  function phone(inner) {
    return `<div class="phone"><div class="phone-screen">${statusBar()}${inner}</div></div>`;
  }

  function screenPhone(inner, caption) {
    return `<div class="phone-stage"><div><div class="phone"><div class="phone-screen">${statusBar()}${inner}</div></div>${caption ? `<div class="phone-caption">${caption}</div>` : ""}</div></div>`;
  }

  function pairPhones(leftInner, rightInner, leftCaption, rightCaption) {
    return `<div class="phone-pair">
      <div>${phone(leftInner)}${leftCaption ? `<div class="phone-caption">${leftCaption}</div>` : ""}</div>
      <div>${phone(rightInner)}${rightCaption ? `<div class="phone-caption">${rightCaption}</div>` : ""}</div>
    </div>`;
  }

  function coverScreen() {
    return `<div class="site-page"><div class="cover">
      <div class="cover-top"><span class="eyebrow">Flow 09 · Android field app</span>
        <h1>Capture visits, raise tickets and complete work from the field — even on a weak network</h1>
        <p class="cover-sub">How Rohan Mehta (Field engineer) signs in, captures a centre with OCR, reviews fields, tracks proposals, raises a service ticket, adds material with a replacement photo, completes a visit and views the service report — using the Material 3 + Manrope design system with light and dark themes.</p>
        <div class="cover-personas">
          <div class="cover-persona">${U.avatar("rohan")}<div><strong>Rohan Mehta</strong><span>Field engineer · Android phone, one-handed, outdoors</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.icon("phone", 18)}<div><strong>Offline-first</strong><span>Drafts saved on device, sync when online</span></div></div>
          <span class="cover-arrow">${U.icon("arrowRight", 16)}</span>
          <div class="cover-persona">${U.icon("shield", 18)}<div><strong>Same rules as web</strong><span>Approval, stock and service report rules unchanged</span></div></div>
        </div></div>
      <div class="cover-body">
        <div class="cover-section-label">The field journey you are approving</div>
        <div class="journey-grid">
          <div class="journey-card"><span class="j-num">1</span><h3>Sign in &amp; home</h3><p>Password show/hide, product-wide login, Home with clear primary actions and a bottom-nav concept (pending A16).</p></div>
          <div class="journey-card"><span class="j-num">2</span><h3>Capture a centre</h3><p>Camera frame with guidance, OCR stages, review form with inline errors and offline save.</p></div>
          <div class="journey-card"><span class="j-num">3</span><h3>Proposals</h3><p>Sent centre requests with status and clear “Edit &amp; resubmit” when returned for changes.</p></div>
          <div class="journey-card"><span class="j-num">4</span><h3>Service visit &amp; ticket</h3><p>Service centre search, New ticket with Service types only, My tickets states and ticket detail.</p></div>
          <div class="journey-card"><span class="j-num">5</span><h3>Material &amp; completion</h3><p>Add material with barcode scan and replacement photo; completion outcomes and owner verification.</p></div>
          <div class="journey-card"><span class="j-num">6</span><h3>Report, commercial &amp; settings</h3><p>Service report PDF actions, quotations/PO status, keyboard-safe Settings and server URL.</p></div>
        </div>
        <div class="cover-foot"><div><h4>What you are approving</h4><ul class="cover-list">
          <li>Shared keyboard-safe forms and a documented light/dark token map (cards 12dp, flat hero, status icon + text).</li>
          <li>Home bottom-navigation concept using existing destinations only — blocked on A16 approval.</li>
          <li>My tickets loading/slow/error/empty/retry states plus the implementation root-cause note.</li>
          <li>After every submit, a clear where-is-it-pending status: stage, role or named approver, waiting time, next step and who to contact. Errors say what happened, why and what to do next.</li>
          <li>Field capture, material, completion and service report screens polished without changing OCR, offline, sync, OIDC or API logic.</li>
          <li>Phone screens shown at 360dp with 48dp touch targets; existing Phone + Material modules preserved.</li>
        </ul></div>
        <div class="cover-note"><span class="sample-tag">Sample data</span><br><br>Person: Rohan Mehta (Field engineer) · Sunrise Diagnostic Centre · TKT-2027-0042 / 0041 · MAT-XR-001.<br><br>Design mockup only — nothing is saved, sent or connected to the live app. Bottom navigation is a concept pending A16 approval.</div></div>
      </div>
    </div></div>`;
  }

  function loginPhone() {
    return screenPhone(`
      <div style="padding:8px 14px 8px">
        <div style="text-align:center;margin-bottom:6px">
          <div class="brand-logo" style="margin:0 auto 9px;width:40px;height:40px;font-size:20px;border-radius:11px;background:#0b4f45">AM</div>
          <div style="font-family:Arial,Helvetica,sans-serif;font-size:20px;font-weight:700;color:#0a1f1a">Field service</div>
          <div class="m-greeting" style="margin-top:2px">Sign in to capture centres and work your visits.</div>
        </div>
        <div class="m-card" style="padding:10px 12px">
          <div class="m-field"><label>Mobile number</label><input type="text" value="+91 98666 77889" placeholder="+91…"></div>
          <div class="m-field">
            <div class="m-row"><label>Password</label><span class="inline-link" style="font-size:12px">Show</span></div>
            <input type="password" value="" placeholder="Enter your password">
          </div>
          <div class="m-btn">Sign in ${U.icon("arrowRight", 14)}</div>
          <div class="m-divider"></div>
          <div class="m-btn m-btn-secondary">Sign in with identity provider</div>
          <div class="m-hint" style="text-align:center;margin-top:8px">Forgot password? Ask your administrator.</div>
        </div>
        <div class="m-card" style="padding:10px 12px">
          <div class="m-section-label" style="margin-top:0">Server</div>
          <div class="m-field" style="margin-bottom:7px"><label>Server URL</label><input type="text" value="https://api.example.test"><span class="m-hint">HTTPS only. No path or trailing slash.</span></div>
          <div class="m-row"><span class="m-pill pill-success">${U.icon("check", 9)} Connected</span><span class="inline-link" style="font-size:12px">Test connection</span></div>
        </div>
      </div>`, "Login — keyboard-safe, phone/password + OIDC branch preserved");
  }

  function homePhone() {
    return screenPhone(`
      ${topBar({ back: false, title: '<span style="display:flex;align-items:center;gap:7px"><span class="brand-logo" style="width:26px;height:26px;font-size:14px;border-radius:7px;background:#0b4f45">AM</span><span style="font-size:14px;font-weight:700">Anita Medical</span></span>', subtitle: "", action: '<span class="m-icon-btn">' + U.icon("config", 15) + "</span>" })}
      <div class="m-body" style="padding-bottom:14px">
        <div class="m-greeting">Good morning, Rohan</div>
        <div class="m-hero">
          <div style="font-size:12px;letter-spacing:.08em;font-weight:700;color:#9fdfcd;text-transform:uppercase;margin-bottom:4px">My work</div>
          <h2>Ready for today’s visits?</h2>
          <p>Capture a centre, raise a service ticket or check proposals that need changes — drafts stay on this device if the network drops.</p>
          <div class="m-hero-btn">${U.icon("phone", 14)} Capture a centre</div>
        </div>
        <div class="m-action-card"><span class="m-action-icon">${U.icon("ticket", 17)}</span><div><strong>Start a service ticket</strong><span>Choose an approved centre and equipment</span></div><span class="m-chev">${U.icon("arrowRight", 15)}</span></div>
        <div class="m-action-card"><span class="m-action-icon">${U.icon("receipt", 17)}</span><div><strong>My tickets</strong><span>Track your service visits</span></div><span class="m-chev">${U.icon("arrowRight", 15)}</span></div>
        <div class="m-action-card"><span class="m-action-icon">${U.icon("directory", 17)}</span><div><strong>My proposals</strong><span>Centre requests you have sent</span></div><span class="m-chev">${U.icon("arrowRight", 15)}</span></div>
        <div class="m-section-label">How a visit works</div>
        <div class="m-card" style="padding:10px 12px">
          <div class="m-ocr-steps">
            <div class="m-ocr-step"><span class="m-ocr-dot">1</span><span>Capture the centre and review fields</span></div>
            <div class="m-ocr-step"><span class="m-ocr-dot">2</span><span>Raise a service ticket when approved</span></div>
            <div class="m-ocr-step"><span class="m-ocr-dot">3</span><span>Add materials, complete visit, view report</span></div>
          </div>
        </div>
      </div>
      ${bottomNav("home")}`, "Home — flat 12dp hero, 48dp actions; bottom navigation is a concept pending A16 approval");
  }

  function capturePhone() {
    return screenPhone(`
      ${topBar({ title: "Capture centre", subtitle: "Sunrise Diagnostic Centre or new centre", action: '<span class="m-icon-btn">' + U.icon("x", 14) + "</span>" })}
      <div style="padding:0 12px 12px">
        <div class="m-camera">
          <div class="m-cam-top"><span>Centre front or shop board</span><span>Auto flash</span></div>
          <div class="cam-frame"></div>
          <div style="position:absolute;left:16px;right:16px;top:34px;z-index:1;text-align:center;font-size:12px;color:#eaf4f0;background:rgba(0,0,0,0.45);border-radius:6px;padding:4px 6px">Keep the board inside the frame — avoid glare and blur</div>
          <div class="m-cam-bottom"><span class="m-cam-side">${U.icon("eye", 15)}</span><span class="m-shutter"></span><span class="m-cam-side">${U.icon("upload", 15)}</span></div>
        </div>
        <div class="m-card" style="margin-top:10px">
          <div class="m-section-label" style="margin-top:0">After you capture</div>
          <div class="m-ocr-steps">
            <div class="m-ocr-step done"><span class="m-ocr-dot">${U.icon("check", 11)}</span><span>Photo captured — blur and glare check passed</span></div>
            <div class="m-ocr-step done"><span class="m-ocr-dot">${U.icon("check", 11)}</span><span>Reading text from the photo</span></div>
            <div class="m-ocr-step"><span class="m-ocr-dot">3</span><span>Extracting fields (name, address, contact)</span></div>
            <div class="m-ocr-step todo"><span class="m-ocr-dot">4</span><span>Review extracted fields</span></div>
          </div>
          <div class="m-banner m-banner-info" style="margin:9px 0 0">${U.icon("info", 12)}<span>If a photo is blurry or text cannot be read, the app asks you to retake it or type the fields manually.</span></div>
        </div>
      </div>`, "Capture — camera guidance + OCR stages mapped to existing app state");
  }

  function reviewPhone() {
    return screenPhone(`
      ${topBar({ title: "Review centre", subtitle: "Check the extracted fields before submitting" })}
      <div class="m-body">
        <div class="m-banner m-banner-info">${U.icon("info", 12)}<span><strong>Extracted from 2 photos.</strong> Check and correct anything that looks wrong — you can edit every field.</span></div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Centre details</div>
          <div class="m-field"><label>Centre name <span class="req">*</span></label><input type="text" value="Sunrise Diagnostic Centre"></div>
          <div class="m-field"><label>Centre type</label><input type="text" value="Diagnostic centre"></div>
          <div class="m-field"><label>District <span class="req">*</span></label><input type="text" value="Pune"></div>
          <div class="m-field"><label>PIN code <span class="req">*</span></label><input type="text" value="411001"></div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Contact</div>
          <div class="m-field"><label>Contact person</label><input type="text" value="Dr. Meera Joshi"></div>
          <div class="m-field" style="margin-bottom:3px"><label>Phone <span class="req">*</span></label><input type="text" value="+91 98765 43210"><span class="m-hint">Include country code — for example +91.</span></div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Services</div>
          <div class="m-chip-row"><span class="m-chip active">X-Ray</span><span class="m-chip active">Ultrasound</span><span class="m-chip active">ECG</span><span class="m-chip">+ Add</span></div>
        </div>
        <div class="m-banner m-banner-ok">${U.icon("check", 12)}<span><strong>Saved on this device.</strong> This proposal will sync automatically when you are online. You can keep working offline.</span></div>
        <div class="m-row" style="gap:8px"><div class="m-btn m-btn-secondary" style="flex:1">Save draft</div><div class="m-btn" style="flex:1.2">Submit proposal</div></div>
      </div>`, "Centre review — sectioned form, inline errors and offline save");
  }

  function submittedPhone() {
    return screenPhone(`
      ${topBar({ title: "Proposal submitted", subtitle: "Sunrise Diagnostic Centre", action: '<span class="inline-link" style="font-size:12px">Done</span>' })}
      <div class="m-body">
        <div class="m-card" style="text-align:center;padding:13px 12px">
          <div style="width:38px;height:38px;border-radius:50%;background:#ddeee4;color:#15603a;display:grid;place-items:center;margin:0 auto 7px">${U.icon("check", 18)}</div>
          <strong style="font-size:13px">Proposal submitted</strong>
          <div class="m-hint" style="margin-top:3px">Submitted 01 Jan, 09:12 IST · synced ✓</div>
        </div>
        <div class="m-where">
          <div class="m-where-head"><span class="m-where-ico">${U.icon("clock", 13)}</span><div><strong>Waiting with Reporting manager</strong><span class="m-where-sub">Arjun Deshmukh · Reporting manager · Step 1 of 1</span></div></div>
          <div class="m-where-steps"><span class="done">Submitted ✓</span> → <span class="now">Pending approval</span> → <span>Centre created</span></div>
          <div class="m-where-hint">Waiting 2 days. If it is urgent, contact Arjun Deshmukh (Reporting manager) and ask them to open <strong>Centre approvals</strong>.</div>
        </div>
        <div class="m-card" style="margin-top:10px">
          <div class="m-section-label" style="margin-top:0">What happens next</div>
          <div class="m-list-item"><div class="m-list-main"><strong>If approved</strong><span>Centre master is created and you can raise service tickets for it.</span></div><span class="m-pill pill-success">Approved</span></div>
          <div class="m-list-item"><div class="m-list-main"><strong>If returned</strong><span>You see the reviewer’s note and can edit &amp; resubmit.</span></div><span class="m-pill pill-warning">Needs changes</span></div>
          <div class="m-list-item"><div class="m-list-main"><strong>If rejected</strong><span>The reason is shown on the proposal; it is closed.</span></div><span class="m-pill pill-danger">Rejected</span></div>
        </div>
        <div class="m-banner m-banner-info">${U.icon("info", 12)}<span>Submitted without network? The card shows “Queued on this device” until sync finishes, then switches to the waiting status above.</span></div>
        <div class="m-row" style="gap:8px"><div class="m-btn m-btn-secondary" style="flex:1">Back to home</div><div class="m-btn" style="flex:1.2">View my proposals</div></div>
      </div>`, "After submit — where it went, who has it now, next step and who to contact");
  }

  function proposalsPhone() {
    return screenPhone(`
      ${topBar({ title: "My proposals", subtitle: "Centre requests you have sent", action: '<span class="inline-link" style="font-size:12px">Refresh</span>' })}
      <div class="m-body">
        <div class="m-banner m-banner-info">${U.icon("info", 12)}<span>Offline changes are saved on this device and sync when online.</span></div>
        <div class="m-card">
          <div class="m-row"><div><strong style="font-size:12.5px">Sunrise Diagnostic Centre</strong><span class="m-hint" style="display:block">New centre · Pune</span></div><span class="m-pill pill-warning">Pending review</span></div>
          <div class="m-hint" style="margin-top:5px">Submitted 2 days ago · 3 photos · synced ✓</div>
          <div class="m-where">
            <div class="m-where-head"><span class="m-where-ico">${U.icon("clock", 13)}</span><div><strong>Waiting with Reporting manager</strong><span class="m-where-sub">Arjun Deshmukh · Reporting manager · Step 1 of 1</span></div></div>
            <div class="m-where-steps"><span class="done">Submitted ✓</span> → <span class="now">Pending approval</span> → <span>Approved</span></div>
            <div class="m-where-hint">Waiting 2 days. Urgent? Contact your reporting manager and ask them to review it in Centre approvals.</div>
          </div>
        </div>
        <div class="m-card" style="border-color:#e7c0be">
          <div class="m-row"><div><strong style="font-size:12.5px">Metro Diagnostics Andheri</strong><span class="m-hint" style="display:block">Update centre · Mumbai</span></div><span class="m-pill pill-warning">Needs changes</span></div>
          <div class="m-banner m-banner-warn" style="margin:8px 0 7px">${U.icon("alert", 12)}<span><strong>Returned by Arjun Deshmukh · Reporting manager:</strong> “Phone number differs from the shop board photo — please re-capture the board and submit again.”</span></div>
          <div class="m-btn m-btn-secondary" style="min-height:40px">Edit &amp; resubmit</div>
          <div class="m-hint" style="text-align:center;margin-top:5px">Resubmitting sends it back to Reporting manager for review.</div>
        </div>
        <div class="m-card">
          <div class="m-row"><div><strong style="font-size:12.5px">LifeCare Diagnostics</strong><span class="m-hint" style="display:block">Update centre · Nagpur</span></div><span class="m-pill pill-success">Approved</span></div>
          <div class="m-divider"></div>
          <div class="m-hint">Approved by Arjun Deshmukh · Reporting manager · 14 Dec 2026 · centre master updated</div>
        </div>
      </div>
      ${bottomNav("proposals")}`, "Proposals — pending shows who has it and what to do; returned shows the reviewer note");
  }

  function proposalResubmitPhones() {
    var detail = `${topBar({ title: "Proposal details", subtitle: "Metro Diagnostics Andheri · update centre" })}
      <div class="m-body">
        <div class="m-card">
          <div class="m-row"><div><strong style="font-size:12.5px">Metro Diagnostics Andheri</strong><span class="m-hint" style="display:block">Update centre · Mumbai · submitted 2 days ago</span></div><span class="m-pill pill-warning">Needs changes</span></div>
        </div>
        <div class="m-banner m-banner-warn">${U.icon("alert", 12)}<span><strong>Returned by Arjun Deshmukh · Reporting manager · 01 Jan 2027, 11:40 IST:</strong> “Phone number differs from the shop board photo — please re-capture the board and submit again.”</span></div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Requested changes</div>
          <div class="m-kv">
            <div><dt>Contact person</dt><dd>Dr. Meera Joshi</dd></div>
            <div><dt>Phone</dt><dd>+91 98200 11223</dd></div>
            <div><dt>Working hours</dt><dd>9:00 AM – 8:00 PM</dd></div>
            <div><dt>Address</dt><dd>Andheri East, Mumbai 400069</dd></div>
          </div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">What to do</div>
          <div class="m-hint" style="line-height:1.6">1. Open Edit &amp; resubmit.<br>2. Correct the phone number or re-capture the shop-board photo.<br>3. Add a short reason and Resubmit for approval.</div>
        </div>
        <div class="m-btn">Edit &amp; resubmit</div>
        <div class="m-hint" style="text-align:center;margin-top:6px">Back to proposals</div>
      </div>`;
    var edit = `${topBar({ title: "Edit & resubmit", subtitle: "Metro Diagnostics Andheri · returned proposal" })}
      <div class="m-body">
        <div class="m-banner m-banner-info">${U.icon("info", 12)}<span><strong>Your changes go back to Reporting manager for review.</strong> The returned request stays in history with the reviewer note.</span></div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Centre changes</div>
          <div class="m-field"><label>Centre name</label><input type="text" value="Metro Diagnostics Andheri"></div>
          <div class="m-field-row" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div class="m-field"><label>Centre code</label><input type="text" value="CEN-MUM-0207"></div>
            <div class="m-field"><label>Contact person</label><input type="text" value="Dr. Meera Joshi"></div>
          </div>
          <div class="m-field"><label>Phone <span class="req">*</span></label><input type="text" value="+91 98200 11224"><span class="m-hint">Corrected from the new shop-board photo — include country code.</span></div>
          <div class="m-field"><label>Working hours</label><input type="text" value="9:00 AM – 8:00 PM"></div>
          <div class="m-field" style="margin-bottom:0"><label>GSTIN</label><input type="text" value="27ABCDE1234F1Z5"></div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Address changes</div>
          <div class="m-field"><label>Address line 1</label><input type="text" value="Shop 4, Metro Plaza"></div>
          <div class="m-field-row" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div class="m-field"><label>District</label><input type="text" value="Mumbai"></div>
            <div class="m-field"><label>State</label><input type="text" value="Maharashtra"></div>
          </div>
          <div class="m-field" style="margin-bottom:0"><label>PIN</label><input type="text" value="400069"></div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Reason</div>
          <div class="m-field" style="margin-bottom:4px"><textarea rows="2">Phone number corrected as per new shop-board photo.</textarea><span class="m-hint">Required — explains the change to the reviewer.</span></div>
        </div>
        <div class="m-btn">Resubmit for approval</div>
        <div class="m-hint" style="text-align:center;margin-top:5px">Next status: Pending review with Reporting manager.</div>
      </div>`;
    return pairPhones(detail, edit, "Returned proposal — reviewer note, what to do and Edit & resubmit", "Edit & resubmit — prefilled centre/address changes and reason");
  }

  function searchPhone() {
    return `${topBar({ title: "Service visit", subtitle: "Choose an approved centre" })}
      <div class="m-body">
        <div class="m-field"><label>Search approved centres</label><input type="search" value="Sunrise"><span class="m-hint">Search by centre name, district or code.</span></div>
        <div class="m-row" style="margin-bottom:8px"><div class="m-btn" style="min-height:40px;flex:1">Search</div></div>
        <div class="m-card" style="border-color:#0b5d4f;background:#f0f6f4">
          <div class="m-row"><div><strong style="font-size:12.5px">Sunrise Diagnostic Centre</strong><span class="m-hint" style="display:block">MG Road, Pune 411001 · +91 98765 43210</span></div><span class="m-pill pill-success">Approved</span></div>
          <div class="m-divider"></div>
          <div class="m-chip-row"><span class="m-chip active">X-Ray</span><span class="m-chip active">Ultrasound</span><span class="m-chip active">ECG</span></div>
        </div>
        <div class="m-card"><div class="m-row"><div><strong style="font-size:12.5px">Metro Diagnostics Andheri</strong><span class="m-hint" style="display:block">Andheri East, Mumbai 400069</span></div><span class="m-pill pill-success">Approved</span></div></div>
        <div class="m-card"><div class="m-row"><div><strong style="font-size:12.5px">LifeCare Diagnostics</strong><span class="m-hint" style="display:block">Nagpur 440010</span></div><span class="m-pill pill-success">Approved</span></div></div>
        <div class="m-hint" style="text-align:center">Only approved centres appear here. Centre not listed? Capture it as a proposal first.</div>
      </div>`;
  }

  function newTicketPhone() {
    return `${topBar({ title: "New service ticket", subtitle: "Sunrise Diagnostic Centre" })}
      <div class="m-body">
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Centre &amp; equipment</div>
          <div class="m-kv">
            <div><dt>Centre</dt><dd>Sunrise Diagnostic Centre</dd></div>
            <div><dt>Equipment</dt><dd>Prestige X-Ray 500</dd></div>
            <div><dt>Serial</dt><dd class="mono">XR-500-8821</dd></div>
            <div><dt>Billing mode</dt><dd>Customer billable</dd></div>
          </div>
          <div class="m-divider"></div>
          <span class="inline-link" style="font-size:12px">Change equipment</span>
        </div>
        <div class="m-card">
          <div class="m-field"><label>Service type <span class="req">*</span></label>
            <select><option>Preventive maintenance — X-ray suite</option><option>Installation &amp; commissioning</option><option>Calibration — on-site</option></select>
            <span class="m-hint">Service types only — these decide whether manager approval is needed. Billable Services belong on quotations.</span>
          </div>
          <div class="m-field" style="margin-bottom:4px"><label>Visit notes <span class="req">*</span></label><textarea>Fuse blown; tube fuse replacement required before calibration.</textarea><span class="m-hint">Describe what the engineer found — the manager reads this before approving.</span></div>
        </div>
        <div class="m-banner m-banner-ok">${U.icon("check", 12)}<span>Requires manager approval. The ticket is saved on this device and syncs when online.</span></div>
        <div class="m-btn">Raise service ticket</div>
      </div>`;
  }

  function myTicketsPhone() {
    return screenPhone(`
      ${topBar({ title: "My tickets", subtitle: "Service visits you have raised", action: '<span class="inline-link" style="font-size:12px">Refresh</span>' })}
      <div class="m-body">
        <div class="m-card">
          <div class="m-row"><div><strong style="font-size:12.5px">TKT-2027-0042</strong><span class="m-hint" style="display:block">Sunrise Diagnostic Centre</span></div><span class="m-pill pill-warning">Pending approval</span></div>
          <div class="m-divider"></div>
          <div class="m-hint">Preventive maintenance — X-ray suite · submitted 12 min ago</div>
          <div class="m-where">
            <div class="m-where-head"><span class="m-where-ico">${U.icon("clock", 13)}</span><div><strong>Waiting with Arjun Deshmukh · Reporting manager</strong><span class="m-where-sub">Step 1 of 1 · Manager approval · 12 min ago</span></div></div>
            <div class="m-where-hint">If urgent, contact your reporting manager and ask them to review it in the Ticket queue.</div>
          </div>
        </div>
        <div class="m-card" style="border-color:#bcdcd5">
          <div class="m-row"><div><strong style="font-size:12.5px">TKT-2027-0041</strong><span class="m-hint" style="display:block">LifeCare Diagnostics</span></div><span class="m-pill pill-info">In progress</span></div>
          <div class="m-divider"></div>
          <div class="m-hint">Approved by Arjun Deshmukh · Cooling fan replacement · updated 1 h ago</div>
          <div class="m-where m-where--warn">
            <div class="m-where-head"><span class="m-where-ico">${U.icon("clock", 13)}</span><div><strong>1 material waiting with Inventory</strong><span class="m-where-sub">Priya Nair · Inventory user · submitted 1 h ago</span></div></div>
            <div class="m-where-steps"><span class="done">Visit in progress</span> → <span class="now">Inventory approval</span> → <span>Complete visit</span></div>
          </div>
        </div>
        <div class="m-card">
          <div class="m-row"><div><strong style="font-size:12.5px">TKT-2027-0038</strong><span class="m-hint" style="display:block">Sunrise Diagnostic Centre</span></div><span class="m-pill pill-success">Completed</span></div>
          <div class="m-divider"></div>
          <div class="m-hint">Approved by Arjun Deshmukh · completed 28 Dec 2026 · Service report ready</div>
        </div>
        <div class="m-hint" style="text-align:center">Approvers see the title “Ticket queue” on this screen instead of “My tickets”.</div>
      </div>
      ${bottomNav("tickets")}`, "My tickets — each card says who has it now and what is pending");
  }

  function loadingErrorPhones() {
    var loading = `${topBar({ title: "My tickets", subtitle: "Service visits you have raised", action: '<span class="inline-link" style="font-size:12px">Refresh</span>' })}
      <div class="m-body">
        <div class="m-card" style="text-align:center;padding:18px 14px">
          <div style="width:28px;height:28px;border:3px solid #d9e2dd;border-top-color:#0b5d4f;border-radius:50%;margin:0 auto 9px"></div>
          <strong style="font-size:12.5px">Loading tickets…</strong>
          <div class="m-hint" style="margin-top:3px">Checking for your latest service visits.</div>
        </div>
        <div class="m-banner m-banner-info">${U.icon("clock", 12)}<span><strong>Still waiting?</strong> After a short wait the screen shows “Taking longer than expected…” with <strong>Retry</strong> and <strong>Keep waiting</strong> options instead of an endless blank spinner.</span></div>
        <div class="m-hint" style="text-align:center">No timeout number is fixed in the design — Android dev confirms the threshold.</div>
      </div>`;
    var error = `${topBar({ title: "My tickets", subtitle: "Service visits you have raised", action: '<span class="inline-link" style="font-size:12px">Refresh</span>' })}
      <div class="m-body">
        <div class="m-card m-error-card" style="text-align:center;padding:15px 14px">
          <div style="width:36px;height:36px;border-radius:50%;background:#fceceb;color:#99302e;display:grid;place-items:center;margin:0 auto 8px">${U.icon("alert", 17)}</div>
          <strong style="font-size:12.5px">Couldn’t load tickets</strong>
          <div class="m-hint" style="margin-top:4px;text-align:left"><strong>Why:</strong> this device has no internet connection.</div>
          <div class="m-hint" style="margin-top:3px;text-align:left"><strong>What to do:</strong> reconnect to Wi-Fi or mobile data, then tap Try again. Tickets already on screen stay visible.</div>
          <div class="m-btn" style="margin-top:10px">Try again</div>
        </div>
        <div class="m-card"><div class="m-section-label" style="margin-top:0">Other errors are named the same way</div><div class="m-hint" style="margin:0;line-height:1.6">• <strong>Session expired</strong> — sign in again to continue.<br>• <strong>Server didn’t respond</strong> (timeout) — your data is safe; tap Try again.<br>• <strong>No permission</strong> — ask your manager to check your role.</div></div>
      </div>`;
    return pairPhones(loading, error, "Slow network — labelled loading + delayed hint", "Error — reason, what to do, and Retry");
  }

  function ticketDetailPhone() {
    return screenPhone(`
      ${topBar({ title: "TKT-2027-0041", subtitle: "LifeCare Diagnostics", action: '<span class="inline-link" style="font-size:12px">Refresh</span>' })}
      <div class="m-body">
        <div class="m-row" style="margin-bottom:8px"><span class="m-pill pill-info">${U.icon("clock", 9)} In progress</span><span class="m-hint">Cooling fan replacement</span></div>
        <div class="m-card">
          <div class="m-kv">
            <div><dt>Centre</dt><dd>LifeCare Diagnostics</dd></div>
            <div><dt>Equipment</dt><dd>CT Scanner 128</dd></div>
            <div><dt>Engineer</dt><dd>Rohan Mehta</dd></div>
            <div><dt>Approved by</dt><dd>Arjun Deshmukh (Reporting manager)</dd></div>
          </div>
        </div>
        <div class="m-banner m-banner-warn">${U.icon("alert", 12)}<span><strong>Completion blocked — 1 material is waiting with Inventory.</strong> Inventory must approve or reject X-Ray Tube Fuse 5A before you can complete this visit.</span></div>
        <div class="m-where m-where--warn">
          <div class="m-where-head"><span class="m-where-ico">${U.icon("clock", 13)}</span><div><strong>Waiting with Inventory approval queue</strong><span class="m-where-sub">Priya Nair · Inventory user · Step 1 of 1 · submitted 1 h ago</span></div></div>
          <div class="m-where-steps"><span class="done">Submitted ✓</span> → <span class="now">Pending approval</span> → <span>Approved / Rejected</span></div>
          <div class="m-where-hint">You cannot approve your own request. If it is urgent, contact Priya Nair or another inventory approver and share movement <strong>TX-2027-0194</strong>.</div>
        </div>
        <div class="m-section-label">Materials</div>
        <div class="m-card">
          <div class="m-list-item">
            <div class="m-list-main"><strong>X-Ray Tube Fuse 5A</strong><span>Used 2 pcs · MAT-XR-001 · TX-2027-0194</span></div>
            <span class="m-pill pill-warning">Pending · Inventory</span>
          </div>
          <div class="m-list-item">
            <div class="m-list-main"><strong>Cooling Fan Assembly</strong><span>Used 1 pc · MAT-XR-014</span></div>
            <span class="m-pill pill-success">Approved</span>
          </div>
          <div class="m-divider"></div>
          <div class="m-row"><span class="inline-link" style="font-size:12px">${U.icon("plus", 12)} Add material</span><span class="m-hint">1 pending · 1 approved</span></div>
        </div>
        <div class="m-section-label">Visit evidence</div>
        <div class="m-card">
          <div class="m-evidence">
            <div class="m-thumb">${U.slipSvg()}</div>
            <div class="m-list-main"><strong>Material slip — X-Ray Tube Fuse 5A</strong><span>Uploaded · synced ✓</span></div>
          </div>
        </div>
        <div class="m-row" style="gap:8px"><div class="m-btn m-btn-secondary" style="flex:1;opacity:.55">Complete visit</div><div class="m-btn m-btn-secondary" style="flex:1;opacity:.55">View report</div></div>
        <div class="m-hint" style="text-align:center;margin-top:4px">Complete visit unlocks when inventory decides the pending material; the report is ready after completion.</div>
      </div>`, "Ticket detail — completion blocked by named pending step and approver queue");
  }

  function addMaterialPhone() {
    return screenPhone(`
      ${topBar({ title: "Add material", subtitle: "TKT-2027-0041 · LifeCare Diagnostics" })}
      <div class="m-body">
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Material</div>
          <div class="m-field" style="margin-bottom:7px"><label>Find part</label><input type="search" value="X-Ray Tube Fuse 5A"></div>
          <div class="m-row" style="gap:8px;margin-bottom:8px"><div class="m-btn m-btn-secondary" style="min-height:38px;flex:1">${U.icon("search", 13)} Find</div><div class="m-btn m-btn-secondary" style="min-height:38px;flex:1">${U.icon("barcode", 13)} Scan barcode</div></div>
          <div class="m-card" style="margin:0;background:#f0f6f4;border-color:#b9d9d1;padding:9px 10px">
            <div class="m-row"><div><strong style="font-size:12px">X-Ray Tube Fuse 5A</strong><span class="m-hint" style="display:block">MAT-XR-001 · pcs · on hand 32 pcs</span></div><span class="inline-link" style="font-size:12px">Change</span></div>
          </div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Movement</div>
          <div class="m-chip-row" style="margin-bottom:7px"><span class="m-chip">Used</span><span class="m-chip active">Replaced</span><span class="m-chip">Returned</span><span class="m-chip">Damaged</span></div>
          <div class="m-field-row" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div class="m-field"><label>Quantity <span class="req">*</span></label><input type="number" value="2"></div>
            <div class="m-field"><label>Condition</label><select><option>Used/collected</option><option>New</option></select></div>
          </div>
          <div class="m-field" style="margin-bottom:2px"><label>Part serial <span class="opt">(optional)</span></label><input type="text" placeholder="Scan or enter serial"></div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Replacement photo / material slip</div>
          <div class="m-photo-preview">${U.slipSvg()}</div>
          <div class="m-hint" style="margin-bottom:7px">Required for a Replaced movement — attach a photo of the replaced part. This photo is attached to the movement.</div>
          <div class="m-row"><div class="m-btn m-btn-secondary" style="min-height:38px;flex:1">Replace photo</div><span class="inline-link row-action-danger" style="font-size:12px">Remove</span></div>
        </div>
        <div class="m-btn">Submit for approval</div>
        <div class="m-where">
          <div class="m-where-head"><span class="m-where-ico">${U.icon("clock", 13)}</span><div><strong>After you submit: waiting with Inventory approval queue</strong><span class="m-where-sub">Priya Nair · Inventory user · Step 1 of 1 · you cannot approve your own request</span></div></div>
          <div class="m-where-hint">Saved on device and synced when online. Stock changes only after an inventory approver decides. If no other inventory approver is available, the request is flagged and you should contact your system admin.</div>
        </div>
      </div>`, "Add material — barcode scan, replacement photo, and where it goes after submit");
  }

  function errorsPhones() {
    var formErr = `${topBar({ title: "Add material", subtitle: "TKT-2027-0041 · LifeCare Diagnostics" })}
      <div class="m-body">
        <div class="m-banner m-banner-error">${U.icon("alert", 12)}<span><strong>Couldn’t submit — 1 field needs attention.</strong> Nothing was sent; your draft is saved on this device.</span></div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Replacement photo / material slip</div>
          <div class="m-hint" style="margin-bottom:7px">Movement type: <strong>Replaced</strong> · Quantity 2 pcs</div>
          <div class="m-row"><div class="m-btn m-btn-secondary" style="min-height:38px;flex:1">Attach replacement photo</div></div>
          <div class="m-field-error">${U.icon("alert", 11)}<span><strong>Replacement photo required.</strong> A Replaced movement needs a photo of the replaced part — without it inventory cannot verify the movement. Attach a photo to continue.</span></div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">How errors are written</div>
          <div class="m-hint" style="line-height:1.6"><strong>What happened</strong> — couldn’t submit, nothing sent.<br><strong>Why</strong> — the replacement photo is missing for a Replaced movement.<br><strong>What to do</strong> — attach a photo (or change the movement type).</div>
        </div>
        <div class="m-btn">Submit for approval</div>
      </div>`;
    var sendErr = `${topBar({ title: "Proposal submitted", subtitle: "Sunrise Diagnostic Centre" })}
      <div class="m-body">
        <div class="m-card m-error-card" style="text-align:center;padding:15px 12px">
          <div style="width:38px;height:38px;border-radius:50%;background:#fceceb;color:#99302e;display:grid;place-items:center;margin:0 auto 8px">${U.icon("alert", 18)}</div>
          <strong style="font-size:13px">Couldn’t submit proposal</strong>
          <div class="m-hint" style="margin-top:4px;text-align:left"><strong>Why:</strong> the connection dropped while sending 3 photos (2 of 3 uploaded).</div>
          <div class="m-hint" style="margin-top:3px;text-align:left"><strong>What to do:</strong> your draft and photos are saved on this device. Reconnect and tap Try again — nothing you typed is lost.</div>
          <div class="m-btn" style="margin-top:10px">Try again</div>
          <div class="m-hint" style="margin-top:7px">Continues offline: <strong>Keep working</strong></div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Other errors you may see</div>
          <div class="m-list-item"><div class="m-list-main"><strong>No other inventory approver available</strong><span>Your request cannot be approved by you. Contact your system admin to add another inventory approver.</span></div><span class="m-pill pill-warning">Blocked</span></div>
          <div class="m-list-item"><div class="m-list-main"><strong>Session expired</strong><span>Sign in again to continue; unsent drafts stay on this device.</span></div><span class="m-pill pill-neutral">Sign in</span></div>
          <div class="m-list-item"><div class="m-list-main"><strong>Centre may already exist</strong><span>Similar centre “Sunrise Diagnostic Centre” (CEN-PUN-0142) found in Pune — open it or continue if different.</span></div><span class="m-pill pill-info">Check</span></div>
        </div>
      </div>`;
    return pairPhones(formErr, sendErr, "Form error — what, why and how to fix it", "Submit error — reason, retry, draft kept");
  }

  function scannerPhotoPhones() {
    var scanner = `${topBar({ title: "Scan barcode", subtitle: "X-Ray Tube Fuse 5A · MAT-XR-001", action: '<span class="m-icon-btn">' + U.icon("x", 14) + "</span>" })}
      <div class="m-body">
        <div class="m-camera">
          <div class="m-cam-top"><span>BARCODE</span><span>Torch off</span></div>
          <div class="cam-frame" style="border-color:#7fe0c6"></div>
          <div style="position:absolute;left:28px;right:28px;top:126px;height:2px;background:#ff6b5e;z-index:2;box-shadow:0 0 8px rgba(255,107,94,.8)"></div>
          <div style="position:absolute;left:16px;right:16px;top:34px;z-index:1;text-align:center;font-size:12px;color:#eaf4f0;background:rgba(0,0,0,0.45);border-radius:6px;padding:4px 6px">Place the barcode inside the frame</div>
          <div class="m-cam-bottom"><span class="m-cam-side">${U.icon("eye", 15)}</span><span class="m-cam-side" style="width:44px;height:44px">${U.icon("barcode", 18)}</span><span class="m-cam-side">${U.icon("upload", 15)}</span></div>
        </div>
        <div class="m-card" style="margin-top:9px">
          <div class="m-section-label" style="margin-top:0">Scanner status</div>
          <div class="m-row"><span class="m-pill pill-info">${U.icon("search", 9)} Looking for barcode</span><span class="inline-link" style="font-size:12px">Enter code manually</span></div>
          <div class="m-hint" style="margin-top:6px">Hold the phone steady 10–15 cm from the barcode. When it is recognised, the material is selected automatically and you return to Add material.</div>
        </div>
        <div class="m-banner m-banner-error">${U.icon("alert", 12)}<span><strong>Example error:</strong> Barcode not recognised — it may be damaged or too far away. Move closer and try again, or enter the code manually.</span></div>
      </div>`;
    var attached = `${topBar({ title: "Complete visit", subtitle: "TKT-2027-0041 · LifeCare Diagnostics" })}
      <div class="m-body">
        <div class="m-banner m-banner-ok">${U.icon("check", 12)}<span><strong>Ready to complete.</strong> Replacement photo attached and owner verification confirmed.</span></div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Visit outcome</div>
          <div class="m-radio active"><span class="m-radio-dot"></span><div><strong>Complete</strong><span>Work finished; closes after evidence and owner verification.</span></div></div>
          <div class="m-field" style="margin-top:8px;margin-bottom:0"><label>Completion notes <span class="req">*</span></label><textarea>Replaced cooling fan and tube fuse; imaging suite tested and cleared.</textarea></div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Replacement evidence</div>
          <div class="m-evidence">
            <div class="m-thumb">${U.slipSvg()}</div>
            <div class="m-list-main"><strong>X-Ray Tube Fuse 5A</strong><span>Replaced · 2 pcs · photo attached 01 Jan 2027, 12:15 IST</span></div>
            <span class="m-pill pill-success">Attached</span>
          </div>
          <div class="m-row" style="margin-top:7px"><span class="inline-link" style="font-size:12px">Replace photo</span><span class="inline-link row-action-danger" style="font-size:12px">Remove</span></div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Owner verification</div>
          <div class="m-row"><span class="m-pill pill-success">${U.icon("check", 9)} Verified 01 Jan 2027, 12:18 IST</span><span class="m-hint">Owner code · 482913</span></div>
        </div>
        <div class="m-btn">Complete visit</div>
        <div class="m-hint" style="text-align:center;margin-top:5px">Completing now records outcome Complete, generates the service report and unlocks it on the ticket.</div>
      </div>`;
    return pairPhones(scanner, attached, "Barcode scanner — camera frame, status and error fallback", "Complete visit — replacement photo attached and owner verified");
  }

  function completionPhone() {
    return screenPhone(`
      ${topBar({ title: "Complete visit", subtitle: "TKT-2027-0041 · LifeCare Diagnostics" })}
      <div class="m-body">
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Visit</div>
          <div class="m-kv">
            <div><dt>Centre</dt><dd>LifeCare Diagnostics</dd></div>
            <div><dt>Equipment</dt><dd>CT Scanner 128</dd></div>
            <div><dt>Engineer</dt><dd>Rohan Mehta</dd></div>
            <div><dt>Owner verification</dt><dd>Not verified yet</dd></div>
          </div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Visit outcome</div>
          <div class="m-radio active"><span class="m-radio-dot"></span><div><strong>Complete</strong><span>Work finished; closes after evidence and owner verification.</span></div></div>
          <div class="m-radio"><span class="m-radio-dot"></span><div><strong>Incomplete</strong><span>Work could not be finished — follow-up needed.</span></div></div>
          <div class="m-radio"><span class="m-radio-dot"></span><div><strong>Under observation</strong><span>Monitoring after the visit; ticket stays open.</span></div></div>
          <div class="m-radio"><span class="m-radio-dot"></span><div><strong>Parts awaited</strong><span>Waiting for a part before completion.</span></div></div>
          <div class="m-field" style="margin-top:8px;margin-bottom:0"><label>Completion notes <span class="req">*</span></label><textarea>Replaced cooling fan and tube fuse; imaging suite tested and cleared.</textarea><span class="m-hint">Describe the work, checks and any follow-up.</span></div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Replacement evidence</div>
          <div class="m-banner m-banner-warn" style="margin:0 0 7px">${U.icon("alert", 12)}<span>Upload a replacement photo for each replaced part before completing.</span></div>
          <div class="m-list-item">
            <div class="m-list-main"><strong>X-Ray Tube Fuse 5A</strong><span>Replaced · 2 pcs · photo missing</span></div>
            <span class="m-pill pill-danger">Needed</span>
          </div>
          <div class="m-btn m-btn-secondary" style="min-height:38px;margin-top:6px">Attach replacement photo</div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Owner verification</div>
          <div class="m-field"><label>Owner code</label><input type="text" value="482913"><span class="m-hint">Ask the centre owner for the code shown on their phone, then verify.</span></div>
          <div class="m-btn m-btn-secondary" style="min-height:38px">Verify code</div>
        </div>
        <div class="m-btn" style="opacity:.55">Complete visit</div>
        <div class="m-hint" style="text-align:center;margin-top:5px">Complete unlocks after the replacement photo and owner verification.</div>
      </div>`, "Complete visit — outcome cards, replacement photo reminder, owner code");
  }

  function reportPhone() {
    return screenPhone(`
      ${topBar({ title: "Service report", subtitle: "TKT-2027-0042 · Sunrise Diagnostic Centre" })}
      <div class="m-body">
        <div class="m-card">
          <div class="m-row"><div><strong style="font-size:12.5px">Report SR-2027-0042</strong><span class="m-hint" style="display:block">Version v1 · Generated 01 Jan 2027, 12:05 IST</span></div><span class="m-pill pill-success">${U.icon("check", 9)} PDF ready</span></div>
          <div class="m-divider"></div>
          <div class="m-kv">
            <div><dt>Version</dt><dd>v1</dd></div>
            <div><dt>PDF</dt><dd>Ready</dd></div>
            <div><dt>Signed copy</dt><dd>Uploaded 01 Jan 2027</dd></div>
            <div><dt>Report status</dt><dd>Current</dd></div>
          </div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">PDF preview</div>
          <div style="border:1px solid #d9e2dd;border-radius:6px;background:#fff;padding:10px;font-size:12px;color:#5c6b66;line-height:1.5">
            <div style="font-weight:700;color:#0b4f45;font-size:12px">Anita Medical · Service Report</div>
            <div>SR-2027-0042 · Sunrise Diagnostic Centre</div>
            <div>Prestige X-Ray 500 · Preventive maintenance</div>
            <div style="height:1px;background:#e8eee9;margin:5px 0"></div>
            <div>Work: Replaced faulty tube fuse; imaging suite tested.</div>
            <div>Outcome: Complete · Materials: 1 approved</div>
            <div style="height:1px;background:#e8eee9;margin:5px 0"></div>
            <div style="text-align:right;color:#9aaba4">Page 1 of 3 — rendered on device</div>
          </div>
        </div>
        <div class="m-row" style="gap:8px"><div class="m-btn" style="flex:1">View PDF</div><div class="m-btn m-btn-secondary" style="flex:1">Open in PDF app</div></div>
        <div class="m-card" style="margin-top:9px">
          <div class="m-section-label" style="margin-top:0">Signed customer copy</div>
          <div class="m-hint">Signed copy uploaded 01 Jan 2027, 12:10 IST.</div>
          <div class="m-btn m-btn-secondary" style="min-height:38px;margin-top:7px">Replace signed copy</div>
        </div>
      </div>`, "Service report — PDF ready, view/open, signed copy");
  }

  function quotationPhones() {
    var list = `${topBar({ title: "Quotations", subtitle: "Commercial documents for this visit", action: '<span class="inline-link" style="font-size:12px">Refresh</span>' })}
      <div class="m-body">
        <div class="m-card">
          <div class="m-row"><div><strong style="font-size:12.5px">Q-2027-0042</strong><span class="m-hint" style="display:block">Version 1 · ₹1,42,500.00</span></div><span class="m-pill pill-info">Issued</span></div>
          <div class="m-divider"></div>
          <div class="m-hint">PO-2027-0018 · Draft · linked to this visit</div>
        </div>
        <div class="m-card">
          <div class="m-row"><div><strong style="font-size:12.5px">Q-2027-0039</strong><span class="m-hint" style="display:block">Version 2 · price hidden for your role</span></div><span class="m-pill pill-neutral">Rejected</span></div>
          <div class="m-divider"></div>
          <div class="m-hint">No PO yet</div>
        </div>
        <div class="m-btn">New quotation</div>
        <div class="m-hint" style="text-align:center;margin-top:5px">Existing quotation and PO forms are preserved — this mockup focuses on list/detail readability.</div>
      </div>`;
    var detail = `${topBar({ title: "Quotation Q-2027-0042", subtitle: "Issued" })}
      <div class="m-body">
        <div class="m-card">
          <div class="m-row"><div><strong style="font-size:12.5px">Quotation summary</strong><span class="m-hint" style="display:block">Version 1 · PDF ready</span></div><span class="m-pill pill-info">Issued</span></div>
          <div class="m-divider"></div>
          <div class="m-kv">
            <div><dt>Centre</dt><dd>Sunrise Diagnostic Centre</dd></div>
            <div><dt>Ticket</dt><dd>TKT-2027-0042</dd></div>
            <div><dt>Valid until</dt><dd>31 Jan 2027</dd></div>
            <div><dt>PO</dt><dd>PO-2027-0018 · Draft</dd></div>
          </div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Lines</div>
          <div class="m-list-item"><div class="m-list-main"><strong>Annual preventive maintenance — X-ray suite</strong><span>Service · 1 job · GST 18%</span></div><span class="mono" style="font-size:12px">₹1,38,650</span></div>
          <div class="m-list-item"><div class="m-list-main"><strong>X-Ray Tube Fuse 5A</strong><span>Material · 2 pcs · GST 18%</span></div><span class="mono" style="font-size:12px">₹2,950</span></div>
        </div>
        <div class="m-card">
          <div class="m-row"><span style="font-weight:700;font-size:12px">Grand total</span><span class="mono" style="font-size:13px;font-weight:700;color:#0b5e50">₹1,42,500.00</span></div>
          <div class="m-hint">Taxable ₹1,20,000.00 · GST ₹21,600.00 · Contingency ₹900.00. Amounts are server-calculated.</div>
        </div>
        <div class="m-btn m-btn-secondary" style="min-height:40px">View purchase order</div>
        <div class="m-hint" style="text-align:center;margin-top:5px">Masking and server pricing are preserved; nothing is calculated on the phone.</div>
      </div>`;
    return pairPhones(list, detail, "Quotations list — status + PO + total", "Quotation detail — lines + server totals");
  }

  function settingsPhone() {
    return screenPhone(`
      ${topBar({ title: "Settings", subtitle: "Account and server" })}
      <div class="m-body">
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Signed in</div>
          <div style="font-size:12.5px;font-weight:700">Rohan Mehta</div>
          <div class="m-hint">+91 98666 77889</div>
          <div style="margin-top:6px"><span class="m-pill pill-neutral">Field visitor</span></div>
          <div class="m-divider"></div>
          <div class="m-btn m-btn-secondary" style="min-height:40px">Sign out</div>
        </div>
        <div class="m-card">
          <div class="m-row"><div class="m-section-label" style="margin:0">Server</div><span class="m-pill pill-success">${U.icon("check", 9)} Connected</span></div>
          <div class="m-hint" style="margin:5px 0 8px">The app sends centre photos and extracted fields to this server.</div>
          <div class="m-field"><label>Server URL</label><input type="text" value="https://api.example.test"><span class="m-hint">HTTPS only. No path, query, or trailing slash is needed.</span></div>
          <div class="m-banner m-banner-ok" style="margin:0 0 8px">${U.icon("check", 12)}<span>Connected to anita-api · Model xray-extract-v2 · Prompt v3</span></div>
          <div class="m-btn m-btn-secondary" style="min-height:40px">Test connection</div>
          <div class="m-btn" style="min-height:40px;margin-top:7px">Save server URL</div>
          <div class="m-hint" style="text-align:center;margin-top:8px">Reset to build default</div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">Data handling</div>
          <div class="m-hint" style="line-height:1.6">• The session token is stored on this device. Sign out to remove it.<br>• Drafts stay on this device until synced.<br>• Photos are uploaded only to the configured server.</div>
        </div>
        <div class="m-card">
          <div class="m-section-label" style="margin-top:0">About</div>
          <div class="m-hint">Anita Field Service 0.9.0<br>Build 9 · Android</div>
        </div>
      </div>`, "Settings — keyboard-safe layout; connection status icon + text");
  }

  function approvalSheet() {
    var checks = [
      "<strong>Foundation:</strong> shared keyboard-safe/IME form pattern (no more covered fields), flat 12dp hero/cards, StatusPill with icon + text using material-icons-core only, Manrope + light/dark themes preserved.",
      "<strong>Login &amp; Settings:</strong> show/hide password, clear errors, server URL rules and OIDC branch preserved; Settings keyboard-safe with clear connection badge.",
      "<strong>Home bottom-nav concept:</strong> existing destinations only (Home, My tickets, Proposals, Settings). <strong>Blocked on A16 approval</strong> — concept preview only; current app has no bottom bar and 9A must not ship it without approval.",
      "<strong>Capture, review &amp; submitted status:</strong> camera guidance + OCR stages mapped to existing states; sectioned review form with inline errors and offline save; after Submit the confirmation shows <strong>where it is pending</strong> — Waiting with Reporting manager, named approver (sample), step 1 of 1, submitted time, what happens on approve/return/reject and who to contact if urgent.",
      "<strong>Proposals &amp; tickets pending status:</strong> My proposals pending card names the holder, step and waiting time; returned card names the reviewer and note; My tickets cards show Waiting with Arjun Deshmukh · Reporting manager for pending, and the pending material with Inventory for in-progress. Ticket detail names the inventory queue, sample approver and movement reference.",
      "<strong>My tickets loading &amp; error states:</strong> labelled loading + slow-network hint; errors state <strong>Why</strong> (for example no internet connection) and <strong>What to do</strong>, with Retry and existing list preserved on refresh failure. Other error types (session expired, timeout, no permission) are named the same way.",
      "<strong>Error explanations:</strong> form and submit errors follow What happened → Why → What to do. Missing replacement photo is shown under the field and in the summary; a failed upload keeps the draft and offers Try again / Keep working. No-approver-available, centre-may-already-exist and session-expired cases use the same plain-language pattern.",
      "<strong>Material, completion, report, quotations, settings:</strong> replacement photo required for Replaced movements; after Add material submit, explains waiting with Inventory approval and self-approval rule; completion outcomes + notes + owner verification; service report PDF/signed copy; quotation totals server-calculated; all offline/OIDC/API logic unchanged.",
      "<strong>Extension states (new):</strong> returned proposal detail + Edit &amp; resubmit form with reviewer note and prefilled corrections; barcode scanner with manual-entry fallback; Complete visit ready state with replacement photo attached and owner verification verified before enabling Complete."
    ];
    return `<div class="site-page"><div class="approval-sheet">
      <div class="approval-hero"><span class="eyebrow">Flow 09 · Android field app</span>
        <h1>Approval summary — Android field app</h1>
        <p>Please confirm these design decisions for Rohan Mehta (Field engineer). Android is a separate track; no web APIs or backend rules change. Bottom navigation remains a concept pending A16. Pending-approval visibility is new in this revision.</p></div>
      <div class="approval-body">
        <div class="approval-grid">
          <div class="approval-card"><h3>${U.icon("check", 13)} Design to approve</h3>
            <ul class="check-list">${checks.map(function (c) { return '<li><span class="check-box"></span><span>' + c + "</span></li>"; }).join("")}</ul></div>
          <div>
            <div class="approval-card" style="margin-bottom:10px"><h3>${U.icon("shield", 13)} Decisions needed from Product Owner / Android Tech Lead</h3>
              <div class="decision-row"><strong>Bottom navigation (A16)</strong><span>Concept shown on Home using existing destinations only. Needs PO + Android Tech Lead decision after preview/usability check. Implementation is a separate structural task (back stack, state, OIDC return, insets) — not part of 9A visual work.</span></div>
              <div class="decision-row"><strong>My tickets slow-network threshold</strong><span>UX defines the states; Android dev confirms the timeout/threshold after testing field networks. No fixed number is stated in copy until agreed.</span></div>
              <div class="decision-row"><strong>Pending approver display (A24 — UX decided)</strong><span>UX rule: show the named approver and role when the system knows an assigned or eligible approver; otherwise show the role queue. Never show a bare “Pending”. Dev team decides how to supply and map the approver data.</span></div>
              <div class="decision-row"><strong>Error reasons (A24 — UX decided)</strong><span>Every error shows What happened → Why → What to do. Technical codes and logs stay off-screen. Android dev maps the existing error cases (offline, timeout, session, no approver, validation) and decides implementation.</span></div>
              <div class="decision-row"><strong>Android list sorting (A17)</strong><span>Not offered here. Android APIs have no sort/search params; sorting a loaded page of 50 tickets would mislead — deferred unless explicitly approved.</span></div>
              <div class="decision-row"><strong>Dependencies (A19)</strong><span>No new icon packs, Compose UI test libraries or instrumentation dependencies. Material 3 + Manrope + material-icons-core only.</span></div>
            </div>
            <div class="approval-card"><h3>${U.icon("info", 13)} Scope check</h3><p class="field-hint" style="margin:0">23 existing routes; Login/Loading outside NavHost; legacy unrouted screens out of scope; no ViewModel/API/Room/SyncWorker/OCR/CameraX/OIDC changes. Bulk decisions are not part of the Android field app in this version; queue approvals happen on web (Flow 01/04/06). UX rule (A24): named approver + role when the system knows one, otherwise role queue; dev team decides how to supply the data.</p></div>
          </div>
        </div>
        <div class="approval-card" style="margin-top:12px"><h3>${U.icon("edit", 13)} Sign-off / changes requested</h3>
          <div class="signoff-grid"><div><div class="signoff-line"></div><div class="signoff-label">Approved / changes requested by</div></div><div><div class="signoff-line"></div><div class="signoff-label">Role</div></div><div><div class="signoff-line"></div><div class="signoff-label">Date</div></div></div>
          <div style="margin-top:8px"><div class="signoff-line"></div><div class="signoff-label">Comments / changes requested</div></div>
          <div class="print-note">${U.icon("printer", 12)} Use Print / Save PDF to share comments. Feedback log: flow-09-android-field-app/feedback.md.</div></div>
      </div>
    </div></div>`;
  }

  window.ANITA_FLOW = {
    id: "flow-09-android-field-app",
    shortTitle: "Android field app",
    title: "Flow 09 — Android field app",
    persona: "rohan",
    personasNote: "SAMPLE DATA: fictional engineer, centre and ticket details — design mockup only, nothing is saved.",
    steps: [
      {
        id: "cover", shortTitle: "Overview", title: "Android field app — capture, visit, complete", route: "Flow overview", chapter: "Overview", persona: "rohan",
        screen: coverScreen(),
        see: "A one-page map of the Android field journey through phone screens.",
        do: "Read the journey and press Next to step through Login, Home, capture, tickets, materials, completion, reports and settings.",
        next: "Step 2 shows the keyboard-safe Login screen.",
        why: "Field engineers work outdoors and one-handed; clear states, big touch targets and offline safety matter more than decoration.",
        ask: "Does this cover the field app journey you expect?",
        tech: "Grounded in android/ MainActivity.kt (23 routes), FieldHomeScreen, LoginScreen, CaptureScreen, ServiceScreens, MaterialScreen, CompletionScreen, ServiceReportScreen, SettingsScreen. Android separate track (Phase 9)."
      },
      {
        id: "login", shortTitle: "Login", title: "Login — keyboard-safe sign-in with server card", route: "Android · Login", chapter: "Entry", persona: "rohan",
        screen: loginPhone(),
        see: [
          "Brand mark, “Field service” headline and sign-in card with mobile number and password (Show/Hide).",
          "Identity-provider sign-in button when OIDC is enabled; help text “Forgot password? Ask your administrator.”",
          "Server URL card with HTTPS-only hint, Connected status badge and Test connection."
        ],
        do: "Enter mobile number and password (or use identity provider), then Sign in. Check the server URL if the app cannot reach the server.",
        next: "Step 3 opens Home.",
        why: "Field users sign in on phones with the keyboard open; keeping fields and buttons visible removes a common frustration.",
        changed: "Shared keyboard-safe layout (imePadding + scroll + bring into view), show/hide password, clearer error placement; OIDC branch, EndpointValidator and HTTPS rules preserved. Headline uses approved D2 wording if confirmed.",
        ask: "Is the Login screen clear and reachable with the keyboard open?",
        tech: "LoginScreen.kt + LoginViewModel.kt. Show/hide is local UI state only. Preserve OIDC branch, EndpointValidator host allow-list, no path/query/trailing slash. No API change."
      },
      {
        id: "home", shortTitle: "Home", title: "Home — clear primary actions and bottom-nav concept", route: "Android · Home", chapter: "Entry", persona: "rohan",
        screen: homePhone(),
        see: [
          "Top bar with brand and Settings gear; greeting “Good morning, Rohan”.",
          "Flat pine hero card (12dp radius) with “Capture a centre” primary action.",
          "Action cards: Start a service ticket, My tickets, My proposals; “How a visit works” steps.",
          "Bottom navigation concept: Home (active), My tickets, Proposals, Settings — existing destinations only."
        ],
        do: "Start with Capture a centre, or jump to tickets/proposals. Bottom navigation is shown as a concept only.",
        next: "Step 4 shows centre capture with camera guidance and OCR stages.",
        why: "Field engineers need one obvious next action at the start of the day; bottom tabs can help one-handed reach if validated.",
        changed: "HeroCard changed from gradient + 24dp to a flat pine surface with 12dp radius; cards use calm 12dp surfaces; ≥48dp targets. Bottom navigation is a static concept pending A16 — not implemented until approved.",
        ask: "Do you want bottom navigation (Home, My tickets, Proposals, Settings) if field users validate it? (A16)",
        tech: "FieldHomeScreen.kt. Flat hero + card radius component-local; no global AnitaShapes rewrite. Bottom nav uses Material 3 NavigationBar (existing dependency) only if A16 approved; separate structural task preserving back stack, Activity ViewModels, OIDC return and insets."
      },
      {
        id: "capture", shortTitle: "Capture", title: "Capture centre — camera guidance and OCR stages", route: "Android · Capture", chapter: "Centre capture", persona: "rohan",
        screen: capturePhone(),
        see: [
          "Camera view with frame overlay and guidance: “Keep the board inside the frame — avoid glare and blur”.",
          "Gallery, shutter and upload controls; flash/mode hint.",
          "OCR stage card: Photo captured ✓ → Reading text ✓ → Extracting fields → Review extracted fields. A note explains retake or manual entry when unreadable."
        ],
        do: "Point at the centre board or front and tap the shutter. If the photo is blurry or text cannot be read, retake or type the fields manually.",
        next: "Step 5 shows the extracted fields ready for review and correction.",
        why: "Clear framing guidance and visible OCR stages tell the engineer what is happening and when to retake — reducing bad captures.",
        changed: "Clearer framing guidance and stage card using only existing OCR states from VisitDraftViewModel/CaptureScreen; manual status/nav bar insets and camera preview alignment preserved.",
        ask: "Are the OCR stages and retry/manual guidance clear for a field engineer?",
        tech: "CaptureScreen.kt + VisitDraftViewModel.kt + ML Kit text recognition (Latin + Devanagari). No OCR/pipeline/API changes. CameraX preview and insets unchanged."
      },
      {
        id: "review", shortTitle: "Review form", title: "Review centre — sectioned fields, inline errors, offline save", route: "Android · Centre review", chapter: "Centre capture", persona: "rohan",
        screen: reviewPhone(),
        see: [
          "Banner: extracted from 2 photos; check and correct anything that looks wrong.",
          "Sectioned cards: Centre details, Contact, Services chips; required fields marked *; phone hint mentions country code.",
          "Offline banner: “Saved on this device — syncs automatically when online.” Save draft and Submit proposal actions."
        ],
        do: "Check each extracted field, correct mistakes, add services, then Save draft or Submit proposal. Drafts survive offline.",
        next: "Step 6 shows what happens after submitting — where the proposal is pending and who has it.",
        why: "OCR extraction is helpful but not perfect; sectioned fields are easier to verify on a small screen.",
        changed: "Fields grouped into cards with labels above and inline error support; keyboard-safe scrolling; offline/sync status clear. Existing validators, OCR state and offline/Room/SyncWorker logic preserved.",
        ask: "Is the review form easy to check on a phone with the keyboard open?",
        tech: "CentreReviewScreen.kt, CentreForm.kt, CentreDraftViewModel.kt, VisitDraftViewModel.kt. Existing validation and draft storage unchanged; SyncWorker/Room untouched."
      },
      {
        id: "submitted-status", shortTitle: "Submitted status", title: "After submit — where it is pending, who has it and what to do", route: "Android · Proposal submitted", chapter: "Centre capture", persona: "rohan",
        screen: submittedPhone(),
        see: [
          "Success card: “Proposal submitted” with submitted time and sync state (“synced ✓”).",
          "Where-it-is-pending card: Waiting with Reporting manager · Arjun Deshmukh · Step 1 of 1; tracker Submitted ✓ → Pending approval (current) → Centre created.",
          "Waiting time, plain guidance “If it is urgent, contact Arjun Deshmukh and ask them to open Centre approvals”, plus what happens if approved / returned / rejected.",
          "Offline note: if submitted without network it shows “Queued on this device” until sync finishes."
        ],
        do: "Check where the proposal is and what happens next. If it is urgent, contact the named approver or role queue; if returned, edit and resubmit.",
        next: "Step 7 shows My proposals with the pending and returned cards carrying the same status.",
        why: "A submitted request is not the end of the story. Knowing the stage, the role/person who holds it and the next step lets the engineer follow up without guessing or calling the wrong person.",
        changed: "New confirmation screen with a where-is-it-pending card; pending and returned proposal cards repeat the holder, step and waiting time. UX rule (A24): show named approver + role when the system knows one, otherwise role queue; dev team decides how to supply the data.",
        ask: "Is it clear where the proposal is pending, who has it and who to contact if urgent?",
        tech: "New UI state after existing submit action (ProposalSubmit). Data needed for named approver/contact: not currently exposed on ProposalOut (reviewer_name only set after decision) — A24 data requirement; dev team decides delivery. Offline/Room/SyncWorker behaviour unchanged. No API change before approval."
      },
      {
        id: "proposals", shortTitle: "Proposals", title: "My proposals — status and resubmit are obvious", route: "Android · Proposals", chapter: "Centre capture", persona: "rohan",
        screen: proposalsPhone(),
        see: [
          "Header My proposals · Centre requests you have sent with Refresh.",
          "Pending card: Sunrise Diagnostic Centre (Pending review) with “Waiting with Reporting manager · Arjun Deshmukh · Step 1 of 1”, waiting time and contact hint.",
          "Returned card: Metro Diagnostics Andheri (Needs changes) names the reviewer, shows the note and Edit & resubmit; approved card names who approved and when.",
          "Offline sync note explains drafts sync when online."
        ],
        do: "Tap Edit & resubmit on a returned proposal to fix it; check pending or approved proposals.",
        next: "Step 8 shows the returned proposal detail and Edit & resubmit form.",
        why: "When a reviewer returns a proposal, the engineer must see the note and the next action immediately.",
        changed: "Status pills with icons + text, pending card shows who has it now / level / waiting time; returned card names the reviewer and note with action. Existing proposal status/tone helpers and offline sync behaviour preserved.",
        ask: "Is the returned-proposal card clear enough to act on?",
        tech: "ProposalsScreen.kt, ProposalDetailScreen.kt, ProposalUpdateResubmitScreen.kt, ProposalResubmit.kt. Existing status/tone mappings unchanged; A17 Android sorting not offered."
      },
      {
        id: "proposal-resubmit", shortTitle: "Returned proposal", title: "Returned proposal — read the reviewer note and resubmit corrected details", route: "Android · Proposal detail → Edit & resubmit", chapter: "Centre capture", persona: "rohan",
        screen: proposalResubmitPhones(),
        see: [
          "Left Proposal details: Metro Diagnostics Andheri (Needs changes), reviewer banner “Returned by Arjun Deshmukh · Reporting manager · 01 Jan 2027, 11:40 IST” with the note “Phone number differs from the shop board photo — please re-capture the board and submit again.”",
          "Requested changes summary (contact person, phone, working hours, address) and What to do steps; primary Edit & resubmit button.",
          "Right Edit & resubmit: prefilled Centre changes (name, code, contact, corrected phone, working hours, GSTIN), Address changes (line, district, state, PIN), Reason textarea and Resubmit for approval button; note says changes go back to Reporting manager and the returned request stays in history."
        ],
        do: "Read the reviewer note, tap Edit & resubmit, correct the flagged details, add a short reason and submit for approval again.",
        next: "Step 9 shows service-centre search and New ticket.",
        why: "A returned proposal is only useful if the engineer can see exactly what to fix and resubmit without starting from scratch.",
        changed: "Proposal detail groups reviewer note, what to do and affected fields; Edit & resubmit reuses the existing prefilled resubmit form (Centre changes, Address changes, Reason). Existing proposal status/resubmit logic unchanged.",
        ask: "Is it clear what the reviewer wants changed and how to resubmit?",
        tech: "proposal/{proposalId} ProposalDetailScreen/ProposalDetailContent (sections, reviewer comment/status) + proposal/{proposalId}/edit ProposalUpdateResubmitScreen/ProposalResubmit (fields: centre name/code/owner/contact/phone/services/working hours/GSTIN; address line1/2/locality/district/state/PIN/post office; Reason; Resubmit for approval). Exact live validation preserved; no API change."
      },
      {
        id: "visit", shortTitle: "Search + New ticket", title: "Choose an approved centre and raise a service ticket", route: "Android · Service visit → New ticket", chapter: "Service visit", persona: "rohan",
        screen: pairPhones(searchPhone(), newTicketPhone(), "Service centre search", "New service ticket"),
        see: [
          "Left: search approved centres; selected centre card with address, phone and service chips; only approved centres appear.",
          "Right: Centre & equipment summary (Prestige X-Ray 500 · serial XR-500-8821), Service type picker and Visit notes; Raise service ticket.",
          "Helper: Service types only — billable Services belong on quotations."
        ],
        do: "Search and choose the approved centre, confirm the equipment, select the Service type, add notes and raise the ticket.",
        next: "Step 10 shows My tickets after the ticket is raised.",
        why: "Choosing the right centre and Service type avoids rejected or mis-routed tickets; clear labelling reduces confusion with billable Services.",
        changed: "Readable approved-centre cards and grouped New ticket form; labels above fields; Service type helper clarifies the terminology. Existing pickers, validation and API calls preserved.",
        ask: "Is the difference between Service types (ticket) and Services (quotation) clear in the field app?",
        tech: "ServiceScreens.kt (ServiceCentreSearchScreen, ServiceCentreScreen, EquipmentReviewScreen, NewTicketScreen), EquipmentForm.kt; GET /v1/service-types. No API change."
      },
      {
        id: "tickets", shortTitle: "My tickets", title: "My tickets — clear status cards and role-aware title", route: "Android · My tickets", chapter: "Service visit", persona: "rohan",
        screen: myTicketsPhone(),
        see: [
          "Header “My tickets” · “Service visits you have raised” with Refresh for field users; approvers see “Ticket queue” instead.",
          "Pending card TKT-2027-0042: “Waiting with Arjun Deshmukh · Reporting manager · Step 1 of 1 · 12 min ago” with contact hint.",
          "In-progress card TKT-2027-0041: approved by Arjun Deshmukh, and a warning strip “1 material waiting with Inventory · Priya Nair · submitted 1 h ago”.",
          "Completed card TKT-2027-0038 shows approver and report ready; status badges always icon + text."
        ],
        do: "Tap a ticket to open it; pull Refresh to check the latest state. Approvers with a manager role use the queue title.",
        next: "Step 11 shows the slow-network and error states that fix the stuck spinner.",
        why: "Engineers check ticket status between visits; status must be readable at a glance and never stuck on an endless spinner.",
        changed: "Status badges with icons + text, each card shows who has it now and what is pending, 48dp targets; role-aware title preserved. UX rule (A24): named approver + role when available, otherwise role queue (TicketOut currently lacks manager display name — dev team to resolve); no sort option (A17 deferred).",
        ask: "Is the list readable enough outdoors, and is the status wording clear?",
        tech: "ServiceScreens.kt TicketsScreen + ServiceViewModel.loadTickets. Role title split lines 672–677; showVisitor preserved. FieldApi.tickets sends only limit=50 — no search/sort."
      },
      {
        id: "ticket-states", shortTitle: "Loading & error", title: "My tickets — loading, slow network, error and retry", route: "Android · My tickets states", chapter: "Service visit", persona: "rohan",
        screen: loadingErrorPhones(),
        see: [
          "Left: initial loading card “Loading tickets…”, plus the slow-network hint “Taking longer than expected…” with Retry and Keep waiting instead of a blank spinner.",
          "Right: error card “Couldn’t load tickets” stating Why (no internet connection) and What to do, with Try again; a note lists how session expired, timeout and no-permission errors are named.",
          "If refresh fails with a list already loaded, the list stays visible with an inline warning."
        ],
        do: "Wait briefly on slow networks, retry when prompted, or keep working; the screen never stays on an unexplained spinner.",
        next: "Step 12 shows ticket detail with the materials-pending completion gate.",
        why: "The current screen can show an endless spinner on poor networks. Clear states tell the engineer whether to wait, retry or check connectivity.",
        changed: "State matrix: initial loading with label → slow-network hint → error + Retry → empty (No tickets yet) → refreshing with existing list + inline WarningBanner; offline uses existing error messages. No Room cache invented for tickets.",
        ask: "Are the slow-network and error messages clear enough for field use?",
        tech: "Root cause note: loadTickets resets state only on success/failure; TicketsScreen shows bare spinner while loading && items.isEmpty(); OkHttp connect 10s / read 60s / write 30s; LaunchedEffect(Unit) reloads on entry. Implementation verifies timeout/cancellation resets; threshold agreed with Android dev — no fixed number in copy yet. No repository/API change."
      },
      {
        id: "ticket-detail", shortTitle: "Ticket detail", title: "Ticket detail — next action and materials-pending gate", route: "Android · Ticket detail", chapter: "Service visit", persona: "rohan",
        screen: ticketDetailPhone(),
        see: [
          "Status pill In progress, service type and visit summary (centre, equipment, engineer, approver).",
          "Warning banner: completion blocked — 1 material is waiting with Inventory (X-Ray Tube Fuse 5A).",
          "Where-pending card: Waiting with Inventory approval queue · Priya Nair · Inventory user · Step 1 of 1 · submitted 1 h ago; tracker Submitted ✓ → Pending approval → Approved / Rejected; “you cannot approve your own request” and movement reference TX-2027-0194 to share when following up.",
          "Materials section: X-Ray Tube Fuse 5A (Pending · Inventory), Cooling Fan Assembly (Approved), Add material action; visit evidence thumbnail; Complete visit disabled until inventory decides; View report available after completion."
        ],
        do: "Add materials as needed, check evidence, and wait for inventory to approve the pending material before completing the visit.",
        next: "Step 13 shows Add material with replacement photo; Step 14 shows barcode scanner and attached photo; Step 15 shows error explanations; Step 16 shows Complete visit.",
        why: "The engineer needs to know exactly why they cannot complete a visit and who needs to act.",
        changed: "Materials gate shown as a clear banner plus where-pending card: names the Inventory approval queue, sample approver, time waiting and movement reference, so the engineer knows who to follow up with; disabled Complete visit with explanation; evidence thumbnail readable; 48dp actions.",
        ask: "Is the blocked-completion reason clear and actionable, including who has the pending material?",
        tech: "ServiceScreens.kt TicketDetailScreen; MaterialScreen/MaterialForm; CompletionScreen gate. Existing completion rule unchanged (no completion while materials pending inventory). No API change."
      },
      {
        id: "material", shortTitle: "Add material", title: "Add material — barcode scan and replacement photo", route: "Android · Add material", chapter: "Material & completion", persona: "rohan",
        screen: addMaterialPhone(),
        see: [
          "Material search with Find and Scan barcode; selected material card (X-Ray Tube Fuse 5A · MAT-XR-001 · on hand 32 pcs).",
          "Movement chips: Used / Replaced (selected) / Returned / Damaged; quantity, condition and optional serial.",
          "Replacement photo / material slip card with photo preview, requirement note and Replace photo / Remove actions.",
          "After-submit card explains waiting with Inventory approval queue (Priya Nair · Inventory user), self-approval rule, and what happens if no other inventory approver is available."
        ],
        do: "Search or scan the material, choose the movement type, enter quantity, attach the required replacement photo for Replaced movement, then submit for approval.",
        next: "Step 14 shows barcode scanning and the attached replacement photo state.",
        why: "Replaced parts need photo evidence; barcode scan speeds up selection; the engineer must know approval is still needed before stock changes.",
        changed: "Clearer movement chips and evidence card; replacement photo requirement explicit; after-submit status explains holder and no-approver case; keyboard-safe inputs. Existing validation, barcode scanner, evidence upload and offline/sync logic unchanged.",
        ask: "Is the replacement photo requirement clear before submission?",
        tech: "MaterialScreen.kt, MaterialForm.kt, BarcodeScannerScreen.kt, completion replacement-evidence helper. Replaced requires photo (MaterialForm); attach evidence uses existing API. No API change."
      },
      {
        id: "scan-photo", shortTitle: "Scanner & photo", title: "Barcode scanner and replacement photo attached before completion", route: "Android · Barcode scanner → Complete visit", chapter: "Material & completion", persona: "rohan",
        screen: scannerPhotoPhones(),
        see: [
          "Left Scan barcode: camera frame with BARCODE label and scanning line, guidance “Place the barcode inside the frame”, torch/gallery controls; status card Looking for barcode + Enter code manually; example error “Barcode not recognised — move closer and try again or enter code manually.”",
          "Right Complete visit ready state: success banner Ready to complete; Complete outcome selected and notes filled; Replacement evidence card shows thumbnail, X-Ray Tube Fuse 5A, Replaced 2 pcs, photo attached timestamp, Attached pill, Replace/Remove actions; Owner verification Verified timestamp/code; Complete visit enabled."
        ],
        do: "Scan the part barcode (or enter the code manually) to attach the material; attach the replacement photo and verify the owner code to enable Complete visit.",
        next: "Step 15 shows what errors look like and what to do about them.",
        why: "Barcode scanning speeds up material capture; showing the attached photo and verification state gives the engineer confidence that Complete visit is genuinely ready.",
        changed: "Full-screen scanner guidance and error fallback documented; completion screen shows attached photo state and verified owner code with enabled Complete visit. Existing BarcodeScannerScreen and CompletionScreen logic preserved.",
        ask: "Are the scanner fallback and the attached-photo readiness state clear enough for field use?",
        tech: "BarcodeScannerScreen.kt (camera scanner, manual entry fallback) + CompletionScreen.kt replacement evidence/owner verification gates (mobile-34 replacement-photo-attached). Existing validation and APIs unchanged."
      },
      {
        id: "errors", shortTitle: "Error reasons", title: "Errors explained — what happened, why, and what to do next", route: "Android · Errors", chapter: "Material & completion", persona: "rohan",
        screen: errorsPhones(),
        see: [
          "Left (form error): red summary banner “Couldn’t submit — 1 field needs attention. Nothing was sent; your draft is saved.” plus an inline error under the replacement photo field: what is required, why, and how to fix it.",
          "Right (submit error): “Couldn’t submit proposal — Why: connection dropped while sending 3 photos (2 of 3 uploaded) · What to do: draft and photos are saved; reconnect and Try again”; secondary Keep working offline action.",
          "Other errors named the same way: no other inventory approver available (contact system admin), session expired (sign in again, drafts kept), centre may already exist (review the similar centre or continue if different)."
        ],
        do: "Read what happened and why, then follow the suggested action. Fix field errors in place; for connection errors try again when online or keep working offline — the draft stays saved on the device.",
        next: "Step 16 shows Complete visit and owner verification.",
        why: "An error the user cannot understand feels like a dead end. Naming the cause and next step lets the engineer fix it alone or contact the right person, instead of retrying blindly or abandoning the visit.",
        changed: "Standard error anatomy on Android: What happened → Why → What to do, placed next to the field or action; input/draft preserved; error summary + inline field error for validation; Retry for transient errors; plain-language mapping of known error cases (A24 confirms code mapping).",
        ask: "Would a field engineer know why the error happened and what to do next from these messages?",
        tech: "Uses existing validation (Replaced requires replacement photo in MaterialForm) and existing error paths in Submit/Proposal flows. UX decided: errors show What happened → Why → What to do; Backend/Android to map error codes and plan implementation (A24). No raw stack traces, tokens or internal IDs in user-facing copy; reference IDs limited to safe movement/ticket codes."
      },
      {
        id: "complete", shortTitle: "Complete visit", title: "Complete visit — outcome, notes, replacement photo and owner code", route: "Android · Complete visit", chapter: "Material & completion", persona: "rohan",
        screen: completionPhone(),
        see: [
          "Visit summary card; Visit outcome radio cards: Complete (selected), Incomplete, Under observation, Parts awaited — with plain descriptions.",
          "Completion notes textarea with helper; Replacement evidence card flags X-Ray Tube Fuse 5A “photo missing — Needed” with Attach replacement photo.",
          "Owner verification card with owner code and Verify code; Complete visit stays disabled until photo and verification are done."
        ],
        do: "Choose the outcome, write completion notes, attach a replacement photo for each replaced part, verify the owner code, then Complete visit.",
        next: "Step 17 shows the Service report once the visit is completed.",
        why: "Outcome and evidence decide whether the ticket closes or stays open; missing replacement photos block completion.",
        changed: "Outcome cards use plain descriptions, missing evidence and owner verification surfaced before submit, disabled Complete visit with explanation. Existing outcome rules and follow-up date logic preserved.",
        ask: "Are the four outcomes and the evidence/verification checks clear for the engineer?",
        tech: "CompletionScreen.kt, CompletionViewModel.kt (closeJobOutcomeIsComplete, replacementEvidenceRequired, missingFields). Owner verification code flow existing. No API change."
      },
      {
        id: "report", shortTitle: "Service report", title: "Service report — PDF ready, view or open, signed copy", route: "Android · Service report", chapter: "Report", persona: "rohan",
        screen: reportPhone(),
        see: [
          "Report SR-2027-0042 · Version v1 · PDF ready pill; info rows for version, PDF, signed copy, status.",
          "PDF preview card rendered on device; View PDF and Open in PDF app actions.",
          "Signed customer copy card: uploaded timestamp and Replace signed copy action."
        ],
        do: "View the PDF or open it in a PDF app to show/share with the customer; upload or replace the signed copy when available.",
        next: "Step 18 shows ticket quotations and quotation detail.",
        why: "Engineers often need the report at the counter; clear PDF and signed-copy status avoids guessing whether it is ready.",
        changed: "Report status and actions grouped clearly, signed-copy card readable, 48dp actions. Existing generate/view/open/upload signed copy actions and PDF rendering preserved.",
        ask: "Are report actions and signed-copy status clear for field use?",
        tech: "ServiceReportScreen.kt, ServiceReportViewModel.kt, PdfPages.kt. Existing service report API and signed-copy upload unchanged."
      },
      {
        id: "quotations", shortTitle: "Quotations", title: "Quotations & purchase order — readable lines and server totals", route: "Android · Ticket quotations", chapter: "Report", persona: "rohan",
        screen: quotationPhones(),
        see: [
          "Left: Quotations list for the visit with status pills, PO status and readable totals (price hidden for roles that cannot see it).",
          "Right: Quotation detail summary, lines (Service vs Material) and grand total from the server; View purchase order.",
          "No client-side calculation; masking and server pricing preserved."
        ],
        do: "Open a quotation to review its lines and status; open the linked purchase order when present; create a new quotation only when your role allows it.",
        next: "Step 19 shows Settings with keyboard-safe server URL form.",
        why: "Engineers and field managers need to check commercial status without finance training or risking wrong totals.",
        changed: "Status pills with icons, readable line items and totals grouping; role masking note visible. Existing quotation/PO forms, role tests and server pricing preserved.",
        ask: "Is the quotation list/detail readable enough on the phone?",
        tech: "QuotationsScreens.kt, QuotationFormScreen.kt, PurchaseOrderScreens.kt, CommercialViewModel.kt. Preserve role masking (QuotationFormRoleTest, ServiceRolesTest) and server pricing; no client-side totals."
      },
      {
        id: "settings", shortTitle: "Settings", title: "Settings — keyboard-safe server form and clear connection badge", route: "Android · Settings", chapter: "Settings", persona: "rohan",
        screen: settingsPhone(),
        see: [
          "Signed in card: Rohan Mehta, phone, Field visitor role pill, Sign out.",
          "Server card: Connected status pill (icon + text), Server URL with HTTPS/no-path hint, Connected detail, Test connection, Save server URL, Reset to build default.",
          "Data handling bullets and About version — the form scrolls above the keyboard so Server URL and Save stay reachable."
        ],
        do: "Check or change the server URL, test the connection, save or reset to the build default; sign out when finished.",
        next: "Step 20 summarises decisions for approval.",
        why: "The current Settings screen hides fields behind the keyboard; fixing keyboard handling and making connection status obvious stops failed setups.",
        changed: "Shared keyboard-safe pattern applied; connection StatusPill gets icon + text; role display uses canonical names once PO D2 confirms; no secrets shown. EndpointValidator rules, OIDC and sign-out behaviour preserved.",
        ask: "Is the connection badge and server form clear enough for field setup?",
        tech: "SettingsScreen.kt, SettingsViewModel.kt. Preserve EndpointValidator host allow-list/HTTPS-only/no path; Reset to build default; connection test states; current sign-out behaviour. No new dependencies."
      },
      {
        id: "approval", shortTitle: "Approval", title: "Approval summary & questions", route: "Approval summary", chapter: "Approve the flow", persona: "rohan",
        screen: approvalSheet(),
        see: "A printable summary of nine Android design points and the decisions needed for the separate Android track, including where approvals are pending, error reasons and extension states.",
        do: "Use Print / Save PDF or record comments in flow-09-android-field-app/feedback.md.",
        next: "Once approved and A16 decided, Android 9A visual work can start; bottom nav implementation remains a separate structural task.",
        why: "Approving the mockup first avoids rework and keeps the field app consistent with the web console.",
        ask: "Do you approve Flow 09 as shown, or what should change?",
        tech: "No implementation before sign-off. A16 bottom nav, A17 Android sorting deferred, A19 dependencies policy, A24 approver display/contact data + error code mapping, slow-load threshold confirmed by Android dev; preserve ViewModels/API/Room/SyncWorker/OCR/CameraX/OIDC."
      }
    ]
  };
})();

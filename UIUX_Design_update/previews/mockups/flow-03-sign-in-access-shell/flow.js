/* Flow 03 — Sign in, access & app shell (clickable mockup). SAMPLE DATA only. */
(function () {
  "use strict";
  var U = window.MockUI;

  function site(html) { return '<div class="site-page">' + html + "</div>"; }

  function roleCard(icon, role, home, desc) {
    return (
      '<div class="role-card"><div class="role-head"><span class="role-ico">' + U.icon(icon, 14) + "</span>" +
      "<div><strong>" + role + "</strong><small>" + desc + "</small></div></div>" +
      '<span class="role-home">' + U.icon("arrowRight", 10) + home + "</span></div>"
    );
  }

  function coverScreen() {
    return site(
      '<div class="cover">' +
        '<div class="cover-top">' +
          '<span class="eyebrow">Flow 03 · Sign in, access &amp; app shell</span>' +
          "<h1>Sign in cleanly, land in the right workspace, and never hit a dead end</h1>" +
          '<p class="cover-sub">How every office role enters the Operations Console: a product-wide sign-in experience, faster role-based landing, a clear shell with role-filtered navigation and breadcrumbs, plus working no-access, switch-account and 404 states.</p>' +
          '<div class="cover-personas">' +
            '<div class="cover-persona">' + U.avatar("arjun") + "<div><strong>Arjun Deshmukh</strong><span>Reporting manager · lands on Centre approvals</span></div></div>" +
            '<span class="cover-arrow">' + U.icon("arrowRight", 16) + "</span>" +
            '<div class="cover-persona">' + U.avatar("kavita") + "<div><strong>Kavita Rao</strong><span>Accounts user · lands on Commercial approvals</span></div></div>" +
            '<span class="cover-arrow">' + U.icon("arrowRight", 16) + "</span>" +
            '<div class="cover-persona">' + U.avatar("priya") + "<div><strong>Priya Nair</strong><span>Inventory user · lands on Inventory</span></div></div>" +
          "</div>" +
        "</div>" +
        '<div class="cover-body">' +
          '<div class="cover-section-label">Where each role lands after sign-in (from current access rules)</div>' +
          '<div class="role-grid">' +
            roleCard("shield", "Reporting manager", "/queue", "Centre approvals queue · also service tickets, commercial register/approvals, centre directory, reports") +
            roleCard("check", "Master data admin", "/queue", "Centre approvals · plus master data, inventory, model review, reports, audit") +
            roleCard("config", "System admin", "/queue", "Centre approvals · plus all work, inventory, master data, insight and administration") +
            roleCard("commercial", "Accounts user", "/commercial/approvals", "Commercial approvals and commercial register only, plus notifications") +
            roleCard("inventory", "Inventory user", "/inventory", "Stock overview, materials, receipts, transfers, counts, holds, locations, reports") +
            roleCard("bell", "Website admin · Field visitor", "/notifications", "Notifications only in the console; field engineers use the Anita Android app") +
          "</div>" +
          '<div class="cover-foot" style="margin-top:16px">' +
            "<div><h4>What you are approving</h4>" +
              '<ul class="cover-list">' +
                "<li>Product-wide sign-in that explains the whole service operation (not just centres).</li>" +
                "<li>Phone number kept after a wrong password; show/hide password; clear help text instead of a fake reset flow.</li>" +
                "<li>Role-based landing that matches existing access rules — no new pages or permissions.</li>" +
                "<li>Role-filtered grouped sidebar, breadcrumbs and top bar without extra blocking API calls.</li>" +
                "<li>Working no-access switch account, branded 404, and safe breadcrumbs that never dead-end.</li>" +
              "</ul>" +
            "</div>" +
            '<div class="cover-note">' +
              '<span class="sample-tag">Sample data</span><br><br>' +
              "People: Arjun Deshmukh (Reporting manager), Kavita Rao (Accounts user), Priya Nair (Inventory user), Sana Khan (Website admin), Rohan Mehta (Field visitor — mobile).<br><br>" +
              "All sign-in details are fictional. Design mockup only — nothing is sent or saved." +
            "</div>" +
          "</div>" +
        "</div>" +
      "</div>"
    );
  }

  function loginScreen(opts) {
    opts = opts || {};
    var phone = opts.phone === undefined ? "+91 98123 45678" : opts.phone;
    var errorHtml = opts.error
      ? '<div class="login-error">' + U.icon("alert", 13) + "<span><strong>Phone number or password is incorrect.</strong> Check both and try again.</span></div>"
      : "";
    var infoHtml = opts.signedOut
      ? '<div class="login-info">' + U.icon("check", 13) + "<span>You have been signed out. Sign in with another account.</span></div>"
      : "";
    var page =
      '<div class="login-page">' +
        '<div class="login-left">' +
          '<div>' +
            '<div class="login-brand"><span class="brand-logo" aria-hidden="true">A</span><div><strong>Anita Medical</strong><span>Operations console</span></div></div>' +
            '<span class="eyebrow" style="margin-top:22px">Field service operations</span>' +
            '<h1 class="login-headline">Service operations, from first visit to final report.</h1>' +
            '<p class="login-lede">One console for the office team: approve centre changes, manage service tickets, keep stock accurate and run quotations, purchase orders and finance hand-off.</p>' +
            '<ul class="login-points">' +
              "<li>" + U.icon("check", 13) + "<span>Centre approvals and the trusted centre directory</span></li>" +
              "<li>" + U.icon("check", 13) + "<span>Service ticket approvals, visit progress and service reports</span></li>" +
              "<li>" + U.icon("check", 13) + "<span>Inventory: pending material movements, stock, receipts and counts</span></li>" +
              "<li>" + U.icon("check", 13) + "<span>Commercial quotations, purchase orders and releases</span></li>" +
            "</ul>" +
          "</div>" +
          '<div class="login-left-foot">Secure internal console · Anita Medical Field Service. Access is limited by your role. Field visits are captured in the Anita Android app.</div>' +
        "</div>" +
        '<div class="login-right">' +
          '<div class="login-card">' +
            "<h2>Sign in</h2>" +
            '<p class="login-card-sub">Use the operations account issued to you.</p>' +
            errorHtml + infoHtml +
            '<div class="field"><label for="li-phone">Phone number</label>' +
              '<input id="li-phone" type="tel" value="' + phone + '" placeholder="+91 98123 45678" autocomplete="tel">' +
              '<span class="field-hint">Include your country code — for example +91 or +44.</span></div>' +
            '<div class="field"><label for="li-password">Password</label>' +
              '<div class="login-input-wrap"><input id="li-password" type="password" value="" placeholder="Enter your password" autocomplete="current-password">' +
              '<span class="login-eye">' + U.icon("eye", 12) + " Show</span></div>" +
              (opts.error ? '<span class="field-hint">Check that Caps Lock is off and try again.</span>' : "") +
            "</div>" +
            U.btn("Sign in", "btn-primary btn-block", "arrowRight") +
            '<div class="login-or"><span>or</span></div>' +
            U.btn("Sign in with identity provider", "btn-block") +
            '<div class="login-help"><span>Forgot password? Contact your administrator.</span><span class="muted">Need help?</span></div>' +
            '<div class="login-meta-note">Sign-in errors never reveal whether a phone number exists. Use only your own account; every action is recorded.</div>' +
          "</div>" +
        "</div>" +
      "</div>";
    return '<div class="site-page" style="padding:0">' + page + "</div>";
  }

  function roleLandingScreen() {
    var body =
      U.pageHead(
        "Centre approvals",
        "New centre proposals and updates from the field team, waiting for your decision.",
        U.btn("Request queue guide", "", "info")
      ) +
      '<div class="tab-row">' +
        '<span class="tab active">Pending <span class="count">2</span></span>' +
        '<span class="tab">Approved <span class="count">14</span></span>' +
        '<span class="tab">Returned <span class="count">3</span></span>' +
        '<span class="tab">Rejected <span class="count">1</span></span>' +
        '<span class="tab">All</span>' +
      "</div>" +
      '<div class="priority-grid">' +
        '<div class="priority-card priority-card--teal"><div class="priority-top"><span class="priority-label">Pending approvals</span>' + U.icon("clock", 15) + '</div><div class="priority-value">2</div><div class="priority-hint">Oldest waiting 1 d 4 h · 1 possible duplicate</div></div>' +
        '<div class="priority-card priority-card--amber"><div class="priority-top"><span class="priority-label">Returned awaiting new submission</span>' + U.icon("undo", 15) + '</div><div class="priority-value">3</div><div class="priority-hint">Field team must submit a fresh request</div></div>' +
      "</div>" +
      U.panel(
        "Requests waiting for review",
        "2 pending · newest first",
        '<div class="card-list">' +
          '<div class="list-card"><div class="list-card-head"><div><div class="list-card-title">Sunrise Diagnostic Centre <span class="tag tag-teal">New</span></div><div class="list-card-sub">Pune, Maharashtra · Requested by Rohan Mehta · 2 days ago · Evidence 3</div></div>' + U.pill("warning", "Proposed", "clock") + "</div></div>" +
          '<div class="list-card"><div class="list-card-head"><div><div class="list-card-title">Metro Diagnostics Andheri <span class="tag">Update</span></div><div class="list-card-sub">Mumbai, Maharashtra · Contact phone changed · Requested by Rohan Mehta · 1 day ago</div></div>' + U.pill("warning", "Proposed", "clock") + "</div></div>" +
        "</div>"
      );
    return U.webApp({
      role: "reporting_manager",
      persona: "arjun",
      active: "queue",
      crumb: '<span>Home</span><span class="sep">/</span><span class="current">Centre approvals</span>',
      badges: { queue: 2, tickets: 1, notifications: "dot" },
      body: body
    });
  }

  function miniShell(o) {
    return (
      '<div class="mini-shell">' +
        '<div class="mini-shell-head">' + U.avatar(o.persona) + "<div><strong>" + o.name + "</strong><span>" + o.role + " · lands on " + o.home + "</span></div></div>" +
        '<div class="mini-shell-body">' +
          '<div class="mini-crumb">' + o.crumb + "</div>" +
          '<div class="mini-nav-list">' + o.items + "</div>" +
          (o.note ? '<div class="mini-note">' + o.note + "</div>" : "") +
        "</div>" +
      "</div>"
    );
  }

  function roleViewsScreen() {
    function nav(label, active, badge) {
      return '<div class="mini-nav-item' + (active ? " active" : "") + '">' + U.icon("check", 10) + "<span>" + label + "</span>" +
        (badge ? '<span class="count">' + badge + "</span>" : "") + "</div>";
    }
    var html =
      '<div class="role-section-label">Same product, different workspace by role — links only where the role can open the page</div>' +
      '<div class="role-view-grid">' +
        miniShell({
          persona: "arjun", name: "Arjun Deshmukh", role: "Reporting manager", home: "/queue",
          crumb: '<strong>Home / Centre approvals</strong>',
          items:
            nav("Centre approvals", true, 2) + nav("Service tickets", false, 1) + nav("Commercial register") + nav("Commercial approvals") +
            '<div class="mini-nav-item" style="margin-top:3px;background:var(--surface-soft)"><span>Master data · Centre directory</span></div>' +
            nav("Reports") + nav("Notifications"),
          note: "Work queues for approvals, plus centre directory and reports. No inventory or system administration links."
        }) +
        miniShell({
          persona: "kavita", name: "Kavita Rao", role: "Accounts user", home: "/commercial/approvals",
          crumb: '<strong>Home / Commercial approvals</strong>',
          items: nav("Commercial register") + nav("Commercial approvals", true, 2) + '<div style="height:4px"></div>' + nav("Notifications"),
          note: "Commercial pages only, plus notifications. No centre, ticket or inventory links — and none are rendered as dead links."
        }) +
        miniShell({
          persona: "priya", name: "Priya Nair", role: "Inventory user", home: "/inventory",
          crumb: '<strong>Home / Inventory</strong>',
          items: nav("Inventory", true, 3) + nav("Materials") + nav("Supplier receipts") + nav("Stock transfers") + nav("Cycle counts") + nav("Stock locations") + nav("Stock holds") + '<div style="height:4px"></div>' + nav("Reports") + nav("Notifications"),
          note: "All inventory tasks plus reports. No centre approvals, service tickets or commercial links."
        }) +
      "</div>" +
      '<div class="role-section-label" style="margin-top:14px">Also in the role map</div>' +
      '<div class="card-list">' +
        '<div class="list-card"><div class="list-card-head"><div><div class="list-card-title">Master data admin &amp; System admin</div><div class="list-card-sub">Land on Centre approvals. Sidebar adds master data, model review, inventory, reports/audit and (System admin) administration.</div></div><span class="tag tag-teal">Same landing</span></div></div>' +
        '<div class="list-card"><div class="list-card-head"><div><div class="list-card-title">Website admin &amp; Field visitor</div><div class="list-card-sub">Land on Notifications. Website admin has no centre/approval pages; field visitor uses the Anita Android app for visits.</div></div><span class="tag">Limited console access</span></div></div>' +
      "</div>";
    return site(
      '<div class="state-card" style="max-width: 900px">' +
        '<div class="state-eyebrow">Role-based shell</div>' +
        '<h1 style="font-size:21px;margin-bottom:4px">Each role sees only the workspace it can use</h1>' +
        '<p style="margin-bottom:10px">Navigation is grouped and filtered by role before rendering. Every page repeats the role check on the server, so hiding a link is never the security control.</p>' +
        html +
      "</div>"
    );
  }

  function noAccessScreen() {
    return (
      '<div class="state-page">' +
        '<div class="state-card">' +
          '<div class="state-icon state-icon--warn">' + U.icon("lock", 20) + "</div>" +
          '<div class="state-eyebrow">Access</div>' +
          "<h1>No access to this page</h1>" +
          "<p>The Operations Console is for operations, master-data and administrator roles. You are signed in with a role that cannot open this page.</p>" +
          '<div class="state-roles">' +
            '<span class="pill pill-neutral">Current role: Field visitor</span>' +
            '<span class="pill pill-info">Allowed on this page: Reporting manager or System admin</span>' +
          "</div>" +
          '<div class="callout"><strong>For field visits, use the Anita field app.</strong><p>Centre capture, tickets, materials and service reports are completed in the Android app.</p></div>' +
          '<div class="state-actions">' +
            U.btn("Go to your workspace", "btn-primary", "arrowRight") +
            U.btn("Sign out / switch account", "", "undo") +
          "</div>" +
          '<p class="field-hint" style="margin-top:10px">“Go to your workspace” only appears when your roles have a valid landing page. “Sign out / switch account” ends this session before opening the login page.</p>' +
        "</div>" +
      "</div>"
    );
  }

  function notFoundScreen() {
    return (
      '<div class="state-page">' +
        '<div class="state-card">' +
          '<div class="state-icon">' + U.icon("search", 20) + "</div>" +
          '<div class="state-eyebrow">Error 404</div>' +
          "<h1>We couldn’t find that page</h1>" +
          "<p>The link may be out of date, or the page may have moved. Check the address, or return to your workspace.</p>" +
          '<div class="state-actions">' +
            U.btn("Go to your workspace", "btn-primary", "arrowRight") +
            U.btn("Sign in", "", "user") +
          "</div>" +
          '<p class="field-hint" style="margin-top:10px">Your workspace link is based on your role. If you are not signed in, Sign in returns you to the login page.</p>' +
        "</div>" +
      "</div>"
    );
  }

  function breadcrumbScreen() {
    return site(
      '<div class="state-card" style="max-width: 820px">' +
        '<div class="state-eyebrow">Breadcrumbs</div>' +
        '<h1 style="font-size:21px;margin-bottom:4px">Breadcrumbs never dead-end</h1>' +
        '<p style="margin-bottom:10px">Every breadcrumb comes from one role-aware route map. If the current role cannot open a parent page, that parent is shown as plain text instead of a link to “No access”.</p>' +
        '<div class="form-card"><div class="form-card-title">' + U.icon("check", 13) + " Reporting manager viewing a submission</div>" +
          '<div class="crumb-line" style="margin:0"><span class="inline-link">Centre approvals</span><span>/</span><span class="inline-link">Sunrise Diagnostic Centre</span><span>/</span><span class="current">Submission</span></div>' +
          '<p class="panel-note" style="margin-top:6px">Both parent pages are openable by this role, so both are links.</p></div>' +
        '<div class="form-card"><div class="form-card-title">' + U.icon("info", 13) + " Website admin viewing a page they were linked to</div>" +
          '<div class="crumb-line" style="margin:0"><span class="muted">Submissions</span><span>/</span><span class="muted">Submission #SUB-2027-019</span><span>/</span><span class="current">Evidence</span></div>' +
          '<p class="panel-note" style="margin-top:6px">This role cannot open the parent “Submissions” list, so it is plain text — context is kept without a dead-end link.</p></div>' +
        '<div class="form-card"><div class="form-card-title">' + U.icon("shield", 13) + " Role check stays server-side</div>" +
          '<p class="panel-note">`requireRole` on every page remains the authorization source. Breadcrumb visibility is a usability layer on top, not a permission mechanism.</p></div>' +
      "</div>"
    );
  }

  function approvalSheet() {
    var checks = [
      "<strong>Sign-in page:</strong> product-wide headline and story covering centres, tickets, inventory and commercial work; phone + password with show/hide; country-code hint; identity-provider option preserved.",
      "<strong>Error handling:</strong> wrong password keeps the phone number, shows a clear inline message, focuses the password field and clears only the password.",
      "<strong>Role landing:</strong> each role lands on its existing home (Reporting manager → Centre approvals, Accounts → Commercial approvals, Inventory user → Inventory, Website admin/Field visitor → Notifications).",
      "<strong>App shell:</strong> grouped role-filtered sidebar, pending badges from existing counts, top bar with role-safe breadcrumbs and user menu; no extra blocking layout API calls.",
      "<strong>No access &amp; 404:</strong> explains the user’s current role and only offers valid next steps; “Sign out / switch account” really logs out; branded 404 uses the same look and links to workspace / sign-in.",
      "<strong>Safe breadcrumbs:</strong> inaccessible parents appear as plain text, never as links to “No access”."
    ];
    return site(
      '<div class="approval-sheet">' +
        '<div class="approval-hero"><span class="eyebrow">Flow 03 · Sign in, access &amp; app shell</span>' +
          "<h1>Approval summary — sign in, access &amp; app shell</h1>" +
          "<p>Please confirm these design decisions for the shared entry experience used by every office role.</p></div>" +
        '<div class="approval-body">' +
          '<div class="approval-grid">' +
            '<div class="approval-card"><h3>' + U.icon("check", 13) + " Design to approve</h3>" +
              '<ul class="check-list">' + checks.map(function (c) { return '<li><span class="check-box"></span><span>' + c + "</span></li>"; }).join("") + "</ul></div>" +
            "<div>" +
              '<div class="approval-card" style="margin-bottom:10px"><h3>' + U.icon("shield", 13) + " Decisions needed from Product Owner</h3>" +
                '<div class="decision-row"><strong>Login headline &amp; terminology (D2)</strong><span>Mockup proposes “Service operations, from first visit to final report.” covering centres, tickets, inventory and commercial — replaces the centre-only headline. Confirm wording.</span></div>' +
                '<div class="decision-row"><strong>Forgot password (D3/A12)</strong><span>Mockup shows help text “Contact your administrator” only. Confirm help-copy approach; a real reset flow would be a new feature.</span></div>' +
                '<div class="decision-row"><strong>Phone format guidance (D4/A5)</strong><span>Hint asks for country code (+91 or +44). Normalising UK numbers without +44 or 10/11-digit India heuristics is backend work A5 — confirm scope.</span></div>' +
                '<div class="decision-row"><strong>Auth-related fixes</strong><span>Switch-account logout, login redirect to role home and 404 require Security/RBAC review before implementation; existing OIDC and session cookies are preserved.</span></div>' +
              "</div>" +
              '<div class="approval-card"><h3>' + U.icon("info", 13) + ' Scope check</h3><p class="field-hint" style="margin:0">No new routes, no permission or role-gate changes, no new dependencies. Landing map follows the current ROLE_HOME/ROUTE_ACCESS code. Session cookie policy is unchanged.</p></div>' +
            "</div>" +
          "</div>" +
          '<div class="approval-card" style="margin-top:12px"><h3>' + U.icon("edit", 13) + " Sign-off / changes requested</h3>" +
            '<div class="signoff-grid"><div><div class="signoff-line"></div><div class="signoff-label">Approved / changes requested by</div></div><div><div class="signoff-line"></div><div class="signoff-label">Role</div></div><div><div class="signoff-line"></div><div class="signoff-label">Date</div></div></div>' +
            '<div style="margin-top:8px"><div class="signoff-line"></div><div class="signoff-label">Comments / changes requested</div></div>' +
            '<div class="print-note">' + U.icon("printer", 12) + " Use Print / Save PDF to share comments. Feedback log: flow-03-sign-in-access-shell/feedback.md.</div></div>" +
        "</div>" +
      "</div>"
    );
  }

  window.ANITA_FLOW = {
    id: "flow-03-access",
    shortTitle: "Sign in, access & app shell",
    title: "Flow 03 — Sign in, access & app shell",
    persona: "arjun",
    personasNote: "SAMPLE DATA: fictional sign-in details and requests — design mockup only, nothing is saved.",
    steps: [
      {
        id: "cover", shortTitle: "Overview", title: "Sign in → role landing → clear app shell", route: "Flow overview", chapter: "Overview", persona: "arjun",
        screen: coverScreen(),
        see: "A one-page map of how office users enter the console, which workspace each of the 7 roles lands on, and the shell they see after sign-in.",
        do: "Review the role landing map, then press Next to walk through login, shell, no-access, switch account, 404 and breadcrumb safety.",
        next: "Step 2 shows the redesigned sign-in page.",
        why: "Every user starts here; confusion at sign-in or landing wastes time and support calls for every role.",
        ask: "Does this cover how you expect each role to enter the Operations Console?",
        tech: "Grounded in dashboard/app/login, (app)/layout.tsx, Sidebar.tsx, NavLinks.tsx, domain/access.ts (ROLE_HOME, ROUTE_ACCESS, NAV_LINKS). No new routes or permission changes."
      },
      {
        id: "login", shortTitle: "Sign in", title: "Sign in — explain the product and help users get in", route: "/login", chapter: "Sign in", persona: "arjun",
        screen: loginScreen({}),
        see: [
          "Left panel: brand, product-wide headline and four short points covering centre approvals, service tickets, inventory and commercial work.",
          "Right card: <strong>Sign in</strong>, phone number with country-code hint (+91 / +44), password with <strong>Show</strong> control, <strong>Sign in</strong>, identity-provider option, and help text for forgotten passwords.",
          "A note explains that sign-in errors never reveal whether an account exists."
        ],
        do: "Enter phone number and password, toggle Show to check typing if needed, then press Sign in. Use the identity-provider button when your organisation uses single sign-on.",
        next: "Step 3 shows what happens when the password is wrong — the phone number stays filled.",
        why: "A clearer, broader headline tells staff this is the whole operations console, not just a centre tool; extra hints reduce failed sign-ins.",
        changed: "Headline covers the whole console instead of “Every service visit starts with a verified centre.”, adds show/hide password and +91/+44 guidance, and turns the empty forgot-password link into help text.",
        ask: "Is the broader login headline right for all roles (D2), and is “Contact your administrator” enough for forgotten passwords (D3)?",
        tech: "dashboard/app/login/page.tsx: fields phone/password, OIDC branch. Phone retention via client state/defaultValue from searchParams; show/hide is local UI only. No backend change; validation/error semantics preserved."
      },
      {
        id: "login-error", shortTitle: "Wrong password", title: "Wrong password — keep the phone number and say what to do", route: "/login?error=1", chapter: "Sign in", persona: "arjun",
        screen: loginScreen({ error: true }),
        see: "The login card shows a red inline message: “Phone number or password is incorrect. Check both and try again.” The phone number is still filled; the password field is empty and ready for typing.",
        do: "Correct the password and press Sign in again — no need to retype the phone number.",
        next: "A successful sign-in sends the user to their role’s workspace (Step 4).",
        why: "Today the phone number is cleared after a wrong password, forcing re-entry on every attempt — especially frustrating on shared or slower machines.",
        changed: "Phone value is kept after failed login; error is inline and specific; password is cleared and focused. No account-existence hints.",
        ask: "Is keeping the phone number and clearing only the password the right behaviour?",
        tech: "Client-side retention (state/defaultValue from searchParams); server action and error redirect remain authoritative. No API or validation change."
      },
      {
        id: "landing", shortTitle: "Role landing", title: "Land in the right workspace — Centre approvals for a manager", route: "/queue", chapter: "App shell", persona: "arjun",
        screen: roleLandingScreen(),
        see: [
          "Top bar shows breadcrumb <strong>Home / Centre approvals</strong>, notification bell and user avatar; sidebar is the role’s own grouped navigation with pending badges.",
          "Page header <strong>Centre approvals</strong> with subtitle and status tabs with counts.",
          "Two priority cards and the requests waiting list (individual and bulk decisions are covered in Flow 04)."
        ],
        do: "Arjun lands directly on work waiting for him. Use the sidebar for other permitted areas, or the user menu to sign out.",
        next: "Step 5 compares the shell for three different roles; Step 6 shows the no-access page.",
        why: "Role-based landing removes the “No access” first impression and gets people to their actual work immediately.",
        changed: "Grouped role-filtered sidebar with generated pending badges (from existing layout fetches); top bar with breadcrumbs; no new blocking data calls; no new routes.",
        ask: "Is Centre approvals the right first screen for Reporting manager, Master data admin and System admin?",
        tech: "ROLE_HOME maps reporting_manager/master_data_admin/system_admin → /queue, accounts → /commercial/approvals, inventory_user → /inventory, website_admin/field_visitor → /notifications. Existing layout pending-count fetches reused."
      },
      {
        id: "role-views", shortTitle: "Role views", title: "Role-filtered shells — no dead links for any role", route: "Role comparison", chapter: "App shell", persona: "arjun",
        screen: roleViewsScreen(),
        see: "Three side-by-side shell summaries: Reporting manager (Work approvals + centre directory + reports), Accounts user (commercial pages + notifications only), Inventory user (inventory tasks + reports).",
        do: "Compare what each role can see. Links that a role cannot open are not rendered at all, instead of leading to a No access error.",
        next: "Step 6 shows the no-access page for a role that reaches a restricted URL directly.",
        why: "Matches each role’s actual job and limits noise. Users are not teased with links that fail.",
        changed: "Navigation grouped and filtered by role using the existing NAV_LINKS/ROUTE_ACCESS rules. Pending badges shown only where relevant. No permission changes.",
        ask: "Does this role-to-workspace map match how your team actually works?",
        tech: "visibleNavGroups(roles) from dashboard/domain/access.ts; grouped order Work → Inventory → Master data → Insight → Administration. Server requireRole remains the authorization source."
      },
      {
        id: "no-access", shortTitle: "No access", title: "No access — explain why, and offer only valid next steps", route: "/no-access", chapter: "Recovery", persona: "rohan",
        screen: noAccessScreen(),
        see: [
          "Clear title <strong>No access to this page</strong>, with the current role and the role allowed on this page.",
          "Explains that field visits happen in the Anita field app.",
          "<strong>Go to your workspace</strong> appears only because this role has a valid landing page (/notifications). <strong>Sign out / switch account</strong> is always available."
        ],
        do: "Choose Go to your workspace to continue with what this role can open, or Sign out / switch account to log in as someone else.",
        next: "Step 7 shows the switch-account result: the session really ends and the login page opens.",
        why: "Today “Sign in with another account” loops back to No access because the existing session is still active and login redirects it to /queue.",
        changed: "Switch account now calls the logout server action then redirects to /login. Login redirect for an existing session uses homeRouteForRoles instead of hard-coded /queue. “Go to your workspace” only renders when permittedHome exists.",
        ask: "Is this explanation and the two actions enough for someone who lands on No access?",
        tech: "no-access/page.tsx + login/actions.ts logoutAction; login redirect change requires Security/RBAC review before implementation. OIDC cookies/session handling preserved."
      },
      {
        id: "switch-account", shortTitle: "Switch account", title: "Switch account — session cleared, return to sign in", route: "/login", chapter: "Recovery", persona: "arjun",
        screen: loginScreen({ signedOut: true, phone: "" }),
        see: "The sign-in card now shows a green confirmation: “You have been signed out. Sign in with another account.” Phone and password are empty.",
        do: "Enter the other account’s phone number and password and sign in; the new role’s workspace opens.",
        next: "Step 8 shows the branded 404 page; Step 9 shows safe breadcrumb behaviour.",
        why: "Switching accounts should be reliable and unsurprising — one click signs out the old user, then a fresh sign-in lands on the new role’s home.",
        changed: "Replaces the looping link with real logout then login; successful login for an existing session goes to homeRouteForRoles (not always /queue).",
        ask: "Should signing out return to the login page with a “signed out” message (current mockup)?",
        tech: "logoutAction clears session cookies and redirects /login?loggedout=1 (copy proposed); existing-session redirect in login page changes to homeRouteForRoles. Security/RBAC review required before implementation."
      },
      {
        id: "not-found", shortTitle: "404", title: "Branded 404 — same look, useful next steps", route: "/not-found", chapter: "Recovery", persona: "arjun",
        screen: notFoundScreen(),
        see: "A branded page in the console style: “We couldn’t find that page”, plain explanation, and two actions — Go to your workspace and Sign in.",
        do: "Use Go to your workspace to return to the role home, or Sign in if the session has expired.",
        next: "Step 9 shows how breadcrumbs avoid dead links for restricted roles.",
        why: "Unknown URLs keep users inside a helpful product experience instead of showing a bare server error.",
        changed: "New branded dashboard/app/not-found.tsx (currently missing) without altering routing or adding dependencies.",
        ask: "Are the two actions right for a 404 (workspace + sign in), or should there be a single action?",
        tech: "Next.js App Router not-found.tsx; purely presentational. No route or middleware change."
      },
      {
        id: "breadcrumbs", shortTitle: "Breadcrumbs", title: "Breadcrumbs keep context without dead-end links", route: "Breadcrumb safety", chapter: "App shell", persona: "arjun",
        screen: breadcrumbScreen(),
        see: "Two breadcrumb examples: a Reporting manager can open both parents (links), while a Website admin cannot open the parent Submissions list — shown as plain text, not a link.",
        do: "No action needed; this is how breadcrumbs behave on nested pages across the console.",
        next: "Step 10 summarises decisions for approval.",
        why: "Removing the parent would lose position context; linking it would send users to No access. Plain text is the safe middle.",
        changed: "Single role-aware route→label/parent map drives breadcrumbs; server requireRole remains authoritative; no extra layout API calls.",
        ask: "Is showing an inaccessible parent as plain text better than hiding it?",
        tech: "Breadcrumb map derived from ROUTE_ACCESS/role-aware logic. Every linked ancestor must be openable by the current role; server requireRole unchanged."
      },
      {
        id: "approval", shortTitle: "Approval", title: "Approval summary & questions", route: "Approval summary", chapter: "Approve the flow", persona: "arjun",
        screen: approvalSheet(),
        see: "A printable summary of six design points to approve and the product/security decisions needed.",
        do: "Use Print / Save PDF or record comments in flow-03-sign-in-access-shell/feedback.md.",
        next: "Once approved, these shell patterns (top bar, breadcrumbs, role-filtered nav, state pages) are reused across all other flows.",
        why: "Approving login, shell and recovery states first avoids rework across every other screen.",
        ask: "Do you approve Flow 03 as shown, or what should change?",
        tech: "No implementation before sign-off. Auth-related fixes need Security/RBAC review; terminology D2, forgot-password D3, phone guidance D4 remain Product Owner decisions."
      }
    ]
  };
})();

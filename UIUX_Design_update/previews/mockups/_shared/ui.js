/*
 * Anita Field Service — shared mockup UI kit.
 * Plain vanilla JS + HTML strings; no dependencies, no network calls.
 * All names, centres, tickets, materials and quantities are SAMPLE DATA.
 */
(function () {
  "use strict";

  var ICONS = {
    inventory: '<path d="M3 8l9-4 9 4-9 4-9-4z"/><path d="M3 8v8l9 4 9-4V8"/><path d="M12 12v8"/>',
    tag: '<path d="M20.6 13.4L11 3.8H4v7l9.6 9.6a2 2 0 0 0 2.8 0l4.2-4.2a2 2 0 0 0 0-2.8z"/><circle cx="7.5" cy="7.5" r="1.2"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6"/><path d="M9 12h6"/><path d="M9 16h4"/>',
    transfer: '<path d="M4 7h13"/><path d="M14 4l3 3-3 3"/><path d="M20 17H7"/><path d="M10 14l-3 3 3 3"/>',
    cycle: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
    pin: '<path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    chart: '<path d="M4 20h16"/><path d="M7 20v-7"/><path d="M12 20V6"/><path d="M17 20v-4"/>',
    bell: '<path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4"/><circle cx="12" cy="17" r=".8" fill="currentColor"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    dash: '<path d="M6 12h12"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="8" r=".8" fill="currentColor"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    arrowRight: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
    arrowLeft: '<path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    barcode: '<path d="M4 6v12M7.5 6v12M10.5 6v12M14 6v12M17 6v12M20 6v12"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    printer: '<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="7" rx="2"/><path d="M7 16h10v4H7z"/>',
    external: '<path d="M14 5h5v5"/><path d="M19 5l-8 8"/><path d="M11 7H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-5"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.7 12.2l2.3 2.3 4.4-4.4"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    upload: '<path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M5 20h14"/>',
    user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>',
    filter: '<path d="M4 6h16"/><path d="M7 12h10"/><path d="M10 18h4"/>',
    package: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
    ticket: '<path d="M7 4h10v17H7z"/><path d="M9 4V2h6v2"/><path d="M9 10h6M9 14h6"/>',
    commercial: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M9 12h6M9 16h4"/>',
    directory: '<path d="M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z"/><path d="M8 8h6M8 12h5"/>',
    models: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
    services: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
    config: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1z"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a12 12 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'
  };

  function icon(name, size, cls) {
    var p = ICONS[name] || ICONS.info;
    var s = size || 14;
    return (
      '<svg class="ic ' + (cls || "") + '" width="' + s + '" height="' + s +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + "</svg>"
    );
  }

  function pill(tone, label, iconName) {
    var ic = iconName ? icon(iconName, 11) : "";
    return '<span class="pill pill-' + tone + '">' + ic + "<span>" + label + "</span></span>";
  }

  var STATUS = {
    proposed: ["warning", "Proposed", "clock"],
    pending: ["warning", "Pending", "clock"],
    pending_approval: ["warning", "Pending approval", "clock"],
    approved: ["success", "Approved", "check"],
    posted: ["success", "Posted", "check"],
    rejected: ["danger", "Rejected", "x"],
    active: ["success", "Active", "check"],
    inactive: ["neutral", "Inactive", "dash"],
    in_stock: ["success", "In stock", "check"],
    below_minimum: ["warning", "Below minimum", "alert"],
    out_of_stock: ["danger", "Out of stock", "x"],
    no_minimum_set: ["neutral", "No minimum set", "dash"],
    negative_exception: ["danger", "Negative stock — exception", "alert"],
    draft: ["neutral", "Draft", "dash"],
    in_progress: ["info", "In progress", "clock"],
    submitted: ["warning", "Submitted", "clock"],
    closed: ["success", "Closed", "check"],
    created: ["neutral", "Created", "dash"],
    dispatched: ["warning", "Dispatched", "transfer"],
    received: ["success", "Received", "check"],
    cancelled: ["neutral", "Cancelled", "x"],
    expired: ["neutral", "Expired", "clock"],
    released: ["neutral", "Released", "dash"],
    counted: ["success", "Counted", "check"],
    not_counted: ["neutral", "Not counted", "dash"],
    match: ["success", "Match", "check"],
    variance: ["danger", "Variance", "alert"],
    issued: ["info", "Issued", "check"],
    accepted: ["success", "Accepted", "check"],
    sent: ["success", "Sent", "check"],
    commercial_approved: ["warning", "Commercially approved", "clock"],
    inventory_verified: ["info", "Inventory verified", "check"],
    ready: ["success", "Ready", "check"],
    not_generated: ["neutral", "Not generated", "dash"]
  };

  function statusPill(status, label) {
    var meta = STATUS[status] || ["neutral", status, "dash"];
    return pill(meta[0], label || meta[1], meta[2]);
  }

  var PERSONAS = {
    priya: { name: "Priya Nair", role: "Inventory user", roleCode: "inventory_user", initials: "PN" },
    rohan: { name: "Rohan Mehta", role: "Field engineer", roleCode: "field_visitor", initials: "RM" },
    neha: { name: "Neha Kulkarni", role: "System admin", roleCode: "system_admin", initials: "NK" },
    arjun: { name: "Arjun Deshmukh", role: "Reporting manager", roleCode: "reporting_manager", initials: "AD" },
    kavita: { name: "Kavita Rao", role: "Accounts user", roleCode: "accounts", initials: "KR" },
    meera: { name: "Meera Iyer", role: "Master data admin", roleCode: "master_data_admin", initials: "MI" },
    sana: { name: "Sana Khan", role: "Website admin", roleCode: "website_admin", initials: "SK" }
  };

  var ROLE_LABELS = {
    field_visitor: "Field visitor",
    reporting_manager: "Reporting manager",
    master_data_admin: "Master data admin",
    inventory_user: "Inventory user",
    website_admin: "Website admin",
    system_admin: "System admin",
    accounts: "Accounts user"
  };

  var APPROVER_ROLES = ["reporting_manager", "master_data_admin", "system_admin"];
  var TICKET_ROLES = ["reporting_manager", "system_admin"];
  var COMMERCIAL_ROLES = ["reporting_manager", "system_admin", "accounts"];
  var INVENTORY_ROLES = ["inventory_user", "master_data_admin", "system_admin"];
  var MODEL_REVIEW_ROLES = ["master_data_admin", "system_admin"];
  var MASTER_DATA_ROLES = ["master_data_admin", "system_admin"];
  var AUDIT_ROLES = ["master_data_admin", "system_admin"];
  var CENTRE_ROLES = ["reporting_manager", "master_data_admin", "system_admin", "inventory_user"];
  var REPORT_VIEW_ROLES = ["reporting_manager", "master_data_admin", "system_admin", "inventory_user"];
  var ALL_ROLES = ["field_visitor", "reporting_manager", "master_data_admin", "inventory_user", "website_admin", "system_admin", "accounts"];

  var NAV_GROUPS = [
    { id: "work", label: "Work" },
    { id: "inventory", label: "Inventory" },
    { id: "master_data", label: "Master data" },
    { id: "insight", label: "Insight" },
    { id: "admin", label: "Administration" }
  ];

  var NAV_LINKS = [
    { key: "queue", label: "Centre approvals", href: "/queue", group: "work", roles: APPROVER_ROLES, icon: "check", badgeKey: "queue" },
    { key: "tickets", label: "Service tickets", href: "/tickets", group: "work", roles: TICKET_ROLES, icon: "ticket", badgeKey: "tickets" },
    { key: "commercial", label: "Commercial register", href: "/commercial", group: "work", roles: COMMERCIAL_ROLES, icon: "commercial" },
    { key: "commercial-approvals", label: "Commercial approvals", href: "/commercial/approvals", group: "work", roles: COMMERCIAL_ROLES, icon: "shield", badgeKey: "commercialApprovals" },
    { key: "inventory", label: "Inventory", href: "/inventory", group: "inventory", roles: INVENTORY_ROLES, icon: "inventory", badgeKey: "inventory" },
    { key: "materials", label: "Materials", href: "/inventory/materials", group: "inventory", roles: INVENTORY_ROLES, icon: "tag" },
    { key: "receipts", label: "Supplier receipts", href: "/inventory/receipts", group: "inventory", roles: INVENTORY_ROLES, icon: "receipt" },
    { key: "transfers", label: "Stock transfers", href: "/inventory/transfers", group: "inventory", roles: INVENTORY_ROLES, icon: "transfer" },
    { key: "cycle-counts", label: "Cycle counts", href: "/inventory/cycle-counts", group: "inventory", roles: INVENTORY_ROLES, icon: "cycle" },
    { key: "locations", label: "Stock locations", href: "/inventory/locations", group: "inventory", roles: INVENTORY_ROLES, icon: "pin" },
    { key: "holds", label: "Stock holds", href: "/inventory/holds", group: "inventory", roles: INVENTORY_ROLES, icon: "lock" },
    { key: "centres", label: "Centre directory", href: "/centres", group: "master_data", roles: CENTRE_ROLES, icon: "directory" },
    { key: "admin-models", label: "Catalogue models", href: "/admin/models", group: "master_data", roles: MASTER_DATA_ROLES, icon: "models" },
    { key: "admin-service-types", label: "Service types", href: "/admin/service-types", group: "master_data", roles: MASTER_DATA_ROLES, icon: "services" },
    { key: "admin-services", label: "Services", href: "/admin/services", group: "master_data", roles: MASTER_DATA_ROLES, icon: "receipt" },
    { key: "equipment-review", label: "Model review", href: "/equipment/review", group: "master_data", roles: MODEL_REVIEW_ROLES, icon: "shield", badgeKey: "modelReview" },
    { key: "admin-import", label: "Bulk import", href: "/admin/import", group: "master_data", roles: MASTER_DATA_ROLES, icon: "upload" },
    { key: "reports", label: "Reports", href: "/reports", group: "insight", roles: REPORT_VIEW_ROLES, icon: "chart" },
    { key: "audit", label: "Audit", href: "/audit", group: "insight", roles: AUDIT_ROLES, icon: "shield" },
    { key: "notifications", label: "Notifications", href: "/notifications", group: "insight", roles: ALL_ROLES, icon: "bell", badgeKey: "notifications" },
    { key: "admin-users", label: "Users", href: "/admin/users", group: "admin", roles: ["system_admin"], icon: "user" },
    { key: "admin-teams", label: "Teams", href: "/admin/teams", group: "admin", roles: ["system_admin"], icon: "user" },
    { key: "admin-config", label: "Configuration", href: "/admin/config", group: "admin", roles: ["system_admin"], icon: "config" }
  ];

  var DEFAULT_BADGES = {
    inventory_user: { inventory: 3 },
    reporting_manager: { queue: 2, tickets: 1, notifications: "dot" },
    master_data_admin: { queue: 2, modelReview: 1, inventory: 3, notifications: "dot" },
    system_admin: { queue: 2, tickets: 1, commercialApprovals: 1, inventory: 3, modelReview: 1, notifications: "dot" },
    accounts: { commercialApprovals: 2, notifications: "dot" },
    website_admin: { notifications: "dot" },
    field_visitor: { notifications: "dot" }
  };

  function roleLabel(role) { return ROLE_LABELS[role] || role; }

  function roleForPersona(key) {
    var p = PERSONAS[key];
    return p && p.roleCode ? p.roleCode : "inventory_user";
  }

  function personaForRole(role) {
    var keys = Object.keys(PERSONAS);
    for (var i = 0; i < keys.length; i++) {
      if (PERSONAS[keys[i]].roleCode === role) return keys[i];
    }
    return "priya";
  }

  function visibleNavGroups(role) {
    return NAV_GROUPS.map(function (g) {
      return {
        id: g.id,
        label: g.label,
        links: NAV_LINKS.filter(function (l) { return l.group === g.id && l.roles.indexOf(role) !== -1; })
      };
    }).filter(function (g) { return g.links.length > 0; });
  }

  function avatar(key, cls) {
    var p = PERSONAS[key] || { initials: "?", name: "User" };
    return '<span class="avatar ' + (cls || "") + '" aria-hidden="true">' + p.initials + "</span>";
  }

  var MATERIALS = {
    fuse: {
      name: "X-Ray Tube Fuse 5A", code: "MAT-XR-001", unit: "pcs", category: "Spares",
      part: "XR-FUSE-5A", barcode: "8901234567890", hsn: "8536",
      sale: "₹1,250.00", gst: "18%", cost: "₹820.00", min: 5, location: "CENTRAL-STORE"
    },
    gel: {
      name: "Ultrasound Probe Gel", code: "MAT-US-014", unit: "bottle", category: "Consumables",
      part: "US-GEL-250", barcode: "8901234567791", hsn: "3006",
      sale: "₹420.00", gst: "12%", cost: "₹260.00", min: 6, location: "CENTRAL-STORE"
    },
    detector: {
      name: "Digital Detector Panel", code: "MAT-DR-003", unit: "pcs", category: "Spares",
      part: "DR-PANEL-14", barcode: "8901234567714", hsn: "9022",
      sale: "₹1,85,000.00", gst: "18%", cost: "₹1,42,000.00", min: 1, location: "KIT-ROHAN"
    },
    fan: {
      name: "Cooling Fan Assembly", code: "MAT-XR-014", unit: "pcs", category: "Spares",
      part: "XR-FAN-24V", barcode: "8901234567814", hsn: "8414",
      sale: "₹3,450.00", gst: "18%", cost: "₹2,250.00", min: 2, location: "CENTRAL-STORE"
    },
    roll: {
      name: "Thermal Printer Paper Roll", code: "MAT-US-021", unit: "roll", category: "Consumables",
      part: "US-ROLL-110", barcode: "8901234567921", hsn: "4811",
      sale: "₹180.00", gst: "12%", cost: "₹95.00", min: 10, location: "CENTRAL-STORE"
    },
    swab: {
      name: "Alcohol Swab Pack", code: "MAT-CN-007", unit: "box", category: "Consumables",
      part: "CN-SWAB-100", barcode: "8901234567007", hsn: "3005",
      sale: "₹140.00", gst: "12%", cost: "₹78.00", min: 20, location: "CENTRAL-STORE"
    },
    transformer: {
      name: "Isolation Transformer 2kVA", code: "MAT-XR-022", unit: "pcs", category: "Spares",
      part: "XR-ISO-2K", barcode: "8901234567922", hsn: "8504",
      sale: "₹12,500.00", gst: "18%", cost: "₹9,100.00", min: null, location: "CENTRAL-STORE"
    }
  };

  var LOCATIONS = {
    "CENTRAL-STORE": { code: "CENTRAL-STORE", name: "Central Warehouse", kind: "Stores" },
    "KIT-ROHAN": { code: "KIT-ROHAN", name: "Rohan's Field Kit", kind: "Engineer · Rohan Mehta" },
    "VAN-01": { code: "VAN-01", name: "Service Van 01", kind: "Van" },
    "QC-HOLD": { code: "QC-HOLD", name: "Quarantine Store", kind: "Stores" }
  };

  var INVENTORY_NAV = [
    { key: "inventory", label: "Inventory", href: "/inventory", icon: "inventory" },
    { key: "materials", label: "Materials", href: "/inventory/materials", icon: "tag" },
    { key: "receipts", label: "Supplier receipts", href: "/inventory/receipts", icon: "receipt" },
    { key: "transfers", label: "Stock transfers", href: "/inventory/transfers", icon: "transfer" },
    { key: "cycle-counts", label: "Cycle counts", href: "/inventory/cycle-counts", icon: "cycle" },
    { key: "locations", label: "Stock locations", href: "/inventory/locations", icon: "pin" },
    { key: "holds", label: "Stock holds", href: "/inventory/holds", icon: "lock" }
  ];

  function badgeHtml(value) {
    if (value === undefined || value === null || value === false || value === 0) return "";
    if (value === true || value === "dot") return '<span class="nav-dot"></span>';
    return '<span class="nav-badge">' + value + "</span>";
  }

  function sidebar(active, opts) {
    opts = opts || {};
    if (opts.nav && typeof opts.nav === "object") opts = opts.nav; // legacy safety
    if (opts.pendingBadge !== undefined) opts.badge = opts.pendingBadge;
    var personaKey = opts.persona || "priya";
    var role = opts.role || roleForPersona(personaKey);
    var persona = PERSONAS[personaKey] || PERSONAS[personaForRole(role)];
    var groups = visibleNavGroups(role);
    var badges = {};
    var defaults = DEFAULT_BADGES[role] || {};
    Object.keys(defaults).forEach(function (k) { badges[k] = defaults[k]; });
    if (opts.badges) Object.keys(opts.badges).forEach(function (k) { badges[k] = opts.badges[k]; });
    if (opts.badge !== undefined) badges.inventory = opts.badge;

    var html = groups.map(function (g) {
      var items = g.links.map(function (item) {
        var cls = "nav-link" + (active === item.key ? " active" : "");
        var b = item.badgeKey ? badgeHtml(badges[item.badgeKey]) : "";
        return (
          '<span class="' + cls + '">' + icon(item.icon, 14) +
          "<span>" + item.label + "</span>" + b + "</span>"
        );
      }).join("");
      return '<div class="nav-group"><div class="nav-group-title">' + g.label + "</div>" + items + "</div>";
    }).join("");

    return (
      '<aside class="sidebar">' +
        '<div class="brand">' +
          '<span class="brand-logo" aria-hidden="true">A</span>' +
          '<div class="brand-text"><strong>Anita Medical</strong><span>Operations console</span></div>' +
        "</div>" +
        '<nav class="side-nav" aria-label="Main navigation">' + html + "</nav>" +
        '<div class="side-user">' +
          avatar(personaKey, "avatar-dark") +
          '<div class="side-user-text"><strong>' + persona.name + "</strong><span>" + persona.role + "</span></div>" +
          '<span class="side-signout">Sign out</span>' +
        "</div>" +
      "</aside>"
    );
  }

  function topbar(crumbHtml, personaKey) {
    var pKey = personaKey || "priya";
    return (
      '<header class="topbar">' +
        '<div class="crumbs">' + crumbHtml + "</div>" +
        '<div class="topbar-right">' +
          '<span class="topbar-icon" aria-hidden="true">' + icon("bell", 14) + "</span>" +
          avatar(pKey, "avatar-sm") +
        "</div>" +
      "</header>"
    );
  }

  function invNav(active) {
    var items = INVENTORY_NAV.map(function (it) {
      var cls = "subnav-item" + (active === it.key ? " active" : "");
      return '<span class="' + cls + '">' + icon(it.icon, 13) + "<span>" + it.label + "</span></span>";
    }).join("");
    return '<nav class="subnav" aria-label="Inventory sections">' + items + "</nav>";
  }

  function webApp(opts) {
    var o = opts || {};
    var personaKey = o.persona || "priya";
    return (
      '<div class="app-shell">' +
        sidebar(o.active || "inventory", o) +
        '<div class="app-main">' +
          topbar(o.crumb || "Inventory", personaKey) +
          '<main class="app-content">' + (o.body || "") + "</main>" +
        "</div>" +
      "</div>"
    );
  }

  function pageHead(title, subtitle, actions) {
    return (
      '<header class="page-head">' +
        "<div>" +
          '<h1 class="page-title">' + title + "</h1>" +
          (subtitle ? '<p class="page-sub">' + subtitle + "</p>" : "") +
        "</div>" +
        (actions ? '<div class="page-actions">' + actions + "</div>" : "") +
      "</header>"
    );
  }

  function panel(title, aside, body, cls) {
    return (
      '<section class="panel ' + (cls || "") + '">' +
        '<div class="panel-head">' +
          '<h2 class="panel-title">' + title + "</h2>" +
          (aside ? '<span class="panel-aside">' + aside + "</span>" : "") +
        "</div>" +
        '<div class="panel-body">' + body + "</div>" +
      "</section>"
    );
  }

  function btn(label, cls, iconName) {
    return '<span class="btn ' + (cls || "") + '">' + (iconName ? icon(iconName, 13) : "") + "<span>" + label + "</span></span>";
  }

  function kv(items, cls) {
    var rows = items.map(function (it) {
      return "<div><dt>" + it[0] + "</dt><dd>" + it[1] + "</dd></div>";
    }).join("");
    return '<dl class="kv ' + (cls || "two-col") + '">' + rows + "</dl>";
  }

  function timeline(items) {
    var rows = items.map(function (it) {
      return (
        '<li class="tl-item">' +
          '<span class="tl-dot ' + (it.tone || "") + '" aria-hidden="true"></span>' +
          '<div class="tl-body">' +
            '<div class="tl-title">' + it.title + "</div>" +
            (it.meta ? '<div class="tl-meta">' + it.meta + "</div>" : "") +
            (it.body ? '<div class="tl-text">' + it.body + "</div>" : "") +
          "</div>" +
        "</li>"
      );
    }).join("");
    return '<ol class="timeline">' + rows + "</ol>";
  }

  function modal(o) {
    o = o || {};
    return (
      '<div class="modal-layer"><div class="modal ' + (o.wide ? "modal-wide" : "") + '" role="dialog" aria-modal="true">' +
        '<div class="modal-head"><span class="modal-icon ' + (o.iconClass || "") + '">' + icon(o.icon || "info", 15) + "</span>" +
        "<h3>" + (o.title || "") + "</h3></div>" +
        '<div class="modal-body">' + (o.body || "") + "</div>" +
        '<div class="modal-actions">' + (o.actions || "") + "</div>" +
      "</div></div>"
    );
  }

  function slipSvg() {
    return (
      '<svg viewBox="0 0 240 150" width="190" height="119" role="img" aria-label="Sample photo of a material slip">' +
        '<rect x="0" y="0" width="240" height="150" rx="10" fill="#1d2b27"/>' +
        '<rect x="0" y="0" width="240" height="150" rx="10" fill="none" stroke="#33443e"/>' +
        '<g transform="rotate(-3.5 120 75)">' +
          '<rect x="46" y="14" width="148" height="122" rx="5" fill="#f7f4ea" stroke="#d8d2c4"/>' +
          '<rect x="58" y="26" width="64" height="8" rx="2" fill="#0b5d4f"/>' +
          '<rect x="58" y="42" width="124" height="2" fill="#d9d3c5"/>' +
          '<text x="58" y="58" font-size="7.5" font-weight="700" fill="#22352f" font-family="Arial, sans-serif">Sunrise Diagnostic Centre</text>' +
          '<text x="58" y="68" font-size="6" fill="#66736e" font-family="Arial, sans-serif">Material used slip · 01 Jan 2027</text>' +
          '<rect x="58" y="76" width="124" height="1" fill="#d9d3c5"/>' +
          '<text x="58" y="90" font-size="6.6" fill="#22352f" font-family="monospace">MAT-XR-001  X-Ray Tube Fuse 5A</text>' +
          '<text x="58" y="101" font-size="6.6" fill="#22352f" font-family="monospace">Qty 2 pcs · Condition Used</text>' +
          '<text x="58" y="112" font-size="6.6" fill="#22352f" font-family="monospace">Ticket TKT-2027-0042</text>' +
          '<text x="58" y="124" font-size="6" fill="#66736e" font-family="Arial, sans-serif">Signed: R. Mehta</text>' +
          '<g transform="rotate(-6 172 106)"><rect x="146" y="96" width="54" height="18" rx="3" fill="none" stroke="#b45309" stroke-width="1.4"/>' +
          '<text x="152" y="108" font-size="6.4" font-weight="700" fill="#b45309" font-family="Arial, sans-serif">CHECKED</text></g>' +
          '<rect x="162" y="22" width="24" height="24" rx="3" fill="#e7efe9"/>' +
          '<path d="M168 34l4 4 8-8" fill="none" stroke="#0b5d4f" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
        "</g>" +
      "</svg>"
    );
  }

  function pendingBox(o) {
    o = o || {};
    var rows = (o.rows || []).map(function (r) {
      return '<div><span class="pk">' + r[0] + '</span><span class="pv">' + r[1] + "</span></div>";
    }).join("");
    return '<div class="pending-box' + (o.warn ? " pending-box--warn" : "") + '">' +
      '<div class="pending-box-head"><span class="pending-box-ico">' + icon(o.icon || "clock", 15) + "</span>" +
      "<div><strong>" + (o.title || "") + "</strong>" + (o.stage ? '<span class="pb-stage">' + o.stage + "</span>" : "") + "</div></div>" +
      (rows ? '<div class="pending-box-grid">' + rows + "</div>" : "") +
      (o.note ? '<div class="pending-box-note">' + icon("info", 12) + "<span>" + o.note + "</span></div>" : "") +
      "</div>";
  }

  window.MockUI = {
    icon: icon,
    pill: pill,
    statusPill: statusPill,
    PERSONAS: PERSONAS,
    avatar: avatar,
    MATERIALS: MATERIALS,
    LOCATIONS: LOCATIONS,
    INVENTORY_NAV: INVENTORY_NAV,
    NAV_LINKS: NAV_LINKS,
    visibleNavGroups: visibleNavGroups,
    roleLabel: roleLabel,
    roleForPersona: roleForPersona,
    personaForRole: personaForRole,
    sidebar: sidebar,
    invNav: invNav,
    webApp: webApp,
    pageHead: pageHead,
    panel: panel,
    btn: btn,
    kv: kv,
    timeline: timeline,
    slipSvg: slipSvg,
    modal: modal,
    pendingBox: pendingBox
  };
})();

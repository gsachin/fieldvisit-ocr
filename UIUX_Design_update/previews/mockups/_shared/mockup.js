/*
 * Anita Field Service — clickable mockup flow player.
 * Expects window.MockUI and window.ANITA_FLOW (set by each flow's flow.js).
 */
(function () {
  "use strict";

  var state = { index: 0 };
  var flow = null;
  var els = {};

  function el(id) { return document.getElementById(id); }

  function block(label, iconName, content, cls) {
    if (!content) return "";
    var body;
    if (Array.isArray(content)) {
      body = "<ul>" + content.map(function (item) { return "<li>" + item + "</li>"; }).join("") + "</ul>";
    } else {
      body = "<p>" + content + "</p>";
    }
    return (
      '<div class="ex-block ' + (cls || "") + '">' +
        '<div class="ex-label">' + MockUI.icon(iconName, 12) + "<span>" + label + "</span></div>" +
        '<div class="ex-text">' + body + "</div>" +
      "</div>"
    );
  }

  function renderShell() {
    var root = el("mock-root");
    root.innerHTML =
      '<header class="mock-top">' +
        '<div class="mock-top-brand">' +
          '<span class="mock-logo" aria-hidden="true">A</span>' +
          '<div class="mock-top-title">' +
            "<strong>" + (flow.shortTitle || flow.title) + "</strong>" +
            "<span>Anita Medical · UX mockup preview</span>" +
          "</div>" +
          '<div class="mock-top-badges">' +
            '<span class="mock-badge">DESIGN MOCKUP</span>' +
            '<span class="mock-badge mock-badge-warn">SAMPLE DATA — NOTHING SAVED</span>' +
          "</div>" +
        "</div>" +
        '<div class="mock-top-actions">' +
          '<a class="mock-btn" href="../index.html">All mockups</a>' +
          '<button type="button" class="mock-btn mock-btn-primary" id="mock-print-btn">' +
            MockUI.icon("printer", 13) + "<span>Print / Save PDF</span>" +
          "</button>" +
        "</div>" +
      "</header>" +
      '<div class="mock-progress"><div class="mock-progress-bar" id="mock-progress"></div></div>' +
      '<div class="mock-wrap">' +
        '<section class="stage-col">' +
          '<div class="stage-persona" id="stage-persona"></div>' +
          '<div class="step-rail" id="step-rail" aria-label="Flow steps"></div>' +
          '<div class="browser">' +
            '<div class="browser-bar">' +
              '<span class="browser-dots" aria-hidden="true"><span></span><span></span><span></span></span>' +
              '<div class="browser-url" id="browser-url"></div>' +
              '<span class="browser-tag">Mock preview</span>' +
            "</div>" +
            '<div class="app-viewport" id="stage"></div>' +
          "</div>" +
          '<div class="player-controls">' +
            '<button type="button" class="pc-btn" id="pc-back">← Back</button>' +
            '<div class="pc-center"><div class="pc-counter" id="pc-counter"></div><div class="pc-title" id="pc-title"></div></div>' +
            '<button type="button" class="pc-btn pc-btn-primary" id="pc-next"></button>' +
          "</div>" +
          '<div class="key-hint">Tip: use ← and → arrow keys, click any step above, or scroll inside the preview to see more of a long page. Nothing on these screens is saved or connected to a live system.</div>' +
        "</section>" +
        '<aside class="explain" id="explain" aria-live="polite"></aside>' +
      "</div>" +
      '<div id="print-all"></div>';

    els.progress = el("mock-progress");
    els.rail = el("step-rail");
    els.url = el("browser-url");
    els.stage = el("stage");
    els.persona = el("stage-persona");
    els.counter = el("pc-counter");
    els.title = el("pc-title");
    els.back = el("pc-back");
    els.next = el("pc-next");
    els.explain = el("explain");
    els.printAll = el("print-all");

    els.rail.innerHTML = flow.steps.map(function (step, i) {
      return (
        '<button type="button" class="rail-chip" data-step="' + i + '" title="' + (step.title || "") + '">' +
          '<span class="rail-num">' + (i + 1) + "</span>" +
          '<span class="rail-label">' + (step.shortTitle || step.title) + "</span>" +
        "</button>"
      );
    }).join("");

    els.rail.addEventListener("click", function (event) {
      var chip = event.target.closest(".rail-chip");
      if (!chip) return;
      go(parseInt(chip.getAttribute("data-step"), 10));
    });
    els.back.addEventListener("click", function () { go(state.index - 1); });
    els.next.addEventListener("click", function () { if (state.index < flow.steps.length - 1) go(state.index + 1); });
    el("mock-print-btn").addEventListener("click", function () {
      buildPrintAll();
      window.print();
    });
    window.addEventListener("beforeprint", buildPrintAll);
    document.addEventListener("keydown", function (event) {
      var tag = (event.target && event.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (event.target && event.target.isContentEditable)) return;
      if (event.key === "ArrowRight") { event.preventDefault(); if (state.index < flow.steps.length - 1) go(state.index + 1); }
      if (event.key === "ArrowLeft") { event.preventDefault(); if (state.index > 0) go(state.index - 1); }
    });
  }

  function go(index) {
    var max = flow.steps.length - 1;
    state.index = Math.max(0, Math.min(max, index));
    renderStep();
    try { history.replaceState(null, "", "#step-" + (state.index + 1)); } catch (e) { /* file:// safety */ }
  }

  function renderStep() {
    var step = flow.steps[state.index];
    var n = flow.steps.length;
    var personaKey = step.persona || flow.persona || "priya";
    var p = MockUI.PERSONAS[personaKey] || MockUI.PERSONAS.priya;

    els.stage.innerHTML = step.screen;
    els.stage.scrollTop = 0;
    els.stage.scrollLeft = 0;
    if (step.scrollTo) {
      var focusEl = els.stage.querySelector(step.scrollTo);
      if (focusEl) {
        var stageBox = els.stage.getBoundingClientRect();
        var focusBox = focusEl.getBoundingClientRect();
        els.stage.scrollTop = Math.max(0, focusBox.top - stageBox.top + els.stage.scrollTop - 12);
      }
    }

    // Browser URL
    var route = step.route || "";
    if (route.charAt(0) === "/") {
      els.url.innerHTML = '<span class="lock" aria-hidden="true">' + MockUI.icon("lock", 11) +
        '</span><span>anita-console.local</span><span class="path">' + route + "</span>";
    } else {
      els.url.innerHTML = '<span class="lock" aria-hidden="true">' + MockUI.icon("info", 11) +
        '</span><span class="path">' + (route || flow.title) + "</span>";
    }

    // Persona strip
    els.persona.innerHTML =
      '<span class="sp-label">Acting as</span>' +
      '<span class="persona-chip">' + MockUI.avatar(personaKey) +
        "<span>" + p.name + ' <span class="persona-role">· ' + p.role + "</span></span></span>" +
      (step.personaNote ? '<span class="persona-extra">' + step.personaNote + "</span>" : "");

    // Rail state
    Array.prototype.forEach.call(els.rail.querySelectorAll(".rail-chip"), function (chip, i) {
      chip.classList.toggle("active", i === state.index);
      chip.classList.toggle("done", i < state.index);
      chip.setAttribute("aria-current", i === state.index ? "step" : "false");
    });
    var activeChip = els.rail.querySelector(".rail-chip.active");
    if (activeChip) {
      var left = activeChip.offsetLeft - (els.rail.clientWidth / 2) + (activeChip.offsetWidth / 2);
      els.rail.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
    }

    // Controls
    els.counter.textContent = "Step " + (state.index + 1) + " of " + n;
    els.title.textContent = step.title || "";
    els.back.disabled = state.index === 0;
    if (state.index === n - 1) {
      els.next.disabled = true;
      els.next.textContent = "Flow complete ✓";
    } else {
      els.next.disabled = false;
      els.next.textContent = step.nextLabel ? step.nextLabel : "Next →";
    }
    els.progress.style.width = (((state.index + 1) / n) * 100).toFixed(1) + "%";

    // Explain panel
    var html = "";
    html += '<div class="explain-eyebrow">' + (step.chapter || ("Step " + (state.index + 1) + " of " + n)) + "</div>";
    html += '<h2 class="explain-title">' + step.title + "</h2>";
    html += '<div class="explain-meta">';
    if (step.route) html += '<span class="explain-route">' + MockUI.icon("external", 10) + "<span>" + (route.charAt(0) === "/" ? route : step.route) + "</span></span>";
    if (step.tag) html += '<span class="pill pill-info">' + step.tag + "</span>";
    html += "</div>";
    html +=
      '<div class="explain-persona">' + MockUI.avatar(personaKey) +
        '<div><strong>' + p.name + '</strong><span class="role">' + p.role + (step.personaRoleNote ? " · " + step.personaRoleNote : "") + "</span></div>" +
      "</div>";
    html += block("What you see", "search", step.see);
    html += block("What you do here", "edit", step.do);
    html += block("What happens next", "arrowRight", step.next);
    html += block("Why it matters", "check", step.why);
    if (step.changed) html += block("What changes vs today", "refresh", step.changed, "ex-changed");
    if (step.ask) html += block("For stakeholder approval", "shield", step.ask, "ex-ask");
    if (step.tech) {
      html += '<details class="ex-tech"><summary>For the delivery team</summary><p>' + step.tech + "</p></details>";
    }
    html += '<div class="plain-foot">Screen ' + (state.index + 1) + " of " + n + " · " +
      (flow.personasNote || "All names, records and numbers are SAMPLE DATA for design review.") +
      "</div>";
    html = html.replace('class="plain-foot"', 'class="explain-foot"');
    els.explain.innerHTML = html;
    els.explain.scrollTop = 0;
  }

  function plainText(value) {
    if (!value) return "";
    return Array.isArray(value) ? value.join(" ") : String(value);
  }

  function buildPrintAll() {
    if (!flow || !els.printAll) return;
    els.printAll.innerHTML = flow.steps.map(function (step, i) {
      var rows = "";
      rows += "<h4>What you see</h4><p>" + plainText(step.see) + "</p>";
      if (step.do) rows += "<h4>What you do here</h4><p>" + plainText(step.do) + "</p>";
      if (step.next) rows += "<h4>What happens next</h4><p>" + plainText(step.next) + "</p>";
      if (step.why) rows += "<h4>Why it matters</h4><p>" + plainText(step.why) + "</p>";
      if (step.changed) rows += "<h4>What changes vs today</h4><p>" + plainText(step.changed) + "</p>";
      if (step.ask) rows += "<h4>For stakeholder approval</h4><p>" + plainText(step.ask) + "</p>";
      return (
        '<section class="print-step">' +
          '<div class="print-step-head"><h2>Step ' + (i + 1) + " — " + step.title + "</h2>" +
          "<p>" + flow.title + " · " + (step.route || "Flow overview") + " · DESIGN MOCKUP · SAMPLE DATA — nothing saved</p></div>" +
          step.screen +
          '<div class="print-explain">' + rows + "</div>" +
        "</section>"
      );
    }).join("");
  }

  function init() {
    flow = window.ANITA_FLOW;
    if (!flow) {
      el("mock-root").innerHTML = '<p style="padding:24px;font-family:Arial,sans-serif">Flow data not loaded. Check flow.js.</p>';
      return;
    }
    if (window.MockUI && MockUI.icon) { /* loaded */ }
    renderShell();
    var hash = (window.location.hash || "").match(/^#step-(\d+)$/);
    var start = hash ? parseInt(hash[1], 10) - 1 : 0;
    if (!(start >= 0 && start < flow.steps.length)) start = 0;
    state.index = start;
    renderStep();
    var titleBase = flow.title || "Anita Medical mockup";
    document.title = titleBase + " — UX mockup (SAMPLE DATA)";
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

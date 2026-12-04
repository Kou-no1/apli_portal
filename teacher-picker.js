(() => {
  "use strict";

  const form = document.querySelector("#teacher-search");
  const query = form.elements.q;
  const subject = form.elements.subject;
  const results = document.querySelector("#results");
  const count = document.querySelector("#count");
  const empty = document.querySelector("#empty");
  const purposes = Array.from(document.querySelectorAll(".purpose[data-category]"));
  const categories = new Set(purposes.map(link => link.dataset.category));
  const sections = document.querySelectorAll("section[data-section]");
  const subjectGroups = document.querySelectorAll(".sub-section[data-subject]");
  let category = "all";

  // Match full-width characters and either kana input mode.
  function normalize(text) {
    return text.normalize("NFKC").toLowerCase().replace(/[ァ-ヶ]/g, char =>
      String.fromCharCode(char.charCodeAt(0) - 0x60)
    );
  }

  const entries = Array.from(results.querySelectorAll(".card"), card => {
    const group = card.closest("[data-subject]")?.dataset.subject || "";
    const sectionName = card.closest("[data-section]").querySelector(".section-label").textContent;
    const searchable = normalize([card.textContent, sectionName, group].join(" "));
    const item = card.closest(".card-item");
    return { card, item, group, searchable, preparing: card.classList.contains("card-wip") };
  });

  function filter() {
    const words = normalize(query.value).trim().split(/\s+/).filter(Boolean);
    let available = 0;
    let preparing = 0;
    for (const entry of entries) {
      const matches = (category === "all" || entry.card.dataset.cat === category)
        && (!subject.value || entry.group === subject.value)
        && words.every(word => entry.searchable.includes(word));
      entry.card.hidden = !matches;
      if (entry.item) entry.item.hidden = !matches;
      if (entry.demo) {
        entry.demo.row.hidden = !matches;
        if (!matches && !entry.demo.video.paused) entry.demo.video.pause();
      }
      if (matches) {
        if (entry.preparing) preparing++;
        else available++;
      }
    }
    for (const group of subjectGroups) group.hidden = !group.querySelector(".card:not([hidden])");
    for (const section of sections) section.hidden = !section.querySelector(".card:not([hidden])");
    for (const link of purposes) {
      if (link.dataset.category === category) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
    empty.hidden = available + preparing !== 0;
    count.textContent = available + "件のアプリ・準備中" + preparing + "件";
  }

  function attachDemo(entry, demo) {
    const row = document.createElement("div");
    row.className = "card-with-demo";
    row.hidden = entry.card.hidden;

    const figure = document.createElement("figure");
    figure.className = "card-demo";
    const video = document.createElement("video");
    video.controls = true;
    video.defaultMuted = true;
    video.muted = true;
    video.playsInline = true;
    video.preload = "none";
    video.setAttribute("aria-label", demo.label);
    if (demo.poster) video.poster = demo.poster;
    video.src = demo.src;

    const caption = document.createElement("figcaption");
    caption.textContent = "操作デモ";
    video.addEventListener("error", () => { caption.textContent = "動画を読み込めませんでした。"; });
    figure.append(video, caption);

    // The launch link and media controls have separate focus targets.
    const focused = document.activeElement;
    const restoreFocus = entry.card.contains(focused);
    entry.card.before(row);
    row.append(entry.card, figure);
    if (restoreFocus) focused.focus({ preventScroll: true });
    entry.demo = { row, video };
  }

  async function loadDemos() {
    if (!["http:", "https:"].includes(location.protocol)) return;
    let manifest;
    try {
      const response = await fetch("/portal/demo-media.json");
      if (!response.ok) return;
      manifest = await response.json();
    } catch {
      // All original app links and filters work without the optional official catalog media.
      return;
    }
    if (!Array.isArray(manifest?.items)) return;
    const demos = new Map();
    for (const item of manifest.items) {
      if (item?.appUrl && item.demo?.src && item.demo.label) demos.set(item.appUrl, item.demo);
    }
    for (const entry of entries) {
      const launch = entry.card.matches("a") ? entry.card : entry.card.querySelector("a.card-link");
      const demo = demos.get(launch?.href);
      if (demo) attachDemo(entry, demo);
    }
  }

  function readUrl() {
    const current = new URL(location.href);
    const fragment = current.hash.slice(1);
    category = categories.has(fragment) ? fragment : "all";
    query.value = current.searchParams.get("q") || "";
    subject.value = current.searchParams.get("subject") || "";
    if (subject.selectedIndex === -1) subject.value = "";
    filter();
  }

  function writeUrl(push = false) {
    const url = new URL(location.href);
    for (const field of [query, subject]) {
      if (field.value.trim()) url.searchParams.set(field.name, field.value.trim());
      else url.searchParams.delete(field.name);
    }
    url.hash = category === "all" ? "" : category;
    if (url.href !== location.href) {
      // Sandboxed/offline copies can still filter even when browser history is read-only.
      try {
        if (push) history.pushState(null, "", url);
        else history.replaceState(null, "", url);
      } catch {}
    }
  }

  function applyInput(event) {
    if (event.isComposing) return;
    filter();
    writeUrl();
  }

  query.addEventListener("input", applyInput);
  query.addEventListener("compositionend", applyInput);
  subject.addEventListener("change", applyInput);
  form.addEventListener("submit", event => {
    event.preventDefault();
    filter();
    writeUrl();
    results.focus();
  });
  for (const link of purposes) {
    link.addEventListener("click", event => {
      if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      category = link.dataset.category;
      filter();
      writeUrl(true);
    });
  }
  document.querySelector("#reset").addEventListener("click", () => {
    query.value = "";
    subject.value = "";
    category = "all";
    filter();
    writeUrl(true);
  });

  window.addEventListener("popstate", readUrl);
  window.addEventListener("hashchange", readUrl);
  window.addEventListener("pageshow", readUrl);
  readUrl();
  document.documentElement.classList.add("js");
  loadDemos();
})();

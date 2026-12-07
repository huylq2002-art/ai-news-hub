/**
 * News page logic (index.html).
 * Loads data/news.json, renders news cards with 3 beginner-friendly summary
 * points, and supports Vietnamese-diacritic-insensitive search and filters.
 */

import { t, ui } from "./i18n.js";
import {
  createExternalLink,
  createTimeElement,
  el,
  formatFullDateTime,
  initCommonUI,
  normalizeText,
  renderEmptyState,
  renderErrorState
} from "./common.js";

const DATA_URL = "data/news.json";
const CATEGORIES = [
  "model_release",
  "product",
  "research",
  "open_source",
  "policy",
  "tutorial",
  "other"
];
const ACCESS_LEVELS = ["free", "partial", "paid", "none", "unknown"];

const state = {
  items: [],
  generatedAt: "",
  query: "",
  source: "",
  category: "",
  access: "",
  showFallback: false,
  loading: false,
  error: false
};

const dom = {
  updated: document.getElementById("news-updated"),
  search: document.getElementById("news-search"),
  source: document.getElementById("filter-source"),
  category: document.getElementById("filter-category"),
  access: document.getElementById("filter-access"),
  showFallback: document.getElementById("news-show-fallback"),
  clear: document.getElementById("news-clear"),
  count: document.getElementById("news-count"),
  container: document.getElementById("news-container")
};

function readStateFromUrl() {
  const params = new URLSearchParams(window.location.search);
  state.showFallback = params.get("all") === "1";
  if (dom.showFallback) {
    dom.showFallback.checked = state.showFallback;
  }
}

/**
 * Syncs the "show unsummarized" toggle to the URL (?all=1).
 */
function syncUrlFromState() {
  const params = new URLSearchParams(window.location.search);
  if (state.showFallback) {
    params.set("all", "1");
  } else {
    params.delete("all");
  }
  const queryString = params.toString();
  const nextUrl = queryString
    ? `${window.location.pathname}?${queryString}`
    : window.location.pathname;
  window.history.replaceState(null, "", nextUrl);
}

function populateSelect(selectEl, defaultLabel, options, selectedValue) {
  const fragment = document.createDocumentFragment();
  fragment.appendChild(el("option", { text: defaultLabel, attrs: { value: "" } }));

  for (const opt of options) {
    fragment.appendChild(el("option", { text: opt.label, attrs: { value: opt.value } }));
  }

  selectEl.replaceChildren(fragment);
  selectEl.value = selectedValue;
}

function populateFilters() {
  // Collect unique sources from loaded items and sort alphabetically.
  const sourceMap = new Map();
  for (const item of state.items) {
    if (item.source?.id && item.source?.name) {
      sourceMap.set(item.source.id, item.source.name);
    }
  }
  const sourceOptions = [...sourceMap.entries()]
    .sort((a, b) => a[1].localeCompare(b[1]))
    .map(([value, label]) => ({ value, label }));

  populateSelect(dom.source, ui("filterAllSources"), sourceOptions, state.source);

  const categoryOptions = CATEGORIES.map((cat) => ({
    value: cat,
    label: ui(`cat_${cat}`)
  }));
  populateSelect(dom.category, ui("filterAllCategories"), categoryOptions, state.category);

  const accessOptions = ACCESS_LEVELS.map((acc) => ({
    value: acc,
    label: ui(`access_${acc}`)
  }));
  populateSelect(dom.access, ui("filterAllAccess"), accessOptions, state.access);
}

function renderLoadingSkeleton() {
  const list = el("div", {
    className: "skeleton-list",
    attrs: { "aria-busy": "true", "aria-label": ui("loadingNews") }
  });

  for (let i = 0; i < 3; i += 1) {
    list.appendChild(
      el(
        "div",
        { className: "skeleton-card" },
        el("div", { className: "skeleton-bar short" }),
        el("div", { className: "skeleton-bar medium" }),
        el("div", { className: "skeleton-bar tall" }),
        el("div", { className: "skeleton-bar tall" })
      )
    );
  }

  dom.container.replaceChildren(list);
}

function hasActiveFilters() {
  return Boolean(state.query.trim() || state.source || state.category || state.access);
}

function getBaseItems() {
  if (state.showFallback) {
    return state.items;
  }
  return state.items.filter((item) => item.summary_status !== "fallback");
}

function getFilteredItems() {
  const normalizedQuery = normalizeText(state.query);
  const baseItems = getBaseItems();

  return baseItems.filter((item) => {
    if (state.source && item.source?.id !== state.source) {
      return false;
    }
    if (state.category && item.category !== state.category) {
      return false;
    }
    if (state.access && item.access !== state.access) {
      return false;
    }
    if (normalizedQuery) {
      // Search across localized title and all 3 summary points.
      const searchable = normalizeText(
        [
          t(item.title),
          t(item.summary?.what_new),
          t(item.summary?.what_changed),
          t(item.summary?.who_can_use)
        ].join(" ")
      );
      if (!searchable.includes(normalizedQuery)) {
        return false;
      }
    }
    return true;
  });
}

function buildNewsCard(item) {
  const titleText = t(item.title);
  const sourceId = item.source?.id || "other";
  const sourceName = item.source?.name || sourceId;
  const isFallback = item.summary_status === "fallback";

  const meta = el(
    "div",
    { className: "news-meta" },
    el("span", {
      className: `badge badge-source badge-source-${sourceId}`,
      text: sourceName
    }),
    el("span", {
      className: "badge badge-category",
      text: ui(`cat_${item.category}`)
    }),
    isFallback
      ? el("span", {
          className: "badge badge-fallback",
          text: ui("badgeFallback")
        })
      : null,
    createTimeElement(item.published_at)
  );

  const heading = el("h2", { className: "news-title", text: titleText });

  // Build the 3 summary points. On fallback items, hide empty points.
  const pointsDef = [
    { label: ui("pointWhatNew"), value: t(item.summary?.what_new) },
    { label: ui("pointWhatChanged"), value: t(item.summary?.what_changed) },
    { label: ui("pointWhoCanUse"), value: t(item.summary?.who_can_use) }
  ];

  const pointsList = el("dl", { className: "news-points" });
  for (const point of pointsDef) {
    if (!point.value && isFallback) {
      continue;
    }
    if (!point.value) {
      continue;
    }
    pointsList.appendChild(
      el(
        "div",
        { className: "news-point" },
        el("dt", { text: point.label }),
        el("dd", { text: point.value })
      )
    );
  }

  const accessBadge = el("span", {
    className: `badge badge-access-${item.access || "unknown"}`,
    text: ui(`access_${item.access || "unknown"}`)
  });

  const externalLink = createExternalLink(
    item.url,
    `${ui("readOriginal")} ↗`,
    "btn btn-primary btn-sm",
    ui("readOriginalAria", { title: titleText })
  );

  const footer = el("div", { className: "news-footer" }, accessBadge, externalLink);

  return el("article", { className: "news-card" }, meta, heading, pointsList, footer);
}

function updateUpdatedLine() {
  if (!state.generatedAt) {
    dom.updated.textContent = "";
    return;
  }
  const formatted = formatFullDateTime(state.generatedAt);
  dom.updated.textContent = ui("updatedAtLabel", { time: formatted });
}

function clearFilters() {
  state.query = "";
  state.source = "";
  state.category = "";
  state.access = "";

  dom.search.value = "";
  dom.source.value = "";
  dom.category.value = "";
  dom.access.value = "";

  render();
}

function render() {
  updateUpdatedLine();

  if (state.loading) {
    dom.count.textContent = "";
    renderLoadingSkeleton();
    return;
  }

  if (state.error) {
    dom.count.textContent = "";
    renderErrorState(dom.container, "newsErrorTitle", "newsErrorDesc", loadNews);
    return;
  }

  const baseItems = getBaseItems();
  const filtered = getFilteredItems();
  const countKey = hasActiveFilters() ? "newsResultCountFiltered" : "newsResultCount";
  dom.count.textContent = ui(countKey, {
    shown: filtered.length,
    total: baseItems.length
  });

  if (filtered.length === 0) {
    renderEmptyState(dom.container, "newsEmptyTitle", "newsEmptyDesc", clearFilters);
    return;
  }

  const list = el("div", { className: "news-list" });
  for (const item of filtered) {
    list.appendChild(buildNewsCard(item));
  }
  dom.container.replaceChildren(list);
}

async function loadNews() {
  state.loading = true;
  state.error = false;
  render();

  try {
    const response = await fetch(DATA_URL);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    if (!data || !Array.isArray(data.items)) {
      throw new Error("Invalid news data format");
    }

    state.items = data.items;
    state.generatedAt = data.generated_at || "";
    state.loading = false;
    populateFilters();
    render();
  } catch {
    state.loading = false;
    state.error = true;
    render();
  }
}

function bindEvents() {
  dom.search.addEventListener("input", (event) => {
    state.query = event.target.value;
    render();
  });

  dom.source.addEventListener("change", (event) => {
    state.source = event.target.value;
    render();
  });

  dom.category.addEventListener("change", (event) => {
    state.category = event.target.value;
    render();
  });

  dom.access.addEventListener("change", (event) => {
    state.access = event.target.value;
    render();
  });

  dom.showFallback.addEventListener("change", (event) => {
    state.showFallback = event.target.checked;
    syncUrlFromState();
    render();
  });

  dom.clear.addEventListener("click", clearFilters);

  window.addEventListener("languagechange", () => {
    populateFilters();
    render();
  });
}

function init() {
  initCommonUI();
  readStateFromUrl();
  populateFilters();
  bindEvents();
  loadNews();
}

init();

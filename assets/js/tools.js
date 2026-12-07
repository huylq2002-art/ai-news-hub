/**
 * AI Tools catalog page logic (tools.html).
 * Loads data/tools.json, renders category chips, filters, sorting,
 * URL query sync, desktop table (>= 768px), and mobile cards (< 768px).
 */

import { t, ui } from "./i18n.js";
import {
  createExternalLink,
  el,
  formatCalendarDate,
  initCommonUI,
  normalizeText,
  renderEmptyState,
  renderErrorState
} from "./common.js";

const DATA_URL = "data/tools.json";
const DESKTOP_MQ = window.matchMedia("(min-width: 768px)");
const nameCollator = new Intl.Collator("vi", { sensitivity: "base" });
const PRICING_MODELS = ["free", "freemium", "paid", "open_source"];
const EASE_LEVELS = [5, 4, 3, 2, 1];
const VI_LEVELS = ["good", "basic", "none"];
const SORT_OPTIONS = ["ease", "name"];

const state = {
  categories: [],
  categoryMap: new Map(),
  tools: [],
  updatedAt: "",
  cat: "",
  query: "",
  pricing: "",
  ease: "",
  vi: "",
  sort: "ease",
  loading: false,
  error: false
};

const dom = {
  updated: document.getElementById("tools-updated"),
  chips: document.getElementById("category-chips"),
  search: document.getElementById("tools-search"),
  pricing: document.getElementById("filter-pricing"),
  ease: document.getElementById("filter-ease"),
  vi: document.getElementById("filter-vi"),
  sort: document.getElementById("tools-sort"),
  clear: document.getElementById("tools-clear"),
  count: document.getElementById("tools-count"),
  comparison: document.getElementById("tools-comparison"),
  container: document.getElementById("tools-container"),
  disclaimer: document.getElementById("tools-disclaimer")
};

function readStateFromUrl() {
  const params = new URLSearchParams(window.location.search);

  state.cat = params.get("cat") || "";
  state.query = params.get("q") || "";

  const pricing = params.get("pricing") || "";
  state.pricing = PRICING_MODELS.includes(pricing) ? pricing : "";

  const ease = params.get("ease") || "";
  state.ease = EASE_LEVELS.includes(Number(ease)) ? ease : "";

  const vi = params.get("vi") || "";
  state.vi = VI_LEVELS.includes(vi) ? vi : "";

  const sort = params.get("sort") || "ease";
  state.sort = SORT_OPTIONS.includes(sort) ? sort : "ease";
}

/**
 * Keeps URL query parameters in sync with active filters so views can be shared.
 */
function syncUrlFromState() {
  const params = new URLSearchParams();
  if (state.cat) {
    params.set("cat", state.cat);
  }
  if (state.query.trim()) {
    params.set("q", state.query.trim());
  }
  if (state.pricing) {
    params.set("pricing", state.pricing);
  }
  if (state.ease) {
    params.set("ease", state.ease);
  }
  if (state.vi) {
    params.set("vi", state.vi);
  }
  if (state.sort && state.sort !== "ease") {
    params.set("sort", state.sort);
  }

  const queryString = params.toString();
  const nextUrl = queryString
    ? `${window.location.pathname}?${queryString}`
    : window.location.pathname;
  window.history.replaceState(null, "", nextUrl);
}

function populateSelect(selectEl, options, selectedValue) {
  const fragment = document.createDocumentFragment();
  for (const opt of options) {
    fragment.appendChild(el("option", { text: opt.label, attrs: { value: opt.value } }));
  }
  selectEl.replaceChildren(fragment);
  selectEl.value = selectedValue;
}

function populateFilters() {
  populateSelect(
    dom.pricing,
    [
      { value: "", label: ui("filterAllPricing") },
      ...PRICING_MODELS.map((m) => ({ value: m, label: ui(`pricing_${m}`) }))
    ],
    state.pricing
  );

  populateSelect(
    dom.ease,
    [
      { value: "", label: ui("filterAllEase") },
      ...EASE_LEVELS.map((n) => ({
        value: String(n),
        label: n === 5 ? ui("filterEaseExact5") : ui("filterEaseOption", { n })
      }))
    ],
    state.ease
  );

  populateSelect(
    dom.vi,
    [
      { value: "", label: ui("filterAllVi") },
      ...VI_LEVELS.map((v) => ({ value: v, label: ui(`vi_${v}`) }))
    ],
    state.vi
  );

  populateSelect(
    dom.sort,
    [
      { value: "ease", label: ui("sortByEase") },
      { value: "name", label: ui("sortByName") }
    ],
    state.sort
  );

  dom.search.value = state.query;
}

function renderCategoryChips() {
  const fragment = document.createDocumentFragment();

  const allChip = el("button", {
    className: "chip",
    text: ui("categoryAll"),
    attrs: {
      type: "button",
      "aria-pressed": state.cat === "" ? "true" : "false"
    },
    on: {
      click: () => {
        state.cat = "";
        syncUrlFromState();
        renderCategoryChips();
        render();
      }
    }
  });
  fragment.appendChild(allChip);

  for (const cat of state.categories) {
    const isSelected = state.cat === cat.id;
    const chip = el(
      "button",
      {
        className: "chip",
        attrs: {
          type: "button",
          "aria-pressed": isSelected ? "true" : "false"
        },
        on: {
          click: () => {
            state.cat = isSelected ? "" : cat.id;
            syncUrlFromState();
            renderCategoryChips();
            render();
          }
        }
      },
      el("span", { text: cat.icon, attrs: { "aria-hidden": "true" } }),
      el("span", { text: t(cat.name) })
    );
    fragment.appendChild(chip);
  }

  dom.chips.replaceChildren(fragment);
}

function renderLoadingSkeleton() {
  const list = el("div", {
    className: "skeleton-list",
    attrs: { "aria-busy": "true", "aria-label": ui("loadingTools") }
  });

  for (let i = 0; i < 3; i += 1) {
    list.appendChild(
      el(
        "div",
        { className: "skeleton-card" },
        el("div", { className: "skeleton-bar short" }),
        el("div", { className: "skeleton-bar medium" }),
        el("div", { className: "skeleton-bar tall" })
      )
    );
  }

  dom.container.replaceChildren(list);
}

function formatPaidFrom(paidFromUsd) {
  if (paidFromUsd === null || paidFromUsd === undefined) {
    return ui("paidFromUnknown");
  }
  return ui("paidFromPrice", { price: paidFromUsd });
}

function createEaseMeter(score) {
  const clamped = Math.max(1, Math.min(5, Number(score) || 1));
  const meter = el("span", {
    className: "ease-meter",
    attrs: {
      role: "img",
      "aria-label": ui("easeAriaLabel", { score: clamped })
    }
  });

  for (let i = 1; i <= 5; i += 1) {
    meter.appendChild(
      el("span", {
        className: i <= clamped ? "ease-dot is-filled" : "ease-dot",
        attrs: { "aria-hidden": "true" }
      })
    );
  }

  meter.appendChild(
    el("span", {
      className: "ease-text",
      text: `${clamped}/5`,
      attrs: { "aria-hidden": "true" }
    })
  );

  return meter;
}

function createCategoryBadges(catIds) {
  const wrap = el("div", { className: "tool-tags" });
  for (const id of catIds) {
    const cat = state.categoryMap.get(id);
    if (!cat) {
      continue;
    }
    wrap.appendChild(
      el(
        "span",
        { className: "badge badge-category" },
        el("span", { text: cat.icon, attrs: { "aria-hidden": "true" } }),
        el("span", { text: t(cat.name) })
      )
    );
  }
  return wrap;
}

function createViBadge(level) {
  const safeLevel = VI_LEVELS.includes(level) ? level : "none";
  return el("span", {
    className: `badge vi-badge-${safeLevel}`,
    text: ui(`vi_${safeLevel}`)
  });
}

function createPricingBadge(model) {
  const badgeClass =
    model === "free" || model === "open_source"
      ? "badge-access-free"
      : model === "paid"
        ? "badge-access-paid"
        : "badge-access-partial";

  return el("span", {
    className: `badge ${badgeClass}`,
    text: ui(`pricing_${model}`)
  });
}

/**
 * Extracts non-empty localized strings from an optional array of LocalizedText.
 */
function getLocalizedList(items) {
  if (!Array.isArray(items)) {
    return [];
  }
  return items.map((item) => t(item)).filter(Boolean);
}

function buildBulletList(items, listClass) {
  if (items.length === 0) {
    return el("span", { text: ui("emptyValue") });
  }
  const ul = el("ul", { className: `compare-list ${listClass}` });
  for (const text of items) {
    ul.appendChild(el("li", { text }));
  }
  return ul;
}

/**
 * Collapsible "Điểm mạnh / Hạn chế" block for the "Tất cả" view.
 * Returns null if the tool has no strengths/limitations/best_for (old data).
 */
function buildProsConsDetails(tool) {
  const bestFor = t(tool.best_for);
  const strengths = getLocalizedList(tool.strengths);
  const limitations = getLocalizedList(tool.limitations);

  if (!bestFor && strengths.length === 0 && limitations.length === 0) {
    return null;
  }

  const body = el("div", { className: "pros-cons-body" });

  if (bestFor) {
    body.appendChild(
      el(
        "div",
        {},
        el("p", { className: "pros-cons-group-title", text: ui("rowBestFor") }),
        el("span", { text: bestFor })
      )
    );
  }
  if (strengths.length > 0) {
    body.appendChild(
      el(
        "div",
        {},
        el("p", { className: "pros-cons-group-title", text: ui("rowStrengths") }),
        buildBulletList(strengths, "compare-list-pro")
      )
    );
  }
  if (limitations.length > 0) {
    body.appendChild(
      el(
        "div",
        {},
        el("p", { className: "pros-cons-group-title", text: ui("rowLimitations") }),
        buildBulletList(limitations, "compare-list-con")
      )
    );
  }

  return el(
    "details",
    { className: "pros-cons-details" },
    el("summary", { text: ui("prosConsSummary") }),
    body
  );
}

/**
 * Renders the "So sánh nhanh" panel when a single category chip is selected.
 */
function renderComparisonPanel(tools) {
  const cat = state.cat ? state.categoryMap.get(state.cat) : null;
  if (!cat || state.loading || state.error) {
    dom.comparison.hidden = true;
    dom.comparison.replaceChildren();
    return;
  }

  const catName = t(cat.name);
  const catDesc = t(cat.description);
  const catRec = t(cat.recommendation);

  const panel = el("div", { className: "comparison-panel" });

  panel.appendChild(
    el("h2", {
      className: "comparison-title",
      text: ui("comparisonHeading", { category: `${cat.icon} ${catName}` })
    })
  );

  if (catDesc) {
    panel.appendChild(el("p", { className: "comparison-desc", text: catDesc }));
  }

  if (catRec) {
    panel.appendChild(
      el(
        "div",
        { className: "recommendation-box" },
        el("span", { className: "recommendation-label", text: ui("recommendationLabel") }),
        el("p", { className: "recommendation-text", text: catRec })
      )
    );
  }

  if (tools.length > 0) {
    const scroller = el("div", {
      className: "comparison-scroller",
      attrs: {
        role: "region",
        tabindex: "0",
        "aria-label": ui("comparisonAriaLabel", { category: catName })
      }
    });

    for (const tool of tools) {
      const bestFor = t(tool.best_for) || ui("emptyValue");
      const strengths = getLocalizedList(tool.strengths);
      const limitations = getLocalizedList(tool.limitations);
      const toolLink = createExternalLink(
        tool.url,
        `${ui("openTool")} ↗`,
        "btn btn-primary btn-sm",
        ui("openToolAria", { name: tool.name })
      );

      const col = el(
        "article",
        { className: "compare-col" },
        el(
          "div",
          { className: "compare-col-head" },
          el(
            "div",
            {},
            el("h3", { className: "compare-col-name", text: tool.name }),
            el("span", { className: "tool-vendor", text: tool.vendor })
          ),
          createPricingBadge(tool.pricing.model)
        ),
        el(
          "dl",
          { className: "compare-rows" },
          el(
            "div",
            { className: "compare-row" },
            el("dt", { text: ui("rowBestFor") }),
            el("dd", { text: bestFor })
          ),
          el(
            "div",
            { className: "compare-row" },
            el("dt", { text: ui("colFreeTier") }),
            el("dd", { text: t(tool.pricing.free_tier) || ui("emptyValue") })
          ),
          el(
            "div",
            { className: "compare-row" },
            el("dt", { text: ui("colPaidFrom") }),
            el("dd", { text: formatPaidFrom(tool.pricing.paid_from_usd) })
          ),
          el(
            "div",
            { className: "compare-row" },
            el("dt", { text: ui("colEase") }),
            el("dd", {}, createEaseMeter(tool.ease_of_use))
          ),
          el(
            "div",
            { className: "compare-row" },
            el("dt", { text: ui("colVietnamese") }),
            el("dd", {}, createViBadge(tool.vietnamese_support))
          ),
          el(
            "div",
            { className: "compare-row" },
            el("dt", { text: ui("rowStrengths") }),
            el("dd", {}, buildBulletList(strengths, "compare-list-pro"))
          ),
          el(
            "div",
            { className: "compare-row" },
            el("dt", { text: ui("rowLimitations") }),
            el("dd", {}, buildBulletList(limitations, "compare-list-con"))
          )
        ),
        toolLink ? el("div", { className: "compare-col-footer" }, toolLink) : null
      );

      scroller.appendChild(col);
    }

    panel.appendChild(scroller);
  }

  dom.comparison.hidden = false;
  dom.comparison.replaceChildren(panel);
}

function buildDesktopTable(tools) {
  const headers = [
    ui("colTool"),
    ui("colCategories"),
    ui("colFreeTier"),
    ui("colPaidFrom"),
    ui("colEase"),
    ui("colVietnamese"),
    ui("colLink")
  ];

  const theadRow = el("tr");
  for (const text of headers) {
    theadRow.appendChild(el("th", { text, attrs: { scope: "col" } }));
  }

  const tbody = el("tbody");
  for (const tool of tools) {
    const toolLink = createExternalLink(
      tool.url,
      `${ui("openTool")} ↗`,
      "btn btn-primary btn-sm",
      ui("openToolAria", { name: tool.name })
    );

    const showProsCons = state.cat === "";

    const row = el(
      "tr",
      {},
      el(
        "td",
        {},
        el("span", { className: "table-tool-name", text: tool.name }),
        el("span", { className: "table-tool-vendor", text: tool.vendor }),
        el("p", { className: "table-tool-desc", text: t(tool.description) }),
        showProsCons ? buildProsConsDetails(tool) : null
      ),
      el("td", {}, createCategoryBadges(tool.categories)),
      el(
        "td",
        {},
        createPricingBadge(tool.pricing.model),
        el("p", { className: "table-free-tier", text: t(tool.pricing.free_tier) })
      ),
      el("td", { className: "table-paid-from", text: formatPaidFrom(tool.pricing.paid_from_usd) }),
      el("td", {}, createEaseMeter(tool.ease_of_use)),
      el("td", {}, createViBadge(tool.vietnamese_support)),
      el("td", { className: "table-link-cell" }, toolLink)
    );
    tbody.appendChild(row);
  }

  return el(
    "div",
    { className: "tools-table-wrap" },
    el("table", { className: "tools-table" }, el("thead", {}, theadRow), tbody)
  );
}

function buildMobileCards(tools) {
  const grid = el("div", { className: "tools-cards" });

  for (const tool of tools) {
    const toolLink = createExternalLink(
      tool.url,
      `${ui("openTool")} ↗`,
      "btn btn-primary btn-sm",
      ui("openToolAria", { name: tool.name })
    );

    const showProsCons = state.cat === "";

    const card = el(
      "article",
      { className: "tool-card" },
      el(
        "div",
        { className: "tool-card-head" },
        el(
          "div",
          {},
          el("h2", { className: "tool-name", text: tool.name }),
          el("span", { className: "tool-vendor", text: tool.vendor })
        ),
        createPricingBadge(tool.pricing.model)
      ),
      el("p", { className: "tool-desc", text: t(tool.description) }),
      createCategoryBadges(tool.categories),
      el(
        "dl",
        { className: "tool-specs" },
        el(
          "div",
          { className: "tool-spec-row" },
          el("dt", { text: ui("colFreeTier") }),
          el("dd", { text: t(tool.pricing.free_tier) })
        ),
        el(
          "div",
          { className: "tool-spec-row" },
          el("dt", { text: ui("colPaidFrom") }),
          el("dd", { text: formatPaidFrom(tool.pricing.paid_from_usd) })
        ),
        el(
          "div",
          { className: "tool-spec-row" },
          el("dt", { text: ui("colEase") }),
          el("dd", {}, createEaseMeter(tool.ease_of_use))
        ),
        el(
          "div",
          { className: "tool-spec-row" },
          el("dt", { text: ui("colVietnamese") }),
          el("dd", {}, createViBadge(tool.vietnamese_support))
        )
      ),
      showProsCons ? buildProsConsDetails(tool) : null,
      toolLink
    );

    grid.appendChild(card);
  }

  return grid;
}

function hasActiveFilters() {
  return Boolean(
    state.cat || state.query.trim() || state.pricing || state.ease || state.vi
  );
}

function getFilteredTools() {
  const normalizedQuery = normalizeText(state.query);
  const minEase = state.ease ? Number(state.ease) : 0;

  const filtered = state.tools.filter((tool) => {
    if (state.cat && !tool.categories.includes(state.cat)) {
      return false;
    }
    if (state.pricing && tool.pricing?.model !== state.pricing) {
      return false;
    }
    if (minEase && tool.ease_of_use < minEase) {
      return false;
    }
    if (state.vi && tool.vietnamese_support !== state.vi) {
      return false;
    }
    if (normalizedQuery) {
      const searchable = normalizeText(
        [
          tool.name,
          tool.vendor,
          t(tool.description),
          t(tool.pricing?.free_tier)
        ].join(" ")
      );
      if (!searchable.includes(normalizedQuery)) {
        return false;
      }
    }
    return true;
  });

  // Sort a shallow copy by ease of use (desc) or name (A -> Z).
  return filtered.sort((a, b) => {
    if (state.sort === "name") {
      return nameCollator.compare(a.name, b.name);
    }
    if (b.ease_of_use !== a.ease_of_use) {
      return b.ease_of_use - a.ease_of_use;
    }
    return nameCollator.compare(a.name, b.name);
  });
}

function updateUpdatedLine() {
  if (!state.updatedAt) {
    dom.updated.textContent = "";
    return;
  }
  dom.updated.textContent = ui("toolsUpdatedAtLabel", {
    date: formatCalendarDate(state.updatedAt)
  });
}

function updateDisclaimerLine() {
  if (state.loading || state.error || state.tools.length === 0) {
    dom.disclaimer.hidden = true;
    dom.disclaimer.textContent = "";
    return;
  }

  // Pick the most recent last_verified date across loaded tools (fallback: updated_at).
  const latestVerified = state.tools
    .map((tool) => tool.last_verified)
    .filter((d) => typeof d === "string" && d.length > 0)
    .sort()
    .pop() || state.updatedAt;

  if (!latestVerified) {
    dom.disclaimer.hidden = true;
    return;
  }

  dom.disclaimer.textContent = ui("toolsDisclaimer", {
    date: formatCalendarDate(latestVerified)
  });
  dom.disclaimer.hidden = false;
}

function clearFilters() {
  state.cat = "";
  state.query = "";
  state.pricing = "";
  state.ease = "";
  state.vi = "";
  state.sort = "ease";

  dom.search.value = "";
  dom.pricing.value = "";
  dom.ease.value = "";
  dom.vi.value = "";
  dom.sort.value = "ease";

  syncUrlFromState();
  renderCategoryChips();
  render();
}

function render() {
  updateUpdatedLine();
  updateDisclaimerLine();

  if (state.loading) {
    dom.count.textContent = "";
    dom.comparison.hidden = true;
    renderLoadingSkeleton();
    return;
  }

  if (state.error) {
    dom.count.textContent = "";
    dom.comparison.hidden = true;
    renderErrorState(dom.container, "toolsErrorTitle", "toolsErrorDesc", loadTools);
    return;
  }

  const filtered = getFilteredTools();
  renderComparisonPanel(filtered);

  const countKey = hasActiveFilters() ? "toolsResultCountFiltered" : "toolsResultCount";
  dom.count.textContent = ui(countKey, {
    shown: filtered.length,
    total: state.tools.length
  });

  if (filtered.length === 0) {
    renderEmptyState(dom.container, "toolsEmptyTitle", "toolsEmptyDesc", clearFilters);
    return;
  }

  // Render only the active responsive view (table >= 768px, cards < 768px) to keep mobile DOM fast.
  dom.container.replaceChildren(
    DESKTOP_MQ.matches ? buildDesktopTable(filtered) : buildMobileCards(filtered)
  );
}

async function loadTools() {
  state.loading = true;
  state.error = false;
  render();

  try {
    const response = await fetch(DATA_URL);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = await response.json();
    if (!data || !Array.isArray(data.categories) || !Array.isArray(data.tools)) {
      throw new Error("Invalid tools data format");
    }

    state.categories = data.categories;
    state.categoryMap = new Map(data.categories.map((c) => [c.id, c]));
    state.tools = data.tools;
    state.updatedAt = data.updated_at || "";

    // Drop invalid category ID from URL if it does not exist in data.
    if (state.cat && !state.categoryMap.has(state.cat)) {
      state.cat = "";
      syncUrlFromState();
    }

    state.loading = false;
    renderCategoryChips();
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
    syncUrlFromState();
    render();
  });

  dom.pricing.addEventListener("change", (event) => {
    state.pricing = event.target.value;
    syncUrlFromState();
    render();
  });

  dom.ease.addEventListener("change", (event) => {
    state.ease = event.target.value;
    syncUrlFromState();
    render();
  });

  dom.vi.addEventListener("change", (event) => {
    state.vi = event.target.value;
    syncUrlFromState();
    render();
  });

  dom.sort.addEventListener("change", (event) => {
    state.sort = event.target.value;
    syncUrlFromState();
    render();
  });

  dom.clear.addEventListener("click", clearFilters);

  window.addEventListener("languagechange", () => {
    populateFilters();
    renderCategoryChips();
    render();
  });

  DESKTOP_MQ.addEventListener("change", () => {
    if (!state.loading && !state.error) {
      render();
    }
  });
}

function init() {
  initCommonUI();
  readStateFromUrl();
  populateFilters();
  bindEvents();
  loadTools();
}

init();

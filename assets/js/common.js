/**
 * Shared helpers for DOM construction, text normalization, URL safety,
 * Vietnam timezone date formatting, and navigation controls.
 */

import { ENABLE_ENGLISH, applyStaticTranslations, getLang, setLang, ui } from "./i18n.js";

const VIETNAM_TZ = "Asia/Ho_Chi_Minh";

// Cache Intl.DateTimeFormat instances so rendering dozens of cards stays fast on mobile.
const dayKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: VIETNAM_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});

const fullDateFormatters = new Map();
const calendarDateFormatters = new Map();

function getFullDateFormatter(locale) {
  if (!fullDateFormatters.has(locale)) {
    fullDateFormatters.set(
      locale,
      new Intl.DateTimeFormat(locale, {
        timeZone: VIETNAM_TZ,
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour12: false
      })
    );
  }
  return fullDateFormatters.get(locale);
}

function getCalendarDateFormatter(locale) {
  if (!calendarDateFormatters.has(locale)) {
    calendarDateFormatters.set(
      locale,
      new Intl.DateTimeFormat(locale, {
        timeZone: VIETNAM_TZ,
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
      })
    );
  }
  return calendarDateFormatters.get(locale);
}

/**
 * Security check: only allow external links starting with https://.
 */
export function isSafeHttpsUrl(url) {
  return typeof url === "string" && url.startsWith("https://");
}

/**
 * Normalizes text for case-insensitive and Vietnamese-diacritic-insensitive search.
 * Example: "Máy cá nhân & đọc" -> "may ca nhan & doc"
 */
export function normalizeText(str) {
  if (typeof str !== "string") {
    return "";
  }
  return str
    .toLowerCase()
    // Vietnamese đ/Đ does not decompose under NFD, so convert it explicitly.
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

/**
 * Small helper to create a DOM element safely without ever using innerHTML.
 */
export function el(tag, options = {}, ...children) {
  const node = document.createElement(tag);

  if (options.className) {
    node.className = options.className;
  }
  if (options.text !== undefined && options.text !== null) {
    node.textContent = String(options.text);
  }
  if (options.attrs) {
    for (const [key, value] of Object.entries(options.attrs)) {
      if (value !== undefined && value !== null && value !== false) {
        node.setAttribute(key, value === true ? "" : String(value));
      }
    }
  }
  if (options.dataset) {
    for (const [key, value] of Object.entries(options.dataset)) {
      if (value !== undefined && value !== null) {
        node.dataset[key] = String(value);
      }
    }
  }
  if (options.on) {
    for (const [eventName, handler] of Object.entries(options.on)) {
      node.addEventListener(eventName, handler);
    }
  }

  for (const child of children) {
    if (child === null || child === undefined || child === false) {
      continue;
    }
    if (typeof child === "string" || typeof child === "number") {
      node.appendChild(document.createTextNode(String(child)));
    } else {
      node.appendChild(child);
    }
  }

  return node;
}

/**
 * Creates a safe external link element (https:// only).
 * Returns null if the URL is not a valid https:// URL.
 */
export function createExternalLink(url, text, className, ariaLabel) {
  if (!isSafeHttpsUrl(url)) {
    return null;
  }
  return el("a", {
    className,
    text,
    attrs: {
      href: url,
      target: "_blank",
      rel: "noopener noreferrer",
      "aria-label": ariaLabel || undefined
    }
  });
}

/**
 * Returns YYYY-MM-DD in Vietnam time (Asia/Ho_Chi_Minh) for calendar-day comparison.
 */
function getVietnamDayKey(date) {
  return dayKeyFormatter.format(date);
}

/**
 * Formats an ISO UTC datetime as a full Vietnam time string (e.g., "06:00, 07/12/2026").
 */
export function formatFullDateTime(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const locale = getLang() === "en" ? "en-GB" : "vi-VN";
  return getFullDateFormatter(locale).format(date);
}

/**
 * Formats a YYYY-MM-DD date string nicely in the active locale.
 */
export function formatCalendarDate(dateString) {
  if (typeof dateString !== "string") {
    return "";
  }
  const parts = dateString.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return dateString;
  }
  // Use midday UTC so timezone conversion never shifts the calendar day.
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0));
  const locale = getLang() === "en" ? "en-GB" : "vi-VN";
  return getCalendarDateFormatter(locale).format(date);
}

/**
 * Formats an ISO UTC datetime as relative time in Vietnam time
 * (e.g., "3 giờ trước", "hôm qua", "2 ngày trước").
 */
export function formatRelativeTime(isoString, nowDate = new Date()) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const diffMs = nowDate.getTime() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);

  if (diffSec < 60) {
    return ui("timeJustNow");
  }

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return ui("timeMinutesAgo", { n: diffMin });
  }

  const diffHours = Math.floor(diffMin / 60);
  const todayKey = getVietnamDayKey(nowDate);
  const yesterdayDate = new Date(nowDate.getTime() - 24 * 60 * 60 * 1000);
  const yesterdayKey = getVietnamDayKey(yesterdayDate);
  const itemKey = getVietnamDayKey(date);

  if (itemKey === todayKey) {
    return ui("timeHoursAgo", { n: Math.max(1, diffHours) });
  }
  if (itemKey === yesterdayKey) {
    return ui("timeYesterday");
  }

  const diffDays = Math.max(2, Math.floor(diffHours / 24));
  if (diffDays < 7) {
    return ui("timeDaysAgo", { n: diffDays });
  }
  if (diffDays < 30) {
    return ui("timeWeeksAgo", { n: Math.floor(diffDays / 7) });
  }
  if (diffDays < 365) {
    return ui("timeMonthsAgo", { n: Math.floor(diffDays / 30) });
  }
  return ui("timeYearsAgo", { n: Math.floor(diffDays / 365) });
}

/**
 * Builds an accessible <time> element that shows relative time and reveals
 * the full Vietnam date on hover, keyboard focus, or touch long-press/tap.
 */
export function createTimeElement(isoString) {
  const rel = formatRelativeTime(isoString);
  const full = formatFullDateTime(isoString);

  const timeNode = el("time", {
    className: "news-time",
    text: rel,
    attrs: {
      datetime: isoString,
      title: full ? `${ui("timeFullPrefix")} ${full}` : undefined,
      tabindex: "0",
      "aria-label": full ? `${rel} (${full})` : rel
    },
    dataset: {
      fullDate: full
    }
  });

  // Support long-press on touch devices to reveal the full date tooltip.
  let pressTimer = null;
  timeNode.addEventListener("touchstart", () => {
    pressTimer = window.setTimeout(() => {
      timeNode.classList.add("is-tooltip-open");
    }, 350);
  }, { passive: true });

  const clearLongPress = () => {
    if (pressTimer) {
      window.clearTimeout(pressTimer);
      pressTimer = null;
    }
    window.setTimeout(() => {
      timeNode.classList.remove("is-tooltip-open");
    }, 2200);
  };

  timeNode.addEventListener("touchend", clearLongPress, { passive: true });
  timeNode.addEventListener("touchcancel", clearLongPress, { passive: true });

  return timeNode;
}

/**
 * Initializes static UI strings and the optional language toggle button.
 */
export function initCommonUI() {
  applyStaticTranslations();

  const langSwitch = document.getElementById("lang-switch");
  if (!langSwitch) {
    return;
  }

  if (!ENABLE_ENGLISH) {
    langSwitch.hidden = true;
    return;
  }

  langSwitch.hidden = false;
  const updateButtonState = () => {
    const lang = getLang();
    langSwitch.textContent = lang === "vi" ? "EN" : "VI";
    langSwitch.setAttribute("aria-pressed", lang === "en" ? "true" : "false");
    langSwitch.setAttribute("aria-label", ui("langSwitchLabel"));
  };

  updateButtonState();

  langSwitch.addEventListener("click", () => {
    const nextLang = getLang() === "vi" ? "en" : "vi";
    setLang(nextLang);
    updateButtonState();
  });
}

/**
 * Renders a standardized error state with a Retry button.
 */
export function renderErrorState(container, titleKey, descKey, onRetry) {
  const retryBtn = el("button", {
    className: "btn btn-primary",
    text: ui("retryButton"),
    attrs: { type: "button" },
    on: { click: onRetry }
  });

  const box = el(
    "div",
    { className: "state-box state-error", attrs: { role: "alert" } },
    el("h2", { className: "state-title", text: ui(titleKey) }),
    el("p", { className: "state-desc", text: ui(descKey) }),
    retryBtn
  );

  container.replaceChildren(box);
}

/**
 * Renders a standardized empty/no-results state with a Clear Filters button.
 */
export function renderEmptyState(container, titleKey, descKey, onClear) {
  const clearBtn = el("button", {
    className: "btn btn-secondary",
    text: ui("clearFilters"),
    attrs: { type: "button" },
    on: { click: onClear }
  });

  const box = el(
    "div",
    { className: "state-box state-empty", attrs: { role: "status" } },
    el("h2", { className: "state-title", text: ui(titleKey) }),
    el("p", { className: "state-desc", text: ui(descKey) }),
    clearBtn
  );

  container.replaceChildren(box);
}

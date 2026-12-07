/**
 * Bilingual UI dictionary and localization helpers.
 *
 * All user-facing UI strings live in UI_STRINGS so the site can switch
 * between Vietnamese ("vi") and English ("en") without touching HTML/JS.
 *
 * Flip ENABLE_ENGLISH to true when ready to expose the language toggle.
 */

export const ENABLE_ENGLISH = false;

const STORAGE_KEY = "ai-news-hub-lang";
const DEFAULT_LANG = "vi";

export const UI_STRINGS = {
  vi: {
    siteName: "AI News Hub",
    skipToContent: "Chuyển đến nội dung chính",
    navLabel: "Điều hướng chính",
    navNews: "Tin tức",
    navTools: "Công cụ AI",
    langSwitchLabel: "Chuyển ngôn ngữ",

    // Footer
    footerNote: "Tổng hợp tin tức và công cụ AI dễ hiểu dành cho sinh viên và người mới tại Việt Nam.",

    // News page
    newsPageTitle: "Tin tức AI — AI News Hub",
    newsHeading: "Tin tức AI mới nhất",
    newsSubtitle: "Tóm tắt ngắn gọn, dễ hiểu từ các nguồn AI chính thức.",
    updatedAtLabel: "Cập nhật lúc {time}",
    newsSearchLabel: "Tìm kiếm tin tức",
    newsSearchPlaceholder: "Tìm theo tiêu đề hoặc tóm tắt...",
    filterSourceLabel: "Nguồn tin",
    filterAllSources: "Tất cả nguồn",
    filterCategoryLabel: "Chủ đề",
    filterAllCategories: "Tất cả chủ đề",
    filterAccessLabel: "Mức truy cập",
    filterAllAccess: "Tất cả mức truy cập",
    clearFilters: "Xóa lọc",
    showFallbackLabel: "Hiện cả tin chưa tóm tắt",
    newsResultCount: "Hiển thị {shown} / {total} tin",
    newsResultCountFiltered: "Tìm thấy {shown} / {total} tin",
    pointWhatNew: "Có gì mới?",
    pointWhatChanged: "Khác gì trước đây?",
    pointWhoCanUse: "Mình dùng được không?",
    badgeFallback: "Chưa tóm tắt",
    readOriginal: "Đọc bài gốc",
    readOriginalAria: "Đọc bài gốc: {title} (mở tab mới)",
    loadingNews: "Đang tải tin tức...",
    newsErrorTitle: "Không thể tải dữ liệu tin tức",
    newsErrorDesc: "Vui lòng kiểm tra kết nối mạng hoặc thử tải lại sau ít phút.",
    retryButton: "Thử lại",
    newsEmptyTitle: "Không tìm thấy tin nào phù hợp",
    newsEmptyDesc: "Thử đổi từ khóa hoặc xóa bớt bộ lọc để xem thêm tin.",

    // News categories
    cat_model_release: "Ra mắt mô hình",
    cat_product: "Sản phẩm",
    cat_research: "Nghiên cứu",
    cat_open_source: "Mã nguồn mở",
    cat_policy: "Chính sách",
    cat_tutorial: "Hướng dẫn",
    cat_other: "Khác",

    // News access levels
    access_free: "Miễn phí",
    access_partial: "Miễn phí có giới hạn",
    access_paid: "Trả phí",
    access_none: "Chưa phát hành",
    access_unknown: "Chưa rõ",

    // Relative time
    timeJustNow: "vừa xong",
    timeMinutesAgo: "{n} phút trước",
    timeHoursAgo: "{n} giờ trước",
    timeYesterday: "hôm qua",
    timeDaysAgo: "{n} ngày trước",
    timeWeeksAgo: "{n} tuần trước",
    timeMonthsAgo: "{n} tháng trước",
    timeYearsAgo: "{n} năm trước",
    timeFullPrefix: "Thời gian đăng (giờ VN):",

    // Tools page
    toolsPageTitle: "Công cụ AI — AI News Hub",
    toolsHeading: "Danh mục công cụ AI",
    toolsSubtitle: "Chọn công cụ AI phù hợp theo nhu cầu học tập và làm việc, kèm thông tin gói miễn phí.",
    toolsUpdatedAtLabel: "Cập nhật ngày {date}",
    categoryChipsLabel: "Lọc theo nhóm công cụ",
    categoryAll: "Tất cả",
    toolsSearchLabel: "Tìm kiếm công cụ",
    toolsSearchPlaceholder: "Tìm theo tên, hãng hoặc mô tả...",
    filterPricingLabel: "Mô hình giá",
    filterAllPricing: "Tất cả mức giá",
    filterEaseLabel: "Độ dễ dùng tối thiểu",
    filterAllEase: "Mọi mức độ",
    filterEaseOption: "Từ {n}/5 trở lên",
    filterEaseExact5: "5/5 (Rất dễ)",
    filterViLabel: "Hỗ trợ tiếng Việt",
    filterAllVi: "Tất cả",
    sortLabel: "Sắp xếp",
    sortByEase: "Dễ dùng nhất trước",
    sortByName: "Tên A → Z",
    toolsResultCount: "Hiển thị {shown} / {total} công cụ",
    toolsResultCountFiltered: "Tìm thấy {shown} / {total} công cụ",
    loadingTools: "Đang tải danh sách công cụ...",
    toolsErrorTitle: "Không thể tải danh sách công cụ AI",
    toolsErrorDesc: "Vui lòng kiểm tra kết nối mạng hoặc thử tải lại.",
    toolsEmptyTitle: "Không tìm thấy công cụ nào phù hợp",
    toolsEmptyDesc: "Thử chọn danh mục khác hoặc xóa bộ lọc.",

    // Tools table / card labels
    colTool: "Công cụ",
    colCategories: "Danh mục",
    colFreeTier: "Gói miễn phí",
    colPaidFrom: "Trả phí từ",
    colEase: "Độ dễ dùng",
    colVietnamese: "Tiếng Việt",
    colLink: "Liên kết",
    paidFromUnknown: "Chưa rõ",
    paidFromPrice: "từ ${price}/tháng",
    easeAriaLabel: "Độ dễ dùng {score} trên 5",
    openTool: "Truy cập",
    openToolAria: "Mở trang chính thức của {name} (mở tab mới)",

    // Tools comparison & details
    comparisonHeading: "So sánh nhanh: {category}",
    comparisonAriaLabel: "Bảng so sánh nhanh các công cụ trong danh mục {category}",
    recommendationLabel: "Nên chọn gì?",
    rowBestFor: "Phù hợp nhất cho",
    rowStrengths: "Điểm mạnh",
    rowLimitations: "Hạn chế",
    prosConsSummary: "Điểm mạnh / Hạn chế",
    emptyValue: "—",
    toolsDisclaimer: "Giá và hạn mức miễn phí có thể thay đổi. Kiểm tra lần cuối: {date}.",

    // Pricing models
    pricing_free: "Miễn phí",
    pricing_freemium: "Freemium",
    pricing_paid: "Trả phí",
    pricing_open_source: "Mã nguồn mở",

    // Vietnamese support levels
    vi_good: "Tốt",
    vi_basic: "Cơ bản",
    vi_none: "Không"
  },

  en: {
    siteName: "AI News Hub",
    skipToContent: "Skip to main content",
    navLabel: "Main navigation",
    navNews: "News",
    navTools: "AI Tools",
    langSwitchLabel: "Switch language",

    // Footer
    footerNote: "Beginner-friendly AI news summaries and tools catalog for students and everyday users.",

    // News page
    newsPageTitle: "AI News — AI News Hub",
    newsHeading: "Latest AI News",
    newsSubtitle: "Short, beginner-friendly summaries from official AI sources.",
    updatedAtLabel: "Updated at {time}",
    newsSearchLabel: "Search news",
    newsSearchPlaceholder: "Search by title or summary...",
    filterSourceLabel: "Source",
    filterAllSources: "All sources",
    filterCategoryLabel: "Category",
    filterAllCategories: "All categories",
    filterAccessLabel: "Access",
    filterAllAccess: "All access levels",
    clearFilters: "Clear filters",
    showFallbackLabel: "Include unsummarized articles",
    newsResultCount: "Showing {shown} of {total} articles",
    newsResultCountFiltered: "Found {shown} of {total} articles",
    pointWhatNew: "What's new?",
    pointWhatChanged: "How is it different?",
    pointWhoCanUse: "Can I use it?",
    badgeFallback: "Not summarized",
    readOriginal: "Read original",
    readOriginalAria: "Read original article: {title} (opens in new tab)",
    loadingNews: "Loading news...",
    newsErrorTitle: "Unable to load news data",
    newsErrorDesc: "Please check your connection and try again.",
    retryButton: "Retry",
    newsEmptyTitle: "No matching articles found",
    newsEmptyDesc: "Try a different keyword or clear some filters.",

    // News categories
    cat_model_release: "Model release",
    cat_product: "Product",
    cat_research: "Research",
    cat_open_source: "Open source",
    cat_policy: "Policy",
    cat_tutorial: "Tutorial",
    cat_other: "Other",

    // News access levels
    access_free: "Free",
    access_partial: "Free with limits",
    access_paid: "Paid",
    access_none: "Not released",
    access_unknown: "Unknown",

    // Relative time
    timeJustNow: "just now",
    timeMinutesAgo: "{n} minutes ago",
    timeHoursAgo: "{n} hours ago",
    timeYesterday: "yesterday",
    timeDaysAgo: "{n} days ago",
    timeWeeksAgo: "{n} weeks ago",
    timeMonthsAgo: "{n} months ago",
    timeYearsAgo: "{n} years ago",
    timeFullPrefix: "Published (Vietnam time):",

    // Tools page
    toolsPageTitle: "AI Tools — AI News Hub",
    toolsHeading: "AI Tools Catalog",
    toolsSubtitle: "Find the right AI tool for studying and work, with free-tier details.",
    toolsUpdatedAtLabel: "Updated on {date}",
    categoryChipsLabel: "Filter by tool category",
    categoryAll: "All",
    toolsSearchLabel: "Search tools",
    toolsSearchPlaceholder: "Search by name, vendor, or description...",
    filterPricingLabel: "Pricing model",
    filterAllPricing: "All pricing models",
    filterEaseLabel: "Minimum ease of use",
    filterAllEase: "Any level",
    filterEaseOption: "{n}/5 and above",
    filterEaseExact5: "5/5 (Very easy)",
    filterViLabel: "Vietnamese support",
    filterAllVi: "All",
    sortLabel: "Sort by",
    sortByEase: "Easiest first",
    sortByName: "Name A → Z",
    toolsResultCount: "Showing {shown} of {total} tools",
    toolsResultCountFiltered: "Found {shown} of {total} tools",
    loadingTools: "Loading AI tools...",
    toolsErrorTitle: "Unable to load AI tools",
    toolsErrorDesc: "Please check your connection and try again.",
    toolsEmptyTitle: "No matching tools found",
    toolsEmptyDesc: "Try another category or clear your filters.",

    // Tools table / card labels
    colTool: "Tool",
    colCategories: "Categories",
    colFreeTier: "Free tier",
    colPaidFrom: "Paid from",
    colEase: "Ease of use",
    colVietnamese: "Vietnamese",
    colLink: "Link",
    paidFromUnknown: "Unknown",
    paidFromPrice: "from ${price}/mo",
    easeAriaLabel: "Ease of use {score} out of 5",
    openTool: "Visit",
    openToolAria: "Open official website for {name} (opens in new tab)",

    // Tools comparison & details
    comparisonHeading: "Quick comparison: {category}",
    comparisonAriaLabel: "Side-by-side comparison of tools in {category}",
    recommendationLabel: "Which one should I pick?",
    rowBestFor: "Best for",
    rowStrengths: "Strengths",
    rowLimitations: "Limitations",
    prosConsSummary: "Strengths / Limitations",
    emptyValue: "—",
    toolsDisclaimer: "Pricing and free-tier limits may change. Last verified: {date}.",

    // Pricing models
    pricing_free: "Free",
    pricing_freemium: "Freemium",
    pricing_paid: "Paid",
    pricing_open_source: "Open source",

    // Vietnamese support levels
    vi_good: "Good",
    vi_basic: "Basic",
    vi_none: "None"
  }
};

let currentLang = loadInitialLang();

function loadInitialLang() {
  if (!ENABLE_ENGLISH) {
    return DEFAULT_LANG;
  }
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "vi" || saved === "en") {
      return saved;
    }
  } catch {
    // Ignore storage errors (e.g. private browsing restrictions).
  }
  return DEFAULT_LANG;
}

/**
 * Returns the active language code ("vi" or "en").
 */
export function getLang() {
  return ENABLE_ENGLISH ? currentLang : DEFAULT_LANG;
}

/**
 * Switches the active language when ENABLE_ENGLISH is true and persists it.
 */
export function setLang(lang) {
  if (!ENABLE_ENGLISH) {
    return;
  }
  if (lang !== "vi" && lang !== "en") {
    return;
  }
  currentLang = lang;
  document.documentElement.lang = lang;
  try {
    window.localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // Ignore storage errors.
  }
  applyStaticTranslations();
  window.dispatchEvent(new CustomEvent("languagechange", { detail: { lang } }));
}

/**
 * Returns a LocalizedText value ({ vi, en }) in the active language,
 * falling back to Vietnamese if the active language string is empty.
 */
export function t(obj) {
  if (!obj || typeof obj !== "object") {
    return "";
  }
  const lang = getLang();
  const preferred = typeof obj[lang] === "string" ? obj[lang].trim() : "";
  if (preferred) {
    return preferred;
  }
  return typeof obj.vi === "string" ? obj.vi.trim() : "";
}

/**
 * Looks up a static UI string by key and replaces {placeholder} tokens.
 */
export function ui(key, vars = null) {
  const lang = getLang();
  const dict = UI_STRINGS[lang] || UI_STRINGS.vi;
  let text = dict[key] ?? UI_STRINGS.vi[key] ?? key;

  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replaceAll(`{${k}}`, String(v));
    }
  }
  return text;
}

/**
 * Updates all HTML elements marked with data-i18n* attributes.
 */
export function applyStaticTranslations() {
  document.documentElement.lang = getLang();

  const titleKey = document.body?.dataset?.titleKey;
  if (titleKey) {
    document.title = ui(titleKey);
  }

  document.querySelectorAll("[data-i18n]").forEach((node) => {
    node.textContent = ui(node.dataset.i18n);
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach((node) => {
    node.setAttribute("placeholder", ui(node.dataset.i18nPlaceholder));
  });

  document.querySelectorAll("[data-i18n-aria]").forEach((node) => {
    node.setAttribute("aria-label", ui(node.dataset.i18nAria));
  });
}

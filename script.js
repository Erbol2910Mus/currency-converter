// ===== Currency Converter: курсы валют из ExchangeRate-API (open access, без ключа) =====

// 1. Настройки
const API_URL = "https://open.er-api.com/v6/latest/"; // + код валюты, например USD
const TIMEOUT_MS = 10000; // ждём ответ не больше 10 секунд
const POPULAR = ["USD", "EUR", "KGS", "RUB", "KZT", "CNY", "TRY", "GBP"];
const HISTORY_LIMIT = 8;

// Ключи для localStorage
const SETTINGS_KEY = "currencyApp.settings";
const FAVORITES_KEY = "currencyApp.favorites";
const HISTORY_KEY = "currencyApp.history";
const CACHE_KEY = "currencyApp.rates"; // последние курсы для работы без интернета

// 2. Находим элементы на странице
const apiStatus = document.getElementById("apiStatus");
const form = document.getElementById("converterForm");
const amountInput = document.getElementById("amountInput");
const fromSelect = document.getElementById("fromSelect");
const toSelect = document.getElementById("toSelect");
const swapBtn = document.getElementById("swapBtn");
const convertBtn = document.getElementById("convertBtn");
const resultBox = document.getElementById("result");
const resultFrom = document.getElementById("resultFrom");
const resultValue = document.getElementById("resultValue");
const resultRate = document.getElementById("resultRate");
const favBtn = document.getElementById("favBtn");
const copyBtn = document.getElementById("copyBtn");
const message = document.getElementById("message");
const favoritesBox = document.getElementById("favorites");
const favEmpty = document.getElementById("favEmpty");
const quickBase = document.getElementById("quickBase");
const quickRates = document.getElementById("quickRates");
const historyList = document.getElementById("history");
const historyEmpty = document.getElementById("historyEmpty");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");
const updatedAt = document.getElementById("updatedAt");

// 3. Состояние приложения
let rates = null; // { base, rates: {KGS: 87.4, ...}, time }
let isLoading = false;

// Названия валют на английском (встроено в браузер)
const currencyNames = typeof Intl.DisplayNames === "function"
  ? new Intl.DisplayNames(["en"], { type: "currency" })
  : null;

// ===== localStorage (в try/catch: без хранилища всё тоже работает) =====
function readStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    // хранилище недоступно: просто не сохраняем
  }
}

let favorites = readStorage(FAVORITES_KEY, []);
let history = readStorage(HISTORY_KEY, []);

// ===== Запрос к API =====

// fetch с таймаутом 10 секунд через AbortController
async function fetchWithTimeout(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// Загружает курсы для базовой валюты: GET /v6/latest/USD
async function loadRates(base) {
  if (!navigator.onLine) {
    throw new Error("No internet connection. Check your network.");
  }

  let response;
  try {
    response = await fetchWithTimeout(API_URL + encodeURIComponent(base));
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("The API did not respond in 10 seconds. Try again.");
    }
    throw new Error("Cannot reach the API. Check your internet connection.");
  }

  if (response.status === 429) {
    throw new Error("Too many requests. Wait a minute and try again.");
  }
  // Для неизвестной валюты API отвечает JSON с "error-type", поэтому читаем тело и при ошибке
  const data = await response.json().catch(() => null);
  if (!data || (!response.ok && !data["error-type"])) {
    throw new Error("The API returned error " + response.status + ".");
  }
  // Ответ: { result: "success", base_code, time_last_update_unix, rates: {...} }
  if (data.result !== "success") {
    if (data["error-type"] === "unsupported-code") {
      throw new Error("No rates found for " + base + ".");
    }
    throw new Error("The API returned an error: " + (data["error-type"] || "unknown") + ".");
  }
  if (!data.rates || Object.keys(data.rates).length === 0) {
    throw new Error("The API returned an empty list of rates.");
  }

  return {
    base: data.base_code,
    rates: data.rates,
    time: data.time_last_update_unix * 1000
  };
}

// Загружает курсы, показывает загрузку и ошибки; при ошибке берёт кэш
async function refreshRates(base) {
  if (isLoading) return false;
  setLoading(true);
  showMessage("Loading rates for " + base + "…", "info");

  try {
    rates = await loadRates(base);
    saveCache(rates);
    setApiStatus(true);
    showMessage("", "");
    return true;
  } catch (error) {
    setApiStatus(false);
    const cached = readCache(base);
    if (cached) {
      rates = cached;
      showMessage(error.message + " Showing saved rates from " + formatTime(cached.time) + ".", "error");
    } else {
      rates = null;
      showMessage(error.message, "error");
    }
    return false;
  } finally {
    setLoading(false);
    showCurrencyLists();
    showResult();
    showQuickRates();
  }
}

// ===== Кэш курсов (работа без интернета) =====
function saveCache(data) {
  const cache = readStorage(CACHE_KEY, {});
  cache[data.base] = data;
  writeStorage(CACHE_KEY, cache);
}

function readCache(base) {
  const cache = readStorage(CACHE_KEY, {});
  return cache[base] || null;
}

// ===== Показ на странице =====

function currencyName(code) {
  try {
    return currencyNames ? currencyNames.of(code) : code;
  } catch (error) {
    return code;
  }
}

// Красиво форматирует число: 8 745.25 или 0.0114
function formatNumber(value) {
  const digits = value !== 0 && Math.abs(value) < 1 ? 4 : 2;
  return value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: digits });
}

function formatTime(ms) {
  return new Date(ms).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

// Заполняет списки валют из ответа API (код + название)
function showCurrencyLists() {
  if (!rates) return;
  const codes = Object.keys(rates.rates).sort();
  if (fromSelect.options.length === codes.length) return; // уже заполнены
  const from = fromSelect.value || rates.base;
  const to = toSelect.value || "KGS";
  const options = codes.map(code => `<option value="${code}">${code} · ${currencyName(code)}</option>`).join("");
  fromSelect.innerHTML = options;
  toSelect.innerHTML = options;
  fromSelect.value = codes.includes(from) ? from : rates.base;
  toSelect.value = codes.includes(to) ? to : codes[0];
}

// Сумму из поля ввода превращает в число (или null, если ошибка)
function readAmount() {
  const value = parseFloat(amountInput.value);
  if (Number.isNaN(value) || value < 0) return null;
  return value;
}

// Считает результат по загруженным курсам (без нового запроса)
function convert(amount, from, to) {
  if (!rates || rates.base !== from || !(to in rates.rates)) return null;
  return amount * rates.rates[to];
}

function showResult() {
  const amount = readAmount();
  const from = fromSelect.value;
  const to = toSelect.value;
  const value = amount === null ? null : convert(amount, from, to);

  if (value === null) {
    resultFrom.textContent = amount === null ? "Enter an amount" : "";
    resultValue.textContent = "—";
    resultRate.textContent = rates ? "" : "Rates are not loaded";
    resultBox.classList.add("is-empty");
  } else {
    resultFrom.textContent = formatNumber(amount) + " " + from + " =";
    resultValue.textContent = formatNumber(value) + " " + to;
    resultRate.textContent = "1 " + from + " = " + formatNumber(rates.rates[to]) + " " + to +
      " · 1 " + to + " = " + formatNumber(1 / rates.rates[to]) + " " + from;
    resultBox.classList.remove("is-empty");
  }
  updatedAt.textContent = rates ? formatTime(rates.time) : "—";
  showFavButton();
  saveSettings();
}

// Курсы популярных валют для выбранной базовой валюты
function showQuickRates() {
  quickBase.textContent = fromSelect.value || "—";
  if (!rates) {
    quickRates.innerHTML = '<li class="quick-empty">No rates to show.</li>';
    return;
  }
  quickRates.innerHTML = POPULAR
    .filter(code => code !== rates.base && code in rates.rates)
    .slice(0, 6)
    .map(code => `<li><button type="button" class="quick-item" data-code="${code}">
        <span class="quick-code">${code}</span>
        <span class="quick-value">${formatNumber(rates.rates[code])}</span>
      </button></li>`)
    .join("");
}

function showFavorites() {
  favoritesBox.innerHTML = favorites
    .map((pair, i) => `<span class="fav">
        <button type="button" class="fav-open" data-index="${i}">${pair.from} → ${pair.to}</button>
        <button type="button" class="fav-remove" data-index="${i}" aria-label="Remove ${pair.from} to ${pair.to}">×</button>
      </span>`)
    .join("");
  favEmpty.hidden = favorites.length > 0;
  showFavButton();
}

function showFavButton() {
  const saved = findFavorite(fromSelect.value, toSelect.value) !== -1;
  favBtn.textContent = saved ? "★ Saved" : "☆ Save pair";
  favBtn.classList.toggle("is-active", saved);
}

function showHistory() {
  historyList.innerHTML = history
    .map(item => `<li class="history-item">
        <span>${formatNumber(item.amount)} ${item.from} → <strong>${formatNumber(item.result)} ${item.to}</strong></span>
        <time>${formatTime(item.time)}</time>
      </li>`)
    .join("");
  historyEmpty.hidden = history.length > 0;
}

function showMessage(text, type) {
  message.textContent = text;
  message.className = "message" + (type ? " is-" + type : "");
}

function setApiStatus(ok) {
  apiStatus.textContent = ok ? "API connected" : "API unavailable";
  apiStatus.className = "api-status " + (ok ? "is-ok" : "is-error");
}

function setLoading(on) {
  isLoading = on;
  convertBtn.disabled = on;
  convertBtn.textContent = on ? "Loading…" : "Convert";
  resultBox.classList.toggle("is-loading", on);
}

// ===== Избранное, история, настройки =====
function findFavorite(from, to) {
  return favorites.findIndex(pair => pair.from === from && pair.to === to);
}

function saveSettings() {
  writeStorage(SETTINGS_KEY, { amount: amountInput.value, from: fromSelect.value, to: toSelect.value });
}

function addToHistory(amount, from, to, result) {
  history.unshift({ amount, from, to, result, time: Date.now() });
  history = history.slice(0, HISTORY_LIMIT);
  writeStorage(HISTORY_KEY, history);
  showHistory();
}

// ===== Обработчики событий =====

// Кнопка Convert: свежие курсы с API + запись в историю
async function handleConvert(event) {
  event.preventDefault();
  const amount = readAmount();
  if (amount === null) {
    showMessage("Enter a valid amount (0 or more).", "error");
    amountInput.focus();
    return;
  }
  const ok = await refreshRates(fromSelect.value);
  const value = convert(amount, fromSelect.value, toSelect.value);
  if (ok && value !== null) {
    addToHistory(amount, fromSelect.value, toSelect.value, value);
  }
}

// Смена валюты «из»: нужны курсы для новой базы
function handleFromChange() {
  refreshRates(fromSelect.value);
}

// Поменять валюты местами
function handleSwap() {
  const from = fromSelect.value;
  fromSelect.value = toSelect.value;
  toSelect.value = from;
  swapBtn.classList.add("is-spinning");
  setTimeout(() => swapBtn.classList.remove("is-spinning"), 400);
  refreshRates(fromSelect.value);
}

function handleFavoriteToggle() {
  const index = findFavorite(fromSelect.value, toSelect.value);
  if (index === -1) {
    favorites.push({ from: fromSelect.value, to: toSelect.value });
    showMessage("Pair " + fromSelect.value + " → " + toSelect.value + " saved.", "success");
  } else {
    favorites.splice(index, 1);
    showMessage("Pair removed from favorites.", "info");
  }
  writeStorage(FAVORITES_KEY, favorites);
  showFavorites();
}

function handleFavoriteClick(event) {
  const button = event.target.closest("button");
  if (!button) return;
  const index = Number(button.dataset.index);
  if (button.classList.contains("fav-remove")) {
    favorites.splice(index, 1);
    writeStorage(FAVORITES_KEY, favorites);
    showFavorites();
    return;
  }
  const pair = favorites[index];
  toSelect.value = pair.to;
  if (fromSelect.value !== pair.from) {
    fromSelect.value = pair.from;
    refreshRates(pair.from);
  } else {
    showResult();
  }
}

// Клик по популярной валюте: сделать её валютой «в»
function handleQuickClick(event) {
  const button = event.target.closest(".quick-item");
  if (!button) return;
  toSelect.value = button.dataset.code;
  showResult();
}

async function handleCopy() {
  if (resultBox.classList.contains("is-empty")) {
    showMessage("Nothing to copy yet.", "error");
    return;
  }
  const text = resultFrom.textContent + " " + resultValue.textContent;
  try {
    await navigator.clipboard.writeText(text);
    showMessage("Copied: " + text, "success");
  } catch (error) {
    showMessage("Copy is not available in this browser.", "error");
  }
}

function handleClearHistory() {
  history = [];
  writeStorage(HISTORY_KEY, history);
  showHistory();
}

// ===== Запуск =====
function init() {
  const settings = readStorage(SETTINGS_KEY, { amount: "100", from: "USD", to: "KGS" });
  amountInput.value = settings.amount;
  // пока курсы не пришли, в списках только сохранённые валюты
  fromSelect.innerHTML = `<option value="${settings.from}">${settings.from}</option>`;
  toSelect.innerHTML = `<option value="${settings.to}">${settings.to}</option>`;

  form.addEventListener("submit", handleConvert);
  amountInput.addEventListener("input", showResult);
  fromSelect.addEventListener("change", handleFromChange);
  toSelect.addEventListener("change", showResult);
  swapBtn.addEventListener("click", handleSwap);
  favBtn.addEventListener("click", handleFavoriteToggle);
  copyBtn.addEventListener("click", handleCopy);
  favoritesBox.addEventListener("click", handleFavoriteClick);
  quickRates.addEventListener("click", handleQuickClick);
  clearHistoryBtn.addEventListener("click", handleClearHistory);

  showFavorites();
  showHistory();
  refreshRates(settings.from);
}

init();

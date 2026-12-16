# Currency Converter with API Integration

Конвертер валют с живыми курсами из бесплатного [ExchangeRate-API (Open Access)](https://www.exchangerate-api.com/docs/free). Без сборки, без своего сервера и без API-ключа. Есть кыргызский сом (KGS).

## Возможности

- Конвертация между 160+ валютами, список валют берётся из ответа API.
- Результат пересчитывается сразу при вводе суммы, кнопка **Convert** загружает свежие курсы.
- Кнопка **⇄** меняет валюты местами.
- Показывается прямой и обратный курс (`1 USD = 87.45 KGS · 1 KGS = 0.0114 USD`) и время обновления курсов.
- Индикатор загрузки и статус **API connected / API unavailable**.
- Понятные ошибки: нет интернета, API не ответил за 10 секунд, валюта не найдена (пустой результат), слишком много запросов (429), ошибка сервера.
- Последние курсы сохраняются в `localStorage`: если API недоступно, показываются сохранённые курсы с датой.
- Удобно на телефоне и на компьютере.

Свои идеи (добавлены сверх задания):

- **★ Избранные пары**: пару валют можно сохранить и открыть одним нажатием.
- **История**: 8 последних конвертаций с временем, кнопка Clear.
- **⧉ Копирование результата** в буфер обмена.
- **Популярные курсы**: курсы EUR, KGS, RUB, KZT, CNY, TRY для выбранной валюты, клик выбирает валюту.

## Ссылки

- Сайт: https://erbol2910mus.github.io/currency-converter/
- Макет Figma: https://www.figma.com/design/2B6aQ17T8LTyF5nZM0lzut/Currency-Converter-with-API-Integration?node-id=1-2
- Презентация: https://erbol2910mus.github.io/currency-converter/presentation.pdf
- Репозиторий: https://github.com/Erbol2910Mus/currency-converter

## QR-коды

| Сайт | Макет Figma | Презентация |
|:---:|:---:|:---:|
| <img src="qr-site.png" width="200" alt="QR сайт"> | <img src="qr-figma.png" width="200" alt="QR Figma"> | <img src="qr-presentation.png" width="200" alt="QR презентация"> |

## Автор

Муслимов Эрбол, группа SCA-25A.
Ala-Too International University, курс Web Programming and Design (Frontend).

## Технологии

HTML, CSS, JavaScript (без фреймворков), Fetch API, async/await, AbortController, localStorage, Clipboard API, Intl.DisplayNames, ExchangeRate-API, GitHub Pages, GitHub Actions.

## Файлы

- `index.html` — разметка страницы;
- `normalize.css` — сброс стилей браузера;
- `style.css` — оформление (стеклянная карточка на градиенте) и адаптив;
- `script.js` — запросы к API, конвертация, избранное, история, копирование;
- `presentation.pdf` — презентация;
- `qr-site.png`, `qr-figma.png`, `qr-presentation.png` — QR-коды;
- `.github/workflows/static.yml` — публикация на GitHub Pages.

## Как работает

1. `fetchWithTimeout()` делает запрос с таймаутом 10 секунд (AbortController).
2. `loadRates(base)` запрашивает курсы для базовой валюты и превращает ошибки в понятные сообщения (нет интернета, таймаут, 429, неизвестная валюта, пустой ответ).
3. `refreshRates(base)` показывает загрузку, обновляет статус API, сохраняет курсы в кэш, а при ошибке берёт сохранённые курсы (`readCache()`).
4. `showCurrencyLists()` заполняет списки валют кодами и названиями (`Intl.DisplayNames`).
5. `convert()` считает сумму × курс без нового запроса, `showResult()` выводит результат, прямой и обратный курс.
6. `showQuickRates()` показывает популярные курсы, `handleQuickClick()` выбирает валюту по клику.
7. `handleConvert()` загружает свежие курсы и вызывает `addToHistory()`, `showHistory()` выводит историю.
8. `handleSwap()` меняет валюты местами, `handleFromChange()` загружает курсы для новой валюты.
9. `handleFavoriteToggle()`, `handleFavoriteClick()`, `showFavorites()` — избранные пары.
10. `handleCopy()` копирует результат, `handleClearHistory()` очищает историю.
11. `readStorage()` и `writeStorage()` работают с `localStorage` в `try/catch`, поэтому сайт работает и без хранилища.

## Внешний API

[ExchangeRate-API, Open Access](https://www.exchangerate-api.com/docs/free) — бесплатно, без регистрации и ключа. Курсы обновляются раз в сутки. По правилам API на странице есть ссылка «Rates By Exchange Rate API».

- `GET https://open.er-api.com/v6/latest/USD` — курсы всех валют к USD (вместо USD можно любой код).
  Ответ: `{ "result": "success", "base_code": "USD", "time_last_update_unix": 1797379351, "rates": { "USD": 1, "KGS": 87.48015, ... } }`
- Неизвестная валюта (статус 200): `{ "result": "error", "error-type": "unsupported-code" }`.
- При слишком частых запросах API отвечает статусом `429`.

## Как запустить локально

Нужен только браузер и интернет.

```bash
git clone https://github.com/Erbol2910Mus/currency-converter.git
cd currency-converter
python -m http.server 8000
```

Затем откройте `http://localhost:8000`. Можно и просто открыть `index.html` двойным щелчком.

## Публикация

При каждом push в ветку `main` GitHub Actions (`static.yml`) публикует сайт на GitHub Pages.

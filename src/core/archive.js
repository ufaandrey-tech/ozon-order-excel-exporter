// ============================================================
// СЕКЦИЯ: src/core/archive.js
// Загрузка ЗАВЕРШЁННЫХ заказов с архивной вкладки Ozon
//   https://www.ozon.ru/my/orderlist?selectedTab=archive
// и фильтрация по дате завершения («за последний месяц с текущего дня»).
//
// Зачем: на странице «Мои заказы» две вкладки — «Актуальные»
// (?selectedTab=active) и «Завершённые» (?selectedTab=archive).
// Парсится только открытая вкладка, поэтому завершённые в отчёт не
// попадали. Здесь мы отдельно подгружаем архив и добавляем его в отчёт.
//
// Зависимости: fetchWithTimeout (net), parseOrdersV2JSON (parse),
//   Diagnostics; DOM: DOMParser; платформа: fetch.
// Объявляет: ORDERS_LAST_MONTH_DAYS, filterOrdersByMonth,
//   fetchOrdersFromTab, fetchArchiveOrders.
// ============================================================

    // Глубина «последнего месяца» (дни от текущего дня).
    const ORDERS_LAST_MONTH_DAYS = 30;

    // ЧИСТАЯ функция: оставить только заказы, завершённые за последние `days` дней.
    // Дата завершения = cardDeliveryDate («20.11.2026» / «20-21.11.2026») → fallback date.
    // Если дату распознать не удалось — заказ СОХРАНЯЕМ (lenient: лучше показать
    // лишнее, чем молча потерять заказ). now передаётся параметром → тестируемо.
    function filterOrdersByMonth(orders, days, now) {
        const d = (typeof days === 'number' && days > 0) ? days : ORDERS_LAST_MONTH_DAYS;
        const ref = (now instanceof Date) ? now : new Date();
        const cutoff = new Date(ref.getTime() - d * 24 * 60 * 60 * 1000);
        return (orders || []).filter(o => {
            const raw = (o && (o.cardDeliveryDate || o.date)) || '';
            // Первая дата в строке: «20.11.2026», диапазон «20–21.11.2026» → 21.11.2026
            const m = String(raw).match(/(\d{1,2})\s*[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(\d{4})/);
            if (!m) return true;
            const dt = new Date(+m[3], +m[2] - 1, +m[1]);
            if (isNaN(dt.getTime())) return true;
            return dt >= cutoff;
        });
    }

    // Извлечь массив ordersV2 из HTML страницы orderlist (серверный рендер).
    // Ищем элемент [id*="state-orderList"] и парсим его data-state.
    // Возвращает массив ordersV2 или null.
    function parseOrdersV2FromHtml(html) {
        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(html, 'text/html');
            const stateEl = doc.querySelector('[id*="state-orderList"]');
            if (!stateEl) return null;
            const raw = stateEl.getAttribute('data-state');
            if (!raw) return null;
            const json = JSON.parse(raw);
            return Array.isArray(json?.ordersV2) ? json.ordersV2 : null;
        } catch(e) {
            Diagnostics.logError('', 'parseOrdersV2FromHtml', String(html || '').slice(0, 300), e);
            return null;
        }
    }

    // Fallback-источник: внутренний API Ozon. Возвращает ordersV2 или null.
    // Сканируем widgetStates на любой ключ, чьё значение содержит ordersV2
    // (устойчиво к переименованию виджетов orderList/orderTracking).
    async function fetchOrdersV2FromApi(tabName) {
        try {
            const apiUrl = `/api/entrypoint-api.bx/page/json/v2?url=`
                + encodeURIComponent(`/my/orderlist?selectedTab=${tabName}`);
            const resp = await fetchWithTimeout(apiUrl, {
                ms: 15000, credentials: 'include',
                headers: { 'accept': 'application/json' }
            });
            if (!resp.ok) return null;
            const data = await resp.json();
            const states = data?.widgetStates || {};
            for (const key of Object.keys(states)) {
                let val = states[key];
                if (typeof val === 'string') {
                    if (val.indexOf('ordersV2') === -1) continue;
                    try { val = JSON.parse(val); } catch(e) { continue; }
                }
                if (val && Array.isArray(val.ordersV2)) return val.ordersV2;
            }
            return null;
        } catch(e) {
            Diagnostics.logError('', 'fetchOrdersV2FromApi', tabName, e);
            return null;
        }
    }

    // Извлечь URL следующей страницы (пагинация) архива.
    // Ozon кладёт его в состояние paginator (nextPage). На странице может быть
    // НЕСКОЛЬКО paginator-состояний (список заказов + блок рекомендаций), поэтому
    // собираем все nextPage и возвращаем первый, который ведёт именно к списку
    // заказов (исключаем layout_container=recommendations).
    function extractNextPageUrl(source) {
        const nextPages = [];
        const walkObj = (obj) => {
            if (!obj || typeof obj !== 'object') return;
            if (typeof obj.nextPage === 'string') nextPages.push(obj.nextPage);
            for (const k of Object.keys(obj)) {
                const v = obj[k];
                if (v && typeof v === 'object') walkObj(v);
            }
        };
        if (typeof source === 'object' && source !== null) {
            walkObj(source);
        } else {
            const re = /"nextPage"\s*:\s*"([^"]+)"/g;
            let m;
            while ((m = re.exec(String(source))) !== null) nextPages.push(m[1]);
        }
        const decode = (s) => String(s)
            .replace(/\\u002F/gi, '/')
            .replace(/\\\//g, '/')
            .replace(/&amp;/g, '&');
        for (const raw of nextPages.map(decode)) {
            if (raw.indexOf('recommendations') !== -1) continue; // блок рекомендаций — не заказы
            if (raw.indexOf('/my/orderlist') === -1) continue;    // не список заказов
            return raw;
        }
        return null;
    }

    // Загрузить заказы с указанной вкладки («active» | «archive»).
    // maxPages — ограничение на количество страниц (пагинация скроллом).
    // Возвращает массив распарсенных заказов.
    // В Diagnostics (если включён) пишет errors/parseResults — включая «ни одной
    // карточки» на 1-й странице (чтобы по одному отчёту понять, что вкладка пуста
    // или изменилась разметка).
    async function fetchOrdersFromTab(tabName, maxPages) {
        const limit = (typeof maxPages === 'number' && maxPages > 0) ? maxPages : 3;
        let ordersArr = null;
        let nextUrl = `/my/orderlist?selectedTab=${encodeURIComponent(tabName)}`;
        const collected = [];

        for (let page = 0; page < limit && nextUrl; page++) {
            let html = '';
            try {
                const resp = await fetchWithTimeout(nextUrl, { ms: 15000, credentials: 'include' });
                if (!resp.ok) {
                    Diagnostics.logError('', 'fetchOrdersFromTab', nextUrl, `HTTP ${resp.status} ${resp.statusText}`);
                    break;
                }
                html = await resp.text();
            } catch(e) {
                Diagnostics.logError('', 'fetchOrdersFromTab', nextUrl, e);
                break;
            }

            // Диагностика: сырой HTML архива (анонимность/объём не важны — файл и
            // так локальный и с персональными данными; сохраняем первые 200 КБ).
            if (page === 0 && Diagnostics.enabled) {
                Diagnostics.snapshotRawData(`[archive:${tabName}]`, String(html).slice(0, 200000), null, null);
            }

            ordersArr = parseOrdersV2FromHtml(html);
            // Если в HTML state-orderList не нашёлся — пробуем API (только 1-я страница).
            if (!ordersArr && page === 0) {
                ordersArr = await fetchOrdersV2FromApi(tabName);
            }
            if (!ordersArr || ordersArr.length === 0) {
                Diagnostics.logError('', `fetchOrdersFromTab[${tabName}].empty`,
                    String(html).slice(0, 300),
                    `на странице ${nextUrl} не найдено ни одной карточки заказа (state-orderList.ordersV2 пуст или отсутствует)`);
                break;
            }

            const parsed = parseOrdersV2JSON(ordersArr);
            collected.push(...parsed);
            if (page === 0 && Diagnostics.enabled) {
                Diagnostics.logSchemaNote(tabName, ordersArr);
            }

            Diagnostics.logParseResult('', `fetchOrdersFromTab[${tabName}].page${page + 1}`,
                '/my/orderlist?selectedTab=' + tabName + ' → state-orderList.ordersV2',
                `${parsed.length} заказов`);

            // Следующая страница: только если она есть и относится к списку заказов
            // (не к блоку рекомендаций «layout_container=recommendations»).
            const np = extractNextPageUrl(html);
            if (np && np.indexOf('recommendations') === -1 && np.indexOf('orderlist') !== -1) {
                nextUrl = np;
            } else {
                nextUrl = null;
            }
        }

        return collected;
    }

    // Публичная обёртка: подгрузить архив («Завершённые») и оставить заказы
    // за последний месяц. Возвращает массив заказов (возможно пустой).
    // Никогда не бросает исключение — при любой ошибке возвращает [].
    async function fetchArchiveOrders() {
        try {
            const all = await fetchOrdersFromTab('archive', 3);
            const filtered = filterOrdersByMonth(all, ORDERS_LAST_MONTH_DAYS, new Date());
            // Помечаем заказы как архивные — для сводки/диагностики.
            filtered.forEach(o => { o._fromArchive = true; });
            Diagnostics.logParseResult('', 'fetchArchiveOrders',
                `archive (всего ${all.length}) → последние ${ORDERS_LAST_MONTH_DAYS} дней`,
                `${filtered.length} заказов`);
            return filtered;
        } catch(e) {
            Diagnostics.logError('', 'fetchArchiveOrders', '', e);
            return [];
        }
    }

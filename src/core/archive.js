// ============================================================
// СЕКЦИЯ: src/core/archive.js
// Загрузка ЗАВЕРШЁННЫХ заказов с архивной вкладки Ozon
//   https://www.ozon.ru/my/orderlist?selectedTab=archive
// и фильтрация по дате завершения (глубина выбирается в интерфейсе, по умолчанию 30 дней).
//
// Зачем: на странице «Мои заказы» две вкладки — «Актуальные»
// (?selectedTab=active) и «Завершённые» (?selectedTab=archive).
// Парсится только открытая вкладка, поэтому завершённые в отчёт не
// попадали. Здесь мы отдельно подгружаем архив и добавляем его в отчёт.
//
// Зависимости: fetchWithTimeout (net), parseOrdersV2JSON (parse),
//   Diagnostics; DOM: DOMParser; платформа: fetch.
// Объявляет: ORDERS_LAST_MONTH_DAYS, buildOrdersRange, filterOrdersByRange,
//   filterOrdersByMonth, resolveArchiveYears, alignDetailsYears,
//   extractNextPageUrl, fetchOrdersFromTab, fetchArchiveOrders.
// ============================================================

    // Глубина по умолчанию (дни от текущего дня).
    const ORDERS_LAST_MONTH_DAYS = 30;

    const DAY_MS = 24 * 60 * 60 * 1000;

    // Последняя дата в строке: «20.11.2026», «20–21.11.2026» → Date или null.
    function parseDotDate(raw) {
        const m = String(raw || '').match(/(\d{1,2})\s*[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(\d{4})/);
        if (!m) return null;
        const dt = new Date(+m[3], +m[2] - 1, +m[1]);
        return isNaN(dt.getTime()) ? null : dt;
    }

    // Дата завершения заказа: получение → запасной вариант date.
    function orderDoneDate(o) {
        return parseDotDate(o && (o.cardDeliveryDate || o.date));
    }

    // ЧИСТАЯ функция: выбор в интерфейсе → { from, to, label }.
    // from/to включительно; null — без границы. key: '30' | '90' | '365' | 'all' | 'custom'.
    function buildOrdersRange(key, fromStr, toStr, now) {
        const ref = (now instanceof Date) ? now : new Date();
        if (key === 'all') return { from: null, to: null, label: 'весь архив' };
        if (key === 'custom') {
            const parse = (s) => {
                const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
                return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
            };
            const from = parse(fromStr);
            const to = parse(toStr);
            if (!from && !to) throw new Error('укажите хотя бы одну дату периода');
            if (from && to && from > to) throw new Error('дата «от» позже даты «до»');
            const f = (d) => d.toLocaleDateString('ru-RU');
            return { from, to, label: `${from ? 'с ' + f(from) : ''}${from && to ? ' ' : ''}${to ? 'по ' + f(to) : ''}` };
        }
        const days = parseInt(key, 10) || ORDERS_LAST_MONTH_DAYS;
        const from = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - days);
        return { from, to: null, label: days === 365 ? 'последний год' : `последние ${days} дней` };
    }

    // ЧИСТАЯ функция: заказы в пределах периода. У заказа без даты (обычно отменённого)
    // используется дата соседа по списку (_anchorTs). Если нет и её — заказ СОХРАНЯЕМ.
    function filterOrdersByRange(orders, range) {
        const { from, to } = range || {};
        return (orders || []).filter(o => {
            const d = orderDoneDate(o);
            const ts = d ? d.getTime() : (o && o._anchorTs);
            if (ts == null) return true;
            if (from && ts < from.getTime()) return false;
            if (to && ts > to.getTime()) return false;
            return true;
        });
    }

    // Последние `days` дней (оставлена для совместимости).
    function filterOrdersByMonth(orders, days, now) {
        const d = (typeof days === 'number' && days > 0) ? days : ORDERS_LAST_MONTH_DAYS;
        return filterOrdersByRange(orders, buildOrdersRange(String(d), '', '', now));
    }

    // Заменить год во всех датах заказа.
    function setOrderYear(o, year) {
        const fix = (s) => String(s || '').replace(/\d{4}$/, String(year));
        o.date = fix(o.date);
        o.cardDeliveryDate = fix(o.cardDeliveryDate);
        (o.items || []).forEach(it => { it.deliveryDate = fix(it.deliveryDate); });
    }

    // Восстановление года. Ozon может писать «Получен 6 декабря» без года, и тогда
    // парсер подставляет текущий или прошлый год. Архив идёт от новых заказов к старым,
    // поэтому берём самый поздний год, при котором заказ не новее предыдущего.
    // Запас 90 дней — на заказы, полученные не по порядку. Перерыв в покупках
    // длиннее 9 месяцев без года в тексте обнаружить нельзя.
    // ctx ({ prevTs, pending }) сохраняется между страницами. Мутирует orders.
    function resolveArchiveYears(orders, ctx, now) {
        const nowTs = ((now instanceof Date) ? now : new Date()).getTime();
        ctx.pending = ctx.pending || [];
        for (const o of orders || []) {
            let d = orderDoneDate(o);
            if (!d) {
                if (ctx.prevTs == null) ctx.pending.push(o);
                else o._anchorTs = ctx.prevTs;
                continue;
            }
            if (!o._yearExplicit) {
                const limit = ctx.prevTs == null
                    ? nowTs + DAY_MS
                    : Math.min(ctx.prevTs + 90 * DAY_MS, nowTs + DAY_MS);
                let year = new Date(limit).getFullYear();
                const at = (y) => new Date(y, d.getMonth(), d.getDate()).getTime();
                if (at(year) > limit) year--;
                setOrderYear(o, year);
                o._yearInferred = true;
                d = orderDoneDate(o);
            }
            ctx.prevTs = d.getTime();
            o._anchorTs = ctx.prevTs;
            ctx.pending.forEach(p => { p._anchorTs = ctx.prevTs; });
            ctx.pending = [];
        }
        return orders;
    }

    // Страница заказа тоже может писать даты без года. Если год там указан —
    // исправляем по нему заказ, иначе подгоняем даты деталей под дату из списка.
    function alignDetailsYears(order, data) {
        const done = orderDoneDate(order);
        if (order._yearInferred && done) {
            let year = null;
            const delivered = data.deliveryYearExplicit && parseDotDate(data.deliveryDate);
            const placed = data.orderYearExplicit && parseDotDate(data.orderDate);
            if (delivered) year = delivered.getFullYear();
            else if (placed) {
                // Первый год, при котором получение не раньше оформления
                year = placed.getFullYear();
                if (new Date(year, done.getMonth(), done.getDate()) < placed) year++;
            }
            if (year) {
                setOrderYear(order, year);
                order._yearInferred = false;
                order._anchorTs = orderDoneDate(order).getTime();
            }
        }
        const anchorTs = order._anchorTs;
        if (anchorTs == null) return;
        const nearest = (str) => {
            const d = parseDotDate(str);
            if (!d) return str;
            const base = new Date(anchorTs).getFullYear();
            let best = base;
            for (const y of [base - 1, base + 1]) {
                const dist = (yy) => Math.abs(new Date(yy, d.getMonth(), d.getDate()).getTime() - anchorTs);
                if (dist(y) < dist(best)) best = y;
            }
            return String(str).replace(/\d{4}$/, String(best));
        };
        if (!data.deliveryYearExplicit) data.deliveryDate = nearest(data.deliveryDate);
        if (!data.orderYearExplicit) data.orderDate = nearest(data.orderDate);
        (data.items || []).forEach(it => {
            if (!it._yearExplicit) it.deliveryDate = nearest(it.deliveryDate);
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

    // Внутренний API Ozon: та же страница списка в JSON.
    // Возвращает { orders, next } или null. Сканируем widgetStates на любой ключ,
    // чьё значение содержит ordersV2 (устойчиво к переименованию виджетов).
    async function fetchOrderlistFromApi(pageUrl, tabName, signal) {
        try {
            const resp = await fetchWithTimeout(
                '/api/entrypoint-api.bx/page/json/v2?url=' + encodeURIComponent(pageUrl),
                { ms: 15000, signal, credentials: 'include', headers: { 'accept': 'application/json' } });
            if (!resp.ok) return null;
            const data = await resp.json();
            const states = {};
            let orders = null;
            for (const [key, value] of Object.entries(data?.widgetStates || {})) {
                let val = value;
                if (typeof val === 'string') {
                    if (!/ordersV2|nextPage/.test(val)) continue;
                    try { val = JSON.parse(val); } catch(e) { continue; }
                }
                states[key] = val;
                if (!orders && val && Array.isArray(val.ordersV2)) orders = val.ordersV2;
            }
            return { orders, next: extractNextPageUrl({ ...data, widgetStates: states }, tabName) };
        } catch(e) {
            Diagnostics.logError('', 'fetchOrderlistFromApi', pageUrl, e);
            return null;
        }
    }

    // Извлечь URL следующей страницы списка заказов из объекта или HTML.
    // На странице может быть НЕСКОЛЬКО paginator-состояний (заказы + рекомендации),
    // поэтому берём первый nextPage, который ведёт к списку заказов нужной вкладки.
    function extractNextPageUrl(source, tabName) {
        const nextPages = [];
        const walkObj = (obj) => {
            if (!obj || typeof obj !== 'object') return;
            if (typeof obj.nextPage === 'string') nextPages.push(obj.nextPage);
            for (const k of Object.keys(obj)) walkObj(obj[k]);
        };
        if (typeof source === 'object' && source !== null) {
            walkObj(source);
        } else {
            // В HTML состояние бывает с &quot; и с экранированными кавычками (\")
            const text = String(source || '').replace(/&quot;/g, '"').replace(/\\+"/g, '"');
            const re = /"nextPage"\s*:\s*"([^"]+)"/g;
            let m;
            while ((m = re.exec(text)) !== null) nextPages.push(m[1]);
        }
        const decode = (s) => String(s)
            .replace(/\\+u002F/gi, '/')
            .replace(/\\+u0026/gi, '&')
            .replace(/\\+\//g, '/')
            .replace(/&amp;/g, '&');
        for (const raw of nextPages.map(decode)) {
            if (raw.indexOf('recommendations') !== -1) continue; // блок рекомендаций — не заказы
            if (raw.indexOf('/my/orderlist') === -1) continue;    // не список заказов
            const tab = raw.match(/[?&]selectedTab=([^&]+)/);
            if (tabName && tab && tab[1] !== tabName) continue;   // другая вкладка
            return raw;
        }
        return null;
    }

    // Одна страница списка: HTML, при нехватке данных — API. До 3 попыток.
    // Возвращает { orders, next, html } либо { error, blocked }.
    async function loadOrderlistPage(url, tabName, signal) {
        let error = '';
        for (let attempt = 0; attempt < 3; attempt++) {
            if (attempt > 0) await sleepWithSignal(1500 * attempt + Math.random() * 1000, signal);
            if (signal && signal.aborted) return { error: 'остановлено' };
            try {
                const resp = await fetchWithTimeout(url, { ms: 15000, signal, credentials: 'include' });
                if (resp.status === 403) return { error: 'HTTP 403', blocked: true };
                if (!resp.ok) {
                    error = `HTTP ${resp.status}`;
                    if (resp.status === 429 && attempt === 2) return { error, blocked: true };
                    continue;
                }
                const html = await resp.text();
                let orders = parseOrdersV2FromHtml(html);
                let next = extractNextPageUrl(html, tabName);
                // Нет списка или ссылки дальше — сверяемся с API, чтобы не принять
                // изменение разметки за конец истории.
                if (!orders || !next) {
                    const api = await fetchOrderlistFromApi(url, tabName, signal);
                    if (api) {
                        orders = orders || api.orders;
                        next = next || api.next;
                    }
                }
                if (orders) return { orders, next, html };
                if (/captcha|antibot|challenge|доступ ограничен|не робот/i.test(html)) {
                    return { error: 'Ozon запросил проверку (капча)', blocked: true };
                }
                error = 'на странице нет списка заказов';
            } catch(e) {
                if (e.name === 'AbortError') return { error: 'остановлено' };
                error = e.name === 'TimeoutError' ? 'таймаут' : (e.message || 'ошибка сети');
            }
        }
        return { error };
    }

    // Загрузить заказы вкладки («active» | «archive»), листая до конца или до даты from.
    // options: { from, maxPages, signal, onProgress({ count, oldest }), pauseMs, now }.
    // Возвращает { orders, pages, reason, error }, где reason:
    //   'end' — пагинация закончилась; 'date' — дошли до from; 'limit' — maxPages;
    //   'stopped' — остановил пользователь; 'blocked' | 'error' — загрузка прервана.
    async function fetchOrdersFromTab(tabName, options) {
        const { from = null, maxPages = 3000, signal, onProgress, pauseMs = 700, now } = options || {};
        const collected = [];
        const seenUrls = new Set();
        const seenCards = new Set();
        const ctx = {};
        let oldestTs = null;
        let olderPages = 0;
        let pages = 0;
        let url = `/my/orderlist?selectedTab=${encodeURIComponent(tabName)}`;
        const done = (reason, error) => ({ orders: collected, pages, reason, error: error || '' });

        while (url) {
            if (signal && signal.aborted) return done('stopped');
            if (pages >= maxPages) return done('limit');
            if (seenUrls.has(url)) return done('error', 'Ozon повторно вернул ту же страницу');
            seenUrls.add(url);
            if (pages > 0) await sleepWithSignal(pauseMs * (1 + Math.random()), signal);

            const page = await loadOrderlistPage(url, tabName, signal);
            if (signal && signal.aborted && page.error) return done('stopped');
            if (page.error) {
                Diagnostics.logError('', `fetchOrdersFromTab[${tabName}]`, url, page.error);
                return done(page.blocked ? 'blocked' : 'error', page.error);
            }
            pages++;

            if (pages === 1 && Diagnostics.enabled) {
                // Сырой HTML первой страницы (файл локальный; первые 200 КБ)
                Diagnostics.snapshotRawData(`[archive:${tabName}]`, String(page.html).slice(0, 200000), null, null);
                Diagnostics.logSchemaNote(tabName, page.orders);
            }

            let parsed = parseOrdersV2JSON(page.orders);
            if (tabName === 'archive') resolveArchiveYears(parsed, ctx, now);

            // Страницы могут пересечься, если список сдвинулся во время загрузки.
            // Сравниваем только с ПРЕДЫДУЩИМИ страницами: внутри одной страницы
            // одинаковые карточки — это разные отправления одного заказа.
            const key = (o) => JSON.stringify([o.orderNumber, o._statusText,
                (o.items || []).map(it => [it.picture, it.name, it.price])]);
            parsed = parsed.filter(o => !seenCards.has(key(o)));
            parsed.forEach(o => seenCards.add(key(o)));
            collected.push(...parsed);
            Diagnostics.logParseResult('', `fetchOrdersFromTab[${tabName}].page${pages}`, url,
                `${parsed.length} заказов`);

            const dates = parsed.map(orderDoneDate).filter(Boolean).map(d => d.getTime());
            dates.forEach(ts => { if (oldestTs == null || ts < oldestTs) oldestTs = ts; });
            if (onProgress) onProgress({ count: collected.length, oldest: oldestTs == null ? null : new Date(oldestTs) });

            // Порядок в архиве не строго по дате получения, поэтому останавливаемся
            // после ДВУХ страниц подряд, где всё старше начала периода.
            if (from && dates.length > 0) {
                olderPages = dates.every(ts => ts < from.getTime()) ? olderPages + 1 : 0;
                if (olderPages >= 2) return done('date');
            }
            url = page.next;
        }
        return done('end');
    }

    // Загрузить архив («Завершённые») за период. Не бросает исключений.
    // Возвращает { orders, total, reason, error }.
    async function fetchArchiveOrders(range, options) {
        const r = range || buildOrdersRange(String(ORDERS_LAST_MONTH_DAYS));
        try {
            const res = await fetchOrdersFromTab('archive', { ...(options || {}), from: r.from });
            const orders = filterOrdersByRange(res.orders, r);
            // Помечаем заказы как архивные — для сверки годов и сводки.
            orders.forEach(o => { o._fromArchive = true; });
            Diagnostics.logParseResult('', 'fetchArchiveOrders',
                `archive (всего ${res.orders.length}, страниц ${res.pages}, остановка: ${res.reason}) → ${r.label}`,
                `${orders.length} заказов`);
            return { orders, total: res.orders.length, reason: res.reason, error: res.error };
        } catch(e) {
            Diagnostics.logError('', 'fetchArchiveOrders', '', e);
            return { orders: [], total: 0, reason: 'error', error: e.message || 'ошибка' };
        }
    }

// ============================================================
// СЕКЦИЯ: src/core/utils.js
// Источник: ozon-orders-copier.user.js — блок «1c. УТИЛИТЫ»,
//   escapeHtml (394–403), backoffDelay (452–455),
//   extractComposerAction (461–483), dedupeOrders (487–497),
//   safeCell (717–722).
// Зависимости: нет (чистые функции, DOM/GM не читают).
// Объявляет: escapeHtml, backoffDelay, extractComposerAction,
//   extractOrderNumber, dedupeOrders, safeCell, getPath, formatAmount.
// ============================================================

    // ============================================================
    // 1c. УТИЛИТЫ (escapeHtml, fetchWithTimeout, backoffDelay)
    // ============================================================
    // Экранирование HTML: защита от XSS при вставке произвольных строк
    // (orderNumber, названия товаров, цены из JSON) в innerHTML.
    function escapeHtml(str) {
        if (str == null) return '';
        return String(str)
            .replace(/&/g, '&' + 'amp;')
            .replace(/</g, '&' + 'lt;')
            .replace(/>/g, '&' + 'gt;')
            .replace(/"/g, '&' + 'quot;')
            .replace(/'/g, '&' + '#39;')
            .replace(/`/g, '&' + '#96;');
    }

    // Экспоненциальная задержка между retry: 500/1000/2000/4000/5000 (cap) + джиттер ≤ 200 мс.
    function backoffDelay(attempt) {
        const base = Math.min(500 * Math.pow(2, attempt), 5000);
        return base + Math.random() * 200;
    }

    // Пауза, которую прерывает signal. Не бросает исключение.
    function sleepWithSignal(ms, signal) {
        return new Promise(resolve => {
            if (signal && signal.aborted) return resolve();
            const done = () => {
                clearTimeout(timer);
                if (signal) signal.removeEventListener('abort', done);
                resolve();
            };
            const timer = setTimeout(done, ms);
            if (signal) signal.addEventListener('abort', done, { once: true });
        });
    }

    // Чистое извлечение номера заказа из COMPOSER_ACTION-ссылки (base64 data-параметр).
    // Возвращает номер вида "58957649-0583" (общий префикс postings[0]) или null.
    // Устойчив к URL-кодированию (%3D, %2B) и символу «+» — легальному символу base64.
    // Никогда не бросает исключение: при битом base64/JSON возвращает null.
    function extractComposerAction(url) {
        if (!url) return null;
        const s = String(url);
        const dm = s.match(/[?&]data=([A-Za-z0-9_\-=%+]+)/);
        if (!dm) return null;
        let b64 = dm[1];
        try {
            b64 = decodeURIComponent(b64).replace(/ /g, '+');
        } catch(e) {
            return null;
        }
        try {
            const parsed = JSON.parse(atob(b64));
            const postings = parsed?.postings;
            if (Array.isArray(postings) && postings.length > 0) {
                const m2 = String(postings[0]).match(/^(\d+-\d+)/);
                if (m2) return m2[1];
            }
        } catch(e) {
            return null;
        }
        return null;
    }

    // Чистое извлечение номера заказа из ссылки/строки.
    // Поддерживает ОБА формата Ozon:
    //   - новый (с 26.11.2026):  …/my/orderdetails/?orderNumber=58957649-0617&selectedTab=active
    //   - старый:                …/my/orderdetails/?order=58957649-0583
    // Возвращает «XXXXXXXX-XXXX» (или полный номер отправления «XXXXXXXX-XXXX-N»
    // при composition), либо '' если номер не найден. Никогда не бросает исключение.
    // ВАЖНО: проверяем orderNumber ПЕРЕД order=, иначе «orderNumber=…» даст ложное
    // совпадение по подстроке «order=» (regex order= не матчит «orderNumber=»
    // из-за 'N', поэтому порядок не критичен, но так безопаснее и читаемее).
    function extractOrderNumber(input) {
        if (!input) return '';
        const s = String(input);
        // Новый формат: orderNumber=XXXXXXXX-XXXX (возможно & selectedTab=…)
        let m = s.match(/[?&]orderNumber=(\d{5,}(?:-\d+)*)/);
        if (m) return m[1];
        // Старый формат: ?order=XXXXXXXX-XXXX
        m = s.match(/[?&]order=(\d{5,}(?:-\d+)*)/);
        if (m) return m[1];
        return '';
    }

    // Объединение отправлений одного заказа по orderNumber.
    // Ozon показывает составной заказ НЕСКОЛЬКИМИ карточками (по одной на
    // отправление): у них одинаковый orderNumber, но разные товары, суммы,
    // окна доставки и СТАТУСЫ ОПЛАТЫ (например 486 ₽ — «Не оплачен», а
    // 1186 ₽ и 849 ₽ — «Оплачен» в одном заказе).
    // Раньше дубли просто отбрасывались (оставляли первое отправление), из-за
    // чего терялись товары и статусы оплаты остальных отправлений.
    // Теперь склеиваем: items и jsonPayment объединяются, суммы суммируются,
    // первые непустые order-level поля (адрес/дата) сохраняются.
    // НЕ мутирует исходный массив — возвращает новый.
    function dedupeOrders(orders) {
        const byNumber = new Map();
        const result = [];
        for (const o of orders || []) {
            if (!o) continue;
            if (!o.orderNumber) {
                // Заказ без номера (аномалия) — не с чем объединять, оставляем как есть
                result.push(o);
                continue;
            }
            const key = o.orderNumber;
            if (!byNumber.has(key)) {
                // Первое отправление: делаем копию (не мутируем вход)
                const copy = { ...o };
                copy.items = Array.isArray(o.items) ? o.items.slice() : [];
                if (Array.isArray(o.jsonPayment)) copy.jsonPayment = o.jsonPayment.slice();
                byNumber.set(key, copy);
                result.push(copy);
                continue;
            }
            // Последующие отправления того же заказа — ВЛИВАЕМ в аккумулятор
            const acc = byNumber.get(key);
            if (Array.isArray(o.items) && o.items.length > 0) {
                acc.items = (acc.items || []).concat(o.items);
            }
            if (Array.isArray(o.jsonPayment) && o.jsonPayment.length > 0) {
                acc.jsonPayment = (acc.jsonPayment || []).concat(o.jsonPayment);
            }
            // Сумма отправлений — складываем (используется как fallback при сбое fetch)
            const sum = (a, b) => {
                const x = parseFloat(String(a == null ? '' : a).replace(',', '.'));
                const y = parseFloat(String(b == null ? '' : b).replace(',', '.'));
                if (isNaN(y)) return a || '';
                if (isNaN(x)) return b || '';
                return formatAmount(x + y);
            };
            if (o.fallbackAmount) {
                acc.fallbackAmount = sum(acc.fallbackAmount, o.fallbackAmount);
            }
            // Первые непустые order-level поля (адрес ПВЗ, дата заказа) сохраняем
            if (!acc.pickupPoint && o.pickupPoint) acc.pickupPoint = o.pickupPoint;
            if (!acc.date && o.date) acc.date = o.date;
            if (!acc.cardDeliveryDate && o.cardDeliveryDate) acc.cardDeliveryDate = o.cardDeliveryDate;
            // deliveryStatus: оставляем статус первого отправления, но если оно
            // отменено, а есть живое — берём живое (чтобы заказ не «покраснел»).
            if (acc.deliveryStatus === '❌ Отменён' && o.deliveryStatus && o.deliveryStatus !== '❌ Отменён') {
                acc.deliveryStatus = o.deliveryStatus;
            }
            // _na (диагностика): объединяем как множество
            if (Array.isArray(o._na)) {
                const set = new Set((acc._na || []).concat(o._na));
                acc._na = [...set];
            }
        }
        // Перенумеровать productIdx в jsonPayment по фактическому порядку товаров,
        // чтобы fallback-маппинг по индексу не «склеивал» разные отправления
        // (после объединения у всех записей был productIdx = 0).
        for (const o of result) {
            if (Array.isArray(o.jsonPayment) && o.items && o.items.length) {
                o.jsonPayment.forEach((jp, i) => {
                    if (i < o.items.length) jp.productIdx = i;
                });
            }
            // Пересчитать order-level статус оплаты по объединённым товарам.
            // Если статусы разные (смешанная оплата) — не угадываем, оставляем пусто
            // (как в parseOrdersV2JSON); конкретика остаётся в item.paymentStatus.
            const pays = new Set((o.items || []).map(it => it.paymentStatus).filter(Boolean));
            if (pays.size === 1) o.paymentStatus = [...pays][0];
            else if (pays.size > 1) o.paymentStatus = '';
        }
        return result;
    }

    // Защита от формульной инъекции: строка, начинающаяся с = + - @,
    // при вставке в TSV/XLSX интерпретируется Excel как формула.
    // Префикс-апостроф делает значение безопасным текстом (в Excel
    // апостроф в начале ячейки не отображается). Числа не трогаем —
    // они не начинаются с =+-@, пустые значения возвращаем как есть.
    function safeCell(value) {
        if (value == null) return '';
        const s = String(value);
        if (s === '') return '';
        return /^[=+\-@]/.test(s) ? "'" + s : s;
    }

    // Безопасный доступ по пути 'a.b.c' и 'a.b[0].c'. Если путь не найден —
    // возвращает fallback. НЕ логирует и НЕ бросает исключений (чистая).
    function getPath(obj, path, fallback) {
        const parts = String(path).split('.');
        let cur = obj;
        for (const p of parts) {
            const m = p.match(/^(\w+)\[(\d+)\]$/);   // сегмент с индексом: price[0]
            if (m) {
                const key = m[1], idx = +m[2];
                if (cur == null || typeof cur !== 'object' || !(key in cur)
                    || !Array.isArray(cur[key]) || !(idx in cur[key])) return fallback;
                cur = cur[key][idx];
            } else {
                if (cur == null || typeof cur !== 'object' || !(p in cur)) return fallback;
                cur = cur[p];
            }
        }
        return cur === undefined ? fallback : cur;
    }

    // Число → строка суммы: целые без дробной части, дробные — с запятой.
    function formatAmount(num) {
        return num % 1 === 0 ? String(num) : num.toFixed(2).replace('.', ',');
    }

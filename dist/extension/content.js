// ================================================================
// Ozon Order Copier — Chrome Extension (Manifest V3)
// Портировано из Tampermonkey-скрипта v9.15
// ExcelJS загружается через manifest.json → content_scripts.js
// ================================================================

// ============================================================
// ПЛАТФОРМЕННАЯ ОБЁРТКА: Chrome Extension (content script)
// Источник: extension/content.js
//   - верхний комментарий-заголовок (строки 1–5) — без изменений;
//   - открытие IIFE + 'use strict' (строки 7–8);
//   - секция «1. СТИЛИ» (строки 10–252) — STYLE_CSS + инжекция <style>;
//   - copyToClipboard (строки 2379–2399) — navigator.clipboard + fallback.
// Секции 1b (Diagnostics) и 1c (утилиты) НЕ перенесены — они уже в ядре
// (src/core/). IIFE НЕ закрывается (закроет build этапа 3).
// Зависимости: navigator.clipboard, document; ExcelJS — через lib/exceljs.min.js
//   (manifest.json → content_scripts.js), используется только в ядре/UI.
// Объявляет: copyToClipboard (navigator-версия); добавляет стили в DOM.
// ============================================================

(function() {
    'use strict';

    // ============================================================
    // 1. СТИЛИ
    // ============================================================
    const STYLE_CSS = `
        .ozon-copy-btn {
            position: fixed !important;
            bottom: 24px !important;
            right: 24px !important;
            z-index: 999999 !important;
            padding: 14px 24px !important;
            background: #005bff !important;
            color: #fff !important;
            border: none !important;
            border-radius: 12px !important;
            font-size: 16px !important;
            font-weight: 600 !important;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
            cursor: pointer !important;
            box-shadow: 0 4px 20px rgba(0, 91, 255, 0.4) !important;
            transition: all 0.2s ease !important;
            display: flex !important;
            align-items: center !important;
            gap: 10px !important;
            white-space: nowrap !important;
        }
        .ozon-copy-btn:hover {
            background: #004ed9 !important;
            box-shadow: 0 6px 24px rgba(0, 91, 255, 0.55) !important;
            transform: translateY(-2px) !important;
        }
        .ozon-copy-btn:active {
            transform: translateY(0) !important;
        }
        .ozon-copy-btn--loading {
            opacity: 0.7 !important;
            pointer-events: none !important;
        }
        .ozon-copy-btn--success {
            background: #0ab463 !important;
            box-shadow: 0 4px 20px rgba(10, 180, 99, 0.4) !important;
        }
        .ozon-copy-btn--error {
            background: #f44336 !important;
            box-shadow: 0 4px 20px rgba(244, 67, 54, 0.4) !important;
        }
        .ozon-xlsx-btn {
            position: fixed !important;
            bottom: 84px !important;
            right: 24px !important;
            z-index: 999999 !important;
            padding: 14px 24px !important;
            background: #0ab463 !important;
            color: #fff !important;
            border: none !important;
            border-radius: 12px !important;
            font-size: 16px !important;
            font-weight: 600 !important;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
            cursor: pointer !important;
            box-shadow: 0 4px 20px rgba(10, 180, 99, 0.4) !important;
            transition: all 0.2s ease !important;
            display: flex !important;
            align-items: center !important;
            gap: 10px !important;
            white-space: nowrap !important;
        }
        .ozon-xlsx-btn:hover {
            background: #089e53 !important;
            box-shadow: 0 6px 24px rgba(10, 180, 99, 0.55) !important;
            transform: translateY(-2px) !important;
        }
        .ozon-xlsx-btn:active {
            transform: translateY(0) !important;
        }
        .ozon-copy-toast {
            position: fixed !important;
            bottom: 24px !important;
            left: 24px !important;
            z-index: 1000000 !important;
            padding: 12px 20px !important;
            border-radius: 10px !important;
            font-size: 14px !important;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
            opacity: 0 !important;
            transform: translateY(10px) !important;
            transition: all 0.3s ease !important;
            pointer-events: none !important;
        }
        .ozon-copy-toast--show {
            opacity: 1 !important;
            transform: translateY(0) !important;
            pointer-events: auto !important;
        }
        .ozon-copy-toast--success {
            background: #e8f5e9 !important;
            color: #2e7d32 !important;
            border: 1px solid #a5d6a7 !important;
        }
        .ozon-copy-toast--error {
            background: #fbe9e7 !important;
            color: #c62828 !important;
            border: 1px solid #ef9a9a !important;
        }
        .ozon-copy-counter {
            position: fixed !important;
            bottom: 80px !important;
            left: 24px !important;
            right: auto !important;
            z-index: 999998 !important;
            background: #fff !important;
            border-radius: 12px !important;
            padding: 16px 20px !important;
            box-shadow: 0 4px 20px rgba(0,0,0,0.15) !important;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
            font-size: 14px !important;
            min-width: 280px !important;
            max-height: 400px !important;
            overflow-y: auto !important;
            opacity: 0 !important;
            transform: translateY(10px) !important;
            transition: all 0.3s ease !important;
        }
        .ozon-copy-counter--show {
            opacity: 1 !important;
            transform: translateY(0) !important;
        }
        .ozon-copy-counter table {
            border-collapse: collapse !important;
            width: 100% !important;
            font-size: 13px !important;
        }
        .ozon-copy-counter td {
            padding: 2px 6px !important;
            border-bottom: 1px solid #f0f0f0 !important;
            vertical-align: top !important;
        }
        .ozon-copy-counter td:last-child {
            text-align: right !important;
            font-weight: 600 !important;
            white-space: nowrap !important;
        }
        .ozon-copy-counter .summary {
            font-weight: 700 !important;
            padding-top: 8px !important;
            border-top: 2px solid #005bff !important;
        }
        .ozon-copy-counter .product-name {
            color: #666 !important;
            font-size: 11px !important;
            display: block !important;
            max-width: 180px !important;
            overflow: hidden !important;
            text-overflow: ellipsis !important;
            white-space: nowrap !important;
        }
        .ozon-copy-progress {
            position: fixed !important;
            bottom: 80px !important;
            left: 24px !important;
            right: auto !important;
            z-index: 999998 !important;
            background: #fff !important;
            border-radius: 12px !important;
            padding: 16px 24px !important;
            box-shadow: 0 4px 20px rgba(0,0,0,0.15) !important;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
            font-size: 14px !important;
            color: #333 !important;
            display: flex !important;
            align-items: center !important;
            gap: 12px !important;
        }
        .ozon-copy-progress .spinner {
            width: 20px;
            height: 20px;
            border: 3px solid #e0e0e0;
            border-top-color: #005bff;
            border-radius: 50%;
            animation: ozon-spin 0.8s linear infinite;
        }
        @keyframes ozon-spin {
            to { transform: rotate(360deg); }
        }

        /* На узких экранах — предпросмотр и прогресс над кнопками, иначе перекрываются */
        @media (max-width: 700px) {
            .ozon-copy-counter,
            .ozon-copy-progress {
                left: 24px !important;
                right: 24px !important;
                bottom: 350px !important;
                min-width: auto !important;
                max-width: none !important;
            }
        }
        .ozon-diag-btn {
            position: fixed !important;
            bottom: 144px !important;
            right: 24px !important;
            z-index: 999999 !important;
            padding: 14px 24px !important;
            background: #6b46c1 !important;
            color: #fff !important;
            border: none !important;
            border-radius: 12px !important;
            font-size: 16px !important;
            font-weight: 600 !important;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
            cursor: pointer !important;
            box-shadow: 0 4px 20px rgba(107, 70, 193, 0.4) !important;
            transition: all 0.2s ease !important;
            display: flex !important;
            align-items: center !important;
            gap: 10px !important;
            white-space: nowrap !important;
        }
        .ozon-diag-btn:hover {
            background: #5a3aa8 !important;
            box-shadow: 0 6px 24px rgba(107, 70, 193, 0.55) !important;
            transform: translateY(-2px) !important;
        }
        .ozon-diag-btn:active {
            transform: translateY(0) !important;
        }
        .ozon-diag-btn--loading {
            opacity: 0.7 !important;
            pointer-events: none !important;
        }
        .ozon-diag-btn--success {
            background: #0ab463 !important;
            box-shadow: 0 4px 20px rgba(10, 180, 99, 0.4) !important;
        }
        .ozon-diag-btn--error {
            background: #f44336 !important;
            box-shadow: 0 4px 20px rgba(244, 67, 54, 0.4) !important;
        }
    `;
    // В Node (node --test) document отсутствует — стили не добавляем.
    if (typeof document !== 'undefined') {
        const styleEl = document.createElement('style');
        styleEl.textContent = STYLE_CSS;
        document.head.appendChild(styleEl);
    }

    // ============================================================
    // 11. КОПИРОВАНИЕ
    // ============================================================
    async function copyToClipboard(text) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch(e) {
            // Fallback для случаев, когда clipboard API недоступен
            try {
                const ta = document.createElement('textarea');
                ta.value = text;
                ta.style.position = 'fixed';
                ta.style.left = '-9999px';
                document.body.appendChild(ta);
                ta.select();
                const copied = document.execCommand('copy');
                document.body.removeChild(ta);
                return copied;
            } catch(e2) {
                return false;
            }
        }
    }
// ============================================================
// СЕКЦИЯ: src/core/constants.js
// Источник: ozon-orders-copier.user.js, строки 266–266.
// Зависимости: нет.
// Объявляет: SCRIPT_VERSION.
// ============================================================
// ВАЖНО (результат ревизии всех const уровня секций в монолите):
//   - SCRIPT_VERSION — перенесена сюда;
//   - Diagnostics (стр. 267) — секция diagnostics, НЕ переносится в этой подзадаче;
//   - MONTHS_RU / MONTHS_RU_NAMES (стр. 727–733) — словари дат, перенесены
//     в src/core/dates.js (там же, где объявлены, и используются только там).
// Отдельных словарей статусов/статусов оплаты/цен как const в монолите НЕТ —
// карты встроены прямо в функции (normalizeStatus, pickBestPaymentStatus и др.)
// и переносятся вместе с ними без изменений.

    const SCRIPT_VERSION = '9.44';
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
// ============================================================
// СЕКЦИЯ: src/core/net.js
// Источник: ozon-orders-copier.user.js — блок «1c. УТИЛИТЫ»:
//   fetchWithTimeout (411–449), detectImageType (506–541).
// Зависимости: нет (использует глобальный fetch/AbortController,
//   DOM/window/GM_* не читает).
// Объявляет: fetchWithTimeout, detectImageType.
// ============================================================

    // fetch с реальным таймаутом:
    //   - внутренний AbortController + setTimeout(abort(new DOMException('timeout','TimeoutError')), ms);
    //   - внешний signal слушаем через addEventListener('abort') → controller.abort() (приходит AbortError);
    //   - clearTimeout по завершении (в finally);
    //   - чтение тела (text/arrayBuffer/json/blob) тоже под таймаутом (зависшее тело не отменяется самим abort fetch).
    // Семантика: TimeoutError — НЕ тихий (retry в fetchOrderDetails), AbortError — внешняя отмена (тихий возврат).
    async function fetchWithTimeout(url, options) {
        const { ms = 30000, signal, ...rest } = options || {};
        const controller = new AbortController();
        let timer = null;
        const onAbort = () => controller.abort();
        if (signal) {
            if (signal.aborted) controller.abort();
            else signal.addEventListener('abort', onAbort, { once: true });
        }
        const armTimer = () => {
            if (timer) clearTimeout(timer);
            timer = setTimeout(() => {
                controller.abort(new DOMException('timeout', 'TimeoutError'));
            }, ms);
        };
        const clearTimer = () => {
            if (timer) { clearTimeout(timer); timer = null; }
        };
        try {
            armTimer();
            const resp = await fetch(url, { ...rest, signal: controller.signal });
            // Оборачиваем чтение тела тем же таймаутом.
            const wrapBodyRead = (fn) => (...args) => {
                armTimer();
                return fn(...args).finally(clearTimer);
            };
            resp.text = wrapBodyRead(resp.text.bind(resp));
            resp.arrayBuffer = wrapBodyRead(resp.arrayBuffer.bind(resp));
            resp.json = wrapBodyRead(resp.json.bind(resp));
            resp.blob = wrapBodyRead(resp.blob.bind(resp));
            clearTimer();
            return resp;
        } catch(e) {
            clearTimer();
            throw e;
        } finally {
            if (signal) signal.removeEventListener('abort', onAbort);
        }
    }

    // Определение типа изображения (расширения для ExcelJS) по приоритету:
    //   1. Магические байты данных (самый надёжный источник — фактические данные):
    //      PNG 89 50 4E 47, JPEG FF D8 FF, GIF 47 49 46 38,
    //      WebP 52 49 46 46 … 57 45 42 50 (RIFF…WEBP), BMP 42 4D;
    //   2. Content-Type из заголовка ответа (resp.headers.get('content-type'));
    //   3. URL (url.includes('.png') и т.п.) — ТОЛЬКО если заголовок отсутствует.
    // Возвращает расширение: 'png' | 'jpeg' | 'gif' | 'webp' | 'bmp' | 'jpeg' (по умолчанию).
    function detectImageType(bytes, url, contentType) {
        const b = bytes && bytes.length ? new Uint8Array(bytes) : null;
        if (b && b.length >= 4) {
            // PNG: 89 50 4E 47
            if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return 'png';
            // GIF: 47 49 46 38
            if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return 'gif';
            // BMP: 42 4D
            if (b[0] === 0x42 && b[1] === 0x4D) return 'bmp';
        }
        if (b && b.length >= 3) {
            // JPEG: FF D8 FF
            if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'jpeg';
        }
        if (b && b.length >= 12) {
            // WebP: RIFF(52 49 46 46) .... WEBP(57 45 42 50)
            if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
                b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'webp';
        }
        // Content-Type из заголовка ответа
        const ct = String(contentType || '').toLowerCase();
        if (ct) {
            if (ct.includes('png')) return 'png';
            if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpeg';
            if (ct.includes('gif')) return 'gif';
            if (ct.includes('webp')) return 'webp';
            if (ct.includes('bmp')) return 'bmp';
        }
        // Fallback на URL — только если Content-Type отсутствует
        const u = String(url || '').toLowerCase();
        if (u.includes('.png')) return 'png';
        if (u.includes('.webp')) return 'webp';
        if (u.includes('.gif')) return 'gif';
        if (u.includes('.bmp')) return 'bmp';
        return 'jpeg';
    }
// ============================================================
// СЕКЦИЯ: src/core/dates.js
// Источник: ozon-orders-copier.user.js — блок «3. ПАРСИНГ РУССКОЙ ДАТЫ»
//   и «4b. ПАРСИНГ ДАТЫ ДОСТАВКИ»:
//   MONTHS_RU / MONTHS_RU_NAMES (727–733), yearForOrderMonth (737–743),
//   yearForDeliveryMonth (751–762), formatDateParts (764–770),
//   parseRussianDate (772–782), parseDeliveryDate (795–861).
// Зависимости: Diagnostics (только для logParseResult в диагностических
//   ветках parseRussianDate/parseDeliveryDate; объявлен в секции diagnostics).
// Объявляет: MONTHS_RU, MONTHS_RU_NAMES, yearForOrderMonth,
//   yearForDeliveryMonth, formatDateParts, parseRussianDate, parseDeliveryDate.
// ============================================================

    // ============================================================
    // 3. ПАРСИНГ РУССКОЙ ДАТЫ
    // ============================================================
    const MONTHS_RU = {
        'января': '01', 'февраля': '02', 'марта': '03',
        'апреля': '04', 'мая': '05', 'июня': '06',
        'июля': '07', 'августа': '08', 'сентября': '09',
        'октября': '10', 'ноября': '11', 'декабря': '12'
    };
    const MONTHS_RU_NAMES = Object.keys(MONTHS_RU).join('|');

    // Необязательный год после месяца: «6 июля 2019», «6 июля 2019 г.».
    // Не принимаем за год сумму или количество: «6 июля 2050 ₽».
    const YEAR_RU_OPT = '(?:\\s+(20\\d{2})(?!\\d|\\s*₽|\\s*шт))?';

    // Есть ли в тексте дата, год которой не нужно угадывать.
    function hasExplicitYear(text) {
        return new RegExp(`\\d{1,2}\\s+(?:${MONTHS_RU_NAMES})\\s+20\\d{2}(?!\\d|\\s*₽|\\s*шт)`, 'i')
            .test(String(text || '').replace(/\u00a0/g, ' '));
    }

    // Год ДАТЫ ЗАКАЗА: «Получен 6 декабря» в январе → прошлый год.
    // Заказ не может быть из будущего: месяц > текущего → год − 1.
    function yearForOrderMonth(monthNum) {
        const now = new Date();
        const m = +monthNum; // monthNum приходит строкой '01'..'12' — приводим явно
        let year = now.getFullYear();
        if (m > now.getMonth() + 1) year -= 1;
        return year;
    }

    // Год ДАТЫ ДОСТАВКИ (контекстный, Вариант C — согласовано 31.07.2026):
    //   1. Прошедшие события («Получен …», «хранится до …») — месяц БУДУЩЕГО
    //      относительно текущего → год − 1 (например «Получен 29 июля» в январе → 2025);
    //   2. Ожидаемые события («Ожидаем …», «Ожидаемая дата …») — месяц ПРОШЛОГО
    //      относительно текущего → год + 1 (например «Ожидаем 15 января» в декабре → 2027);
    //   3. Иначе — текущий год.
    function yearForDeliveryMonth(monthNum, statusText) {
        const now = new Date();
        const m = +monthNum;
        const cur = now.getMonth() + 1;
        let year = now.getFullYear();
        const s = String(statusText || '').toLowerCase();
        const isPast = /получен|хранится|получите|^до(?=\s)/i.test(s);
        const isFuture = /ожидаем|ожидаемая|ожидается/i.test(s);
        if (isPast && m > cur) year -= 1;
        else if (isFuture && m < cur) year += 1;
        return year;
    }

    function formatDateParts(day, monthName, explicitYear) {
        const month = MONTHS_RU[String(monthName).toLowerCase()] || '';
        if (!month) return '';
        const d = String(day).padStart(2, '0');
        const year = explicitYear || yearForOrderMonth(month);
        return `${d}.${month}.${year}`;
    }

    function parseRussianDate(text) {
        if (!text) return '';
        // Только явная дата в статусе вида "Получен 6 июля" / "6 июля" —
        // НЕ использовать для всего текста карточки (там «хранится до…»).
        const m = text.match(new RegExp(
            `(\\d{1,2})\\s+(${MONTHS_RU_NAMES})${YEAR_RU_OPT}`,
            'i'
        ));
        if (m) return formatDateParts(m[1], m[2], m[3]);
        return '';
    }

    // ============================================================
    // 4b. ПАРСИНГ ДАТЫ ДОСТАВКИ
    // ============================================================
    // Поддерживает:
    // - "до 27 июля включительно" / "хранится до 28 июля"
    // - "Ожидаемая дата: 15 июля"
    // - "Ожидаем 15 июля, среда" / "Ожидаем15 июля" (orderlist «В пути»)
    // - "Ожидаемая дата: с 17 до 18 июля"
    // - "Доставка в пункт выдачи 17 - 18 июля"
    // - "17–18 июля" / "17 - 18 июля"
    // Диапазон возвращаем как "17–18.07.2026"
    function parseDeliveryDate(text) {
        if (!text) return '';
        // Сохраняем возможность «Ожидаем15» без пробела
        let src = String(text).replace(/\u00a0/g, ' ').trim();
        // «Ожидаем15 июля» → «Ожидаем 15 июля»
        src = src.replace(/(ожидаем)(\d)/gi, '$1 $2');
        src = src.replace(/\s+/g, ' ').trim();
        if (!src) return '';

        // Год доставки — контекстный (Вариант C): маркеры прошлого/будущего в statusText.
        // statusText = ИСХОДНЫЙ текст (text), а не нормализованный src.
        const fmt = (day, monthName, explicitYear) => {
            const month = MONTHS_RU[String(monthName).toLowerCase()] || '';
            if (!month) return '';
            const d = String(day).padStart(2, '0');
            const year = explicitYear || yearForDeliveryMonth(month, text);
            return `${d}.${month}.${year}`;
        };
        const fmtDate = (dt) => {
            const d = String(dt.getDate()).padStart(2, '0');
            const mo = String(dt.getMonth() + 1).padStart(2, '0');
            return `${d}.${mo}.${dt.getFullYear()}`;
        };

        // Относительные дни (схема orderlist 27.11.2026):
        //   «Доставим завтра»  → завтрашняя дата;
        //   «Сегодня с 10:00 до 22:00» (готов к выдаче) → сегодняшняя дата.
        if (/(^|[^а-яё])сегодня/i.test(src)) return fmtDate(new Date());
        if (/(^|[^а-яё])завтра/i.test(src)) {
            const t = new Date();
            t.setDate(t.getDate() + 1);
            return fmtDate(t);
        }

        // Диапазон: "с 17 до 18 июля" / "17 - 18 июля" / "17–18 июля"
        let m = src.match(new RegExp(
            `(?:с\\s+)?(\\d{1,2})\\s*(?:[-–—]|до)\\s*(\\d{1,2})\\s+(${MONTHS_RU_NAMES})${YEAR_RU_OPT}`,
            'i'
        ));
        if (m) {
            const month = MONTHS_RU[m[3].toLowerCase()] || '01';
            const year = m[4] || yearForDeliveryMonth(month, text);
            const d1 = String(m[1]).padStart(2, '0');
            const d2 = String(m[2]).padStart(2, '0');
            if (d1 === d2) return `${d1}.${month}.${year}`;
            return `${d1}–${d2}.${month}.${year}`;
        }

        // "Ожидаем 15 июля, среда" / "Ожидаем15 июля" (после нормализации)
        m = src.match(new RegExp(
            `ожидаем\\s*(\\d{1,2})\\s+(${MONTHS_RU_NAMES})${YEAR_RU_OPT}`,
            'i'
        ));
        if (m) return fmt(m[1], m[2], m[3]);

        // "Ожидаемая дата: 15 июля"
        m = src.match(new RegExp(
            `ожидаемая\\s+дата[:\\s]+(\\d{1,2})\\s+(${MONTHS_RU_NAMES})${YEAR_RU_OPT}`,
            'i'
        ));
        if (m) return fmt(m[1], m[2], m[3]);

        // "до 27 июля включительно" / "до 27 июля"
        m = src.match(new RegExp(
            `до\\s+(\\d{1,2})\\s+(${MONTHS_RU_NAMES})${YEAR_RU_OPT}`,
            'i'
        ));
        if (m) return fmt(m[1], m[2], m[3]);

        // "15 июля" / "15 июля, среда" в контексте доставки
        if (/доставк|ожида|пункт|хран/i.test(src)) {
            m = src.match(new RegExp(
                `(\\d{1,2})\\s+(${MONTHS_RU_NAMES})${YEAR_RU_OPT}(?:\\s*,\\s*[а-яa-z]+)?`,
                'i'
            ));
            if (m) return fmt(m[1], m[2], m[3]);
        }

        // Диагностика: дата доставки не распознана — логируем сырой текст
        Diagnostics.logParseResult('', 'parseDeliveryDate', 'regex chain (диапазон/ожидаем/до/контекст)', src);
        return '';
    }
// ============================================================
// СЕКЦИЯ: src/core/statuses.js
// Источник: ozon-orders-copier.user.js — блок «2. СТАТУСЫ»:
//   normalizeStatus (546–599), normalizePaymentStatus (602–621),
//   collectPaymentStatuses (624–642), pickBestPaymentStatus (644–659),
//   extractPaymentStatusFromAny (661–665), extractProductPaymentStatus (667–704),
//   mergePaymentStatus (707–710).
// Зависимости: Diagnostics (только logParseResult в диагностической
//   ветке normalizeStatus; объявлен в секции diagnostics).
// Объявляет: normalizeStatus, normalizePaymentStatus, collectPaymentStatuses,
//   pickBestPaymentStatus, extractPaymentStatusFromAny,
//   extractProductPaymentStatus, mergePaymentStatus.
// ============================================================

    // ============================================================
    // 2. СТАТУСЫ
    // ============================================================
    function normalizeStatus(text) {
        if (!text) return '';
        const raw = text.trim();
        const t = raw.toLowerCase().replace(/\s+/g, ' ');
        const map = {
            'оплачен': '✅ Оплачен',
            'оплачено': '✅ Оплачен',
            'не оплачен': '❌ Не оплачен',
            'не оплачено': '❌ Не оплачен',
            'к оплате при получении': '⏳ При получении',
            'к оплате': '⏳ При получении',
            'ожидает': '⏳ Ожидает оплаты',
            'ожидает оплаты': '⏳ Ожидает оплаты',
            'частично': '🟡 Частично оплачен',
            'частично оплачен': '🟡 Частично оплачен',
            'возврат': '🔄 Возврат',
            'доставлен': '✅ Доставлен',
            'доставлено': '✅ Доставлен',
            'получен': '✅ Доставлен',
            'получено': '✅ Доставлен',
            'можно забирать': '📦 Готов к выдаче',
            'в пути': '🚚 В пути',
            'передан': '🚚 Передан в доставку',
            'передан в доставку': '🚚 Передан в доставку',
            'передаётся в доставку': '🚚 Передаётся в доставку',
            'передается в доставку': '🚚 Передаётся в доставку',
            'передаётся': '🚚 Передаётся в доставку',
            'передается': '🚚 Передаётся в доставку',
            'собирается': '📦 Собирается',
            'собираем': '📦 Собирается',
            'обрабатывается': '📦 Обрабатывается',
            'отменён': '❌ Отменён',
            'отменен': '❌ Отменён',
            'отменено': '❌ Отменён',
        };
        if (map[t]) return map[t];

        // Частичные вхождения (плашки, title, длинные фразы)
        if (/(^|\s)не\s+оплачен/i.test(t) || t.includes('неоплачен')) return '❌ Не оплачен';
        if (t.includes('к оплате')) return '⏳ При получении';
        if (/(частично).*(оплач)/i.test(t)) return '🟡 Частично оплачен';
        if (/(^|\s)оплачен/i.test(t) && !t.includes('не оплачен')) return '✅ Оплачен';

        if (t.includes('можно забирать')) return '📦 Готов к выдаче';
        if (t.includes('в пути')) return '🚚 В пути';
        if (t.includes('передаётся') || t.includes('передается')) return '🚚 Передаётся в доставку';
        if (t.includes('отмен')) return '❌ Отменён';
        if (t.includes('доставлен') || t.includes('получен')) return '✅ Доставлен';
        if (t.includes('собираем')) return '📦 Собирается';

        // Диагностика: статус не распознан — логируем сырой текст
        Diagnostics.logParseResult('', 'normalizeStatus', 'map[] + частичные вхождения', raw);
        return raw;
    }

    // Только статус оплаты (не путать с «2 шт» и прочим текстом карточки)
    function normalizePaymentStatus(text) {
        if (!text) return '';
        // Важно: сначала нормализуем «не\s*оплачен» и «НЕОПЛАЧЕН»
        const t = String(text)
            .toLowerCase()
            .replace(/\u00a0/g, ' ')
            .replace(/[^\S\r\n]+/g, ' ')
            .trim();
        if (!t) return '';

        // НЕ ОПЛАЧЕН / НЕОПЛАЧЕН / не_оплачен — до проверки «оплачен»
        if (/не\s*[-_]?\s*оплачен/i.test(t) || t.includes('неоплачен')) return '❌ Не оплачен';
        if (t.includes('к оплате')) return '⏳ При получении';
        if (t.includes('ожидает') && t.includes('оплат')) return '⏳ Ожидает оплаты';
        if (/(частично).*(оплач)/i.test(t)) return '🟡 Частично оплачен';
        if (t.includes('возврат') && t.includes('оплат')) return '🔄 Возврат';
        // Только явно «оплачен» без «не»
        if (/(^|[^а-яa-z])оплачен/i.test(t) && !/не\s*[-_]?\s*оплачен/i.test(t)) return '✅ Оплачен';
        return '';
    }

    // Собрать все статусы оплаты из произвольного значения; при смешанных — приоритет «Не оплачен»
    function collectPaymentStatuses(value, acc, depth) {
        if (value == null || depth > 6) return;
        if (!acc) return;
        if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
            const n = normalizePaymentStatus(String(value));
            if (n) acc.add(n);
            return;
        }
        if (Array.isArray(value)) {
            for (const item of value) collectPaymentStatuses(item, acc, depth + 1);
            return;
        }
        if (typeof value === 'object') {
            for (const key of Object.keys(value)) {
                if (/image|url|href|link|icon|svg|rgb|color|price|button|action|src/i.test(key)) continue;
                collectPaymentStatuses(value[key], acc, depth + 1);
            }
        }
    }

    function pickBestPaymentStatus(statuses) {
        if (!statuses || !statuses.size) return '';
        // Приоритет: не оплачен > к оплате > ожидает > частично > возврат > оплачен
        const order = [
            '❌ Не оплачен',
            '⏳ При получении',
            '⏳ Ожидает оплаты',
            '🟡 Частично оплачен',
            '🔄 Возврат',
            '✅ Оплачен'
        ];
        for (const s of order) {
            if (statuses.has(s)) return s;
        }
        return [...statuses][0] || '';
    }

    function extractPaymentStatusFromAny(value) {
        const acc = new Set();
        collectPaymentStatuses(value, acc, 0);
        return pickBestPaymentStatus(acc);
    }

    function extractProductPaymentStatus(product) {
        if (!product) return '';

        // Явные кандидаты вокруг фото/бейджа (приоритет над deep walk)
        const preferred = [
            product.picture?.badge,
            product.picture?.label,
            product.picture?.status,
            product.picture?.tag,
            product.picture?.tags,
            product.picture?.image?.badge,
            product.picture?.image?.label,
            product.badge,
            product.badges,
            product.label,
            product.labels,
            product.tag,
            product.tags,
            product.status,
            product.paymentStatus,
            product.payment,
            product.subtitle,
            product.captions,
            product.info,
            product.tile,
            product.footer
        ];

        const acc = new Set();
        for (const c of preferred) {
            collectPaymentStatuses(c, acc, 0);
        }
        const preferredHit = pickBestPaymentStatus(acc);
        if (preferredHit) return preferredHit;

        // Deep walk: если в product есть НЕ ОПЛАЧЕН — выбираем его, даже если где-то «оплачен»
        return extractPaymentStatusFromAny(product);
    }

    // Не перетирать item unpaid order-level paid
    function mergePaymentStatus(itemPay, orderPay) {
        if (itemPay) return itemPay;
        return orderPay || '';
    }
// ============================================================
// СЕКЦИЯ: src/core/prices.js
// Источник: ozon-orders-copier.user.js — блок «4. ПАРСИНГ ЦЕНЫ ИЗ data-state»:
//   parsePrice (866–873).
// Зависимости: нет (чистая функция).
// Объявляет: parsePrice.
// ============================================================

    // ============================================================
    // 4. ПАРСИНГ ЦЕНЫ ИЗ data-state
    // ============================================================
    function parsePrice(text) {
        if (!text) return '';
        // "1 102 ₽" → 1102, "8 573 ₽" → 8573
        const cleaned = text.replace(/[^\d,.]/g, '').replace(',', '.');
        const num = parseFloat(cleaned);
        if (isNaN(num)) return '';
        return formatAmount(num);
    }
// ============================================================
// СЕКЦИЯ: src/core/diagnostics.js
// Источник: ozon-orders-copier.user.js:
//   1) секция «1b. ДИАГНОСТИЧЕСКИЙ МОДУЛЬ» (строки 256–387): объект
//      Diagnostics (267–387);
//   2) секция «12b. ДИАГНОСТИЧЕСКИЙ ЭКСПОРТ В MARKDOWN» (строки 2886–3171):
//      buildDiagnosticsMarkdown (2906–3171).
// Зависимости: SCRIPT_VERSION (constants — объявлен раньше в скоупе);
//   Diagnostics читает window/navigator в методах getEnvironment()/
//   snapshotRawData/snapshotOrderDetails (рантайм, вызывается только из
//   обёрток на этапе 2); buildDiagnosticsMarkdown(env, deduped) — чистая по
//   сути (env передаётся параметром), использует SCRIPT_VERSION и Diagnostics
//   из того же скоупа.
// Платформа: window/navigator ТОЛЬКО в рантайм-методах Diagnostics;
// buildDiagnosticsMarkdown — чистый (env передаётся параметром).
// Объявляет: createParseResult, Diagnostics, buildDiagnosticsMarkdown.
// ============================================================
    // ============================================================
    // 1b. ДИАГНОСТИЧЕСКИЙ МОДУЛЬ
    // ============================================================
    // Включается только при нажатии кнопки «🔬 Диагностика».
    // Собирает:
    //   - errors[]:         заказ → этап → сырые данные → текст ошибки
    //   - rawSnapshots[]:   заказ → cardHTML, stateOrderList JSON, shipmentWidgets JSON
    //   - parseResults[]:   заказ → поле → ожидаемый путь → фактическое значение → OK/FAIL
    //   - imageLogs[]:      url → HTTP-статус → байты → результат вставки в Excel
    // ============================================================
    // ЧИСТАЯ функция: создаёт запись diff-отчёта со статусом OK / FAIL / N/A.
    // Экспортируется гардом и тестируется (E4). Diagnostics.logParseResult вызывает её.
    function createParseResult(orderNumber, field, expectedPath, actualValue, notApplicable) {
        return {
            timestamp: new Date().toISOString(),
            orderNumber: orderNumber || '',
            field: field || '',
            expectedPath: expectedPath || '',
            actualValue: (actualValue == null ? '' : (
                typeof actualValue === 'string' ? actualValue : JSON.stringify(actualValue)
            )),
            status: notApplicable ? 'N/A' : (actualValue ? 'OK' : 'FAIL')
        };
    }

    const Diagnostics = {
        enabled: false,
        errors: [],
        rawSnapshots: [],
        parseResults: [],
        imageLogs: [],
        // Новое: пробы DOM-селекторов и снимки страницы orderdetails
        domProbes: [],
        orderDetailsSnapshots: [],
        // v9.43: схемы ordersV2 (активная вкладка / архив) — для дистанционной диагностики
        schemaNotes: [],
        // v9.43: сводка отчёта (activeOrders/archiveOrders/ошибки) → авто-диагноз
        reportSummary: null,

        /** Сброс накопленных данных перед новым запуском. */
        reset() {
            this.errors = [];
            this.rawSnapshots = [];
            this.parseResults = [];
            this.imageLogs = [];
            this.domProbes = [];
            this.orderDetailsSnapshots = [];
            this.schemaNotes = [];
            this.reportSummary = null;
        },

        /** Зафиксировать ошибку на любом этапе обработки заказа. */
        logError(orderNumber, stage, raw, error) {
            if (!this.enabled) return;
            this.errors.push({
                timestamp: new Date().toISOString(),
                orderNumber: orderNumber || '',
                stage: stage || '',
                raw: this._toString(raw),
                error: error ? (error.message || String(error)) : ''
            });
        },

        /** Зафиксировать результат извлечения конкретного поля. */
        logParseResult(orderNumber, field, expectedPath, actualValue, notApplicable) {
            if (!this.enabled) return;
            this.parseResults.push(createParseResult(orderNumber, field, expectedPath, actualValue, notApplicable));
        },

        /** Сохранить сырой снимок DOM/JSON для заказа (для воспроизведения проблемы).
         *  БЕЗ обрезки — Markdown не имеет лимита ячейки в 32767 символов. */
        snapshotRawData(orderNumber, cardHTML, stateOrderListJSON, shipmentWidgetsJSON) {
            if (!this.enabled) return;
            this.rawSnapshots.push({
                timestamp: new Date().toISOString(),
                orderNumber: orderNumber || '',
                cardHTML: this._toString(cardHTML),
                stateOrderListJSON: this._toString(stateOrderListJSON),
                shipmentWidgetsJSON: this._toString(shipmentWidgetsJSON),
                userAgent: navigator.userAgent,
                pageUrl: window.location.href,
                scriptVersion: SCRIPT_VERSION
            });
        },

        /** Зафиксировать результат пробы набора CSS-селекторов на DOM-элементе.
         *  Позволяет LLM увидеть, какие селекторы срабатывают, а какие — нет,
         *  и восстановить актуальную структуру DOM для pickupPoint / detailsAddress. */
        logDomProbe(orderNumber, scope, rootSelector, probes) {
            if (!this.enabled) return;
            this.domProbes.push({
                timestamp: new Date().toISOString(),
                orderNumber: orderNumber || '',
                scope: scope || '',           // 'orderlist' | 'orderdetails'
                rootSelector: rootSelector || '',
                probes: probes || []          // [{ selector, found, text, html, count }]
            });
        },

        /** Сохранить полный снимок страницы orderdetails (HTML + найденные shipmentWidgets).
         *  Нужен, чтобы LLM видел реальную разметку страницы деталей заказа. */
        snapshotOrderDetails(orderNumber, html, shipmentWidgetsCount) {
            if (!this.enabled) return;
            this.orderDetailsSnapshots.push({
                timestamp: new Date().toISOString(),
                orderNumber: orderNumber || '',
                html: this._toString(html),
                shipmentWidgetsCount: shipmentWidgetsCount || 0,
                pageUrl: window.location.href
            });
        },

        /** Зафиксировать этап обработки фото товара. */
        logImage(url, httpStatus, bytes, result, error) {
            if (!this.enabled) return;
            this.imageLogs.push({
                timestamp: new Date().toISOString(),
                url: url || '',
                httpStatus: httpStatus || '',
                bytes: bytes || 0,
                result: result || '',
                error: error ? (error.message || String(error)) : ''
            });
        },

        /** Метаданные окружения для шапки отчёта. */
        getEnvironment() {
            return {
                timestamp: new Date().toISOString(),
                scriptVersion: SCRIPT_VERSION,
                pageUrl: window.location.href,
                userAgent: navigator.userAgent,
                platform: navigator.platform,
                language: navigator.language,
                viewport: `${window.innerWidth}x${window.innerHeight}`
            };
        },

        /** Снимок схемы ordersV2 для дистанционной диагностики (ключи/пути заказа). */
        logSchemaNote(scope, ordersV2) {
            if (!this.enabled) return;
            this.schemaNotes.push({
                timestamp: new Date().toISOString(),
                scope: scope || '',
                rows: describeOrderSchema(ordersV2)
            });
        },

        /** Привести произвольное значение к строке без обрезки. */
        _toString(value) {
            if (value == null) return '';
            if (typeof value === 'string') return value;
            try { return JSON.stringify(value); } catch (e) { return String(value); }
        }
    };

    // ------------------------------------------------------------
    // ЧИСТАЯ функция: схема первого заказа ordersV2 (для дистанционной
    // диагностики по одному отчёту от другого пользователя).
    // Возвращает массив строк «путь → тип/значение» — где реально лежат
    // номер заказа, адрес ПВЗ, окно доставки, статус, товары, оплата, сумма.
    // Помогает быстро понять, какая именно схема Ozon у пользователя, и
    // какие пути парсера нужно добавить, даже без его DOM.
    // ------------------------------------------------------------
    function describeOrderSchema(ordersV2) {
        if (!Array.isArray(ordersV2) || ordersV2.length === 0) return [];
        const o = ordersV2[0] || {};
        const lb = o.leftBlock || {};
        const rb = o.rightBlock || {};
        const prods = (rb.products && rb.products.products) || [];
        const p0 = prods[0] || {};
        const lite = (v) => {
            if (v == null) return '(нет)';
            if (typeof v === 'string') return JSON.stringify(v.slice(0, 80));
            if (typeof v !== 'object') return String(v);
            try { return JSON.stringify(v).slice(0, 120); } catch (e) { return '[object]'; }
        };
        const rows = [];
        const add = (path, val) => rows.push(`${path} → ${lite(val)}`);

        // Номер заказа: реальные кандидаты во всех известных местах
        add('leftBlock.common.action.link', lb.common && lb.common.action && lb.common.action.link);
        add('leftBlock.textIcon.common.action.link', lb.textIcon && lb.textIcon.common && lb.textIcon.common.action && lb.textIcon.common.action.link);
        add('leftBlock.textIcon.badge.common.action.link', lb.textIcon && lb.textIcon.badge && lb.textIcon.badge.common && lb.textIcon.badge.common.action && lb.textIcon.badge.common.action.link);
        add('rightBlock.products.common.action.link', rb.products && rb.products.common && rb.products.common.action && rb.products.common.action.link);
        add('rightBlock.products.products[0].image.productMedia.common.action.link',
            p0.image && p0.image.productMedia && p0.image.productMedia.common && p0.image.productMedia.common.action && p0.image.productMedia.common.action.link);
        add('common.action.link', o.common && o.common.action && o.common.action.link);
        add('(номер, извлечённый парсером)', extractOrderNumber(JSON.stringify(o)));

        // Статус / дата заказа / окно доставки / адрес
        add('leftBlock.textIcon.text.text (статус)', lb.textIcon && lb.textIcon.text && lb.textIcon.text.text);
        add('leftBlock.title.text (адрес в старой схеме)', lb.title && lb.title.text);
        add('leftBlock.subtitle.text (адрес в схеме 27.11.2026)', lb.subtitle && lb.subtitle.text);
        add('leftBlock.cellList.cells.length (старая сумма)', (lb.cellList && lb.cellList.cells && lb.cellList.cells.length));
        add('parseRussianDate(statusText)', parseRussianDate((lb.textIcon && lb.textIcon.text && lb.textIcon.text.text) || ''));
        add('parseDeliveryDate(statusText)', parseDeliveryDate((lb.textIcon && lb.textIcon.text && lb.textIcon.text.text) || ''));
        add('parseDeliveryDate(subtitle)', parseDeliveryDate((lb.subtitle && lb.subtitle.text) || ''));

        // Товары
        add('rightBlock.products.products.length', prods.length);
        add('products[0].title.name.text', p0.title && p0.title.name && p0.title.name.text);
        add('products[0].price.price[0].text', p0.price && p0.price.price && p0.price.price[0] && p0.price.price[0].text);
        add('products[0].badgeStatus.text (оплата)', p0.badgeStatus && p0.badgeStatus.text);
        add('products[0].image.badge.text (кол-во «N шт»)', p0.image && p0.image.badge && p0.image.badge.text);
        add('products[0].image.productMedia.image.url (фото)',
            p0.image && p0.image.productMedia && p0.image.productMedia.image && p0.image.productMedia.image.url);

        // Ключи верхнего уровня (что вообще есть у заказа)
        add('leftBlock keys', Object.keys(lb));
        add('rightBlock keys', Object.keys(rb));
        add('order keys', Object.keys(o));
        return rows;
    }

    // ------------------------------------------------------------
    // ЧИСТАЯ функция: авто-вердикт по одной строке-статусу.
    // Возвращает «✅ …» или «❌ …» с коротким пояснением — чтобы в отчёте
    // сразу было видно, что сломалось, без чтения всего файла.
    // ------------------------------------------------------------
    function diagnoseReport(summary) {
        const s = summary || {};
        const problems = [];
        if (!s.activeOrders) problems.push('на активной вкладке не найдено ни одного заказа');
        if (s.orderNumberFail) problems.push(`не извлекается номер заказа (${s.orderNumberFail} карточек)`);
        if (s.archiveFetchError) problems.push(`ошибка загрузки архива «Завершённые»: ${s.archiveFetchError}`);
        if (s.pickupPointFail) problems.push(`не извлекается адрес ПВЗ (${s.pickupPointFail})`);
        if (s.fallbackAmountFail) problems.push(`не извлекается сумма заказа (${s.fallbackAmountFail})`);
        if (s.fetchErrors) problems.push(`ошибки загрузки деталей заказов: ${s.fetchErrors}`);
        if (problems.length === 0) {
            return ['✅ Критичных проблем не обнаружено.',
                `Активных заказов: ${s.activeOrders || 0}, из архива: ${s.archiveOrders || 0}, всего в отчёте: ${s.totalOrders || 0}.`];
        }
        return ['❌ Обнаружены проблемы:'].concat(problems.map(p => '- ' + p));
    }

    // ============================================================
    // 12b. ДИАГНОСТИЧЕСКИЙ ЭКСПОРТ В MARKDOWN (один файл, все секции)
    // ============================================================
    // Запускает обычный парсинг с включённым сборщиком Diagnostics,
    // затем формирует единый Markdown-файл со всеми секциями БЕЗ обрезки:
    //   1. Окружение      — метаданные (UA, URL, версия скрипта, время)
    //   2. Итоги          — сводка по заказам и collected-данным
    //   3. DOM-пробы      — какие CSS-селекторы сработали для pickupPoint/detailsAddress
    //   4. Diff парсинга  — ожидаемый путь → фактическое значение → OK/FAIL
    //   5. Ошибки         — агрегированный лог ошибок/предупреждений
    //   6. Сырые данные   — cardHTML, stateOrderList JSON, shipmentWidgets JSON (полностью)
    //   7. Снимки orderdetails — полный HTML страниц деталей заказов
    //   7. Снимки orderdetails — полный HTML страниц деталей заказов
    //   8. Фото           — лог загрузки и вставки изображений
    //   9. Схема ordersV2 — реальные пути полей (для дистанционной диагностики)
    // ============================================================

    // ------------------------------------------------------------
    // Вспомогательная функция: построение строки Markdown-отчёта.
    // Принимает env (метаданные) и deduped (список распарсенных заказов).
    // Возвращает одну большую строку Markdown со всеми секциями.
    // ------------------------------------------------------------
    function buildDiagnosticsMarkdown(env, deduped, state) {
        state = state || Diagnostics;
        const lines = [];
        const L = (s) => lines.push(s);
        const now = new Date();
        const stamp = now.toISOString().slice(0, 19).replace('T', ' ');

        // === Заголовок ===
        L(`# 🔬 Ozon Order Copier — Диагностический отчёт`);
        L('');
        L(`> Сгенерировано: **${stamp}** · версия скрипта **${SCRIPT_VERSION}**`);
        L('');
        L('Этот файл собран userscriptом для анализа проблем парсинга. ');
        L('Содержит полные (без обрезки) сырые данные DOM/JSON, результаты ');
        L('проб CSS-селекторов, diff парсинга и снимки страниц orderdetails.');
        L('');
        L('---');
        L('');

        // === 1. Окружение ===
        L(`## 1. 🖥 Окружение`);
        L('');
        L('| Параметр | Значение |');
        L('|---|---|');
        L(`| Время экспорта | ${env.timestamp} |`);
        L(`| Версия скрипта | ${env.scriptVersion} |`);
        L(`| URL страницы | ${env.pageUrl} |`);
        L(`| User-Agent | ${env.userAgent} |`);
        L(`| Платформа | ${env.platform} |`);
        L(`| Язык браузера | ${env.language} |`);
        L(`| Размер окна | ${env.viewport} |`);
        L('');
        L('---');
        L('');

        // === 2. Итоги (сводка) ===
        L(`## 2. 📊 Итоги сбора`);
        L('');
        if (state.reportSummary) {
            L('### 🩺 Авто-диагноз (что сломалось)');
            L('');
            for (const line of diagnoseReport(state.reportSummary)) L(line);
            L('');
        }
        L('| Метрика | Значение |');
        L('|---|---|');
        L(`| Найдено заказов (после дедупликации) | ${deduped.length} |`);
        if (state.reportSummary) {
            L(`| — из них с активной вкладки | ${state.reportSummary.activeOrders || 0} |`);
            L(`| — из архива «Завершённые» | ${state.reportSummary.archiveOrders || 0} |`);
        }
        L(`| Всего ошибок | ${state.errors.length} |`);
        L(`| parse-результатов (diff) | ${state.parseResults.length} |`);
        L(`| сырых снимков orderlist | ${state.rawSnapshots.length} |`);
        L(`| снимков orderdetails | ${state.orderDetailsSnapshots.length} |`);
        L(`| DOM-проб | ${state.domProbes.length} |`);
        L(`| записей о фото | ${state.imageLogs.length} |`);
        L(`| снимков схемы JSON | ${(state.schemaNotes || []).length} |`);
        L('');

        // Краткая сводка по заказам (как их видит скрипт)
        if (deduped.length > 0) {
            L('### Сводка по заказам');
            L('');
            L('| № Заказа | Статус | Дата | PickupPoint | Items | FallbackAmount |');
            L('|---|---|---|---|---|---|');
            deduped.forEach(o => {
                const itemsCount = (o.items && o.items.length) ? o.items.length : 0;
                const pp = (o.pickupPoint || '').replace(/\|/g, '\\|').slice(0, 60);
                const d = (o.date || '').replace(/\|/g, '\\|');
                const st = (o.deliveryStatus || '').replace(/\|/g, '\\|');
                const fa = (o.fallbackAmount || '').replace(/\|/g, '\\|');
                const on = (o.orderNumber || '').replace(/\|/g, '\\|');
                L(`| ${on} | ${st} | ${d} | ${pp} | ${itemsCount} | ${fa} |`);
            });
            L('');
        }
        L('---');
        L('');

        // === 3. DOM-пробы ===
        L(`## 3. 🔎 DOM-пробы (селекторы для pickupPoint / detailsAddress)`);
        L('');
        L('Здесь показано, какие CSS-селекторы срабатывают на реальной странице, ');
        L('а какие — нет. Это ключ к обновлению логики извлечения адреса пункта выдачи.');
        L('');
        if (state.domProbes.length === 0) {
            L('_DOM-пробы не собирались (заказы не найдены или этап пропущен)._');
        } else {
            state.domProbes.forEach(probe => {
                L(`### 📦 Заказ \`${probe.orderNumber || '—'}\` · scope: \`${probe.scope}\` · root: \`${probe.rootSelector}\``);
                L('');
                if (!probe.probes || probe.probes.length === 0) {
                    L('_Нет данных._');
                    L('');
                    return;
                }
                probe.probes.forEach((p, i) => {
                    const status = p.found ? '✅ найден' : '❌ не найден';
                    L(`**[${i + 1}]** селектор \`${p.selector}\` — ${status}`);
                    if (p.count !== undefined) L(`- совпадений: ${p.count}`);
                    if (p.found && p.text) {
                        const txt = p.text.replace(/\|/g, '\\|').replace(/\n/g, ' ');
                        L(`- текст: \`${txt}\``);
                    }
                    if (p.className) {
                        const cls = p.className.replace(/`/g, '\\`').slice(0, 250);
                        L(`- className: \`${cls}\``);
                    }
                    if (p.tagName) L(`- tagName: \`${p.tagName}\``);
                    if (p.found && p.outerHTML) {
                        L('');
                        L('<details><summary>outerHTML (обрезано до 400 символов)</summary>');
                        L('');
                        L('```html');
                        L(p.outerHTML);
                        L('```');
                        L('');
                        L('</details>');
                    }
                    L('');
                });
            });
        }
        L('---');
        L('');

        // === 4. Diff парсинга ===
        L(`## 4. 🧪 Diff парсинга (ожидание vs факт)`);
        L('');
        if (state.parseResults.length === 0) {
            L('_parse-результатов нет._');
        } else {
            L('| # | Время | Заказ | Поле | Ожидаемый путь | Фактическое значение | Статус |');
            L('|---|---|---|---|---|---|---|');
            state.parseResults.forEach((pr, i) => {
                const val = (pr.actualValue || '').replace(/\|/g, '\\|').replace(/\n/g, ' ').slice(0, 500);
                const exp = (pr.expectedPath || '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
                const on = (pr.orderNumber || '').replace(/\|/g, '\\|');
                const fld = (pr.field || '').replace(/\|/g, '\\|');
                const st = pr.status === 'OK' ? '✅ OK' : (pr.status === 'N/A' ? '🟡 N/A' : '❌ FAIL');
                L(`| ${i + 1} | ${pr.timestamp} | ${on} | ${fld} | ${exp} | ${val} | ${st} |`);
            });
        }
        L('');
        L('---');
        L('');

        // === 5. Ошибки ===
        L(`## 5. ⚠️ Ошибки`);
        L('');
        if (state.errors.length === 0) {
            L('_Ошибок не зафиксировано._');
        } else {
            state.errors.forEach((err, i) => {
                L(`### [${i + 1}] ${err.timestamp} · заказ \`${err.orderNumber || '—'}\``);
                L('');
                L(`- **Этап:** \`${err.stage || '—'}\``);
                if (err.error) {
                    L(`- **Ошибка:** ${String(err.error).replace(/\n/g, ' ')}`);
                }
                if (err.raw) {
                    L('');
                    L('<details><summary>Сырые данные (полностью)</summary>');
                    L('');
                    L('```');
                    L(err.raw);
                    L('```');
                    L('');
                    L('</details>');
                }
                L('');
            });
        }
        L('---');
        L('');

        // === 6. Сырые данные orderlist ===
        L(`## 6. 🗂 Сырые данные orderlist (cardHTML / stateOrderList / shipmentWidgets)`);
        L('');
        if (state.rawSnapshots.length === 0) {
            L('_Сырых снимков orderlist нет._');
        } else {
            state.rawSnapshots.forEach((snap, i) => {
                L(`### [${i + 1}] Заказ \`${snap.orderNumber || '—'}\``);
                L('');
                L(`- Время: ${snap.timestamp}`);
                L(`- URL: ${snap.pageUrl}`);
                L(`- UA: ${snap.userAgent}`);
                L(`- Версия: ${snap.scriptVersion}`);
                L('');

                if (snap.cardHTML) {
                    L(`<details><summary>cardHTML (${snap.cardHTML.length} символов)</summary>`);
                    L('');
                    L('```html');
                    L(snap.cardHTML);
                    L('```');
                    L('');
                    L('</details>');
                    L('');
                }
                if (snap.stateOrderListJSON) {
                    L(`<details><summary>stateOrderListJSON (${snap.stateOrderListJSON.length} символов)</summary>`);
                    L('');
                    L('```json');
                    L(snap.stateOrderListJSON);
                    L('```');
                    L('');
                    L('</details>');
                    L('');
                }
                if (snap.shipmentWidgetsJSON) {
                    L(`<details><summary>shipmentWidgetsJSON (${snap.shipmentWidgetsJSON.length} символов)</summary>`);
                    L('');
                    L('```json');
                    L(snap.shipmentWidgetsJSON);
                    L('```');
                    L('');
                    L('</details>');
                    L('');
                }
            });
        }
        L('---');
        L('');

        // === 7. Снимки orderdetails ===
        L(`## 7. 📄 Снимки страниц orderdetails`);
        L('');
        if (state.orderDetailsSnapshots.length === 0) {
            L('_Снимки orderdetails не собирались (этап fetch не выполнялся)._');
        } else {
            state.orderDetailsSnapshots.forEach((snap, i) => {
                L(`### [${i + 1}] Заказ \`${snap.orderNumber || '—'}\``);
                L('');
                L(`- Время: ${snap.timestamp}`);
                L(`- shipmentWidgets найдено: ${snap.shipmentWidgetsCount}`);
                L(`- URL: ${snap.pageUrl}`);
                L(`- HTML размер: ${snap.html.length} символов`);
                L('');
                if (snap.html) {
                    L(`<details><summary>orderdetails HTML (${snap.html.length} символов)</summary>`);
                    L('');
                    L('```html');
                    L(snap.html);
                    L('```');
                    L('');
                    L('</details>');
                    L('');
                }
            });
        }
        L('---');
        L('');

        // === 8. Фото ===
        L(`## 8. 🖼 Фото`);
        L('');
        if (state.imageLogs.length === 0) {
            L('_Записей о фото нет._');
        } else {
            L('| # | Время | URL | HTTP | Байты | Результат | Ошибка |');
            L('|---|---|---|---|---|---|---|');
            state.imageLogs.forEach((il, i) => {
                const url = (il.url || '').replace(/\|/g, '\\|');
                const err = (il.error || '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
                const res = il.result === 'CACHED' ? '✅ CACHED' : '❌ ' + (il.result || '');
                L(`| ${i + 1} | ${il.timestamp} | ${url} | ${il.httpStatus} | ${il.bytes} | ${res} | ${err} |`);
            });
        }
        L('');
        L('---');
        L('');

        // === 9. Схема ordersV2 (для дистанционной диагностики) ===
        L(`## 9. 🧬 Схема JSON ordersV2 (где реально лежат поля)`);
        L('');
        L('Этот раздел — ключ для дистанционной отладки по одному отчёту: здесь видно,');
        L('по каким путям в JSON Ozon реально лежат номер заказа, адрес ПВЗ, окно');
        L('доставки, статус, товары, оплата и сумма — для активной вкладки и для архива.');
        L('');
        if (!state.schemaNotes || state.schemaNotes.length === 0) {
            L('_Схемы ordersV2 не зафиксированы (возможно, вкладка пуста или fetch не удался)._');
        } else {
            state.schemaNotes.forEach(note => {
                L(`### scope: \`${note.scope}\``);
                L('');
                L('```');
                (note.rows || []).forEach(r => L(String(r)));
                L('```');
                L('');
            });
        }
        L('');
        L('---');
        L('');
        L(`_Конец отчёта. Версия скрипта ${SCRIPT_VERSION}._`);

        return lines.join('\n');
    }
// ============================================================
// СЕКЦИЯ: src/core/parse.js
// Источник: ozon-orders-copier.user.js — блоки «5. ПАРСИНГ КАРТОЧКИ ЗАКАЗА»,
//   «5b. ИЗВЛЕЧЕНИЕ СТАТУСОВ ОПЛАТЫ ИЗ ГЛОБАЛЬНОГО JSON ORDERLIST»,
//   «5c. JSON-FIRST ПАРСИНГ ЗАКАЗОВ ИЗ state-orderList»,
//   «6. ПАРСИНГ ВСЕХ ЗАКАЗОВ» (строки 875–1665):
//   parseOrder (878–1211), extractPaymentFromOrderListJSON (1218–1297),
//   parseOrdersFromStateJSON (1310–1575), parseOrders (1586–1665).
// Зависимости: Diagnostics (snapshotRawData/logError/logDomProbe/
//   logParseResult/enabled — объявлен в секции diagnostics);
//   DOM: document; console; ядро: parseRussianDate, parseDeliveryDate,
//   MONTHS_RU_NAMES, normalizeStatus, normalizePaymentStatus,
//   pickBestPaymentStatus, parsePrice, extractComposerAction,
//   extractProductPaymentStatus, extractPaymentStatusFromAny.
// Объявляет: parseOrder, extractPaymentFromOrderListJSON,
//   parseOrdersV2JSON, parseOrdersFromStateJSON, parseOrders.
// ============================================================
    // ============================================================
    // 5. ПАРСИНГ КАРТОЧКИ ЗАКАЗА
    // ============================================================
    function parseOrder(card) {
        const text = card.textContent || '';
        const html = card.innerHTML || '';

        // Диагностика: снимок сырых данных карточки (HTML + textContent)
        let _diagOrderNumber = '';
        try {
            const _link = card.querySelector('a[href*="orderdetails"]') || card.querySelector('a[href*="order"]');
            if (_link) {
                _diagOrderNumber = extractOrderNumber(_link.href || '');
            }
            if (!_diagOrderNumber) {
                const _nm = text.match(/(\d{5,}[-–]?\d*)/);
                if (_nm) _diagOrderNumber = _nm[1];
            }
            Diagnostics.snapshotRawData(_diagOrderNumber, html, null, null);
        } catch(e) {
            Diagnostics.logError(_diagOrderNumber, 'parseOrder.snapshotRawData', html, e);
        }

        // --- НОМЕР ЗАКАЗА ---
        // Поддерживаем оба формата Ozon: новый ?orderNumber=… и старый ?order=…
        let orderNumber = '';
        const link = card.querySelector('a[href*="orderdetails"]') || card.querySelector('a[href*="order"]');
        if (link) {
            orderNumber = extractOrderNumber(link.href || '');
        }
        if (!orderNumber) {
            // Fallback: точечный поиск номера прямо в HTML карточки
            orderNumber = extractOrderNumber(html);
        }
        if (!orderNumber) {
            const numMatch = text.match(/(\d{5,}[-–]?\d*)/);
            if (numMatch) orderNumber = numMatch[1];
        }

        // --- СТАТУС / ДАТА ЗАКАЗА ---
        // Дату заказа берём ТОЛЬКО из строки статуса (например «Получен 6 июля»).
        // Нельзя парсить весь text карточки — туда попадают «хранится до…» и окна доставки.
        let date = '';
        const statusEl = card.querySelector('.tsHeadline550Medium');
        if (statusEl) {
            date = parseRussianDate(statusEl.textContent);
        }
        // Без fallback на «сегодня» и без парсинга всего card text

        // --- СТАТУС ДОСТАВКИ (основной, с карточки) ---
        let deliveryStatus = '';
        if (statusEl) {
            // Убираем хвост с датой из статуса, если есть
            const statusRaw = (statusEl.textContent || '').trim();
            const statusWithoutDate = statusRaw
                .replace(new RegExp(`\\d{1,2}\\s+(${MONTHS_RU_NAMES}).*$`, 'i'), '')
                .trim() || statusRaw;
            deliveryStatus = normalizeStatus(statusWithoutDate);
        }
        if (!deliveryStatus) {
            const lower = text.toLowerCase();
            if (lower.includes('можно забирать')) deliveryStatus = '📦 Готов к выдаче';
            else if (lower.includes('получен')) deliveryStatus = '✅ Доставлен';
            else if (lower.includes('доставлен')) deliveryStatus = '✅ Доставлен';
            else if (lower.includes('в пути')) deliveryStatus = '🚚 В пути';
            else if (lower.includes('отмен')) deliveryStatus = '❌ Отменён';
        }

        // --- ДАТА ДОСТАВКИ С КАРТОЧКИ (fallback для «В пути») ---
        // На orderlist: «Доставка в пункт выдачи 17 - 18 июля», «Сегодня с 09:00…»
        let cardDeliveryDate = '';
        const deliveryHints = [];
        // Типичные подписи под статусом
        card.querySelectorAll('.tsBody500Medium, .tsBody400Small, .tsBodyControl400Small, [class*="tsBody"]').forEach(el => {
            const t = (el.textContent || '').trim();
            if (!t || t.length > 120) return;
            if (/доставк|ожида|раз|июл|январ|феврал|март|апрел|ма[яй]|июн|август|сентябр|октябр|ноябр|декабр/i.test(t)) {
                deliveryHints.push(t);
            }
        });
        for (const hint of deliveryHints) {
            cardDeliveryDate = parseDeliveryDate(hint);
            if (cardDeliveryDate) break;
        }
        if (!cardDeliveryDate) {
            // «Ожидаем15 июля, среда» / «Ожидаем 15 июля»
            const expectMatch = text.match(new RegExp(
                `ожидаем\\s*(\\d{1,2})\\s+(${MONTHS_RU_NAMES})`,
                'i'
            ));
            if (expectMatch) {
                cardDeliveryDate = parseDeliveryDate(expectMatch[0]);
            }
        }
        if (!cardDeliveryDate) {
            // Последний шанс — точечный поиск окна доставки в тексте карточки
            const rangeMatch = text.match(new RegExp(
                `(?:доставка[^\\n]{0,40})?(?:с\\s+)?(\\d{1,2})\\s*(?:[-–—]|до)\\s*(\\d{1,2})\\s+(${MONTHS_RU_NAMES})`,
                'i'
            ));
            if (rangeMatch) {
                cardDeliveryDate = parseDeliveryDate(rangeMatch[0]);
            }
        }

        // --- ТОВАРЫ (будут подгружены позже) ---
        let items = [];

        // --- СТАТУС ОПЛАТЫ (order-level fallback) ---
        // Не принимать произвольный текст селектора (например «2 шт»).
        let paymentStatus = '';
        const payCandidates = [];
        card.querySelectorAll('.b5_7_1-a4, [class*="badge"], [class*="Badge"]').forEach(el => {
            payCandidates.push(el.getAttribute('title') || '');
            payCandidates.push(el.textContent || '');
        });
        // title/aria, где явно про оплату
        card.querySelectorAll('[title], [aria-label]').forEach(el => {
            const t = el.getAttribute('title') || el.getAttribute('aria-label') || '';
            if (/оплач/i.test(t)) payCandidates.push(t);
        });
        // Плашки «ОПЛАЧЕН» / «НЕ ОПЛАЧЕН» на миниатюрах orderlist
        card.querySelectorAll('img, [class*="image"], [class*="Image"]').forEach(el => {
            if (el.alt) payCandidates.push(el.alt);
            if (el.title) payCandidates.push(el.title);
        });
        // Текстовые бейджи рядом с фото («ОПЛАЧЕН» / «НЕ ОПЛАЧЕН»)
        const itemPayFromCard = [];
        card.querySelectorAll('span, div, p, b, strong').forEach(el => {
            const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
            if (!t || t.length > 32) return;
            // Только короткие плашки, не длинные абзацы
            // «оплачен» / «оплачено» / «к оплате» — все варианты статуса оплаты
            if (!/оплачен|к\s+оплате/i.test(t)) return;
            // Игнор если это не похоже на badge (слишком много слов)
            if (t.split(' ').length > 4) return;
            payCandidates.push(t);
            const norm = normalizePaymentStatus(t);
            if (norm) itemPayFromCard.push(norm);
        });
        // Доп. проход по HTML/тексту карточки на случай badge в unusual markup
        if (!itemPayFromCard.length) {
            const badgeHits = text.match(/не\s*оплачен|оплачен|к\s+оплате/gi) || [];
            badgeHits.forEach(h => {
                const norm = normalizePaymentStatus(h);
                if (norm) itemPayFromCard.push(norm);
            });
        }
        // Уникальные статусы оплаты с плашек карточки
        const uniquePays = [...new Set(itemPayFromCard)];
        if (uniquePays.length === 1) {
            // Одна плашка на все товары — можно как order-level
            paymentStatus = uniquePays[0];
        } else if (uniquePays.length > 1) {
            // Смешанная оплата: НЕ ставим order-level paid, иначе перетрёт НЕ ОПЛАЧЕН у отдельного товара.
            // Если среди плашек есть «Не оплачен» — всё равно не угадываем для всего заказа.
            paymentStatus = '';
        } else {
            // Нет коротких плашек — собраем из candidates с приоритетом «Не оплачен»
            const acc = new Set();
            for (const c of payCandidates) {
                const n = normalizePaymentStatus(c);
                if (n) acc.add(n);
            }
            if (!acc.size) {
                const n = normalizePaymentStatus(text);
                if (n) acc.add(n);
            }
            paymentStatus = pickBestPaymentStatus(acc);
        }

        // --- СУММА (FALLBACK — если подгрузка не удастся) ---
        let fallbackAmount = '';
        const amountEls = card.querySelectorAll('.tsHeadline400Small');
        const amounts = [];
        amountEls.forEach(el => {
            const t = (el.textContent || '').trim();
            if (t && t.includes('₽')) {
                amounts.push(t);
            }
        });
        if (amounts.length > 0) {
            let total = 0;
            amounts.forEach(a => {
                const cleaned = a.replace(/[^\d,.]/g, '').replace(/\s/g, '').replace(',', '.');
                const num = parseFloat(cleaned);
                if (!isNaN(num)) total += num;
            });
            if (total > 0) {
                fallbackAmount = formatAmount(total);
            }
        }
        if (!fallbackAmount) {
            const amMatch = text.match(/([\d\s]+[.,]?\d*)\s*₽/);
            if (amMatch) {
                const cleaned = amMatch[1].replace(/\s/g, '').replace(',', '.');
                const num = parseFloat(cleaned);
                if (!isNaN(num)) {
                    fallbackAmount = formatAmount(num);
                }
            }
        }

        // --- ПУНКТ ВЫДАЧИ ---
        // card = .w9d_11; адрес находится в соседнем .dx_11, а не внутри card.
        // Поднимаемся до общего родителя — .d9w_11 (контейнер заказа).
        let pickupPoint = '';
        // Контейнер заказа: класс хэша меняется (d9w_11 → d9w_12 → …), поэтому
        // сначала структурный якорь (section[data-widget="orderList"] / [class*="d9w"]),
        // и только потом старые хэши.
        const orderContainer = card.closest('section[data-widget="orderList"]')
            || card.closest('[class*="d9w"]')
            || card.closest('.d9w_11')
            || card.closest('.wd6_11')
            || card.parentElement?.parentElement
            || card;
        // 1) Полный адрес в одном элементе: "Пункт Ozon: Успенский пер., 30"
        const addrElFull = orderContainer.querySelector('.dx_11 .tsCompactControl500Medium');
        if (addrElFull && /пункт/i.test(addrElFull.textContent || '')) {
            pickupPoint = (addrElFull.textContent || '').trim().replace(/^(Пункт Ozon[:\s]*)/i, '');
        }
        // 1b) Структурный fallback под новую разметку (26.11.2026): ищем ЛЮБОЙ
        //     короткий элемент с текстом «Пункт Ozon: …» внутри контейнера заказа.
        if (!pickupPoint) {
            const _addrCands = orderContainer.querySelectorAll('span, div');
            for (const el of _addrCands) {
                const t = (el.textContent || '').trim();
                if (t.length > 0 && t.length < 160 && /^Пункт\s+Ozon[:\s]/i.test(t)) {
                    pickupPoint = t.replace(/^Пункт\s+Ozon[:\s]*/i, '').trim();
                    break;
                }
            }
        }
        // 2) Запасной: два соседних элемента — "Пункт Ozon •" + "Успенский пер., 30"
        if (!pickupPoint) {
            const markerEl = orderContainer.querySelector('.ga5_4_0-a3');
            if (markerEl && /пункт/i.test(markerEl.textContent || '')) {
                const nextSpan = markerEl.nextElementSibling;
                if (nextSpan) {
                    pickupPoint = (nextSpan.textContent || '').trim();
                }
            }
        }
        // 3) Старый селектор на случай если Ozon вернёт классы
        if (!pickupPoint) {
            const addrEl = orderContainer.querySelector('.dx0_11, .d0x_11');
            if (addrEl) {
                pickupPoint = (addrEl.textContent || '').trim().replace(/^(Пункт Ozon:\s*)/i, '');
            }
        }

        // Диагностика: пробы DOM-селекторов для pickupPoint на orderlist.
        // Пробуем все известные и потенциальные селекторы и сохраняем результат,
        // чтобы LLM увидел, что именно есть в DOM и какие классы у элементов с адресом.
        if (Diagnostics.enabled) {
            const _probes = [];
            const _probeSelectors = [
                // Текущие рабочие
                '.dx_11 .tsCompactControl500Medium',
                '.ga5_4_0-a3',
                '.dx0_11',
                '.d0x_11',
                // Широкие текстовые классы Ozon
                '.tsCompactControl500Medium',
                '.tsBody400Small',
                '.tsBody500Medium',
                '.tsCompactControl400Small',
                '.b35_5_1-b4',
                // Любой элемент, содержащий «пункт»
                '[class*="pickup"]',
                '[class*="address"]',
                '[class*="deliveryPoint"]',
            ];
            _probeSelectors.forEach(sel => {
                try {
                    const els = orderContainer.querySelectorAll(sel);
                    els.forEach((el, i) => {
                        if (i >= 5) return; // не больше 5 элементов на селектор
                        const txt = (el.textContent || '').trim().slice(0, 300);
                        const cls = (el.className && typeof el.className === 'string') ? el.className : '';
                        _probes.push({
                            selector: sel,
                            found: true,
                            count: els.length,
                            text: txt,
                            className: cls,
                            tagName: el.tagName,
                            outerHTML: (el.outerHTML || '').slice(0, 400)
                        });
                    });
                    if (els.length === 0) {
                        _probes.push({ selector: sel, found: false, count: 0, text: '', className: '', tagName: '', outerHTML: '' });
                    }
                } catch(e) {
                    _probes.push({ selector: sel, found: false, count: 0, text: `ERROR: ${e.message}`, className: '', tagName: '', outerHTML: '' });
                }
            });
            // Дополнительно: поиск ВСЕХ элементов с текстом «пункт» внутри orderContainer
            try {
                const _allEls = orderContainer.querySelectorAll('*');
                const _punktEls = [];
                _allEls.forEach(el => {
                    const t = (el.textContent || '').trim();
                    if (t.length > 0 && t.length < 200 && /пункт/i.test(t)) {
                        _punktEls.push(el);
                    }
                });
                _punktEls.slice(0, 10).forEach(el => {
                    const cls = (el.className && typeof el.className === 'string') ? el.className : '';
                    _probes.push({
                        selector: '(text contains "пункт")',
                        found: true,
                        count: _punktEls.length,
                        text: (el.textContent || '').trim().slice(0, 300),
                        className: cls,
                        tagName: el.tagName,
                        outerHTML: (el.outerHTML || '').slice(0, 400)
                    });
                });
            } catch(e) {}
            // Структура orderContainer: список прямых потомков с их классами
            const _children = [];
            try {
                Array.from(orderContainer.children).forEach((ch, i) => {
                    if (i >= 15) return;
                    const cls = (ch.className && typeof ch.className === 'string') ? ch.className : '';
                    _children.push({ tagName: ch.tagName, className: cls.slice(0, 200) });
                });
            } catch(e) {}
            Diagnostics.logDomProbe(orderNumber, 'orderlist', 'orderContainer (.d9w_11)', _probes);
            // Логируем структуру контейнера отдельно через parseResult (компактно)
            Diagnostics.logParseResult(orderNumber, 'orderContainer.children',
                'orderContainer children (tagName+className)', JSON.stringify(_children));
        }

        if (!orderNumber) {
            // Диагностика: номер заказа не найден — карточка не распознана
            Diagnostics.logError('', 'parseOrder.orderNumber', html, 'orderNumber not found in card');
            return null;
        }

        // Диагностика: логируем результат извлечения ключевых полей карточки
        Diagnostics.logParseResult(orderNumber, 'date', '.tsHeadline550Medium → parseRussianDate', date);
        Diagnostics.logParseResult(orderNumber, 'deliveryStatus', '.tsHeadline550Medium → normalizeStatus', deliveryStatus);
        Diagnostics.logParseResult(orderNumber, 'cardDeliveryDate', '.tsBody* → parseDeliveryDate', cardDeliveryDate);
        Diagnostics.logParseResult(orderNumber, 'paymentStatus', '.b5_7_1-a4 / badge → normalizePaymentStatus', paymentStatus);
        Diagnostics.logParseResult(orderNumber, 'pickupPoint', '.dx_11 .tsCompactControl500Medium', pickupPoint);
        Diagnostics.logParseResult(orderNumber, 'fallbackAmount', '.tsHeadline400Small → parsePrice', fallbackAmount);

        return {
            orderNumber,
            date,
            deliveryStatus,
            items,
            paymentStatus,
            fallbackAmount,
            pickupPoint,
            cardDeliveryDate
        };
    }

    // ============================================================
    // 5b. ИЗВЛЕЧЕНИЕ СТАТУСОВ ОПЛАТЫ ИЗ ГЛОБАЛЬНОГО JSON ORDERLIST
    // ============================================================
    // JSON: ordersV2[i].rightBlock.products.products[j].badgeStatus.text
    // Возвращает { orderIdx: [{ productIdx, status }] }
    function extractPaymentFromOrderListJSON(cardCount) {
        const result = Array(cardCount).fill(null).map(() => []);
        try {
            const stateEl = document.querySelector('[id*="state-orderList"]');
            if (!stateEl) {
                // Диагностика: элемент state-orderList не найден — структура DOM изменилась
                Diagnostics.logError('', 'extractPaymentFromOrderListJSON.stateEl',
                    document.body.innerHTML.substring(0, 2000),
                    '[id*="state-orderList"] not found');
                return result;
            }
            const raw = stateEl.getAttribute('data-state');
            if (!raw) {
                // Диагностика: атрибут data-state пустой
                Diagnostics.logError('', 'extractPaymentFromOrderListJSON.dataState',
                    stateEl.outerHTML, 'data-state attribute is empty');
                return result;
            }
            // Диагностика: снимок сырого JSON orderList (один раз на всю страницу)
            Diagnostics.snapshotRawData('[orderList]', null, raw, null);

            let json;
            try {
                json = JSON.parse(raw);
            } catch(parseErr) {
                // Диагностика: JSON не распарсился — логируем первые 500 символов
                Diagnostics.logError('', 'extractPaymentFromOrderListJSON.JSON.parse',
                    raw.substring(0, 500), parseErr);
                return result;
            }
            // ordersV2 — массив заказов на странице
            const ordersArr = json?.ordersV2;
            if (!Array.isArray(ordersArr)) {
                // Диагностика: структура JSON изменилась — ordersV2 не массив
                Diagnostics.logParseResult('', 'ordersV2', 'json.ordersV2 (Array)', JSON.stringify(json).substring(0, 500));
                return result;
            }

            ordersArr.forEach((order, oi) => {
                if (oi >= cardCount) return;
                const products = order?.rightBlock?.products?.products;
                if (!Array.isArray(products)) {
                    // Диагностика: путь к products изменился
                    Diagnostics.logParseResult(`order#${oi}`, 'rightBlock.products.products',
                        'order.rightBlock.products.products (Array)', JSON.stringify(order).substring(0, 500));
                    return;
                }
                products.forEach((p, pi) => {
                    const badgeText = p?.badgeStatus?.text;
                    if (!badgeText) {
                        // Диагностика: badgeStatus.text отсутствует у товара
                        Diagnostics.logParseResult(`order#${oi}.product#${pi}`, 'badgeStatus.text',
                            'p.badgeStatus.text', JSON.stringify(p).substring(0, 300));
                        return;
                    }
                    const norm = normalizePaymentStatus(badgeText);
                    if (!norm) {
                        // Диагностика: badgeStatus не нормализовался
                        Diagnostics.logParseResult(`order#${oi}.product#${pi}`, 'normalizePaymentStatus',
                            'badgeStatus.text → normalizePaymentStatus', badgeText);
                        return;
                    }
                    // Извлекаем цену для маппинга (productIdx ≠ индекс в orderdetails)
                    let productPrice = '';
                    try {
                        productPrice = parsePrice(p.price.price[0].text);
                    } catch(e) {
                        // Диагностика: цена не извлечена — путь p.price.price[0].text изменился
                        Diagnostics.logParseResult(`order#${oi}.product#${pi}`, 'price.price[0].text',
                            'p.price.price[0].text', JSON.stringify(p.price).substring(0, 300));
                    }
                    result[oi].push({ productIdx: pi, status: norm, price: productPrice });
                });
            });
        } catch(e) {
            console.warn('[Ozon Copier] Ошибка парсинга payment из JSON:', e);
            Diagnostics.logError('', 'extractPaymentFromOrderListJSON', '', e);
        }
        return result;
    }

    // ============================================================
    // 5c. JSON-FIRST ПАРСИНГ ЗАКАЗОВ ИЗ state-orderList
    // ============================================================
    // Извлекает заказы напрямую из JSON (ordersV2), НЕ завися от
    // хэшей CSS-классов контейнеров. Устойчив к правкам DOM Ozon:
    // классы вида dw8_11 / d9w_11 / w9d_11 периодически меняются,
    // а структура JSON ordersV2 остаётся стабильной.
    // Каждый заказ из JSON содержит: номер, статус, адрес ПВЗ,
    // дату/время выдачи, товары с фото, цены, статусы оплаты.
    // Полные названия товаров и кол-во подтягиваются позже через
    // enrichOrdersWithProducts → fetchOrderDetails.

    // ЧИСТОЕ ядро: массив ordersV2 → массив распарсенных заказов.
    // НЕ читает document/DOM/window — только ordersArr и чистые функции.
    // Все условия N/A (см. B2) вычисляются здесь и возвращаются на заказе
    // массивом order._na = ['pickupPoint', 'paymentStatus', ...]
    // (пустой/отсутствующий — N/A нет). Диагностика полей выполняется
    // тонкой DOM-обёрткой parseOrdersFromStateJSON (у неё есть доступ к _na).
    function parseOrdersV2JSON(ordersArr) {
        if (!Array.isArray(ordersArr)) return [];

        const orders = ordersArr.map((order, oi) => {
            const leftBlock = order?.leftBlock || {};
            const rightBlock = order?.rightBlock || {};
            const _na = [];

            // --- НОМЕР ЗАКАЗА из action.link ---
            // link приходит с экранированными слешами; после JSON.parse это обычная строка.
            // Поддерживаем два формата action:
            //   1) BEHAVIOR_TYPE_REDIRECT — обычная ссылка с ?order=XXXXXXXX
            //   2) BEHAVIOR_TYPE_COMPOSER_ACTION — составной/мульти-заказ, ссылка вида
            //      v2/cacheOrderProducts?data=eyJwb3N0aW5ncyI6WyI1ODk1NzY0OS0wNTgzLTEi...
            //      где data — base64 от JSON {"postings":["XXXXXXXX-NNN-1","XXXXXXXX-NNN-2",...]}.
            //      Номер заказа — общий префикс до первого дефиса-сегмента отправления.
            let orderNumber = '';
            const linkCandidates = [
                getPath(order, 'leftBlock.common.action.link', ''),
                getPath(order, 'leftBlock.textIcon.common.action.link', ''),
                getPath(order, 'leftBlock.textIcon.badge.common.action.link', ''),
                getPath(order, 'leftBlock.title.common.action.link', ''),
                getPath(order, 'rightBlock.products.common.action.link', ''),
                getPath(order, 'rightBlock.products.products[0].image.productMedia.common.action.link', ''),
                getPath(order, 'common.action.link', ''),
            ].filter(Boolean);
            for (const lnk of linkCandidates) {
                const s = String(lnk);
                // Путь 1 (новый формат, с 26.11.2026): ?orderNumber=XXXXXXXX-XXXX
                // Путь 2 (старый формат): ?order=XXXXXXXX-XXXX
                // Оба покрывает extractOrderNumber (чистая, тестируемая).
                const direct = extractOrderNumber(s);
                if (direct) { orderNumber = direct; break; }
                // Путь 3: COMPOSER_ACTION с base64 data-параметром (мульти-отправление).
                // Чистая логика вынесена в extractComposerAction (тестируется в F3).
                const composerNumber = extractComposerAction(s);
                if (composerNumber) { orderNumber = composerNumber; break; }
            }

            if (!orderNumber) {
                return null;
            }

            // --- СТАТУС ---
            const statusText = getPath(order, 'leftBlock.textIcon.text.text', '')
                || getPath(order, 'leftBlock.textIcon.common.text.text', '');
            const deliveryStatus = normalizeStatus(statusText);
            // Дата заказа (B2b, PRIMARY fallback): парсим только из statusText
            // («Получен 6 июля»). Для «В пути»/«Отменён»/«Собирается» statusText
            // даты не содержит — подключаем fallback из текстовых полей leftBlock.
            let date = parseRussianDate(statusText);
            // Маркер для обёртки: дата восстановлена из leftBlock (не из statusText) —
            // обёртка логирует это диагностическим полем JSON.date (как в старом коде).
            let _dateFromLeftBlock = false;
            if (!date) {
                // Fallback из JSON orderlist (B2b): парсим parseRussianDate по текстовым
                // полям leftBlock КРОМЕ subtitle (subtitle занят датой доставки).
                const leftDateCandidates = [
                    getPath(order, 'leftBlock.title.common.text', '') || getPath(order, 'leftBlock.title.text', ''),
                    getPath(order, 'leftBlock.common.text', ''),
                    getPath(order, 'leftBlock.textIcon.common.text.text', '') || getPath(order, 'leftBlock.textIcon.text.text', ''),
                ].filter(Boolean);
                for (const cand of leftDateCandidates) {
                    date = parseRussianDate(cand);
                    if (date) {
                        _dateFromLeftBlock = true;
                        break;
                    }
                }
            }

            // --- АДРЕС ПВЗ ---
            // Схема Ozon менялась несколько раз:
            //   - до 08.2026: адрес лежал в leftBlock.title.text;
            //   - с 26.11.2026: адрес переехал в leftBlock.subtitle.text
            //     («Пункт Ozon: ул. …»), а в subtitle старой/промежуточной схемы
            //     лежало окно доставки («Сегодня с 10:00 до 22:00»).
            // Поэтому берём первый источник, который реально ПОХОЖ на адрес ПВЗ,
            // а не просто непустой. Если адреса нет совсем — его восстановит
            // orderdetails (detailsAddress, fetch.js), поле помечается N/A.
            const titleText = getPath(order, 'leftBlock.title.text', '');
            const subtitleText = getPath(order, 'leftBlock.subtitle.text', '');
            let pickupPoint = '';
            for (const cand of [titleText, subtitleText]) {
                if (!cand) continue;
                const t = String(cand).trim();
                if (!t) continue;
                // Исключаем неадресные тексты: «Доставка в пункт выдачи», окна доставки.
                if (/^доставк/i.test(t)) continue;
                if (/^(сегодня|завтра|ожида|доставим|\d{1,2}\s*(?:[-–—]|до)\s*\d{1,2})/i.test(t)) continue;
                const isAddr = /пункт\s+ozon/i.test(t)
                    || /^пункт\s+выдачи/i.test(t)
                    || /(?:^|[,\s])(?:ул\.|улица|переул|пер\.|просп|шоссе|д\.|к\.|стр\.|корпус)\s/i.test(t)
                    || /(россия|москва|область|район|деревня|город)/i.test(t);
                if (!isAddr) continue;
                pickupPoint = t.replace(/^Пункт\s+Ozon[:\s]*/i, '').trim();
                break;
            }

            // --- ДАТА/ВРЕМЯ ВЫДАЧИ / ОКНО ДОСТАВКИ ---
            // Приоритет источников (учитывает все схемы):
            //   1) statusText: «Доставим завтра», «Доставим 14 – 25 декабря» (с 27.11.2026),
            //      «Получен 8 августа» (доставленные);
            //   2) subtitle: окно доставки «Сегодня с 10:00 до 22:00», «21 – 27 августа»;
            //   3) title: старая схема могла хранить окно в title.
            let cardDeliveryDate = parseDeliveryDate(statusText)
                || parseDeliveryDate(subtitleText)
                || parseDeliveryDate(titleText)
                || parseRussianDate(statusText)
                || parseRussianDate(subtitleText);

            // --- ТОВАРЫ (с фото, ценой, статусом оплаты) ---
            let items = [];
            const products = getPath(order, 'rightBlock.products.products', []);
            if (Array.isArray(products)) {
                items = products.map((p, pi) => {
                    // Фото: несколько возможных путей внутри продукта orderlist
                    const picture = getPath(p, 'image.productMedia.image.url', '')
                        || getPath(p, 'picture.image.image', '')
                        || getPath(p, 'image.url', '')
                        || '';
                    // Цена
                    let price = '';
                    try {
                        price = parsePrice(getPath(p, 'price.price[0].text', '') || getPath(p, 'price[0].text', ''));
                    } catch(e) {
                        price = '';
                    }
                    // Статус оплаты товара
                    const itemPayment = extractProductPaymentStatus(p)
                        || extractPaymentStatusFromAny(p)
                        || '';
                    // Количество: сначала структурные пути, затем плашка «N шт»
                    // (в новой схеме 26.11.2026 количество приходит как image.badge.text = "2 шт")
                    let qty = '1';
                    try {
                        const rawQty = getPath(p, 'addToCartButton.action.quantity', null);
                        if (rawQty != null) {
                            const n = parseInt(rawQty, 10);
                            if (!isNaN(n) && n > 0) qty = String(n);
                        }
                    } catch(e) {}
                    if (qty === '1') {
                        const qtyBadge = getPath(p, 'image.badge.text', '')
                            || getPath(p, 'badgeQuantity.text', '')
                            || getPath(p, 'quantity.text', '');
                        const qm = String(qtyBadge).match(/(\d+)\s*шт/i);
                        if (qm) qty = qm[1];
                    }
                    return {
                        name: getPath(p, 'title.name.text', ''),
                        price,
                        qty,
                        shipmentStatus: deliveryStatus,
                        deliveryDate: cardDeliveryDate,
                        paymentStatus: itemPayment,
                        picture
                    };
                }).filter(it => it.picture || it.name || it.price);
            }

            // --- СУММА fallback (из cellList → «К оплате при получении») ---
            let fallbackAmount = '';
            // 1) Старая схема: leftBlock.cellList.cells → price (оставить каскадом, приоритет выше)
            const cells = getPath(order, 'leftBlock.cellList.cells', []);
            if (Array.isArray(cells) && cells.length > 0) {
                let total = 0;
                cells.forEach(c => {
                    const t = getPath(c, 'dsCell.rightBlock.price.price[0].text', '')
                        || getPath(c, 'rightBlock.price.price[0].text', '');
                    if (t.includes('₽')) total += parseFloat(parsePrice(t).replace(',', '.')) || 0;
                });
                if (total > 0) fallbackAmount = formatAmount(total);
            }
            // 2) НОВОЕ: сумма price.price[0].text по товарам rightBlock.products.products
            //    (cellList удалён из новой схемы Ozon). Только запасной источник.
            if (!fallbackAmount && Array.isArray(products) && products.length > 0) {
                let total = 0;
                products.forEach(p => {
                    const t = getPath(p, 'price.price[0].text', '');
                    if (t.includes('₽')) total += parseFloat(parsePrice(t).replace(',', '.')) || 0;
                });
                if (total > 0) fallbackAmount = formatAmount(total);
            }

            // --- СТАТУС ОПЛАТЫ (order-level) ---
            // Если все товары имеют одинаковый статус — используем как order-level.
            // При смешанных (есть «Не оплачен») — не угадываем, оставляем пустым.
            let paymentStatus = '';
            const paySet = new Set();
            items.forEach(it => { if (it.paymentStatus) paySet.add(it.paymentStatus); });
            if (paySet.size === 1) {
                paymentStatus = [...paySet][0];
            } else if (paySet.size === 0) {
                // Пробуем badgeStatus.text напрямую (если extractProductPaymentStatus не сработал)
                const badgeSet = new Set();
                if (Array.isArray(products)) {
                    products.forEach(p => {
                        const bt = getPath(p, 'badgeStatus.text', '');
                        if (bt) {
                            const n = normalizePaymentStatus(bt);
                            if (n) badgeSet.add(n);
                        }
                    });
                }
                if (badgeSet.size > 0) paymentStatus = pickBestPaymentStatus(badgeSet);
            }

            // Fallback 3: статус оплаты из cellList (orderlist JSON).
            // cellList.cells[].dsCell.centerBlock.title.text содержит
            // «К оплате при получении» / «Оплачено» / «Не оплачен» и т.п.
            // Это order-level статус оплаты, видимый на карточке заказа.
            if (!paymentStatus) {
                const cellPaySet = new Set();
                if (Array.isArray(cells)) {
                    cells.forEach(c => {
                        const cellTitle = getPath(c, 'dsCell.centerBlock.title.text', '')
                            || getPath(c, 'centerBlock.title.text', '');
                        if (cellTitle) {
                            const n = normalizePaymentStatus(cellTitle);
                            if (n) cellPaySet.add(n);
                        }
                    });
                }
                if (cellPaySet.size > 0) {
                    paymentStatus = pickBestPaymentStatus(cellPaySet);
                }
            }

            // --- УСЛОВИЯ N/A (B2) — вычисляются ДО возврата заказа ---
            // pickupPoint: адреса нет на orderlist (любая схема). Адрес не потерян —
            // он восстановится из orderdetails (detailsAddress) на этапе enrich.
            // Если fetch orderdetails упадёт — enrich перезапишет статус на FAIL (W-1).
            // Современная схема (26–27.11.2026): адрес лежит в subtitle
            // («Пункт Ozon: ул. …») и уже извлечён выше; если subtitle = «Доставка
            // в пункт выдачи» — адреса на orderlist нет, это N/A (не FAIL).
            if (!pickupPoint) {
                _na.push('pickupPoint');
            }
            // paymentStatus: заказ доставлен И хотя бы один источник оплаты существует
            // (badgeStatus / picture.badge / label / cellList), но статус не распознан.
            // Если в заказе НЕТ НИ ОДНОГО источника оплаты — это FAIL (поломка схемы), не N/A.
            const isDelivered = /доставлен|получен/i.test(deliveryStatus);
            if (isDelivered && !paymentStatus) {
                let hasPaySource = false;
                if (Array.isArray(products)) {
                    for (const p of products) {
                        if (getPath(p, 'badgeStatus.text', '')
                            || getPath(p, 'picture.badge', '')
                            || getPath(p, 'picture.label', '')
                            || getPath(p, 'badge', '')
                            || getPath(p, 'label', '')) {
                            hasPaySource = true;
                            break;
                        }
                    }
                }
                if (!hasPaySource && Array.isArray(cells)) {
                    for (const c of cells) {
                        if (getPath(c, 'dsCell.centerBlock.title.text', '')
                            || getPath(c, 'centerBlock.title.text', '')) {
                            hasPaySource = true;
                            break;
                        }
                    }
                }
                if (hasPaySource) _na.push('paymentStatus');
            }
            // cardDeliveryDate / fallbackAmount — N/A не ставятся:
            //   cardDeliveryDate — у доставленных OK из statusText, у «В пути» — окно доставки;
            //   fallbackAmount — всегда FAIL при отсутствии (сигнал, что сумма не извлекается).

            // --- ПЕРЕНОС per-product СТАТУСОВ ОПЛАТЫ (C1: jsonPayment в JSON-first) ---
            // Источник статуса — items[].paymentStatus = extractProductPaymentStatus(p)
            // → extractPaymentStatusFromAny(p) → badgeStatus fallback.
            const jsonPayment = items.map((it, pi) => ({
                productIdx: pi,
                status: it.paymentStatus,
                price: it.price
            })).filter(jp => jp.status);

            return {
                orderNumber,
                date,
                deliveryStatus,
                items,
                paymentStatus,
                fallbackAmount,
                pickupPoint,
                cardDeliveryDate,
                jsonPayment: jsonPayment.length ? jsonPayment : undefined,
                _dateFromLeftBlock,
                _statusText: statusText,
                // Год взят из текста Ozon (или дата относительная), а не угадан
                _yearExplicit: [statusText, subtitleText, titleText].some(t =>
                    hasExplicitYear(t) || /(^|[^а-яё])(сегодня|завтра)/i.test(t)),
                _na,
                _source: 'json'
            };
        }).filter(Boolean);

        return orders;
    }

    // Тонкая DOM-обёртка: читает state-orderList из document, парсит JSON
    // и делегирует чистое ядро parseOrdersV2JSON. Диагностика полей (logParseResult)
    // выполняется ЗДЕСЬ — у обёртки есть доступ к order._na, поэтому notApplicable
    // подставляется правильно (поля N/A не маскируют реальные поломки).
    function parseOrdersFromStateJSON() {
        try {
            const stateEl = document.querySelector('[id*="state-orderList"]');
            if (!stateEl) {
                Diagnostics.logError('', 'parseOrdersFromStateJSON.stateEl',
                    '[id*="state-orderList"] not found', 'stateEl not found');
                return [];
            }
            const raw = stateEl.getAttribute('data-state');
            if (!raw) {
                Diagnostics.logError('', 'parseOrdersFromStateJSON.dataState',
                    stateEl.outerHTML.slice(0, 500), 'data-state is empty');
                return [];
            }
            let json;
            try {
                json = JSON.parse(raw);
            } catch(parseErr) {
                Diagnostics.logError('', 'parseOrdersFromStateJSON.JSON.parse',
                    raw.slice(0, 500), parseErr);
                return [];
            }
            const ordersArr = json?.ordersV2;
            if (!Array.isArray(ordersArr) || ordersArr.length === 0) {
                Diagnostics.logParseResult('', 'parseOrdersFromStateJSON.ordersV2',
                    'json.ordersV2 (Array)', String(ordersArr?.length || 0));
                return [];
            }
            // Снимок полного JSON orderList (один раз на всю страницу)
            Diagnostics.snapshotRawData('[orderList]', null, raw, null);

            const orders = parseOrdersV2JSON(ordersArr);

            // Диагностика: логируем результат извлечения полей из JSON по одному
            // разу на заказ (поля сохранены как раньше). notApplicable берётся из
            // order._na (вычислен чистым ядром, см. B2).
            orders.forEach(order => {
                const na = order._na || [];
                // Дата заказа: как в старом коде — JSON.date логируется только когда
                // дата восстановлена из leftBlock-fallback (OK) или не найдена вовсе (FAIL).
                // Из statusText дата считается primary-источником и не логируется.
                if (order._dateFromLeftBlock) {
                    Diagnostics.logParseResult(order.orderNumber, 'JSON.date',
                        'fallback: leftBlock (title/common/textIcon) → parseRussianDate', order.date);
                } else if (!order.date) {
                    Diagnostics.logParseResult(order.orderNumber, 'JSON.date',
                        'parseRussianDate(statusText + leftBlock) → empty',
                        'дата заказа не определена (statusText: ' + (order._statusText || '') + ')');
                }
                Diagnostics.logParseResult(order.orderNumber, 'JSON.orderNumber',
                    'action.link → ?orderNumber= / ?order= / composerAction', order.orderNumber);
                Diagnostics.logParseResult(order.orderNumber, 'JSON.deliveryStatus',
                    'leftBlock.textIcon.text.text → normalizeStatus', order.deliveryStatus);
                Diagnostics.logParseResult(order.orderNumber, 'JSON.pickupPoint',
                    'leftBlock.title.text / leftBlock.subtitle.text', order.pickupPoint, na.includes('pickupPoint'));
                Diagnostics.logParseResult(order.orderNumber, 'JSON.cardDeliveryDate',
                    'leftBlock.subtitle.text → parseDeliveryDate', order.cardDeliveryDate);
                Diagnostics.logParseResult(order.orderNumber, 'JSON.itemsCount',
                    'rightBlock.products.products', String(order.items.length));
                Diagnostics.logParseResult(order.orderNumber, 'JSON.fallbackAmount',
                    'cellList.cells → price | products[].price', order.fallbackAmount);
                Diagnostics.logParseResult(order.orderNumber, 'JSON.paymentStatus',
                    'items / badgeStatus → normalizePaymentStatus', order.paymentStatus, na.includes('paymentStatus'));
            });

            console.log(`[Ozon Copier] JSON-first: извлечено ${orders.length} заказов из state-orderList`);
            return orders;
        } catch(e) {
            Diagnostics.logError('', 'parseOrdersFromStateJSON', '', e);
            return [];
        }
    }

    // ============================================================
    // 6. ПАРСИНГ ВСЕХ ЗАКАЗОВ
    // ============================================================
    // Стратегия (v9.11): JSON-first + структурный DOM-fallback.
    //   1) JSON-first — извлекаем заказы из state-orderList.ordersV2.
    //      Не зависит от хэшей CSS-классов; работает всегда, когда
    //      Ozon рендерит страницу (а state-orderList рендерится всегда).
    //   2) DOM-fallback — если JSON недоступен/пуст, ищем карточки в DOM.
    //      Массив известных хэшей + структурный поиск по ссылкам → section.
    function parseOrders() {
        // === Уровень 1: JSON-first ===
        const jsonOrders = parseOrdersFromStateJSON();
        if (jsonOrders.length > 0) {
            return jsonOrders;
        }

        // === Уровень 2: DOM-fallback (если JSON недоступен) ===
        // Сначала — СТРУКТУРНЫЙ якорь (data-widget="orderList"), он не зависит от
        // хэша класса. Затем — известные хэши контейнеров (от новых к старым):
        // Ozon периодически меняет суффикс: dw8_11 → d9w_11 → w9d_11 → d9w_12 → ...
        let cards = document.querySelectorAll('section[data-widget="orderList"] > div');
        if (cards.length === 0) {
            const CARD_SELECTORS = [
                'section[data-widget="orderList"]', // структурный (не зависит от хэша)
                'SECTION.d9w_12',   // актуальная разметка (2026-11-27)
                'SECTION.dw8_11',   // актуальная разметка (2026-07-30)
                'SECTION.d9w_11',   // предыдущая (v9.10)
                '.w9d_11',          // более старая (v9.8 / v9.9)
                'section[class*="dw8"]',
                'section[class*="d9w"]',
                'section[class*="w9d"]',
            ];
            for (const sel of CARD_SELECTORS) {
                cards = document.querySelectorAll(sel);
                if (cards.length > 0) break;
            }
        }

        // Структурный fallback: ищем по ссылкам на orderdetails,
        // поднимаемся до ближайшего <section> (НЕ привязываемся к хэшу класса).
        // Поддерживаем ОБА формата ссылок: ?orderNumber=… (новый) и ?order=… (старый).
        if (cards.length === 0) {
            const allLinks = document.querySelectorAll(
                'a[href*="/my/orderdetails"], a[href*="orderNumber="], a[href*="order="]'
            );
            const seenContainers = new Set();
            allLinks.forEach(a => {
                // Поднимаемся до блока заказа: section → [data-widget] → контейнер с хэш-суффиксом
                const container = a.closest('section')
                    || a.closest('[data-widget]')
                    || a.closest('[class*="_11"]')
                    || a.closest('[class*="_12"]');
                if (container) seenContainers.add(container);
            });
            if (seenContainers.size > 0) {
                cards = Array.from(seenContainers);
                console.log(`[Ozon Copier] DOM-fallback (структурный): найдено ${cards.length} контейнеров по ссылкам`);
            }
        }

        // Последний fallback: старый контейнер .x3d_11
        if (cards.length === 0) {
            const container = document.querySelector('.x3d_11');
            if (container) {
                const items = container.querySelectorAll(':scope > div');
                if (items.length > 0) {
                    const orders = Array.from(items).map(parseOrder).filter(Boolean);
                    const paymentGrid = extractPaymentFromOrderListJSON(items.length);
                    orders.forEach((o, oi) => {
                        if (paymentGrid[oi] && paymentGrid[oi].length > 0) {
                            o.jsonPayment = paymentGrid[oi];
                            const unique = [...new Set(paymentGrid[oi].map(v => v.status))];
                            if (unique.length === 1 && !o.paymentStatus) o.paymentStatus = unique[0];
                        }
                    });
                    return orders;
                }
            }
            console.warn('[Ozon Copier] Заказы не найдены ни в JSON, ни в DOM');
            return [];
        }

        const orders = Array.from(cards).map(parseOrder).filter(Boolean);
        // Привязываем per-product статусы оплаты из глобального JSON
        const paymentGrid = extractPaymentFromOrderListJSON(cards.length);
        orders.forEach((o, oi) => {
            // Если JSON дал per‑product статусы — кладём в order.jsonPayment
            if (paymentGrid[oi] && paymentGrid[oi].length > 0) {
                o.jsonPayment = paymentGrid[oi];
                // Если все товары имеют один статус — используем как order-level, иначе order-level не трогаем
                const unique = [...new Set(paymentGrid[oi].map(v => v.status))];
                if (unique.length === 1 && !o.paymentStatus) {
                    o.paymentStatus = unique[0];
                }
            }
        });
        return orders;
    }
// ============================================================
// СЕКЦИЯ: src/core/fetch.js
// Источник: ozon-orders-copier.user.js — блоки «7. ПОДГРУЗКА ТОВАРОВ С
//   ЦЕНАМИ ИЗ /my/orderdetails/» и «7b. ОБОЁРТКА С RETRY» (строки 1667–2159):
//   fetchOrderDetailsOnce (1673–2061), fetchOrderDetails (2071–2097),
//   enrichOrdersWithProducts (2099–2159).
// Зависимости: Diagnostics (enabled/logError/logParseResult/logDomProbe/
//   snapshotRawData/snapshotOrderDetails — объявлен в секции diagnostics);
//   DOM: document, DOMParser; платформа: fetch (через fetchWithTimeout),
//   AbortController, setTimeout, console; ядро: fetchWithTimeout,
//   backoffDelay, normalizeStatus, normalizePaymentStatus,
//   pickBestPaymentStatus, parseDeliveryDate, parseRussianDate,
//   formatDateParts, MONTHS_RU_NAMES, parsePrice, extractProductPaymentStatus,
//   extractPaymentStatusFromAny, mergePaymentStatus.
// Объявляет: extractAddressFromDoc, fetchOrderDetailsOnce, fetchOrderDetails,
//   enrichOrdersWithProducts.
// ============================================================
    // ============================================================
    // 7. ПОДГРУЗКА ТОВАРОВ С ЦЕНАМИ ИЗ /my/orderdetails/
    // ============================================================
    // Внутренняя функция: одна попытка загрузки orderdetails.
    // При сетевой/HTTP-ошибке выбрасывает исключение (ловится обёрткой fetchOrderDetails).
    // Таймаут попытки — 5 с (реальный, через fetchWithTimeout: и заголовки, и чтение тела).
    async function fetchOrderDetailsOnce(orderNumber, signal) {
        try {
            // Новый формат Ozon (с 26.11.2026): /my/orderdetails/?orderNumber=…&selectedTab=active
            // Старый формат (?order=…) сервер всё ещё понимает, но используем актуальный.
            const url = `/my/orderdetails/?orderNumber=${encodeURIComponent(orderNumber)}`;
            const resp = await fetchWithTimeout(url, { ms: 5000, signal, credentials: 'include' });
            if (!resp.ok) {
                // HTTP-ошибка → выбрасываем для retry в обёртке
                throw new Error(`HTTP ${resp.status} ${resp.statusText}`);
            }

            const html = await resp.text();
            const parser = new DOMParser();
            const doc = parser.parseFromString(html, 'text/html');

            // Глобальный индекс плашек оплаты с страницы orderdetails
            // (текст «ОПЛАЧЕН»/«НЕ ОПЛАЧЕН» рядом с карточками товаров)
            const pagePaymentHints = [];
            try {
                doc.querySelectorAll('span, div, p').forEach(el => {
                    const t = (el.textContent || '').trim();
                    if (!t || t.length > 32) return;
                    // «оплачен» / «оплачено» / «к оплате» — все варианты статуса оплаты
                    if (/оплачен|к\s+оплате/i.test(t)) pagePaymentHints.push(t);
                });
            } catch(e) {}

            // Ищем shipmentWidget-ы — каждый содержит товары одной отправки
            const shipmentWidgets = doc.querySelectorAll('[id*="shipmentWidget"]');
            const allItems = [];

            // Диагностика: если shipmentWidget-ов нет — структура страницы изменилась
            if (shipmentWidgets.length === 0) {
                Diagnostics.logError(orderNumber, 'fetchOrderDetails.shipmentWidgets',
                    html.substring(0, 3000), '[id*="shipmentWidget"] not found in orderdetails');
            }

            // Диагностика: снимок всех data-state shipmentWidget-ов (один раз на заказ)
            if (Diagnostics.enabled && shipmentWidgets.length > 0) {
                const _widgetsJSON = [];
                shipmentWidgets.forEach(el => {
                    const _raw = el.getAttribute('data-state') || '';
                    if (_raw) _widgetsJSON.push(_raw);
                });
                Diagnostics.snapshotRawData(orderNumber, null, null, _widgetsJSON.join('\n---WIDGET---\n'));
            }

            // Дата доставки: результат последнего распознанного shipmentWidget
            // (объявлена ЗДЕСЬ, на уровне fetchOrderDetailsOnce, т.к. используется
            // в return функции (см. { items, address, orderDate, deliveryDate });
            // внутри shipmentWidgets.forEach она только присваивается)
            let deliveryDate = '';
            let deliveryYearExplicit = false;

            shipmentWidgets.forEach(el => {
                const raw = el.getAttribute('data-state') || '';
                if (!raw) return;
                let json;
                try {
                    json = JSON.parse(raw);
                } catch(parseErr) {
                    // Диагностика: JSON.parse упал — логируем первые 500 символов
                    Diagnostics.logError(orderNumber, 'fetchOrderDetails.JSON.parse',
                        raw.substring(0, 500), parseErr);
                    return;
                }
                try {

                    // Статус этой отправки: header[0].textIcon.text.text
                    let shipmentStatus = '';
                    try {
                        shipmentStatus = json.header[0].textIcon.text.text || '';
                    } catch(e) {
                        // Диагностика: путь к shipmentStatus изменился
                        Diagnostics.logParseResult(orderNumber, 'shipmentStatus',
                            'json.header[0].textIcon.text.text', JSON.stringify(json.header).substring(0, 500));
                    }

                    // Дата доставки: собираем тексты из header[*] (header[1] и соседние)
                    try {
                        const headerTexts = [];
                        const headers = Array.isArray(json.header) ? json.header : [];
                        headers.forEach(h => {
                            try {
                                const t = h?.textIcon?.text?.text || h?.text?.text || h?.title || '';
                                if (t) headerTexts.push(String(t));
                            } catch(e) {}
                        });
                        // Также subtitle / description shipment-уровня
                        try {
                            if (json.subtitle?.text) headerTexts.push(String(json.subtitle.text));
                        } catch(e) {}
                        try {
                            if (json.description?.text) headerTexts.push(String(json.description.text));
                        } catch(e) {}

                        for (const ht of headerTexts) {
                            deliveryDate = parseDeliveryDate(ht);
                            if (deliveryDate) break;
                        }
                        // Если header не распарсился — fallback по сериализованным текстам shipment
                        if (!deliveryDate) {
                            const joined = headerTexts.join(' | ');
                            deliveryDate = parseDeliveryDate(joined);
                        }
                        // Fallback: фактическая дата получения из статуса для доставленных заказов
                        // ("Получен 29 июля" → 29.07.2026)
                        if (!deliveryDate) {
                            try {
                                const statusText = json.header[0]?.textIcon?.text?.text || '';
                                deliveryDate = parseRussianDate(statusText);
                            } catch(e) {}
                        }
                        deliveryYearExplicit = !!deliveryDate && headerTexts.some(hasExplicitYear);
                    } catch(e) {}

                    // Товары в этой отправке
                    const items = json.items || [];
                    items.forEach(item => {
                        const sellers = item.sellers || [];
                        sellers.forEach(seller => {
                            const products = seller.products || [];
                            products.forEach(p => {
                                const name = p.title?.name?.text;
                                if (!name || name.length < 3 || name.length > 300) {
                                    // Диагностика: имя товара не извлечено или не прошло валидацию
                                    Diagnostics.logParseResult(orderNumber, 'product.name',
                                        'p.title.name.text (3..300 chars)', name || JSON.stringify(p.title).substring(0, 300));
                                    return;
                                }

                                // Цена: price.price[0].text
                                let price = '';
                                try {
                                    price = parsePrice(p.price.price[0].text);
                                } catch(e) {
                                    // Диагностика: путь к цене изменился
                                    Diagnostics.logParseResult(orderNumber, 'product.price',
                                        'p.price.price[0].text', JSON.stringify(p.price).substring(0, 300));
                                }

                                // Количество: addToCartButton.action.quantity
                                let qty = '1';
                                try {
                                    const rawQty = p.addToCartButton?.action?.quantity;
                                    if (rawQty !== undefined && rawQty !== null) {
                                        const n = parseInt(rawQty, 10);
                                        if (!isNaN(n) && n > 0) qty = n.toString();
                                    }
                                } catch(e) {
                                    // Диагностика: путь к qty изменился
                                    Diagnostics.logParseResult(orderNumber, 'product.qty',
                                        'p.addToCartButton.action.quantity', JSON.stringify(p.addToCartButton).substring(0, 300));
                                }

                                // Фото: picture.image.image
                                let picture = '';
                                try {
                                    picture = p.picture.image.image || '';
                                } catch(e) {
                                    // Диагностика: путь к фото изменился
                                    Diagnostics.logParseResult(orderNumber, 'product.picture',
                                        'p.picture.image.image', JSON.stringify(p.picture).substring(0, 300));
                                }

                                // Оплата с плашки на товаре (ОПЛАЧЕН / НЕ ОПЛАЧЕН)
                                let itemPayment = '';
                                try {
                                    itemPayment = extractProductPaymentStatus(p);
                                } catch(e) {
                                    Diagnostics.logError(orderNumber, 'fetchOrderDetails.extractProductPaymentStatus',
                                        JSON.stringify(p).substring(0, 500), e);
                                }
                                // Если в JSON нет — пробуем вытащить из data-state raw product subtree
                                if (!itemPayment) {
                                    try {
                                        itemPayment = extractPaymentStatusFromAny(p);
                                    } catch(e) {
                                        Diagnostics.logError(orderNumber, 'fetchOrderDetails.extractPaymentStatusFromAny',
                                            JSON.stringify(p).substring(0, 500), e);
                                    }
                                }

                                // Диагностика: логируем итоговый результат извлечения полей товара
                                Diagnostics.logParseResult(orderNumber, 'product (final)',
                                    'name+price+qty+picture+payment',
                                    `name="${name}" price="${price}" qty="${qty}" pic="${picture ? 'OK' : 'EMPTY'}" pay="${itemPayment || 'EMPTY'}"`);

                                allItems.push({
                                    name: name,
                                    price: price,
                                    qty: qty,
                                    shipmentStatus: normalizeStatus(shipmentStatus),
                                    deliveryDate: deliveryDate,
                                    _yearExplicit: deliveryYearExplicit,
                                    paymentStatus: itemPayment,
                                    picture: picture
                                });
                            });
                        });
                    });
                } catch(e) {
                    // Диагностика: общая ошибка обработки shipmentWidget
                    Diagnostics.logError(orderNumber, 'fetchOrderDetails.shipmentWidget',
                        raw.substring(0, 500), e);
                }
            });

            // Извлекаем адрес пункта выдачи со страницы orderdetails (чистый каскад, см. E5)
            let detailsAddress = '';
            try {
                const extracted = extractAddressFromDoc(doc, orderNumber);
                detailsAddress = extracted.address;
            } catch(e) {
                Diagnostics.logError(orderNumber, 'fetchOrderDetails.detailsAddress', '', e);
            }

            // Диагностика: снимок HTML страницы orderdetails (без обрезки).
            // Ограничиваем 200 КБ, чтобы файл был читаемым, но без потери ключевых данных.
            const _detailsHtml = (html || '').slice(0, 200000);
            Diagnostics.snapshotOrderDetails(orderNumber, _detailsHtml, shipmentWidgets.length);

            // Плашки оплаты со страницы orderdetails
            const hintSet = new Set(
                pagePaymentHints.map(h => normalizePaymentStatus(h)).filter(Boolean)
            );
            const pagePay = pickBestPaymentStatus(hintSet);
            if (pagePay) {
                if (hintSet.size === 1) {
                    // Единая плашка на странице — заполняем пустые item-полы
                    allItems.forEach(it => {
                        if (!it.paymentStatus) it.paymentStatus = pagePay;
                    });
                } else if (allItems.length === 1) {
                    // Один товар + смешанные текстовки на странице:
                    // pickBestPaymentStatus отдаст «Не оплачен» при наличии
                    if (!allItems[0].paymentStatus) {
                        allItems[0].paymentStatus = pagePay;
                    } else {
                        // Если JSON сказал «Оплачен», а на странице есть «Не оплачен» — страница важнее
                        allItems[0].paymentStatus = pickBestPaymentStatus(
                            new Set([allItems[0].paymentStatus, pagePay])
                        );
                    }
                }
                // Если товаров несколько и плашки разные — не угадываем order-level paid
            }

            // B2b (SECONDARY): дата оформления заказа со страницы orderdetails.
            // Реальный селектор — диагностический: snapshot HTML + logParseResult.
            // Финальный селектор может уточняться после реального прогона (F8).
            let orderDate = '';
            let orderYearExplicit = false;
            try {
                const dateCandidates = [];
                doc.querySelectorAll('.tsBody400Small, .tsBody500Medium, .tsCompactControl400Small, [class*="tsBody"], [class*="tsHeadline"]').forEach(el => {
                    const t = (el.textContent || '').trim();
                    if (!t || t.length > 120) return;
                    // «Заказ от 6 июля», «Оформлен 6 июля», «от 6 июля» — типовые подписи даты заказа
                    if (/от\s+\d{1,2}\s+[а-яё]+|оформлен|заказ\s+(от|№)/i.test(t)) {
                        dateCandidates.push(t);
                    }
                });
                if (dateCandidates.length === 0 && doc.body) {
                    dateCandidates.push((doc.body.textContent || '').replace(/\s+/g, ' '));
                }
                for (const cand of dateCandidates) {
                    // Точный паттерн «от ДД месяца» (дата заказа, не доставки)
                    const m = cand.match(new RegExp(`от\\s+(\\d{1,2})\\s+(${MONTHS_RU_NAMES})${YEAR_RU_OPT}`, 'i'));
                    if (m) { orderDate = formatDateParts(m[1], m[2], m[3]); orderYearExplicit = !!m[3]; break; }
                    orderDate = parseRussianDate(cand);
                    if (orderDate) break;
                }
                if (orderDate) {
                    Diagnostics.logParseResult(orderNumber, 'JSON.orderDate',
                        'fallback: orderdetails (от ДД месяца → formatDateParts / parseRussianDate)', orderDate);
                } else {
                    Diagnostics.logParseResult(orderNumber, 'JSON.orderDate',
                        'orderdetails: дата оформления не распознана (snapshot HTML сохранён)', '');
                }
            } catch(e) {
                Diagnostics.logError(orderNumber, 'fetchOrderDetails.orderDate', '', e);
            }

            return { items: allItems, address: detailsAddress, orderDate, deliveryDate, orderYearExplicit, deliveryYearExplicit };
        } catch(e) {
            // AbortError не повторяем — отмена по сигналу вышестоящего кода
            if (e.name === 'AbortError') return { items: [], address: '' };
            // Пробрасываем ошибку в обёртку fetchOrderDetails для retry
            throw e;
        }
    }

    // Извлечение адреса пункта выдачи со страницы orderdetails.
    // Чистая по doc: работает с уже распарсенным document (querySelector/querySelectorAll).
    // Возвращает { address, probes } (probes — массив DOM-проб).
    // Каскад селекторов: Ozon периодически меняет хэш-префикс (b35_5_1 → b35_5_2 → ...),
    // поэтому сначала пробуем точные хэши, затем структурный fallback по контексту блока.
    // Диагностика logParseResult/detailsAddress + logDomProbe — здесь (как было в
    // fetchOrderDetailsOnce); Diagnostics безопасен при enabled=false.
    function extractAddressFromDoc(doc, orderNumber) {
        let detailsAddress = '';
        try {
            // 1) Точные селекторы для известных версий разметки (от новых к старым)
            const _addrHashSelectors = [
                '.b35_5_3-b4.tsBody400Small',   // актуальная разметка (июль 2026)
                '.b35_5_2-b4.tsBody400Small',   // предыдущая разметка
                '.b35_5_1-b4.tsBody400Small',   // более старая разметка
            ];
            let addrEl = null;
            for (const sel of _addrHashSelectors) {
                addrEl = doc.querySelector(sel);
                if (addrEl) break;
            }
            // 2) Структурный fallback: span внутри блока доставки [class*="b35"],
            //    чей текст начинается с «Пункт Ozon,» (полный адрес, а не лейбл «Пункт Ozon •»).
            //    Устойчив к любой смене хэша b35_5_X.
            if (!addrEl) {
                const _candidates = doc.querySelectorAll('[class*="b35"] span');
                for (const el of _candidates) {
                    const t = (el.textContent || '').trim();
                    // Матчит "Пункт Ozon, ..." и "Пункт выдачи крупногабаритных товаров Ozon, ..."
                    if (/^Пункт\s+(Ozon|выдачи)\s*,?\s*.+/i.test(t)) { addrEl = el; break; }
                }
            }
            // 2b) Партнёрские ПВЗ: «Ростовская область, Пункт Партнера 1296255».
            //    Адрес не начинается с «Пункт Ozon», поэтому шаг 2 его не ловит.
            //    Приоритет — элемент без лейбла «Доставка в пункт выдачи».
            if (!addrEl) {
                const _partner = doc.querySelectorAll('[class*="b35"] .tsBody400Small, [class*="b35"] span, [class*="b35"] div');
                const _matches = [];
                for (const el of _partner) {
                    const t = (el.textContent || '').trim();
                    if (!t || t.length > 400) continue;
                    if (/Пункт\s+Партн[её]ра/i.test(t)) _matches.push({ el, t });
                }
                const _clean = _matches.find(c => !/^Доставка\s+в\s+пункт\s+выдачи/i.test(c.t));
                if (_clean) addrEl = _clean.el;
                else if (_matches.length > 0) addrEl = _matches[0].el;
            }
            // 2c) Лейбл «Доставка в пункт выдачи» + адрес в соседнем элементе.
            //    Иногда адрес склеен с лейблом («Доставка в пункт выдачиРостовская…»)
            //    или лежит в соседнем узле — берём его и очищаем от лейбла ниже.
            if (!addrEl) {
                const _labels = doc.querySelectorAll('[class*="b35"] span, [class*="b35"] div');
                for (const el of _labels) {
                    const t = (el.textContent || '').trim();
                    if (!/^Доставка\s+в\s+пункт\s+выдачи$/i.test(t)) continue;
                    const next = el.nextElementSibling;
                    if (next) {
                        const nt = (next.textContent || '').trim();
                        if (nt && nt.length <= 400) { addrEl = next; break; }
                    }
                    const parent = el.parentElement;
                    if (parent) {
                        const pt = (parent.textContent || '').trim();
                        if (pt.length > t.length && pt.length <= 500) { addrEl = parent; break; }
                    }
                }
            }
            // Более полный адрес: "Пункт Ozon, Россия, Ростовская, ..., 30"
            if (addrEl) {
                let fullText = (addrEl.textContent || '').trim();
                // Убираем лейбл, если адрес склеен с ним («Доставка в пункт выдачиРостовская…»)
                fullText = fullText.replace(/^Доставка\s+в\s+пункт\s+выдачи\s*/i, '').trim();
                // Извлекаем после "Пункт Ozon, " — полный адрес
                const m = fullText.match(/Пункт\s+Ozon[,\s]+(.+)/i);
                detailsAddress = m ? m[1].trim() : fullText.replace(/^(Пункт\s+Ozon[,\s]*)/i, '');
            }
            if (!detailsAddress) {
                // 3) Последний шанс — тот же подход что и на orderlist: .tsCompactControl500Medium
                const altEl = doc.querySelector('.tsCompactControl500Medium');
                if (altEl && /пункт/i.test(altEl.textContent || '')) {
                    detailsAddress = (altEl.textContent || '').trim().replace(/^(Пункт Ozon[:\s]*)/i, '');
                }
            }
            // Диагностика: логируем результат извлечения адреса
            Diagnostics.logParseResult(orderNumber, 'detailsAddress',
                'каскад: .b35_5_3-b4 → .b35_5_2-b4 → .b35_5_1-b4 → [class*=b35] span{^Пункт (Ozon|выдачи)} → Пункт Партнера → лейбл «Доставка в пункт выдачи» → .tsCompactControl500Medium',
                detailsAddress);

            // Диагностика: пробы DOM-селекторов для detailsAddress на orderdetails.
            // Пробуем те же и дополнительные селекторы на doc (DOM страницы orderdetails).
            const _addrProbes = [];
            const _addrSelectors = [
                '.b35_5_3-b4.tsBody400Small',
                '.b35_5_2-b4.tsBody400Small',
                '.b35_5_1-b4.tsBody400Small',
                '.b35_5_3-b4',
                '.b35_5_2-b4',
                '.b35_5_1-b4',
                '.tsCompactControl500Medium',
                '.tsBody400Small',
                '.tsBody500Medium',
                '.tsCompactControl400Small',
                '[class*="pickup"]',
                '[class*="address"]',
                '[class*="point"]',
                '[class*="b35"]'
            ];
            _addrSelectors.forEach(sel => {
                try {
                    const els = doc.querySelectorAll(sel);
                    els.forEach((el, i) => {
                        if (i >= 8) return;
                        const txt = (el.textContent || '').trim().slice(0, 300);
                        const cls = (el.className && typeof el.className === 'string') ? el.className : '';
                        _addrProbes.push({
                            selector: sel,
                            found: true,
                            count: els.length,
                            text: txt,
                            className: cls,
                            tagName: el.tagName,
                            outerHTML: (el.outerHTML || '').slice(0, 400)
                        });
                    });
                    if (els.length === 0) {
                        _addrProbes.push({ selector: sel, found: false, count: 0, text: '', className: '', tagName: '', outerHTML: '' });
                    }
                } catch(e) {
                    _addrProbes.push({ selector: sel, found: false, count: 0, text: `ERROR: ${e.message}`, className: '', tagName: '', outerHTML: '' });
                }
            });
            // Поиск всех элементов с «пункт» / «пвз» / «выдач» на странице orderdetails
            try {
                const _allEls = doc.querySelectorAll('*');
                const _punktEls = [];
                _allEls.forEach(el => {
                    const t = (el.textContent || '').trim();
                    if (t.length > 0 && t.length < 200 && /пункт|пвз|выдач|адрес/i.test(t)) {
                        _punktEls.push(el);
                    }
                });
                _punktEls.slice(0, 12).forEach(el => {
                    const cls = (el.className && typeof el.className === 'string') ? el.className : '';
                    _addrProbes.push({
                        selector: '(text contains пункт/пвз/выдач/адрес)',
                        found: true,
                        count: _punktEls.length,
                        text: (el.textContent || '').trim().slice(0, 300),
                        className: cls,
                        tagName: el.tagName,
                        outerHTML: (el.outerHTML || '').slice(0, 400)
                    });
                });
            } catch(e) {}
            Diagnostics.logDomProbe(orderNumber, 'orderdetails', 'document', _addrProbes);
            return { address: detailsAddress, probes: _addrProbes };
        } catch(e) {
            Diagnostics.logError(orderNumber, 'fetchOrderDetails.detailsAddress', '', e);
            return { address: '', probes: [] };
        }
    }

    // ============================================================
    // 7b. ОБОЁРТКА С RETRY: до 3 попыток с экспоненциальной задержкой.
    // Защищает от «Failed to fetch» и временных HTTP-ошибок (429/502/503).
    // Таймаут попытки 5 с + backoff 0,5/1/2 с → общий лимит ~16–21 с на заказ.
    // НЕ бросает исключение: при исчерпании попыток возвращает { items, address, error }.
    //   - TimeoutError (внутренний таймаут) → НЕ тихий возврат: retry, потом error-поле.
    //   - AbortError (внешняя отмена) → тихий возврат { items: [], address: '' } как раньше.
    // ============================================================
    async function fetchOrderDetails(orderNumber, signal) {
        const MAX_RETRIES = 3;
        for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
            try {
                return await fetchOrderDetailsOnce(orderNumber, signal);
            } catch(e) {
                if (e.name === 'AbortError') return { items: [], address: '' };
                if (e.name === 'TimeoutError') {
                    console.warn(`[Ozon Copier] fetch timeout for ${orderNumber}, attempt ${attempt + 1}/${MAX_RETRIES}`);
                }
                if (attempt < MAX_RETRIES - 1) {
                    const delay = backoffDelay(attempt);
                    console.warn(`[Ozon Copier] fetch attempt ${attempt + 1}/${MAX_RETRIES} failed for ${orderNumber}, retry in ${Math.round(delay)}ms:`, e.message || e);
                    await new Promise(r => setTimeout(r, delay));
                    continue;
                }
                // Все попытки исчерпаны — формируем текст ошибки для пользователя
                const errText = (e.name === 'TimeoutError')
                    ? 'таймаут загрузки деталей заказа'
                    : ('HTTP ' + (e.message || 'ошибка загрузки деталей заказа'));
                console.warn(`[Ozon Copier] fetch error for ${orderNumber} after ${MAX_RETRIES} attempts:`, e);
                Diagnostics.logError(orderNumber, 'fetchOrderDetails (outer catch)', '', e);
                return { items: [], address: '', error: errText };
            }
        }
        return { items: [], address: '', error: 'таймаут загрузки деталей заказа' };
    }

    // options.signal — остановка пользователем: оставшиеся заказы сохраняют данные
    // из списка. options.state.blocked — Ozon начал отклонять запросы (403/429).
    async function enrichOrdersWithProducts(orders, onProgress, options) {
        const { signal = new AbortController().signal, state = {} } = options || {};
        // 4 одновременных запроса (было 2): вдвое быстрее на большом списке.
        // Умеренный параллелизм — не провоцирует rate-limit Ozon; при ошибке
        // срабатывает retry с backoff в fetchOrderDetails.
        // Длинная история: медленнее и с паузами, чтобы не вызвать капчу.
        const isLong = orders.length > 60;
        const CONCURRENCY = isLong ? 2 : 4;
        let rejectedInRow = 0;

        for (let i = 0; i < orders.length; i += CONCURRENCY) {
            if (signal.aborted || state.blocked) {
                const why = state.blocked
                    ? 'детали не загружены: Ozon ограничил запросы'
                    : 'детали не загружены: остановлено';
                orders.slice(i).forEach(o => {
                    o.error = why;
                    o.items = (o.items || []).map(it => ({ ...it, name: it.name || `(${why})` }));
                });
                break;
            }
            if (isLong && i > 0) await sleepWithSignal(400 + Math.random() * 500, signal);
            const batch = orders.slice(i, i + CONCURRENCY);
            const results = await Promise.all(
                batch.map(order => fetchOrderDetails(order.orderNumber, signal))
            );
            results.forEach((result, idx) => {
                const order = orders[i + idx];
                const data = result || { items: [], address: '' };
                const list = data.items || [];
                // Ошибка загрузки деталей (таймаут/HTTP после retry) — пробрасываем заказу,
                // чтобы copyOrders/showPreview/downloadXLSX показали причину вместо статичного текста.
                if (data.error) order.error = data.error;
                else if (signal.aborted && list.length === 0) order.error = 'детали не загружены: остановлено';
                rejectedInRow = /\b(403|429)\b/.test(data.error || '') ? rejectedInRow + 1 : 0;
                if (rejectedInRow >= 6) state.blocked = true;
                // Старые заказы: год в деталях сверяем с годом из списка
                if (order._fromArchive) alignDetailsYears(order, data);
                // Запасной адрес пункта выдачи со страницы orderdetails
                if (!order.pickupPoint && data.address) {
                    order.pickupPoint = data.address;
                }
                // B2: pickupPoint помечен N/A на этапе orderlist (title отсутствует,
                // subtitle = «Доставка в пункт выдачи»), адрес должен был восстановиться
                // из orderdetails (detailsAddress). Если fetch упал и адрес НЕ восстановлен —
                // это реальная потеря адреса → FAIL, а не N/A (записываем в ошибки).
                if ((order._na || []).includes('pickupPoint') && !order.pickupPoint) {
                    Diagnostics.logError(order.orderNumber,
                        'pickupPoint.N/A но detailsAddress не восстановлен',
                        'orderlist: leftBlock.title отсутствует, subtitle=«Доставка в пункт выдачи»',
                        'fetch orderdetails не дал адрес (data.address пуст или fetch упал)');
                    // W-1: явная запись в diff со статусом FAIL (не N/A): реальная потеря адреса.
                    // logError выше попадает в секцию «⚠️ Ошибки», но НЕ перезаписывает
                    // запись parseResults из этапа orderlist (там остался 🟡 N/A).
                    // Здесь перезаписываем: notApplicable=false → createParseResult даёт FAIL.
                    if (Diagnostics.enabled) {
                        Diagnostics.logParseResult(order.orderNumber, 'JSON.pickupPoint',
                            'leftBlock.title.text (N/A→FAIL: fetch упал, адрес не восстановлен)',
                            order.pickupPoint || '', false); // notApplicable=false → FAIL
                    }
                }
                // A3: дата доставки из orderdetails → на уровень заказа (для экспорта/сводки),
                // если на orderlist она пуста
                if (!order.cardDeliveryDate && data.deliveryDate) {
                    order.cardDeliveryDate = data.deliveryDate;
                }
                // B2b (SECONDARY): дата заказа из orderdetails, если primary-fallback не дал.
                // Если и тут пусто — дата уже зафиксирована в Diagnostics (parseOrdersFromStateJSON).
                if (!order.date && data.orderDate) {
                    order.date = data.orderDate;
                }
                // Fallback: дата доставки с orderlist-карточки (особенно «В пути»).
                // Оплата: item-level из JSON orderlist → item из orderdetails → order-level fallback.
                // При этом mergePaymentStatus не превращает unpaid→paid.
                // Детали не загрузились — не теряем товары и цены, полученные из списка.
                if (list.length === 0 && order.error && order.items && order.items.length > 0) {
                    order.items = order.items.map(it => ({ ...it, name: it.name || `(${order.error})` }));
                    return;
                }
                order.items = list.map((it, pi) => {
                    // Статус из JSON orderlist per‑product (точный)
                    // Маппинг: сначала по цене, затем по productIdx, затем для одного товара — любой статус
                    let jsonProductPay = '';
                    if (order.jsonPayment && order.jsonPayment.length > 0) {
                        const match = order.jsonPayment.find(jp => {
                            if (jp.price && it.price) {
                                return jp.price === it.price; // Нормализованная цена
                            }
                            return jp.productIdx === pi; // Fallback на индекс
                        });
                        if (match) {
                            jsonProductPay = match.status;
                        } else if (list.length === 1 && order.jsonPayment.length === 1) {
                            // Один товар — один статус из jsonPayment
                            jsonProductPay = order.jsonPayment[0].status;
                        } else if (pi < order.jsonPayment.length) {
                            // Простой индексный fallback (если цены не совпали)
                            jsonProductPay = order.jsonPayment[pi]?.status || '';
                        }
                    }
                    return {
                        ...it,
                        deliveryDate: it.deliveryDate || order.cardDeliveryDate || '',
                        paymentStatus: jsonProductPay || mergePaymentStatus(it.paymentStatus, order.paymentStatus)
                    };
                });
            });
            if (onProgress) onProgress(Math.min(i + CONCURRENCY, orders.length), orders.length);
        }

        return orders;
    }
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
// ============================================================
// СЕКЦИЯ: src/core/export-tsv.js
// Источник: ozon-orders-copier.user.js — секция «8. ФОРМАТИРОВАНИЕ В TSV»
//   (строки 2161–2280): formatTSV (2164–2280).
// Зависимости: ядро: safeCell (utils), mergePaymentStatus (statuses);
//   использует поля заказов (date, orderNumber, deliveryStatus, paymentStatus,
//   pickupPoint, cardDeliveryDate, items[], error, fallbackAmount).
// Платформа: нет (чистая функция, BOM — строковая константа).
// Объявляет: formatTSV.
// ============================================================
    // ============================================================
    // 8. ФОРМАТИРОВАНИЕ В TSV
    // ============================================================
    function formatTSV(orders) {
        const BOM = '\uFEFF';
        const sep = '\t';

        const headers = [
            'Дата заказа',
            '№ Заказа',
            'Статус доставки',
            'Товары',
            'Кол-во',
            'Сумма',
            'Статус оплаты',
            'Пункт выдачи',
            'Дата доставки',
            'Фото'
        ];

        let tsv = BOM + headers.join(sep) + '\n';

        let grandTotal = 0;
        let totalRows = 0;

        orders.forEach(o => {
            const hasItems = o.items && o.items.length > 0;

            // Если товары подгружены — используем их, иначе fallback (одна строка с наличными данными карточки).
            // fallbackAmount сохраняет сумму заказа даже при сбое загрузки деталей.
            const displayItems = hasItems
                ? o.items
                : [{
                    name: o.error || '(не удалось загрузить детали заказа)',
                    price: o.fallbackAmount || '',
                    qty: '1',
                    shipmentStatus: o.deliveryStatus || '',
                    deliveryDate: o.cardDeliveryDate || '',
                    paymentStatus: o.paymentStatus || '',
                    picture: ''
                }];

            // Сумма по заказу (только для итоговой строки)
            // Отменённые заказы не учитываются в общей сумме
            const isCancelled = o.deliveryStatus === '❌ Отменён';
            const orderTotal = hasItems
                ? o.items.reduce((s, item) => {
                    const p = parseFloat((item.price || '').replace(',', '.'));
                    return s + (isNaN(p) ? 0 : p);
                }, 0)
                : parseFloat((o.fallbackAmount || '').replace(',', '.'));
            if (!isNaN(orderTotal) && !isCancelled) grandTotal += orderTotal;

            displayItems.forEach((item, idx) => {
                // Очистка: табы/переносы в названии товара «разъезжают» строку
                // TSV по колонкам при вставке в Excel — заменяем их на пробел.
                const name = String(item.name || '').replace(/[\t\r\n]+/g, ' ');
                // Статус: на первой строке — order-level (если shipment пуст),
                // далее — статус конкретной отправки
                const displayStatus = (idx === 0)
                    ? (item.shipmentStatus || o.deliveryStatus || '')
                    : (item.shipmentStatus || '');
                // ПРоблема 2: для отменённых строк (весь заказ ИЛИ конкретный shipment)
                // очищаем «Кол-во», «Сумма» и «Статус оплаты».
                const rowCancelled = isCancelled || displayStatus.includes('❌ Отменён');
                const price = (hasItems && !rowCancelled) ? (item.price || '') : '';
                const qty = rowCancelled ? '' : (item.qty || '1');
                const picture = item.picture || '';
                // Дата доставки на КАЖДОЙ строке своего shipment (а не только idx===0)
                const deliveryDateRaw = item.deliveryDate || o.cardDeliveryDate || '';
                const pay = rowCancelled ? '' : mergePaymentStatus(item.paymentStatus, o.paymentStatus);
                // Префикс для «Готов к выдаче»
                const deliveryDate = (displayStatus.includes('Готов к выдаче') && deliveryDateRaw)
                    ? 'ожидает вручения до ' + deliveryDateRaw
                    : deliveryDateRaw;

                // safeCell защищает строковые ячейки от формульной инъекции
                // (= + - @ в начале). Числовые qty/price и пустые — без изменений.
                if (idx === 0) {
                    tsv += [
                        safeCell(o.date), // A: Дата заказа
                        safeCell(o.orderNumber), // B: № Заказа
                        safeCell(displayStatus), // C: Статус доставки
                        safeCell(name), // D: Товары
                        qty, // E: Кол-во
                        price, // F: Сумма
                        safeCell(pay), // G: Статус оплаты (item-level)
                        safeCell(o.pickupPoint), // H: Пункт выдачи
                        safeCell(deliveryDate), // I: Дата доставки (по shipment)
                        safeCell(picture) // J: Фото
                    ].join(sep) + '\n';
                } else {
                    // Дата и номер заказа — на КАЖДОЙ строке товара (как в XLSX):
                    // иначе строки 2+ выглядят пустыми, и автофильтр/сортировка
                    // в Excel «теряют» позиции многотоварного заказа.
                    tsv += [
                        safeCell(o.date), // A: Дата заказа
                        safeCell(o.orderNumber), // B: № Заказа
                        safeCell(displayStatus),
                        safeCell(name),
                        qty,
                        price,
                        safeCell(pay),
                        safeCell(o.pickupPoint),
                        safeCell(deliveryDate),
                        safeCell(picture)
                    ].join(sep) + '\n';
                }
                totalRows++;
            });
        });

        // Итоги
        if (orders.length > 0) {
            tsv += '\n';
            tsv += ['', '', '', '', '', '', '', '', '', ''].join(sep) + '\n';
            const grandTotalStr = isNaN(grandTotal) ? '' : formatAmount(grandTotal);
            tsv += ['ИТОГО:', orders.length + ' заказов, ' + totalRows + ' позиций', '', '', '', grandTotalStr, '', '', '', ''].join(sep) + '\n';
        }

        return tsv;
    }
// ============================================================
// СЕКЦИЯ: src/core/export-xlsx.js
// Источник: ozon-orders-copier.user.js — секция «12a. ПОСТРОЕНИЕ XLSX-КНИГИ»
//   (строки 2538–2754): buildXlsxWorkbook (2544–2754). Все вспомогательные
//   функции внутри тела (arrow-helper'ы price/qtyNum) — часть тела функции.
// ЕДИНСТВЕННОЕ изменение против монолита (DI-рефакторинг, согласован в плане):
//   - сигнатура: buildXlsxWorkbook(deduped, imageCache, ExcelJSRef);
//   - в теле `ExcelJS.` → `ExcelJSRef.` (рабочие вхождения, НЕ комментарии).
// Вызовы buildXlsxWorkbook(deduped, imageCache) из обёрток будут адаптированы
// на этапе 2: buildXlsxWorkbook(deduped, imageCache, ExcelJS), где ExcelJS —
// глобал платформы (userscript: @require; extension: lib/exceljs.min.js).
// Тесты ядра будут вызывать buildXlsxWorkbook(orders, cache, exceljsStub).
// Зависимости: ядро: safeCell (utils), mergePaymentStatus (statuses),
//   Diagnostics.logImage (diagnostics — в catch вставки картинки);
//   платформа: console; использует поля заказов (date, orderNumber,
//   deliveryStatus, paymentStatus, pickupPoint, cardDeliveryDate, items[],
//   error, fallbackAmount) и imageCache (Map: picture → {buffer, extension}).
// Платформа: ExcelJS — через параметр ExcelJSRef (DI, не глобал).
// Объявляет: buildXlsxWorkbook.
// ============================================================
    // ============================================================
    // 12a. ПОСТРОЕНИЕ XLSX-КНИГИ (вынесено для юнит-тестов F4)
    // Создаёт и возвращает workbook через глобальный ExcelJS.
    // 10 колонок по словарю B1: «Дата заказа» первой (A), остальные сдвинуты на +1.
    // Логика идентична в userscript и extension (проверяется sync-check F6).
    // ============================================================
    function buildXlsxWorkbook(deduped, imageCache, ExcelJSRef) {
        const workbook = new ExcelJSRef.Workbook();
        workbook.creator = 'Ozon Copier';
        const ws = workbook.addWorksheet('Заказы');

        const HEADER_FILL = '1F4E79';
        const HEADER_FONT_COLOR = 'FFFFFF';

        // Заголовки (10 колонок, единый словарь B1: в TSV и XLSX — «Статус доставки»)
        const headers = ['Дата заказа', '№ Заказа', 'Статус доставки', 'Товары', 'Кол-во', 'Сумма', 'Статус оплаты', 'Пункт выдачи', 'Дата доставки', 'Фото'];
        headers.forEach((h, i) => {
            const cell = ws.getCell(1, i + 1);
            cell.value = h;
            cell.font = { bold: true, color: { argb: HEADER_FONT_COLOR }, size: 12 };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_FILL } };
            cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
            cell.border = {
                top: { style: 'thin' }, bottom: { style: 'thin' },
                left: { style: 'thin' }, right: { style: 'thin' }
            };
        });

        // Ширина колонок (A: 14 — дата заказа)
        ws.columns = [
            { width: 14 }, // A: Дата заказа
            { width: 20 }, // B: № Заказа
            { width: 24 }, // C: Статус доставки
            { width: 55 }, // D: Товары
            { width: 22 }, // E: Кол-во
            { width: 13 }, // F: Сумма
            { width: 22 }, // G: Статус оплаты
            { width: 28 }, // H: Пункт выдачи
            { width: 18 }, // I: Дата доставки (диапазоны 17–18.07.2026)
            { width: 18 }  // J: Фото
        ];

        // Фиксация шапки
        ws.views = [{ state: 'frozen', ySplit: 1 }];

        // Данные
        let row = 2;
        const IMG_HEIGHT = 60; // px — высота картинки в ячейке

        deduped.forEach(o => {
            const hasItems = o.items && o.items.length > 0;
            const displayItems = hasItems
                ? o.items
                : [{
                    name: o.error || '(не удалось загрузить детали заказа)',
                    price: '',
                    qty: '1',
                    shipmentStatus: '',
                    deliveryDate: o.cardDeliveryDate || '',
                    paymentStatus: o.paymentStatus || '',
                    picture: ''
                }];
            // Весь заказ отменён? (для очистки колонок «Кол-во»/«Сумма»/«Статус оплаты»)
            const isCancelled = o.deliveryStatus === '❌ Отменён';

            displayItems.forEach((item, idx) => {
                // Очистка: табы/переносы в названии товара (консистентно с TSV).
                const name = String(item.name || '').replace(/[\t\r\n]+/g, ' ');
                const displayStatus = (idx === 0)
                    ? (item.shipmentStatus || o.deliveryStatus || '')
                    : (item.shipmentStatus || '');
                // Проблема 2: для отменённых строк (весь заказ ИЛИ конкретный shipment)
                // очищаем «Кол-во», «Сумма» и «Статус оплаты».
                const rowCancelled = isCancelled || displayStatus.includes('❌ Отменён');
                const price = (hasItems && !rowCancelled) ? (() => {
                    const v = String(item.price || '').replace(',', '.');
                    const n = parseFloat(v);
                    return isNaN(n) ? (item.price || '') : n;
                })() : '';
                const qtyNum = rowCancelled ? '' : (() => {
                    const n = parseInt(item.qty, 10);
                    return !isNaN(n) && n > 0 ? n : 1;
                })();
                const picture = item.picture || '';
                const deliveryDateRaw = item.deliveryDate || o.cardDeliveryDate || '';
                const pay = rowCancelled ? '' : mergePaymentStatus(item.paymentStatus, o.paymentStatus);
                // Префикс для «Готов к выдаче»
                const deliveryDateDisplay = (displayStatus.includes('Готов к выдаче') && deliveryDateRaw)
                    ? 'ожидает вручения до ' + deliveryDateRaw
                    : deliveryDateRaw;

                // safeCell защищает строковые ячейки от формульной инъекции
                // (= + - @ в начале). Числовые qtyNum/price остаются числами.
                // Дата и номер заказа — на КАЖДОЙ строке товара: иначе строки 2+
                // выглядят пустыми, и автофильтр/сортировка «теряют» позиции.
                ws.getCell(row, 1).value = safeCell(o.date); // A: Дата заказа
                ws.getCell(row, 2).value = safeCell(o.orderNumber); // B: № Заказа

                ws.getCell(row, 3).value = safeCell(displayStatus); // C: Статус доставки
                ws.getCell(row, 4).value = safeCell(name); // D: Товары
                ws.getCell(row, 5).value = qtyNum; // E: Кол-во (число)
                ws.getCell(row, 6).value = price; // F: Сумма (число)
                ws.getCell(row, 6).numFmt = '#,##0.00';
                ws.getCell(row, 7).value = safeCell(pay); // G: Статус оплаты
                ws.getCell(row, 8).value = safeCell(o.pickupPoint); // H: Пункт выдачи

                // I: Дата / диапазон доставки — всегда текст (без timezone-сдвига)
                ws.getCell(row, 9).value = safeCell(String(deliveryDateDisplay));

                // Вставляем картинку в колонку J (col=9, 0-based)
                if (picture && imageCache.has(picture)) {
                    const cached = imageCache.get(picture);
                    try {
                        const imageId = workbook.addImage({
                            buffer: cached.buffer,
                            extension: cached.extension
                        });
                        ws.addImage(imageId, {
                            tl: { col: 9, row: row - 1 },
                            ext: { width: IMG_HEIGHT, height: IMG_HEIGHT },
                            editAs: 'oneCell'
                        });
                        ws.getRow(row).height = IMG_HEIGHT * 0.75;
                    } catch(e) {
                        console.warn('[Ozon Copier] Ошибка вставки картинки:', e);
                        // Диагностика: не удалось вставить картинку в Excel
                        Diagnostics.logImage(picture, '', 0, 'EXCEL_INSERT_ERROR', e);
                        ws.getCell(row, 10).value = picture;
                    }
                } else if (picture && !imageCache.has(picture)) {
                    ws.getCell(row, 10).value = picture;
                }

                // Стили для строки (10 колонок)
                const isEvenRow = (row % 2 === 0);
                const rowFill = isEvenRow
                    ? { type: 'pattern', pattern: 'solid', fgColor: { argb: 'F2F7FB' } }
                    : { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF' } };
                for (let c = 1; c <= 10; c++) {
                    const cell = ws.getCell(row, c);
                    cell.fill = rowFill;
                    cell.border = {
                        top: { style: 'thin' }, bottom: { style: 'thin' },
                        left: { style: 'thin' }, right: { style: 'thin' }
                    };
                    cell.alignment = { vertical: 'middle', wrapText: true };
                    if (c === 5 || c === 6 || c === 9) {
                        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
                    }
                }

                row++;
            });
        });

        // Автофильтр
        ws.autoFilter = { from: 'A1', to: `J${row - 1}` };

        // Условное форматирование по статусам доставки (колонка C — 8 статусов)
        const lastDataRow = row - 1;
        if (lastDataRow >= 2) {
            ws.addConditionalFormatting({
                ref: `C2:C${lastDataRow}`,
                rules: [
                    //  Зелёные: Доставлен, Готов к выдаче
                    { type: 'containsText', operator: 'containsText', text: 'Доставлен', style: { fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'C6EFCE' } }, font: { color: { argb: '006100' } } } },
                    { type: 'containsText', operator: 'containsText', text: 'Готов к выдаче', style: { fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'C6EFCE' } }, font: { color: { argb: '006100' } } } },
                    //  Жёлтые: Передаётся, Передан, В пути
                    { type: 'containsText', operator: 'containsText', text: 'Передаётся', style: { fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEB9C' } }, font: { color: { argb: '9C5700' } } } },
                    { type: 'containsText', operator: 'containsText', text: 'Передан', style: { fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEB9C' } }, font: { color: { argb: '9C5700' } } } },
                    { type: 'containsText', operator: 'containsText', text: 'В пути', style: { fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEB9C' } }, font: { color: { argb: '9C5700' } } } },
                    //  Красно-розовый: Отменён
                    { type: 'containsText', operator: 'containsText', text: 'Отменён', style: { fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC7CE' } }, font: { color: { argb: '9C0006' } } } },
                    //  Серо-голубой: Собирается, Обрабатывается
                    { type: 'containsText', operator: 'containsText', text: 'Собирается', style: { fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'D9E2F3' } }, font: { color: { argb: '1F3864' } } } },
                    { type: 'containsText', operator: 'containsText', text: 'Обрабатывается', style: { fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'D9E2F3' } }, font: { color: { argb: '1F3864' } } } },
                ]
            });
        }

        // Условное форматирование по статусам оплаты (колонка G)
        ws.addConditionalFormatting({
            ref: `G2:G${lastDataRow}`,
            rules: [
                { type: 'containsText', operator: 'containsText', text: 'Оплачен', style: { fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'C6EFCE' } }, font: { color: { argb: '006100' } } } },
                { type: 'containsText', operator: 'containsText', text: 'Не оплачен', style: { fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC7CE' } }, font: { color: { argb: '9C0006' } } } },
                { type: 'containsText', operator: 'containsText', text: 'При получении', style: { fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEB9C' } }, font: { color: { argb: '9C5700' } } } },
                { type: 'containsText', operator: 'containsText', text: 'Ожидает оплаты', style: { fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEB9C' } }, font: { color: { argb: '9C5700' } } } },
                { type: 'containsText', operator: 'containsText', text: 'Частично', style: { fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEB9C' } }, font: { color: { argb: '9C5700' } } } },
                { type: 'containsText', operator: 'containsText', text: 'Возврат', style: { fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'E4DFEC' } }, font: { color: { argb: '4F2F6C' } } } },
            ]
        });

        // Итоговая строка с формулой SUMIF (не учитывает отменённые)
        const summaryRow = row;
        const summaryFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'D6E4F0' } };
        ws.mergeCells(summaryRow, 5, summaryRow, 6);
        ws.getCell(summaryRow, 5).value = 'ИТОГО (без отмен):';
        ws.getCell(summaryRow, 5).font = { bold: true, size: 12 };
        ws.getCell(summaryRow, 5).alignment = { horizontal: 'right', vertical: 'middle' };
        ws.getCell(summaryRow, 5).fill = summaryFill;
        ws.getCell(summaryRow, 6).fill = summaryFill;
        ws.getCell(summaryRow, 7).value = {
            formula: `SUMIF(C2:C${lastDataRow},"<>❌ Отменён",F2:F${lastDataRow})`
        };
        ws.getCell(summaryRow, 7).font = { bold: true, size: 12 };
        ws.getCell(summaryRow, 7).numFmt = '#,##0.00';
        ws.getCell(summaryRow, 7).fill = summaryFill;
        for (let c = 1; c <= 10; c++) {
            ws.getCell(summaryRow, c).border = {
                top: { style: 'double' }, bottom: { style: 'thin' },
                left: { style: 'thin' }, right: { style: 'thin' }
            };
        }

        return workbook;
    }
// ============================================================
// СЕКЦИЯ: src/ui/ui.js
// Источник: ozon-orders-copier.user.js (userscript; идентичен
//   extension/content.js — проверено sync-check: расхождений нет).
//   Диапазон: секция «9. ПОКАЗ ПРЕДПРОСМОТРА» (строка 2282) —
//   конец init() (строка 3452), НО БЕЗ:
//     - copyToClipboard (строки 2381–2400) — перенесена в платформенные
//       обёртки src/platforms/userscript.js / extension.js;
//     - секции «12a. ПОСТРОЕНИЕ XLSX-КНИГИ» (строки 2538–2754) — уже
//       выделена в ядро src/core/export-xlsx.js (buildXlsxWorkbook);
//     - гарда module.exports (строки 3454–3478) — его добавит build этапа 3.
//   Обёртки IIFE ('use strict' / (function() { ... })();) не включены —
//   общий скоуп сборки.
// ЕДИНСТВЕННОЕ изменение против монолита (DI-адаптация, согласована):
//   - downloadXLSX: buildXlsxWorkbook(orders, imageCache)
//     → buildXlsxWorkbook(orders, imageCache, ExcelJS),
//     где ExcelJS — глобал платформы (userscript: @require;
//     extension: lib/exceljs.min.js в manifest).
//   Прямых обращений к new ExcelJS.Workbook() в UI-секции НЕТ
//   (workbook создаётся только в ядре buildXlsxWorkbook).
// v9.43 (26–27.11.2026): кнопки собирают заказы через collectOrdersWithArchive
//   = активная вкладка + архив «Завершённые» за период из панели (v9.44).
// Зависимости: ядро (escapeHtml, parseOrders, dedupeOrders,
//   enrichOrdersWithProducts, formatTSV, fetchWithTimeout,
//   fetchArchiveOrders, detectImageType, Diagnostics, SCRIPT_VERSION);
//   платформа (copyToClipboard, ExcelJS); DOM.
// Объявляет: showPreview, showStage, hideStage, showToast, collectOrdersWithArchive,
//   copyOrders, downloadXLSX, buildDiagnosticsMarkdown, exportDiagnostics,
//   addButton, init (+ внутренние helper'ы orderTotalStr, fetchImage).
// ============================================================

    // ============================================================
    // 9. ПОКАЗ ПРЕДПРОСМОТРА
    // ============================================================
    function showPreview(orders) {
        const existing = document.querySelector('.ozon-copy-counter');
        if (existing) existing.remove();

        const div = document.createElement('div');
        div.className = 'ozon-copy-counter';

        let html = '<table>';
        html += `<tr><td colspan="3" style="font-weight:700;font-size:14px;padding-bottom:6px;">📊 Найдено заказов: ${orders.length}</td></tr>`;

        let grandTotal = 0;
        let totalItems = 0;
        let withPics = 0;
        orders.forEach(o => {
            const hasItems = o.items && o.items.length > 0;
            const itemCount = hasItems ? o.items.length : 0;
            totalItems += itemCount || 1;

            const isCancelled = o.deliveryStatus === '❌ Отменён';
            const orderTotal = hasItems
                ? o.items.reduce((s, item) => {
                    const p = parseFloat((item.price || '').replace(',', '.'));
                    return s + (isNaN(p) ? 0 : p);
                }, 0)
                : parseFloat((o.fallbackAmount || '').replace(',', '.'));
            if (!isNaN(orderTotal) && !isCancelled) grandTotal += orderTotal;

            const firstItem = hasItems ? o.items[0] : null;
            const hasPic = firstItem && firstItem.picture ? ' 📸' : '';
            if (firstItem && firstItem.picture) withPics++;
            // Обрезка по code points (не режет суррогатные пары эмодзи).
            // Если детали не загрузились (error) — показываем текст ошибки вместо статичного плейсхолдера.
            const previewName = firstItem
                ? (() => {
                    const chars = Array.from(String(firstItem.name || ''));
                    return chars.slice(0, 50).join('') + (chars.length > 50 ? '…' : '');
                })()
                : (o.error || '(не удалось загрузить детали заказа)');
            const moreCount = hasItems ? o.items.length - 1 : 0;

            // ВСЕ подставляемые значения экранируем (XSS: <img onerror=...> в orderNumber/названии/цене)
            html += `<tr>
                <td>
                    <small><b>${escapeHtml(o.orderNumber)}</b></small>
                    ${previewName ? `<span class="product-name">${escapeHtml(previewName)}</span>` : ''}
                    ${moreCount > 0 ? `<span style="color:#999;font-size:11px;">+${escapeHtml(moreCount)} товаров</span>` : ''}
                </td>
                <td>
                    ${hasItems ? o.items.map(i => escapeHtml(i.price)).join('+') : ''}
                </td>
                <td>${hasPic ? '📸' : ''}</td>
            </tr>`;
        });

        function orderTotalStr(val) {
            if (isNaN(val) || val === 0) return '—';
            return formatAmount(val);
        }

        const grandTotalStr = orderTotalStr(grandTotal);
        html += `<tr class="summary"><td style="font-weight:700;">💵 Всего: ${grandTotalStr}₽ (${totalItems} товаров${withPics ? ', '+withPics+' с фото' : ''})</td><td style="font-weight:700;">${grandTotalStr}</td><td></td></tr>`;
        html += '</table>';

        div.innerHTML = html;
        document.body.appendChild(div);
        requestAnimationFrame(() => div.classList.add('ozon-copy-counter--show'));
        setTimeout(() => {
            div.classList.remove('ozon-copy-counter--show');
            setTimeout(() => div.remove(), 300);
        }, 10000);
    }

    // ============================================================
    // 10. ПОКАЗ ПРОГРЕССА
    // ============================================================
    // Панель прогресса. Если передан onStop — с кнопкой «Остановить».
    function showStage(text, onStop) {
        let el = document.querySelector('.ozon-copy-progress');
        if (!el) {
            el = document.createElement('div');
            el.className = 'ozon-copy-progress';
            el.innerHTML = '<div class="spinner"></div><span class="text"></span>';
            const stop = document.createElement('button');
            stop.type = 'button';
            stop.className = 'ozon-stop-btn';
            stop.title = 'Остановить текущий этап. Уже загруженное сохранится в выгрузке';
            stop.style.cssText = 'padding:6px 12px; border:1px solid #c62828; border-radius:8px; ' +
                'background:#fff; color:#c62828; cursor:pointer; font-size:14px;';
            stop.addEventListener('click', () => {
                stop.disabled = true;
                stop.textContent = 'Останавливаю...';
                if (stop._onStop) stop._onStop();
            });
            el.appendChild(stop);
            document.body.appendChild(el);
        }
        el.querySelector('.text').textContent = text;
        const stop = el.querySelector('.ozon-stop-btn');
        if (stop._onStop !== onStop) {
            stop._onStop = onStop;
            stop.disabled = false;
            stop.textContent = 'Остановить';
        }
        stop.style.display = onStop ? '' : 'none';
    }

    function hideStage() {
        const el = document.querySelector('.ozon-copy-progress');
        if (el) el.remove();
    }

    // ============================================================
    // 11. КОПИРОВАНИЕ
    // ============================================================

    function showToast(msg, type = 'success', ms = 5000) {
        const existing = document.querySelector('.ozon-copy-toast');
        if (existing) existing.remove();

        const toast = document.createElement('div');
        toast.className = `ozon-copy-toast ozon-copy-toast--${type}`;
        document.body.appendChild(toast);

        // Текст сообщения
        const textSpan = document.createElement('span');
        textSpan.textContent = msg;
        textSpan.style.cssText = 'flex:1; word-break:break-word;';
        toast.appendChild(textSpan);

        // Кнопка копирования текста ошибки
        if (type === 'error') {
            const copyBtn = document.createElement('button');
            copyBtn.textContent = '📋';
            copyBtn.title = 'Скопировать текст ошибки';
            copyBtn.style.cssText =
                'flex-shrink:0; margin-left:10px; padding:4px 8px; border:1px solid #ef9a9a; ' +
                'border-radius:6px; background:#fff; color:#c62828; cursor:pointer; ' +
                'font-size:16px; line-height:1; transition:background 0.15s;';
            copyBtn.addEventListener('mouseenter', () => { copyBtn.style.background = '#ffebee'; });
            copyBtn.addEventListener('mouseleave', () => { copyBtn.style.background = '#fff'; });
            copyBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                navigator.clipboard.writeText(msg).then(() => {
                    copyBtn.textContent = '✅';
                    setTimeout(() => { copyBtn.textContent = '📋'; }, 1500);
                }).catch(() => {
                    // Fallback для старых браузеров
                    const ta = document.createElement('textarea');
                    ta.value = msg;
                    ta.style.cssText = 'position:fixed;left:-9999px;';
                    document.body.appendChild(ta);
                    ta.select();
                    document.execCommand('copy');
                    document.body.removeChild(ta);
                    copyBtn.textContent = '✅';
                    setTimeout(() => { copyBtn.textContent = '📋'; }, 1500);
                });
            });
            toast.appendChild(copyBtn);
        }

        // Toast — flex-контейнер для span + button
        toast.style.display = 'flex';
        toast.style.alignItems = 'flex-start';
        toast.style.maxWidth = 'min(520px, calc(100vw - 48px))';
        toast.style.boxSizing = 'border-box';

        requestAnimationFrame(() => toast.classList.add('ozon-copy-toast--show'));
        setTimeout(() => {
            toast.classList.remove('ozon-copy-toast--show');
            setTimeout(() => toast.remove(), 300);
        }, ms);
    }

    // ============================================================
    // 11b. СБОР ЗАКАЗОВ: актуальные + архив «Завершённые» за выбранный период
    // ============================================================
    let exportRunning = false;

    // Период из панели. Бросает Error с понятным текстом при неверных датах.
    function getSelectedRange() {
        const val = (sel) => (document.querySelector(sel) || {}).value || '';
        return buildOrdersRange(val('.ozon-period-select') || String(ORDERS_LAST_MONTH_DAYS),
            val('.ozon-period-from'), val('.ozon-period-to'));
    }

    // Загрузка архива никогда не бросает исключение: при сбое возвращаем то, что
    // успели получить, а причину — в archive.reason / archive.error.
    async function collectOrdersWithArchive(statusCb, range) {
        const r = range || buildOrdersRange(String(ORDERS_LAST_MONTH_DAYS));
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        // Период целиком в прошлом («до» раньше сегодня) — актуальные заказы не нужны.
        let active = [];
        if (!r.to || r.to >= today) {
            // Если открыта вкладка «Завершённые», на странице лежит начало архива:
            // его загрузим ниже, а актуальные берём отдельным запросом.
            const onArchive = /[?&]selectedTab=archive/.test(location.search);
            active = onArchive
                ? (await fetchOrdersFromTab('active', { maxPages: 3 })).orders
                : parseOrders();
        }

        if (statusCb) statusCb('⏳ Загружаю завершённые...');
        const stage = new AbortController();
        const onStop = () => stage.abort();
        showStage(`Завершённые заказы (${r.label}): начинаю загрузку`, onStop);
        const archive = await fetchArchiveOrders(r, {
            signal: stage.signal,
            onProgress: ({ count, oldest }) => {
                const upTo = oldest ? `, дошли до ${oldest.toLocaleDateString('ru-RU')}` : '';
                showStage(`Загружено заказов: ${count}${upTo}`, onStop);
            }
        });
        hideStage();

        const merged = dedupeOrders([...active, ...archive.orders]);
        console.log(`[Ozon Copier] Архив (${r.label}): ${archive.orders.length} из ${archive.total}, остановка: ${archive.reason}`);
        return { orders: merged, activeCount: active.length, archiveCount: archive.orders.length, archive, range: r };
    }

    // Детали заказов с прогрессом и остановкой. Возвращает текст предупреждений.
    async function loadDetails(collected, statusCb) {
        const stage = new AbortController();
        const onStop = () => stage.abort();
        const state = {};
        const total = collected.orders.length;
        const show = (n) => {
            statusCb(`⏳ Загружаю товары (${n}/${total})...`);
            showStage(`📦 Загружаю товары: ${n}/${total}`, onStop);
        };
        show(0);
        await enrichOrdersWithProducts(collected.orders, show, { signal: stage.signal, state });
        hideStage();

        // Год мог уточниться по странице заказа — проверяем период ещё раз.
        const archived = collected.orders.filter(o => o._fromArchive);
        const keep = new Set(filterOrdersByRange(archived, collected.range));
        collected.orders = collected.orders.filter(o => !o._fromArchive || keep.has(o));

        const warnings = [];
        const a = collected.archive;
        if (a.reason === 'stopped') warnings.push('Список остановлен вами, более старых заказов в выгрузке нет.');
        if (a.reason === 'blocked' || a.reason === 'error') {
            warnings.push(`Список загружен не полностью (${a.error}). Откройте Ozon, пройдите проверку, если она есть, и повторите.`);
        }
        if (a.reason === 'limit') warnings.push('Достигнут предел числа страниц, список может быть неполным.');
        if (state.blocked) warnings.push('Ozon ограничил запросы, часть деталей не загружена.');
        const failed = collected.orders.filter(o => o.error).length;
        if (failed) warnings.push(`Без деталей: ${failed} заказов (в файле данные из списка).`);
        const inferred = collected.orders.filter(o => o._yearInferred
            && Date.now() - o._anchorTs > 300 * 24 * 60 * 60 * 1000).length;
        if (inferred) warnings.push(`У ${inferred} старых заказов Ozon не указал год, он восстановлен по порядку в списке. Проверьте даты.`);
        return warnings;
    }

    // Самый ранний заказ — чтобы было видно, докуда дошла выгрузка.
    function oldestOrderText(orders) {
        const ts = orders.map(orderDoneDate).filter(Boolean).map(d => d.getTime());
        return ts.length ? `, самый ранний: ${new Date(ts.reduce((a, b) => Math.min(a, b))).toLocaleDateString('ru-RU')}` : '';
    }

    function emptyText(collected) {
        const a = collected.archive;
        return `❌ Заказы не найдены (${collected.range.label})` + (a.error ? `: ${a.error}` : '');
    }

    // Готовые данные, которые браузер не дал скопировать (вкладка была неактивна).
    let pendingTsv = '';

    async function copyOrders() {
        const btn = document.querySelector('.ozon-copy-btn');
        if (!btn) return;
        if (pendingTsv) {
            if (await copyToClipboard(pendingTsv)) {
                pendingTsv = '';
                btn.innerHTML = '📋 Копировать заказы';
                showToast('✅ Скопировано\n📋 Вставьте: Ctrl+V', 'success');
            } else {
                showToast('❌ Браузер не дал доступ к буферу обмена', 'error');
            }
            return;
        }
        if (exportRunning) { showToast('Выгрузка уже идёт', 'error'); return; }
        exportRunning = true;

        btn.classList.add('ozon-copy-btn--loading');
        btn.innerHTML = '⏳ Анализирую...';

        try {
            // Шаг 1: Парсим заказы активной вкладки + архив за выбранный период.
            const collected = await collectOrdersWithArchive(
                (msg) => { btn.innerHTML = msg; }, getSelectedRange()
            );
            let orders = collected.orders;

            if (orders.length === 0) {
                btn.classList.remove('ozon-copy-btn--loading');
                btn.classList.add('ozon-copy-btn--error');
                btn.innerHTML = '❌ Не найдено';
                showToast(emptyText(collected), 'error', 10000);
                setTimeout(() => {
                    btn.classList.remove('ozon-copy-btn--error');
                    btn.innerHTML = '📋 Копировать заказы';
                }, 3000);
                return;
            }

            // Шаг 2: Подгружаем товары с ценами
            const warnings = await loadDetails(collected, (msg) => { btn.innerHTML = msg; });
            orders = collected.orders;

            // Шаг 3: Итоговый предпросмотр
            showPreview(orders);

            // Шаг 4: Форматируем и копируем
            const tsv = formatTSV(orders);
            const ok = await copyToClipboard(tsv);

            if (ok) {
                btn.classList.remove('ozon-copy-btn--loading');
                btn.classList.add('ozon-copy-btn--success');
                const totalItems = orders.reduce((s, o) => s + ((o.items && o.items.length) || 0), 0);
                btn.innerHTML = `✅ ${orders.length} заказов, ${totalItems} товаров`;

                showToast([`✅ Скопировано: ${orders.length} заказов, ${totalItems} товаров${oldestOrderText(orders)}. Вставьте: Ctrl+V`, ...warnings].join(' ⚠️ '),
                    warnings.length ? 'error' : 'success', warnings.length ? 20000 : 5000);

                setTimeout(() => {
                    btn.classList.remove('ozon-copy-btn--success');
                    btn.innerHTML = '📋 Копировать заказы';
                }, 5000);
            } else {
                // Долгую загрузку не теряем: повторное нажатие копирует готовые данные.
                pendingTsv = tsv;
                btn.classList.remove('ozon-copy-btn--loading');
                btn.innerHTML = '📋 Готово, нажмите для копирования';
                showToast(['Данные готовы, но браузер не дал скопировать их автоматически. Нажмите синюю кнопку ещё раз.', ...warnings].join(' ⚠️ '), 'error', 20000);
            }
        } catch(err) {
            console.error('[Ozon Copier] Error:', err);
            btn.classList.remove('ozon-copy-btn--loading');
            btn.classList.add('ozon-copy-btn--error');
            btn.innerHTML = '❌ Ошибка';
            showToast('❌ Ошибка: ' + (err.message || 'неизвестная'), 'error');
            setTimeout(() => {
                btn.classList.remove('ozon-copy-btn--error');
                btn.innerHTML = '📋 Копировать заказы';
            }, 3000);
        } finally {
            exportRunning = false;
            hideStage();
        }
    }

    // ============================================================
    // 12. СКАЧИВАНИЕ XLSX С РЕАЛЬНЫМИ ФОТО
    // ============================================================
    async function downloadXLSX() {
        const btn = document.querySelector('.ozon-xlsx-btn');
        if (!btn) return;
        if (exportRunning) { showToast('Выгрузка уже идёт', 'error'); return; }
        exportRunning = true;

        btn.style.opacity = '0.7';
        btn.style.pointerEvents = 'none';
        btn.innerHTML = '⏳ Анализирую...';

        try {
            // Шаг 1: Парсим заказы активной вкладки + архив за выбранный период.
            const collected = await collectOrdersWithArchive(
                (msg) => { btn.innerHTML = msg; }, getSelectedRange()
            );
            let orders = collected.orders;

            if (orders.length === 0) {
                showToast(emptyText(collected), 'error', 10000);
                btn.style.opacity = '1';
                btn.style.pointerEvents = 'auto';
                btn.innerHTML = '📥 XLSX с фото';
                return;
            }

            // Шаг 2: Подгружаем товары
            const warnings = await loadDetails(collected, (msg) => { btn.innerHTML = msg; });
            orders = collected.orders;

            const totalItems = orders.reduce((s, o) => s + ((o.items && o.items.length) || 0), 0);

            // Шаг 3: Скачиваем картинки (параллельно, до 4 одновременно)
            btn.innerHTML = '🖼 Скачиваю фото...';
            const imageCache = new Map(); // url -> { buffer, extension }
            const allPics = [];

            orders.forEach(o => {
                if (o.items) {
                    o.items.forEach(item => {
                        if (item.picture) allPics.push(item.picture);
                    });
                }
            });

            // Уникальные URL для скачивания
            const withPhotos = (document.querySelector('.ozon-period-photos') || { checked: true }).checked;
            const uniquePics = withPhotos ? [...new Set(allPics)] : [];
            let picsDone = 0;
            // Фото держим в памяти до сохранения. Сверх предела в файле будут ссылки,
            // иначе на большой истории вкладка может упасть.
            const PHOTO_LIMIT_BYTES = 150 * 1024 * 1024;
            let photoBytes = 0;
            const photoStage = new AbortController();
            const onStopPhotos = () => photoStage.abort();

            const fetchImage = async (url) => {
                if (imageCache.has(url)) return;
                try {
                    // Фото: 30 с на запрос, БЕЗ retry (тяжёлые файлы, retry не поможет).
                    const resp = await fetchWithTimeout(url, { ms: 30000, signal: photoStage.signal });
                    if (!resp.ok) {
                        // Диагностика: HTTP-ошибка при загрузке фото
                        Diagnostics.logImage(url, resp.status, 0, 'HTTP_ERROR',
                            `HTTP ${resp.status} ${resp.statusText}`);
                        return;
                    }
                    const buffer = await resp.arrayBuffer();
                    // Определяем расширение по Content-Type/магическим байтам (fallback на URL)
                    const ext = detectImageType(buffer, url, resp.headers.get('content-type'));
                    imageCache.set(url, { buffer, extension: ext });
                    photoBytes += buffer.byteLength;
                    // Диагностика: фото успешно скачано и закэшировано
                    Diagnostics.logImage(url, resp.status, buffer.byteLength, 'CACHED', '');
                } catch(e) {
                    console.warn('[Ozon Copier] Не удалось скачать фото:', url, e);
                    // Диагностика: сетевая/прочая ошибка при загрузке фото
                    Diagnostics.logImage(url, '', 0, 'FETCH_ERROR', e);
                }
                picsDone++;
                btn.innerHTML = `🖼 Фото: ${picsDone}/${uniquePics.length}`;
            };

            // Скачиваем по 4 параллельно
            const CONCURRENCY = 4;
            for (let i = 0; i < uniquePics.length; i += CONCURRENCY) {
                if (photoStage.signal.aborted || photoBytes > PHOTO_LIMIT_BYTES) break;
                showStage(`🖼 Фото: ${i}/${uniquePics.length}`, onStopPhotos);
                const batch = uniquePics.slice(i, i + CONCURRENCY);
                await Promise.all(batch.map(fetchImage));
            }

            if (imageCache.size < uniquePics.length) {
                warnings.push(`Фото в файле: ${imageCache.size} из ${uniquePics.length}, вместо остальных ссылки` +
                    (photoBytes > PHOTO_LIMIT_BYTES ? ' (предел 150 МБ).' : '.'));
            }
            showStage('📊 Собираю файл...');

            // Шаг 4: Собираем XLSX через ExcelJS (построение книги вынесено в buildXlsxWorkbook)
            btn.innerHTML = '📊 Собираю файл...';

            // ExcelJS подключается @require (userscript) / manifest (расширение).
            // Если он не загрузился — показываем понятную ошибку, а не роняем скрипт.
            if (typeof ExcelJS === 'undefined') {
                showToast('❌ ExcelJS не загружен. Проверьте подключение библиотеки (см. @require) и обновите страницу.', 'error');
                btn.style.opacity = '1';
                btn.style.pointerEvents = 'auto';
                btn.innerHTML = '📥 XLSX с фото';
                return;
            }

            const workbook = buildXlsxWorkbook(orders, imageCache, ExcelJS);

            // Шаг 5: Сохраняем и скачиваем
            btn.innerHTML = '💾 Сохраняю...';
            const buffer = await workbook.xlsx.writeBuffer();
            const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `Ozon_Заказы_${new Date().toISOString().slice(0, 10)}.xlsx`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);

            btn.style.opacity = '1';
            btn.style.pointerEvents = 'auto';
            btn.innerHTML = '📥 XLSX с фото';
            showToast([`✅ Скачан XLSX: ${orders.length} заказов, ${totalItems} товаров, ${imageCache.size} фото${oldestOrderText(orders)}`, ...warnings].join(' ⚠️ '),
                warnings.length ? 'error' : 'success', warnings.length ? 20000 : 5000);

        } catch(err) {
            console.error('[Ozon Copier] XLSX error:', err);
            btn.style.opacity = '1';
            btn.style.pointerEvents = 'auto';
            btn.innerHTML = '📥 XLSX с фото';
            showToast('❌ Ошибка создания XLSX: ' + (err.message || 'неизвестная'), 'error');
        } finally {
            exportRunning = false;
            hideStage();
        }
    }

    // ============================================================
    // 12b. ДИАГНОСТИЧЕСКИЙ ЭКСПОРТ В MARKDOWN
    // buildDiagnosticsMarkdown объявлен в ядре src/core/diagnostics.js;
    // здесь — только точка входа exportDiagnostics (вызов ниже).
    // ============================================================

    async function exportDiagnostics() {
        const btn = document.querySelector('.ozon-diag-btn');
        if (!btn) return;
        if (exportRunning) { showToast('Выгрузка уже идёт', 'error'); return; }
        exportRunning = true;

        btn.classList.add('ozon-diag-btn--loading');
        btn.innerHTML = '⏳ Собираю данные...';

        // Включаем сборщик и сбрасываем накопленные данные
        Diagnostics.enabled = true;
        Diagnostics.reset();

        try {
            // Шаг 1: Парсим заказы активной вкладки + архив за 30 дней
            // (независимо от выбранного периода: отчёт хранит сырые страницы).
            btn.innerHTML = '⏳ Парсинг карточек...';
            const collected = await collectOrdersWithArchive(
                (msg) => { btn.innerHTML = msg; }
            );
            const deduped = collected.orders;

            // v9.43: снимок схемы активной вкладки (ordersV2) — для дистанционной
            // диагностики. Даёт видеть реальные пути полей даже когда заказы не парсятся.
            try {
                const stateEl = document.querySelector('[id*="state-orderList"]');
                if (stateEl) {
                    const raw = stateEl.getAttribute('data-state') || '';
                    try {
                        const j = JSON.parse(raw);
                        if (Array.isArray(j && j.ordersV2)) Diagnostics.logSchemaNote('active', j.ordersV2);
                    } catch(e) { Diagnostics.logError('', 'exportDiagnostics.activeSchema', raw.slice(0, 300), e); }
                }
            } catch(e) { Diagnostics.logError('', 'exportDiagnostics.activeSchema', '', e); }

            // v9.43: авто-диагноз — сводка для секции 2 отчёта.
            const _activeOrders = deduped.filter(o => !o._fromArchive).length;
            const _archiveOrders = collected.archiveCount;
            const _errs = Diagnostics.errors;
            Diagnostics.reportSummary = {
                activeOrders: _activeOrders,
                archiveOrders: _archiveOrders,
                totalOrders: deduped.length,
                orderNumberFail: _errs.filter(e => e.stage === 'parseOrder.orderNumber').length,
                pickupPointFail: _errs.filter(e => /pickupPoint/i.test(e.stage)).length,
                fallbackAmountFail: _errs.filter(e => /fallbackAmount/i.test(e.stage)).length,
                fetchErrors: _errs.filter(e => /fetchOrderDetails/.test(e.stage)).length,
                archiveFetchError: _errs.filter(e => /fetchOrdersFromTab/.test(e.stage)).length
                    ? `${_errs.filter(e => /fetchOrdersFromTab/.test(e.stage)).length} ошибок (см. секцию 5)`
                    : ''
            };

            if (deduped.length === 0) {
                // Даже если заказы не найдены — всё равно формируем отчёт
                // (в нём будут сырые данные DOM и ошибки парсинга)
                console.log('[Ozon Copier] Диагностика: заказы не найдены, формирую отчёт по сырым данным');

                // v9.10: Захват сырого DOM для анализа структуры страницы
                try {
                    // Снимок body innerHTML (обрезаем до 500 КБ для Markdown)
                    const bodyHTML = document.body.innerHTML;
                    Diagnostics.snapshotRawData('[FALLBACK:body]', bodyHTML.substring(0, 500000), null, null);
                } catch(e) {
                    Diagnostics.logError('', 'exportDiagnostics.bodyHTML', '', e);
                }

                // Пробуем найти все ссылки на заказы и их родительскую иерархию
                try {
                    const orderLinks = document.querySelectorAll('a[href*="/my/orderdetails"], a[href*="orderNumber="], a[href*="order="]');
                    const linkHints = [];
                    orderLinks.forEach((a, i) => {
                        if (i >= 10) return;
                        let el = a, chain = [], depth = 0;
                        while (el && el !== document.body && depth < 15) {
                            const cls = (el.className && typeof el.className === 'string') ? el.className.slice(0, 80) : '';
                            chain.push(el.tagName + (cls ? '.' + cls : ''));
                            el = el.parentElement;
                            depth++;
                        }
                        linkHints.push({
                            href: a.href,
                            parentChain: chain.join(' > '),
                            textSample: (a.textContent || '').trim().slice(0, 100)
                        });
                    });
                    Diagnostics.logParseResult('[orderList]', 'a[href*="orderdetails"] parent chains',
                        'all order links with parent hierarchy', JSON.stringify(linkHints, null, 2));
                } catch(e) {
                    Diagnostics.logError('', 'exportDiagnostics.orderLinks', '', e);
                }

                // Пробуем найти state-orderList JSON и записать его структуру
                try {
                    const stateEl = document.querySelector('[id*="state-orderList"]');
                    if (stateEl) {
                        const raw = stateEl.getAttribute('data-state') || '';
                        Diagnostics.snapshotRawData('[FALLBACK:state-orderList]', null, raw.substring(0, 500000), null);
                        try {
                            const json = JSON.parse(raw);
                            Diagnostics.logParseResult('[orderList]', 'state-orderList.ordersV2.length',
                                'json.ordersV2.length', String((json?.ordersV2 || []).length));
                        } catch(parseErr) {
                            Diagnostics.logError('', 'state-orderList.JSON.parse', raw.substring(0, 500), parseErr);
                        }
                    } else {
                        Diagnostics.logError('', 'state-orderList', '', '[id*="state-orderList"] not found');
                    }
                } catch(e) {
                    Diagnostics.logError('', 'exportDiagnostics.stateOrderList', '', e);
                }

                // Сканируем все элементы на странице с классами, похожими на d9w / w4d
                try {
                    const containers = [];
                    ['SECTION.d9w_11', '.d9w_11', '.w4d_11', 'SECTION[class*="d9w"]', 'DIV[class*="d9w_"]'].forEach(sel => {
                        const els = document.querySelectorAll(sel);
                        if (els.length > 0) {
                            containers.push({ selector: sel, count: els.length, sample: (els[0].className || '').slice(0, 100) });
                        }
                    });
                    Diagnostics.logParseResult('[orderList]', 'potential container selectors',
                        'd9w / w4d selectors scan', JSON.stringify(containers, null, 2));
                } catch(e) {
                    Diagnostics.logError('', 'exportDiagnostics.containerScan', '', e);
                }
            }

            // Шаг 2: Подгружаем товары (с логированием fetchOrderDetails)
            if (deduped.length > 0) {
                btn.innerHTML = `⏳ Загружаю детали (0/${deduped.length})...`;
                await enrichOrdersWithProducts(deduped, (current, total) => {
                    btn.innerHTML = `⏳ Загружаю детали (${current}/${total})...`;
                    showStage(`📦 Загружаю товары: ${current}/${total}`);
                });
            }

            // Шаг 3: Скачиваем фото (с логированием fetchImage)
            if (deduped.length > 0) {
                btn.innerHTML = '🖼 Скачиваю фото...';
                const imageCache = new Map();
                const allPics = [];
                deduped.forEach(o => {
                    if (o.items) {
                        o.items.forEach(item => {
                            if (item.picture) allPics.push(item.picture);
                        });
                    }
                });
                const uniquePics = [...new Set(allPics)];
                let picsDone = 0;

                const fetchImage = async (url) => {
                    if (imageCache.has(url)) return;
                    try {
                        // Фото: 30 с на запрос, БЕЗ retry (тяжёлые файлы, retry не поможет).
                        const resp = await fetchWithTimeout(url, { ms: 30000 });
                        if (!resp.ok) {
                            Diagnostics.logImage(url, resp.status, 0, 'HTTP_ERROR',
                                `HTTP ${resp.status} ${resp.statusText}`);
                            return;
                        }
                        const buffer = await resp.arrayBuffer();
                        const ext = detectImageType(buffer, url, resp.headers.get('content-type'));
                        imageCache.set(url, { buffer, extension: ext });
                        Diagnostics.logImage(url, resp.status, buffer.byteLength, 'CACHED', '');
                    } catch(e) {
                        Diagnostics.logImage(url, '', 0, 'FETCH_ERROR', e);
                    }
                    picsDone++;
                    btn.innerHTML = `🖼 Фото: ${picsDone}/${uniquePics.length}`;
                };

                const CONCURRENCY = 4;
                for (let i = 0; i < uniquePics.length; i += CONCURRENCY) {
                    const batch = uniquePics.slice(i, i + CONCURRENCY);
                    await Promise.all(batch.map(fetchImage));
                }
            }

            // Шаг 4: Формируем единый Markdown-файл со всеми секциями
            btn.innerHTML = '📝 Собираю Markdown...';
            const env = Diagnostics.getEnvironment();
            const md = buildDiagnosticsMarkdown(env, deduped);
            const totalBytes = new Blob([md]).size;
            const totalKB = Math.round(totalBytes / 1024);
            const totalMB = (totalBytes / 1048576).toFixed(2);

            // Шаг 5: Сохраняем и скачиваем .md
            btn.innerHTML = '💾 Сохраняю...';
            const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `Ozon_Диагностика_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.md`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);

            btn.classList.remove('ozon-diag-btn--loading');
            btn.classList.add('ozon-diag-btn--success');
            btn.innerHTML = '✅ Отчёт скачан';
            showToast(
                `🔬 Диагностика: ${Diagnostics.errors.length} ошибок, ` +
                `${Diagnostics.parseResults.length} проверок, ` +
                `${Diagnostics.imageLogs.length} фото, ` +
                `размер ${totalKB >= 1024 ? totalMB + ' МБ' : totalKB + ' КБ'}`,
                'success'
            );
            setTimeout(() => {
                btn.classList.remove('ozon-diag-btn--success');
                btn.innerHTML = '🔬 Диагностика';
            }, 5000);

        } catch(err) {
            console.error('[Ozon Copier] Diagnostics error:', err);
            btn.classList.remove('ozon-diag-btn--loading');
            btn.classList.add('ozon-diag-btn--error');
            btn.innerHTML = '❌ Ошибка';
            showToast('❌ Ошибка диагностики: ' + (err.message || 'неизвестная'), 'error');
            setTimeout(() => {
                btn.classList.remove('ozon-diag-btn--error');
                btn.innerHTML = '🔬 Диагностика';
            }, 3000);
        } finally {
            // Всегда выключаем сборщик, чтобы не влиял на обычную работу
            Diagnostics.enabled = false;
            exportRunning = false;
            hideStage();
        }
    }

    // ============================================================
    // 13. ДОБАВЛЕНИЕ КНОПОК
    // ============================================================
    // Панель глубины выгрузки над кнопками. При загрузке страницы всегда 30 дней.
    function addPeriodPanel() {
        if (document.querySelector('.ozon-period')) return;
        const panel = document.createElement('div');
        panel.className = 'ozon-period';
        panel.style.cssText = 'position:fixed; bottom:204px; right:24px; z-index:999999; width:232px; ' +
            'box-sizing:border-box; padding:12px 14px; background:#fff; color:#222; border-radius:12px; ' +
            'box-shadow:0 4px 20px rgba(0,0,0,0.15); font:14px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;';
        const field = 'width:100%; box-sizing:border-box; margin-top:4px; padding:6px 8px; font-size:14px; ' +
            'color:#222; background:#fff; border:1px solid #b8bec8; border-radius:8px;';
        panel.innerHTML = `
            <label style="display:block">Завершённые заказы
                <select class="ozon-period-select" style="${field}">
                    <option value="30" selected>30 дней</option>
                    <option value="90">90 дней</option>
                    <option value="365">1 год</option>
                    <option value="all">Весь архив</option>
                    <option value="custom">Свои даты</option>
                </select>
            </label>
            <div class="ozon-period-dates" style="display:none; margin-top:8px">
                <label style="display:block">От <input type="date" class="ozon-period-from" style="${field}"></label>
                <label style="display:block; margin-top:6px">До <input type="date" class="ozon-period-to" style="${field}"></label>
            </div>
            <label style="display:flex; align-items:center; gap:8px; margin-top:10px">
                <input type="checkbox" class="ozon-period-photos" checked> Фото в Excel
            </label>`;
        const select = panel.querySelector('.ozon-period-select');
        select.addEventListener('change', () => {
            panel.querySelector('.ozon-period-dates').style.display = select.value === 'custom' ? '' : 'none';
        });
        document.body.appendChild(panel);
    }

    function addButton() {
        if (document.querySelector('.ozon-copy-btn')) return;

        addPeriodPanel();

        // Кнопка «Копировать TSV»
        const btn = document.createElement('button');
        btn.className = 'ozon-copy-btn';
        btn.innerHTML = '📋 Копировать заказы';
        btn.title = 'Скопировать заказы (актуальные + завершённые за выбранный период) в буфер обмена для Яндекс Таблицы';
        btn.addEventListener('click', copyOrders);
        document.body.appendChild(btn);

        // Кнопка «Скачать XLSX с фото»
        const xlsxBtn = document.createElement('button');
        xlsxBtn.className = 'ozon-xlsx-btn';
        xlsxBtn.innerHTML = '📥 XLSX с фото';
        xlsxBtn.title = 'Скачать Excel-файл с реальными фотографиями товаров';
        xlsxBtn.addEventListener('click', downloadXLSX);
        document.body.appendChild(xlsxBtn);

        // Кнопка «🔬 Диагностика»
        const diagBtn = document.createElement('button');
        diagBtn.className = 'ozon-diag-btn';
        diagBtn.innerHTML = '🔬 Диагностика';
        diagBtn.title = 'Скачать диагностический Markdown-отчёт для разработчика (сырые данные, ошибки, diff парсинга, пробы селекторов)';
        diagBtn.addEventListener('click', exportDiagnostics);
        document.body.appendChild(diagBtn);

        console.log('[Ozon Copier v9.15] Кнопки добавлены');
    }

    // ============================================================
    // 14. ЗАПУСК
    // ============================================================
    function init() {
        // Защита от повторного патчинга history (повторные вызовы init при перезапуске скрипта):
        // если флаг уже установлен — не патчим повторно pushState/replaceState.
        if (!window.__ozonCopierPatched) {
            window.__ozonCopierPatched = true;
            const origPush = history.pushState;
            history.pushState = function() {
                origPush.apply(this, arguments);
                setTimeout(addButton, 2000);
            };
            const origReplace = history.replaceState;
            history.replaceState = function() {
                origReplace.apply(this, arguments);
                setTimeout(addButton, 2000);
            };
        }

        const waitAndAdd = () => setTimeout(addButton, 1500);

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', waitAndAdd);
        } else {
            waitAndAdd();
        }

        const observer = new MutationObserver(() => {
            // v9.10: отслеживаем новые селекторы карточек заказов
            const hasCards = document.querySelector('section[data-widget="orderList"]')
                || document.querySelector('a[href*="/my/orderdetails"]')
                || document.querySelector('a[href*="orderNumber="]');
            // Флаг-дедупликация: если кнопки уже добавлены — addButton не вызываем.
            // НЕ используем disconnect(): после disconnect кнопки пропадут при SPA-переходах.
            if (!document.querySelector('.ozon-copy-btn') && hasCards) {
                addButton();
            }
        });

        // Защита от раннего старта: document.body может быть null
        // (например, скрипт запущен до построения DOM). Ждём DOMContentLoaded.
        if (!document.body) {
            document.addEventListener('DOMContentLoaded', () => {
                observer.observe(document.body, { childList: true, subtree: true });
            });
        } else {
            observer.observe(document.body, { childList: true, subtree: true });
        }
    }
    // F1: гард для Node-тестов (node --test). В браузере module не определён —
    // выполняется init(); в Node экспортируем чистые функции, не трогая DOM.
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = {
            yearForOrderMonth,
            yearForDeliveryMonth,
            parsePrice,
            normalizeStatus,
            normalizePaymentStatus,
            parseRussianDate,
            parseDeliveryDate,
            escapeHtml,
            backoffDelay,
            formatTSV,
            dedupeOrders,
            fetchWithTimeout,
            fetchOrderDetails,
            extractAddressFromDoc,
            parseOrdersV2JSON,
            formatAmount,
            getPath,
            createParseResult,
            buildDiagnosticsMarkdown,
            detectImageType,
            extractComposerAction,
            buildXlsxWorkbook,
            downloadXLSX,
            extractOrderNumber,
            filterOrdersByMonth,
            describeOrderSchema,
            diagnoseReport,
            buildOrdersRange,
            filterOrdersByRange,
            resolveArchiveYears,
            extractNextPageUrl,
            fetchOrdersFromTab,
            enrichOrdersWithProducts
        };
    } else {
        init();
    }
})();

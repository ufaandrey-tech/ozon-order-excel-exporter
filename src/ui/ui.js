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

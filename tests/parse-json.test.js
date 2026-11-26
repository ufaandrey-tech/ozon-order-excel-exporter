// ============================================================
// Фаза E: тесты чистого ядра parseOrdersV2JSON на обеих схемах
// Ozon (старая с title/cellList/badgeStatus и новая без них),
// утилиты getPath/formatAmount и диагностики createParseResult /
// buildDiagnosticsMarkdown (OK/FAIL/N/A).
//
// Тесты грузятся из собранного userscript (гард module.exports) —
// перед прогоном обязательно `npm run build` (pretest делает это сам).
// ============================================================

'use strict';

const { test } = require('node:test');
const assert = require('node:assert');

const userScript = require('../dist/ozon-orders-copier.user.js');
const {
    ORDERLIST_JSON_OLD,
    ORDERLIST_JSON_NEW
} = require('./fixtures/orderlist-json.js');

const implementations = [
    { name: 'userscript', m: userScript }
];

// ============================================================
// E3: parseOrdersV2JSON — старая схема (title + cellList + badgeStatus)
// ============================================================
for (const { name, m } of implementations) {
    test(`${name}: E3 старая схема — pickupPoint из leftBlock.title.text (без «Пункт Ozon:»)`, () => {
        const orders = m.parseOrdersV2JSON(ORDERLIST_JSON_OLD.ordersV2);
        assert.strictEqual(orders.length, 2);
        const inTransit = orders.find(o => o.orderNumber === '00000000-0001');
        assert.ok(inTransit, 'заказ «В пути» должен распарситься');
        assert.strictEqual(inTransit.pickupPoint, 'Россия, Москва, ул. Тестовая, 1');
        assert.ok(!(inTransit._na || []).includes('pickupPoint'), 'адрес есть — N/A быть не должно');
    });

    test(`${name}: E3 старая схема — fallbackAmount из cellList (целая сумма)`, () => {
        const orders = m.parseOrdersV2JSON(ORDERLIST_JSON_OLD.ordersV2);
        const inTransit = orders.find(o => o.orderNumber === '00000000-0001');
        assert.strictEqual(inTransit.fallbackAmount, '1100');
    });

    test(`${name}: E3 старая схема — fallbackAmount из cellList с дробными ценами (регрессия A2: копейки)`, () => {
        const orders = m.parseOrdersV2JSON(ORDERLIST_JSON_OLD.ordersV2);
        const delivered = orders.find(o => o.orderNumber === '00000000-0002');
        assert.strictEqual(delivered.fallbackAmount, '8573,50');
    });

    test(`${name}: E3 старая схема — badgeStatus → paymentStatus «✅ Оплачен»`, () => {
        const orders = m.parseOrdersV2JSON(ORDERLIST_JSON_OLD.ordersV2);
        const inTransit = orders.find(o => o.orderNumber === '00000000-0001');
        assert.strictEqual(inTransit.paymentStatus, '✅ Оплачен');
    });
}

// ============================================================
// E3: parseOrdersV2JSON — новая схема (title/cellList/badgeStatus НЕТ)
// ============================================================
for (const { name, m } of implementations) {
    test(`${name}: E3 новая схема — pickupPoint = '' + order._na содержит 'pickupPoint'`, () => {
        const orders = m.parseOrdersV2JSON(ORDERLIST_JSON_NEW.ordersV2);
        const delivered = orders.find(o => o.orderNumber === '00000000-0004');
        assert.ok(delivered, 'доставленный заказ должен распарситься');
        assert.strictEqual(delivered.pickupPoint, '');
        assert.deepStrictEqual(delivered._na, ['pickupPoint'],
            'N/A-флаг должен быть установлен для pickupPoint (адрес перенесён в orderdetails)');
    });

    test(`${name}: E3 новая схема — fallbackAmount из товаров (копейки не теряются)`, () => {
        const orders = m.parseOrdersV2JSON(ORDERLIST_JSON_NEW.ordersV2);
        const delivered = orders.find(o => o.orderNumber === '00000000-0004');
        assert.strictEqual(delivered.fallbackAmount, '8573,50');
    });

    test(`${name}: E3 новая схема — cardDeliveryDate из statusText «Получен 30 июля» (OK, не N/A)`, () => {
        const orders = m.parseOrdersV2JSON(ORDERLIST_JSON_NEW.ordersV2);
        const delivered = orders.find(o => o.orderNumber === '00000000-0004');
        assert.match(delivered.cardDeliveryDate, /^30\.07\.\d{4}$/, `неожиданная дата: ${delivered.cardDeliveryDate}`);
        assert.ok(!(delivered._na || []).includes('cardDeliveryDate'),
            'cardDeliveryDate для доставленных — OK (дата получения), не N/A');
    });

    test(`${name}: E3 новая схема — «В пути» с badgeStatus «Оплачен» → paymentStatus`, () => {
        const orders = m.parseOrdersV2JSON(ORDERLIST_JSON_NEW.ordersV2);
        const inTransit = orders.find(o => o.orderNumber === '00000000-0003');
        assert.strictEqual(inTransit.paymentStatus, '✅ Оплачен');
    });

    test(`${name}: E3 смешанная схема — «В пути» + «Доставлен» в одном JSON`, () => {
        const orders = m.parseOrdersV2JSON(ORDERLIST_JSON_NEW.ordersV2);
        assert.strictEqual(orders.length, 2);
        const inTransit = orders.find(o => o.orderNumber === '00000000-0003');
        const delivered = orders.find(o => o.orderNumber === '00000000-0004');
        assert.strictEqual(inTransit.deliveryStatus, '🚚 В пути');
        assert.strictEqual(delivered.deliveryStatus, '✅ Доставлен');
        assert.strictEqual(inTransit.pickupPoint, 'Россия, Москва, ул. Тестовая, 1');
        assert.strictEqual(delivered.pickupPoint, '');
        assert.ok(delivered._na.includes('pickupPoint'), 'доставленный — N/A pickupPoint');
        assert.ok(!(inTransit._na || []).includes('pickupPoint'), '«В пути» — адрес есть');
    });

    test(`${name}: E3 C2 — badgeStatus «Оплачен» → jsonPayment содержит {status: "✅ Оплачен"}`, () => {
        const orders = m.parseOrdersV2JSON(ORDERLIST_JSON_NEW.ordersV2);
        const inTransit = orders.find(o => o.orderNumber === '00000000-0003');
        assert.ok(Array.isArray(inTransit.jsonPayment), 'jsonPayment должен быть массивом');
        assert.ok(inTransit.jsonPayment.length > 0, 'jsonPayment не должен быть пустым');
        assert.strictEqual(inTransit.jsonPayment[0].status, '✅ Оплачен');
        assert.strictEqual(inTransit.jsonPayment[0].productIdx, 0);
    });
}

// ============================================================
// E3: getPath — отсутствующий путь и путь с индексом
// ============================================================
for (const { name, m } of implementations) {
    test(`${name}: E3 getPath — отсутствующий путь → fallback`, () => {
        assert.strictEqual(m.getPath({ a: { b: 1 } }, 'a.c.d', 'FB'), 'FB');
        assert.strictEqual(m.getPath(null, 'a.b', 'FB'), 'FB');
        assert.strictEqual(m.getPath({}, 'x.y.z', ''), '');
    });

    test(`${name}: E3 getPath — путь с индексом price.price[0].text`, () => {
        const obj = { price: { price: [{ text: '1 100 ₽' }] } };
        assert.strictEqual(m.getPath(obj, 'price.price[0].text', ''), '1 100 ₽');
        // индекс за пределами массива → fallback
        assert.strictEqual(m.getPath(obj, 'price.price[5].text', 'FB'), 'FB');
    });

    test(`${name}: E3 formatAmount — целые и дробные суммы`, () => {
        assert.strictEqual(m.formatAmount(1100), '1100');
        assert.strictEqual(m.formatAmount(8573.5), '8573,50');
        assert.strictEqual(m.formatAmount(0.1 + 0.2), '0,30');
    });
}

// ============================================================
// E4: createParseResult — статусы OK / FAIL / N/A
// ============================================================
for (const { name, m } of implementations) {
    test(`${name}: E4 createParseResult — notApplicable=true → статус N/A`, () => {
        const pr = m.createParseResult('00000000-0001', 'pickupPoint', 'leftBlock.title.text', '', true);
        assert.strictEqual(pr.status, 'N/A');
    });

    test(`${name}: E4 createParseResult — пустое значение без N/A → статус FAIL`, () => {
        const pr = m.createParseResult('00000000-0001', 'fallbackAmount', 'cellList.cells', '', false);
        assert.strictEqual(pr.status, 'FAIL');
    });

    test(`${name}: E4 createParseResult — непустое значение → статус OK`, () => {
        const pr = m.createParseResult('00000000-0001', 'pickupPoint', 'leftBlock.title.text', 'Россия, Москва', false);
        assert.strictEqual(pr.status, 'OK');
    });

    test(`${name}: E4 createParseResult — объект сериализуется через JSON.stringify`, () => {
        const pr = m.createParseResult('00000000-0001', 'itemsCount', 'rightBlock.products.products', { count: 2 }, false);
        assert.strictEqual(pr.actualValue, '{"count":2}');
    });
}

// ============================================================
// E4: buildDiagnosticsMarkdown(env, deduped, state) — OK / FAIL / N/A
// ============================================================
for (const { name, m } of implementations) {
    const baseEnv = {
        timestamp: '2026-08-03T00:00:00.000Z',
        scriptVersion: '9.16',
        pageUrl: 'https://www.ozon.ru/my/orderlist/',
        userAgent: 'test-ua',
        platform: 'test-platform',
        language: 'ru-RU',
        viewport: '1920x1080'
    };

    test(`${name}: E4 buildDiagnosticsMarkdown — запись N/A → «🟡 N/A»`, () => {
        const state = {
            errors: [], parseResults: [m.createParseResult('00000000-0001', 'pickupPoint', 'leftBlock.title.text', '', true)],
            rawSnapshots: [], domProbes: [], orderDetailsSnapshots: [], imageLogs: []
        };
        const md = m.buildDiagnosticsMarkdown(baseEnv, [], state);
        assert.ok(md.includes('🟡 N/A'), 'в отчёте должна быть строка «🟡 N/A»');
        assert.ok(md.includes('pickupPoint'), 'в отчёте должно быть имя поля');
    });

    test(`${name}: E4 buildDiagnosticsMarkdown — запись FAIL → «❌ FAIL»`, () => {
        const state = {
            errors: [], parseResults: [m.createParseResult('00000000-0001', 'fallbackAmount', 'cellList.cells', '', false)],
            rawSnapshots: [], domProbes: [], orderDetailsSnapshots: [], imageLogs: []
        };
        const md = m.buildDiagnosticsMarkdown(baseEnv, [], state);
        assert.ok(md.includes('❌ FAIL'), 'в отчёте должна быть строка «❌ FAIL»');
    });

    test(`${name}: E4 buildDiagnosticsMarkdown — запись OK → «✅ OK»`, () => {
        const state = {
            errors: [], parseResults: [m.createParseResult('00000000-0001', 'pickupPoint', 'leftBlock.title.text', 'Россия, Москва', false)],
            rawSnapshots: [], domProbes: [], orderDetailsSnapshots: [], imageLogs: []
        };
        const md = m.buildDiagnosticsMarkdown(baseEnv, [], state);
        assert.ok(md.includes('✅ OK'), 'в отчёте должна быть строка «✅ OK»');
    });
}

// ============================================================
// W-1: B2-корректировка pickupPoint N/A→FAIL (верификация v9.16).
// Полная цепочка (enrichOrdersWithProducts + Diagnostics.logParseResult)
// НЕ покрывается автотестом: enrichOrdersWithProducts и Diagnostics
// не экспортируются гардом (см. EXPORT_GROUPS в build/build.js) —
// это задокументированное ограничение, ручной smoke-пункт в ReleaseNotes.
// Покрываем семантику W-1 на уровне диагностики: для заказа с
// order._na=['pickupPoint'], у которого после fetch адрес НЕ восстановлен,
// в diff-отчёте должна быть запись «JSON.pickupPoint» со статусом
// «❌ FAIL» (notApplicable=false), а не «🟡 N/A».
// ============================================================
// baseEnv для buildDiagnosticsMarkdown (идентичен E4, объявлен локально,
// чтобы не зависеть от скоупа предыдущего цикла).
const w1Env = {
    timestamp: '2026-08-03T00:00:00.000Z',
    scriptVersion: '9.16',
    pageUrl: 'https://www.ozon.ru/my/orderlist/',
    userAgent: 'test-ua',
    platform: 'test-platform',
    language: 'ru-RU',
    viewport: '1920x1080'
};

for (const { name, m } of implementations) {
    test(`${name}: W-1 createParseResult — JSON.pickupPoint пуст, notApplicable=false → FAIL (не N/A)`, () => {
        const pr = m.createParseResult('00000000-0004', 'JSON.pickupPoint',
            'leftBlock.title.text (N/A→FAIL: fetch упал, адрес не восстановлен)', '', false);
        assert.strictEqual(pr.status, 'FAIL',
            'pickupPoint с пустым значением после неудачного fetch должен быть FAIL, не N/A');
        assert.strictEqual(pr.field, 'JSON.pickupPoint');
    });

    test(`${name}: W-1 buildDiagnosticsMarkdown — запись FAIL для JSON.pickupPoint → «❌ FAIL» в отчёте`, () => {
        const state = {
            errors: [], parseResults: [m.createParseResult('00000000-0004', 'JSON.pickupPoint',
                'leftBlock.title.text (N/A→FAIL: fetch упал, адрес не восстановлен)', '', false)],
            rawSnapshots: [], domProbes: [], orderDetailsSnapshots: [], imageLogs: []
        };
        const md = m.buildDiagnosticsMarkdown(w1Env, [], state);
        assert.ok(md.includes('❌ FAIL'), 'в diff-таблице должен быть «❌ FAIL» для pickupPoint');
        assert.ok(md.includes('JSON.pickupPoint'), 'в отчёте должно быть имя поля JSON.pickupPoint');
        assert.ok(!md.includes('🟡 N/A'), 'для потерянного адреса не должно быть «🟡 N/A»');
    });
}

// ============================================================
// v9.43 (26–27.11.2026): поддержка новой схемы Ozon.
//   - extractOrderNumber — новый формат ссылок ?orderNumber=… (и старый ?order=…)
//   - filterOrdersByMonth — фильтр архива «Завершённые» за последний месяц
//   - parseOrdersV2JSON новой схемы: адрес в subtitle, окно доставки в статусе
// ============================================================
for (const { name, m } of implementations) {
    test(`${name}: v9.43 extractOrderNumber — новый формат ?orderNumber=…`, () => {
        assert.strictEqual(
            m.extractOrderNumber('/my/orderdetails/?orderNumber=58957649-0617&selectedTab=active'),
            '58957649-0617');
        assert.strictEqual(
            m.extractOrderNumber('https://www.ozon.ru/my/orderdetails/?orderNumber=58957649-0615'),
            '58957649-0615');
    });

    test(`${name}: v9.43 extractOrderNumber — старый формат ?order=…`, () => {
        assert.strictEqual(m.extractOrderNumber('/my/orderdetails/?order=58957649-0583'), '58957649-0583');
        assert.strictEqual(m.extractOrderNumber('https://ozon.ru/my/orderdetails/?order=0119516103-0118'), '0119516103-0118');
    });

    test(`${name}: v9.43 extractOrderNumber — мусор → '' (без исключений)`, () => {
        assert.strictEqual(m.extractOrderNumber(''), '');
        assert.strictEqual(m.extractOrderNumber(null), '');
        assert.strictEqual(m.extractOrderNumber('/my/orderlist/'), '');
        // «orderNumber=» НЕ должно матчиться как «order=»
        assert.strictEqual(m.extractOrderNumber('orderNumber=abc'), '');
    });

    test(`${name}: v9.43 filterOrdersByMonth — оставляет только последние 30 дней`, () => {
        const now = new Date(2026, 10, 27); // 27.11.2026
        const orders = [
            { orderNumber: 'A', cardDeliveryDate: '20.11.2026' }, // 7 дней назад — оставить
            { orderNumber: 'B', cardDeliveryDate: '15.10.2026' }, // >30 дней — убрать
            { orderNumber: 'C', cardDeliveryDate: '27.09.2026' }, // ровно 61 день — убрать
            { orderNumber: 'D', cardDeliveryDate: '26.11.2026' }  // вчера — оставить
        ];
        const kept = m.filterOrdersByMonth(orders, 30, now).map(o => o.orderNumber);
        assert.deepStrictEqual(kept, ['A', 'D']);
    });

    test(`${name}: v9.43 filterOrdersByMonth — без даты заказ сохраняется (lenient)`, () => {
        const now = new Date(2026, 10, 27);
        const orders = [{ orderNumber: 'X', cardDeliveryDate: '' }, { orderNumber: 'Y', date: '' }];
        const kept = m.filterOrdersByMonth(orders, 30, now).map(o => o.orderNumber);
        assert.deepStrictEqual(kept, ['X', 'Y']);
    });
}

// Новая схема Ozon (диагностика 27.11.2026): адрес ПВЗ в leftBlock.subtitle.text,
// окно доставки — в статусе («Доставим 14 – 25 декабря»), title отсутствует.
const ORDERLIST_JSON_2026_11 = {
    ordersV2: [
        {
            leftBlock: {
                textIcon: {
                    text: { text: 'Доставим 14 – 25 декабря' },
                    common: { action: { behavior: 'BEHAVIOR_TYPE_REDIRECT', link: '/my/orderdetails/?orderNumber=58957649-0617' } }
                },
                subtitle: { text: 'Пункт Ozon: ул. Тёплый Стан, 9 к. 4 стр. 1' }
            },
            rightBlock: {
                products: {
                    products: [
                        {
                            image: { productMedia: { image: { url: 'https://ir.ozone.ru/s3/multimedia-1-3/7884756723.jpg' } }, badge: { text: '2 шт' } },
                            badgeStatus: { text: 'Не оплачен' },
                            price: { price: [{ text: '486 ₽' }] }
                        }
                    ]
                }
            }
        }
    ]
};

for (const { name, m } of implementations) {
    test(`${name}: v9.43 новая схема — orderNumber из ?orderNumber=, адрес из subtitle, окно доставки из статуса`, () => {
        const orders = m.parseOrdersV2JSON(ORDERLIST_JSON_2026_11.ordersV2);
        assert.strictEqual(orders.length, 1, 'заказ должен распарситься (номер из orderNumber=)');
        const o = orders[0];
        assert.strictEqual(o.orderNumber, '58957649-0617');
        assert.strictEqual(o.pickupPoint, 'ул. Тёплый Стан, 9 к. 4 стр. 1');
        assert.ok(!(o._na || []).includes('pickupPoint'), 'адрес найден в subtitle — N/A быть не должно');
        assert.ok(/^14[–-]25\.12\.\d{4}$/.test(o.cardDeliveryDate),
            `окно доставки из статуса, получено: ${o.cardDeliveryDate}`);
        assert.strictEqual(o.paymentStatus, '❌ Не оплачен', 'badgeStatus «Не оплачен» → статус оплаты');
        // Количество из плашки «2 шт» (image.badge.text)
        assert.strictEqual(o.items[0].qty, '2');
        assert.strictEqual(o.fallbackAmount, '486');
    });
}

// ============================================================
// v9.43: относительные даты («сегодня»/«завтра») новой схемы статусов.
// ============================================================
for (const { name, m } of implementations) {
    test(`${name}: v9.43 parseDeliveryDate — «Доставим завтра» → дата = завтра`, () => {
        const out = m.parseDeliveryDate('Доставим завтра');
        const t = new Date(); t.setDate(t.getDate() + 1);
        const expected = String(t.getDate()).padStart(2, '0') + '.' +
            String(t.getMonth() + 1).padStart(2, '0') + '.' + t.getFullYear();
        assert.strictEqual(out, expected);
    });

    test(`${name}: v9.43 parseDeliveryDate — «Сегодня с 10:00 до 22:00» → дата = сегодня`, () => {
        const out = m.parseDeliveryDate('Сегодня с 10:00 до 22:00');
        const t = new Date();
        const expected = String(t.getDate()).padStart(2, '0') + '.' +
            String(t.getMonth() + 1).padStart(2, '0') + '.' + t.getFullYear();
        assert.strictEqual(out, expected);
    });
}

// ============================================================
// v9.43: дистанционная диагностика — describeOrderSchema / diagnoseReport.
// Отчёт должен позволить разобраться по ОДНОМУ файлу от другого пользователя.
// ============================================================
for (const { name, m } of implementations) {
    test(`${name}: v9.43 describeOrderSchema — показывает реальные пути полей заказа`, () => {
        const rows = m.describeOrderSchema(ORDERLIST_JSON_2026_11.ordersV2);
        assert.ok(Array.isArray(rows) && rows.length > 0, 'должны быть строки схемы');
        const text = rows.join('\n');
        assert.ok(text.includes('orderNumber'), 'в схеме должен быть путь с номером заказа');
        assert.ok(text.includes('leftBlock.subtitle.text'), 'в схеме должен быть subtitle (адрес новой схемы)');
        assert.ok(text.includes('badgeStatus.text'), 'в схеме должен быть badgeStatus (оплата)');
        assert.ok(text.includes('leftBlock keys'), 'в схеме должны быть ключи leftBlock');
    });

    test(`${name}: v9.43 describeOrderSchema — пустой вход → []`, () => {
        assert.deepStrictEqual(m.describeOrderSchema(null), []);
        assert.deepStrictEqual(m.describeOrderSchema([]), []);
    });

    test(`${name}: v9.43 diagnoseReport — проблемы распознаются`, () => {
        const lines = m.diagnoseReport({ activeOrders: 0, orderNumberFail: 3, totalOrders: 0 });
        const text = lines.join('\n');
        assert.ok(text.includes('❌'), 'должен быть вердикт с проблемой');
        assert.ok(text.includes('номер заказа'), 'должна быть упомянута проблема номера заказа');
    });

    test(`${name}: v9.43 diagnoseReport — всё хорошо → ✅ без проблем`, () => {
        const lines = m.diagnoseReport({ activeOrders: 3, archiveOrders: 2, totalOrders: 5 });
        assert.ok(lines.join('\n').includes('✅'), 'должен быть вердикт ✅');
    });
}




// v9.44: глубина архива, пагинация, остановка и восстановление года.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const m = require('../dist/ozon-orders-copier.user.js');

const NOW = new Date(2027, 0, 2);
const card = (n, status) => ({
    leftBlock: {
        common: { action: { link: `/my/orderdetails/?orderNumber=1234567-${n}` } },
        textIcon: { text: { text: status } }
    },
    rightBlock: { products: { products: [{ title: { name: { text: `Товар ${n}` } }, price: { price: [{ text: '100 ₽' }] } }] } }
});

// pages: массив страниц; страница = массив карточек или число (HTTP-код).
// DOMParser в Node нет, поэтому проверяется путь через API.
async function withPages(pages, fn) {
    const real = global.fetch;
    const calls = [];
    global.fetch = async (url) => {
        const isApi = url.includes('entrypoint-api');
        const inner = isApi ? decodeURIComponent(url.split('url=')[1]) : url;
        const n = +((inner.match(/[?&]page=(\d+)/) || [])[1] || 1);
        if (!isApi) calls.push(n);
        const p = pages[n - 1];
        const status = typeof p === 'number' ? p : 200;
        return {
            ok: status === 200, status, statusText: '', headers: { get: () => '' },
            text: async () => '<html></html>', arrayBuffer: async () => null, blob: async () => null,
            json: async () => ({
                widgetStates: { 'orderList-1': JSON.stringify({ ordersV2: p }) },
                nextPage: n < pages.length ? `/my/orderlist?page=${n + 1}&selectedTab=archive` : undefined
            })
        };
    };
    try { return await fn(calls); } finally { global.fetch = real; }
}
const load = (opts) => m.fetchOrdersFromTab('archive', { pauseMs: 0, now: NOW, ...opts });

test('год из текста Ozon используется, сумма за год не принимается', () => {
    assert.strictEqual(m.parseRussianDate('Получен 6 декабря 2014'), '06.12.2014');
    assert.strictEqual(m.parseDeliveryDate('Доставка 17 - 18 июля 2019'), '17–18.07.2019');
    assert.doesNotMatch(m.parseRussianDate('6 июля 2050 ₽'), /2050/);
});

test('периоды: 30 дней, свои даты, ошибки', () => {
    assert.strictEqual(m.buildOrdersRange('30', '', '', NOW).from.getTime(), new Date(2026, 11, 3).getTime());
    assert.strictEqual(m.buildOrdersRange('all').from, null);
    const r = m.buildOrdersRange('custom', '2019-01-01', '2019-12-31');
    const got = m.filterOrdersByRange([
        { orderNumber: 'a', date: '31.12.2018' }, { orderNumber: 'b', date: '01.01.2019' },
        { orderNumber: 'c', date: '31.12.2019' }, { orderNumber: 'd', date: '01.01.2020' },
        { orderNumber: 'e', date: '', _anchorTs: new Date(2022, 1, 1).getTime() }
    ], r).map(o => o.orderNumber);
    assert.deepStrictEqual(got, ['b', 'c']);
    assert.throws(() => m.buildOrdersRange('custom', '', ''));
    assert.throws(() => m.buildOrdersRange('custom', '2020-01-01', '2019-01-01'));
});

test('весь архив: больше 3 страниц до конца пагинации, год без указания восстановлен', async () => {
    const pages = [
        [card(9, 'Получен 20 декабря')], [card(8, 'Получен 5 марта')], [card(7, 'Отменён')],
        [card(6, 'Получен 10 ноября')], [card(5, 'Получен 12 ноября')], [card(4, 'Получен 1 апреля')],
        [card(3, 'Получен 6 декабря 2014')]
    ];
    await withPages(pages, async (calls) => {
        const res = await load();
        assert.strictEqual(res.reason, 'end');
        assert.deepStrictEqual(calls, [1, 2, 3, 4, 5, 6, 7]);
        assert.deepStrictEqual(res.orders.map(o => o.date),
            ['20.12.2026', '05.03.2026', '', '10.11.2025', '12.11.2025', '01.04.2025', '06.12.2014']);
        assert.strictEqual(res.orders[2]._anchorTs, new Date(2026, 2, 5).getTime());
    });
});

test('остановка по дате: после двух страниц старше начала периода', async () => {
    const pages = [[card(9, 'Получен 20 декабря')], [card(8, 'Получен 5 марта')],
        [card(7, 'Получен 4 марта')], [card(6, 'Получен 1 марта')], [card(5, 'Получен 1 февраля')]];
    await withPages(pages, async (calls) => {
        const res = await load({ from: m.buildOrdersRange('30', '', '', NOW).from });
        assert.strictEqual(res.reason, 'date');
        assert.strictEqual(calls.length, 3);
    });
});

test('403 посреди архива: загруженное сохраняется, причина сообщается', async () => {
    await withPages([[card(9, 'Получен 20 декабря')], 403], async () => {
        const res = await load();
        assert.strictEqual(res.reason, 'blocked');
        assert.strictEqual(res.orders.length, 1);
    });
});

test('кнопка «Остановить»: загруженное сохраняется', async () => {
    const stop = new AbortController();
    await withPages([[card(9, 'Получен 20 декабря')], [card(8, 'Получен 5 марта')]], async (calls) => {
        const res = await load({ signal: stop.signal, onProgress: () => stop.abort() });
        assert.strictEqual(res.reason, 'stopped');
        assert.strictEqual(res.orders.length, 1);
        assert.strictEqual(calls.length, 1);
    });
});

test('повтор карточки на соседней странице не удваивает заказ', async () => {
    await withPages([[card(9, 'Получен 20 декабря'), card(8, 'Получен 5 марта')],
        [card(8, 'Получен 5 марта'), card(7, 'Получен 1 марта')]], async () => {
        assert.strictEqual((await load()).orders.length, 3);
    });
});

test('nextPage: \\u0026, &quot; и чужая вкладка', () => {
    assert.strictEqual(m.extractNextPageUrl('{"nextPage":"\\u002Fmy\\u002Forderlist?page=2\\u0026selectedTab=archive"}', 'archive'),
        '/my/orderlist?page=2&selectedTab=archive');
    assert.strictEqual(m.extractNextPageUrl('&quot;nextPage&quot;:&quot;/my/orderlist?page=2&amp;selectedTab=archive&quot;'),
        '/my/orderlist?page=2&selectedTab=archive');
    assert.strictEqual(m.extractNextPageUrl({ a: { nextPage: '/my/orderlist?page=2&selectedTab=active' } }, 'archive'), null);
});

test('остановка на деталях: товары и цены из списка остаются', async () => {
    const stop = new AbortController();
    stop.abort();
    const orders = m.parseOrdersV2JSON([card(1, 'Получен 1 марта')]);
    await m.enrichOrdersWithProducts(orders, null, { signal: stop.signal });
    assert.strictEqual(orders[0].items[0].price, '100');
    assert.match(orders[0].error, /остановлено/);
});

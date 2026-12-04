// Run with: node --test frontend/tests/qr-scanner.test.cjs
// No HTTP server, account, database or external dependencies.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../js/qr-scanner.js'), 'utf8');
const settle = async () => { for (let i = 0; i < 4; i++) await new Promise(resolve => setImmediate(resolve)); };

class Element extends EventTarget {
    constructor() { super(); this.value = ''; this.textContent = ''; this.dataset = {}; this.hidden = false; this.disabled = false; this.files = []; this.options = []; }
    add(option) { this.options.push(option); }
    replaceChildren(...options) { this.options = options; this.value = ''; }
    querySelector() { return this.button; }
    click() { if (!this.disabled) this.dispatchEvent(new Event('click')); }
    async play() {}
}
function fixture(options = {}) {
    const ids = ['scanner','scanEvent','scanStatus','scanResult','scanImage','scanImageForm','scanRefresh','logoutButton'];
    const elements = Object.fromEntries(ids.map(id => [id, new Element()]));
    elements.scanImageForm.button = new Element();
    const document = new EventTarget();
    document.getElementById = id => elements[id];
    const window = new EventTarget();
    window.location = { protocol: options.https ? 'https:' : 'http:', hostname: 'localhost', origin: options.https ? 'https://campus.example' : 'http://localhost', hash: '#scanner' };
    const calls = [];
    const context = {
        window, document, Option: class { constructor(text,value) { this.text = text; this.value = value; } },
        FormData, Blob, TypeError, setTimeout, clearTimeout, console,
        fetch: async (url, request) => {
            calls.push({ url, request });
            if (url.endsWith('/events')) return { ok: true, json: async () => options.empty ? [] : [{ idEvent: 10, title: 'Demo' }] };
            if (options.networkFailure) throw new TypeError('offline');
            return { ok: true, json: async () => ({ code: options.used ? 'ALREADY_USED' : 'VALID', message: options.used ? 'Presence deja enregistree.' : 'Presence enregistree.', student: 'Camille Demo', scannedAt: '2026-11-05T13:00:00' }) };
        }
    };
    vm.runInNewContext(source, context);
    return { elements, calls,
        async submitImage(size = 5) {
            elements.scanImage.files = [new Blob([new Uint8Array(size)], { type: 'image/png' })];
            elements.scanImageForm.dispatchEvent(new Event('submit', { cancelable: true }));
            await settle();
        }, async select() { await settle(); elements.scanEvent.value = '10'; elements.scanEvent.dispatchEvent(new Event('change')); } };
}
test('today events are requested with credentials and HTTPS uses the same origin', async () => {
    const f = fixture({ https: true }); await settle();
    assert.equal(f.calls[0].url, 'https://campus.example/api/check-in/events');
    assert.equal(f.calls[0].request.credentials, 'include');
    assert.equal(f.elements.scanEvent.options.length, 2);
    assert.equal(f.elements.scanImage.disabled, true);
});
test('no events leaves scanner disabled', async () => {
    const f = fixture({ empty: true }); await settle();
    assert.equal(f.elements.scanImage.disabled, true);
    assert.match(f.elements.scanStatus.textContent, /Aucun événement/);
});
test('used ticket displays already-used result', async () => {
    const f = fixture({ used: true }); await f.select(); await f.submitImage();
    assert.equal(f.elements.scanResult.dataset.state, 'used');
    assert.equal(f.elements.scanStatus.dataset.state, 'used');
    assert.match(f.elements.scanStatus.textContent, /deja/);
});
test('network failure explains safe retry and reenables scanner', async () => {
    const f = fixture({ networkFailure: true }); await f.select(); await f.submitImage();
    assert.match(f.elements.scanStatus.textContent, /pas comptée deux fois/);
    assert.equal(f.elements.scanStatus.dataset.state, 'error');
    assert.equal(f.elements.scanImage.disabled, false);
});
test('refresh reloads events and clears event selection', async () => {
    const f = fixture(); await f.select(); f.elements.scanRefresh.click(); await settle();
    assert.equal(f.calls.length, 2); assert.equal(f.calls[1].url.endsWith('/events'), true);
    assert.equal(f.elements.scanEvent.value, ''); assert.equal(f.elements.scanImage.disabled, true);
});
test('photo import still submits the selected event with security header', async () => {
    const f = fixture(); await f.select();
    f.elements.scanImage.files = [new Blob(['photo'], { type: 'image/png' })];
    f.elements.scanImageForm.dispatchEvent(new Event('submit', { cancelable: true })); await settle();
    assert.equal(f.calls[1].url.endsWith('/scan-image'), true);
    assert.equal(f.calls[1].request.body.get('eventId'), '10');
    assert.equal(f.calls[1].request.headers['X-EventCampus-Scan'], '1');
    assert.equal(f.elements.scanStatus.dataset.state, 'success');
});
test('rejects files larger than 5 MB before sending a request', async () => {
    const f = fixture(); await f.select(); await f.submitImage(5 * 1024 * 1024 + 1);
    assert.equal(f.calls.length, 1);
    assert.match(f.elements.scanStatus.textContent, /5 Mo maximum/);
});

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function setup() {
    let cookie = '';
    const calls = [];
    const window = {
        location: { protocol: 'http:', hostname: '127.0.0.1', origin: 'http://127.0.0.1:5500' },
        fetch: async (url, options) => {
            calls.push({ url, options });
            if (url.endsWith('/api/auth/csrf')) {
                cookie = 'XSRF-TOKEN=token%2Fvalue';
                return { ok: true, json: async () => ({ token: 'token/value' }) };
            }
            return { ok: true };
        }
    };
    const document = {
        get cookie() { return cookie; },
        set cookie(value) { cookie = value.split(';', 1)[0]; }
    };
    vm.runInNewContext(fs.readFileSync('frontend/js/api.js', 'utf8'), {
        window, document, Headers, URL, decodeURIComponent
    });
    return { window, calls };
}

test('shared API helper adds CSRF cookie token to unsafe requests', async () => {
    const { window, calls } = setup();
    await window.EventCampusApi.fetch('/admin/categories', { method: 'POST' });

    assert.equal(calls.length, 2);
    assert.equal(calls[0].url, 'http://127.0.0.1:8080/api/auth/csrf');
    assert.equal(calls[1].url, 'http://127.0.0.1:8080/api/admin/categories');
    assert.equal(calls[1].options.headers.get('X-XSRF-TOKEN'), 'token/value');
    assert.equal(calls[1].options.credentials, 'include');
});

test('shared API helper skips CSRF bootstrap on exempt authentication routes', async () => {
    const { window, calls } = setup();
    await window.EventCampusApi.fetch('/auth/login', { method: 'POST' });

    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'http://127.0.0.1:8080/api/auth/login');
    assert.equal(calls[0].options.headers.has('X-XSRF-TOKEN'), false);
});

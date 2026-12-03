const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('frontend/js/api.js', 'utf8');

function fixture({ https = false } = {}) {
    const calls = [];
    const document = { cookie: '' };
    const window = {
        location: {
            protocol: https ? 'https:' : 'http:',
            hostname: '127.0.0.1',
            origin: 'https://campus.example'
        },
        fetch: async (url, options) => {
            calls.push({ url, options });
            return { ok: true, json: async () => ({ token: 'csrf-token' }) };
        }
    };
    vm.runInNewContext(source, { window, document, URL, Headers });
    return { calls, window };
}

test('API helper uses the backend port locally and includes session cookies', async () => {
    const { calls, window } = fixture();
    assert.equal(window.EventCampusApi.baseUrl, 'http://127.0.0.1:8080/api');
    await window.EventCampusApi.fetch('/events');
    assert.equal(calls[0].url, 'http://127.0.0.1:8080/api/events');
    assert.equal(calls[0].options.credentials, 'include');
});

test('unsafe requests obtain and send the backend CSRF token', async () => {
    const { calls, window } = fixture();
    await window.EventCampusApi.fetch('/user/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}'
    });
    assert.equal(calls[0].url, 'http://127.0.0.1:8080/api/auth/csrf');
    assert.equal(calls[0].options.credentials, 'include');
    assert.equal(calls[1].url, 'http://127.0.0.1:8080/api/user/events');
    assert.equal(calls[1].options.headers.get('X-XSRF-TOKEN'), 'csrf-token');
    assert.equal(calls[1].options.body, '{}');
});

test('login remains CSRF-exempt and HTTPS uses the current origin', async () => {
    const { calls, window } = fixture({ https: true });
    assert.equal(window.EventCampusApi.baseUrl, 'https://campus.example/api');
    await window.EventCampusApi.fetch('/auth/login', { method: 'POST', body: '{}' });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://campus.example/api/auth/login');
});

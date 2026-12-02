const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

class Element {
    constructor() {
        this.children = [];
        this.handlers = {};
        this.classList = { add() {}, remove() {} };
    }
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
    setAttribute(name, value) { this[name] = value; }
    addEventListener(name, handler) { this.handlers[name] = handler; }
}
const settle = () => new Promise(resolve => setImmediate(resolve));

async function setup() {
    const nodes = Object.fromEntries(['registrationsContainer', 'registrationsMessage', 'registrationActionMessage', 'registrationsRefresh'].map(name => [name, new Element()]));
    const event = { idEvent: 10, title: 'Événement serveur', location: 'Campus' };
    const state = {
        items: [], availabilityError: false, mineError: false, invalidJson: false,
        open: true, remaining: 1, persist: true, writes: 0, sessionError: false, duplicate: false
    };
    const listeners = {};
    const response = (status, data) => ({ status, ok: status >= 200 && status < 300, json: async () => data });
    const context = {
        URL, Event, Intl, Date, Map, Error, TypeError,
        document: {
            currentScript: { src: 'http://localhost/EventCampus/frontend/js/event-registrations.js' },
            getElementById: name => nodes[name], createElement: () => new Element(),
            addEventListener() {}, dispatchEvent() {}
        },
        window: {
            location: { protocol: 'http:', hostname: 'localhost' },
            EventCampusSession: {
                ready: Promise.resolve({ status: 200, user: { role: 'USER' } }),
                refresh: async () => ({ status: state.sessionError ? 0 : 200, user: { role: 'USER' } })
            },
            addEventListener: (name, handler) => { listeners[name] = handler; }
        },
        fetch: async (url, options) => {
            assert.equal(options.credentials, 'include');
            if (options.method) {
                state.writes++;
                if (state.duplicate) return response(409, { message: 'Vous êtes déjà inscrit à cet événement.' });
                if (state.persist) state.items = [{ idRegistration: '20', status: 'REGISTERED', event: { ...event, idEvent: '10' }, cancellable: true, qrEligible: true }];
                return response(201, { message: 'Inscription confirmée.' });
            }
            if (url.endsWith('/availability')) return state.availabilityError
                ? response(503, { message: 'Disponibilités indisponibles' })
                : response(200, [{ idEvent: '10', capacity: 1, remaining: state.remaining, open: state.open }]);
            if (state.invalidJson) return { ok: true, status: 200, json: async () => { throw new SyntaxError('Invalid JSON'); } };
            return state.mineError ? response(500, { message: 'Billets indisponibles' }) : response(200, state.items);
        }
    };
    context.window.EventCampusApi = { fetch: context.fetch };
    vm.runInNewContext(fs.readFileSync('frontend/js/event-registrations.js', 'utf8'), context);
    await settle();
    const api = context.window.EventCampusRegistrations;
    return { state, nodes, event, api, listeners, button: () => api.controls(event).children.at(-1) };
}

test('POST accepted but absent from mine reports inconsistency and disables further registration', async () => {
    const app = await setup();
    app.state.persist = false;
    app.button().handlers.click();
    await settle();
    assert.equal(app.state.writes, 1);
    assert.equal(app.nodes.registrationsMessage['data-state'], 'error');
    assert.equal(app.nodes.registrationsContainer.children.length, 0);
    assert.equal(app.button().disabled, true);
});

test('tickets with missing dates render independently of availability failure', async () => {
    const app = await setup();
    app.state.items = [{ idRegistration: 20, status: 'REGISTERED', event: app.event }];
    app.state.availabilityError = true;
    await app.api.refresh();
    assert.equal(app.nodes.registrationsContainer.children.length, 1);
    assert.equal(app.button().textContent, 'Déjà inscrit');
    assert.equal(app.button().disabled, true);
});

test('HTTP and invalid JSON errors preserve existing tickets and disable private actions', async () => {
    const app = await setup();
    app.button().handlers.click();
    await settle();
    for (const failure of ['mineError', 'invalidJson']) {
        app.state[failure] = true;
        await app.api.refresh();
        assert.equal(app.nodes.registrationsContainer.children.length, 1);
        assert.equal(app.api.snapshot().fresh, false);
        assert.equal(app.nodes.registrationsMessage['data-state'], 'error');
        app.state[failure] = false;
    }
});

test('closed status precedes capacity and active registration precedes both', async () => {
    const app = await setup();
    app.state.remaining = 0;
    await app.api.refresh();
    assert.equal(app.button().textContent, 'Complet');
    app.state.open = false;
    await app.api.refresh();
    assert.equal(app.button().textContent, 'Fermé');
    app.state.items = [{ idRegistration: '20', status: 'REGISTERED', event: { ...app.event, idEvent: '10' } }];
    await app.api.refresh();
    assert.equal(app.button().textContent, 'Déjà inscrit');
});

test('temporary session failure preserves tickets and return from browser cache revalidates', async () => {
    const app = await setup();
    app.button().handlers.click();
    await settle();
    app.state.sessionError = true;
    await app.nodes.registrationsRefresh.handlers.click();
    assert.equal(app.nodes.registrationsContainer.children.length, 1);
    assert.equal(app.api.snapshot().fresh, false);
    app.state.sessionError = false;
    await app.listeners.pageshow({ persisted: true });
    await settle();
    assert.equal(app.api.snapshot().fresh, true);
});

test('duplicate response preserves the independent mine error instead of hiding it', async () => {
    const app = await setup();
    app.state.duplicate = true;
    app.state.mineError = true;
    app.button().handlers.click();
    await settle();
    assert.match(app.nodes.registrationActionMessage.textContent, /déjà inscrit/);
    assert.match(app.nodes.registrationsMessage.textContent, /Impossible de charger les billets/);
    assert.match(app.nodes.registrationsMessage.textContent, /Billets indisponibles/);
    assert.equal(app.button().disabled, true);
});

test('duplicate with empty mine exposes the server inconsistency and blocks resubmission', async () => {
    const app = await setup();
    app.state.duplicate = true;
    app.button().handlers.click();
    await settle();
    assert.match(app.nodes.registrationsMessage.textContent, /ne contient pas/);
    assert.equal(app.nodes.registrationsMessage['data-state'], 'error');
    assert.equal(app.nodes.registrationsContainer.children.length, 0);
    assert.equal(app.button().disabled, true);
});

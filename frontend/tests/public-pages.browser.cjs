/* Phase 2 integration tests: every /api/ request is intercepted before reaching a server.
   Fixtures exist only in this test. No account, cookie session or MySQL write is created. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startBrowser } = require('./helpers/chrome.cjs');
const base = 'http://localhost/EventCampus/frontend/';
const fixtures = [
    { idEvent: 91001, title: 'Rencontre culturelle — test isolé', description: 'Contenu fictif réservé aux tests.', eventDate: '2099-11-16', eventTime: '14:00:00', location: 'Lieu fictif', idCategory: 91, categoryName: 'Culture', status: 'PUBLIE', image: '/frontend/images/events/soiree-culturelle.svg' },
    { idEvent: 91002, title: 'Atelier — test isolé', description: 'Formation de démonstration en fixture.', eventDate: '2099-11-17', eventTime: '10:00:00', location: 'Lieu fictif', idCategory: 92, categoryName: 'Formation', status: 'PUBLIE' },
    { idEvent: 91003, title: 'Sport — test isolé', description: 'Rencontre de démonstration en fixture.', eventDate: '2099-11-18', eventTime: '16:00:00', location: 'Lieu fictif', idCategory: 93, categoryName: 'Sport', status: 'PUBLIE' }
];
async function main() {
    const browser = await startBrowser();
    const { send, evaluate, until } = browser;
    const checks = [], errors = [], calls = [], held = [];
    let scenario = {};
    async function reply(event, status, value, type = 'application/json') {
        const body = type === 'application/json' ? JSON.stringify(value) : value;
        await send('Fetch.fulfillRequest', {
            requestId: event.params.requestId, responseCode: status,
            responseHeaders: [{ name: 'Content-Type', value: type }, { name: 'Access-Control-Allow-Origin', value: 'http://localhost' },
                { name: 'Access-Control-Allow-Credentials', value: 'true' }, { name: 'Access-Control-Allow-Headers', value: 'content-type,accept' },
                { name: 'Access-Control-Allow-Methods', value: 'GET,POST,PATCH,OPTIONS' }],
            body: Buffer.from(body).toString('base64')
        });
    }
    browser.on(event => {
        if (event.method === 'Runtime.exceptionThrown') errors.push(event.params.exceptionDetails.text);
        if (event.method !== 'Fetch.requestPaused') return;
        (async () => {
            const request = event.params.request, url = new URL(request.url);
            if (!url.pathname.includes('/api/')) {
                return reply(event, 200, '<!doctype html><html lang="fr"><title>Destination isolée</title><body>Redirection de rôle interceptée pour test.</body></html>', 'text/html');
            }
            if (request.method === 'OPTIONS') return reply(event, 200, {});
            calls.push({ url: url.pathname, method: request.method, body: request.postData });
            if (url.pathname === '/api/auth/me') return reply(event, scenario.role ? 200 : 401, { role: scenario.role, firstName: 'Compte test', email: 'test@example.org' });
            if (url.pathname === '/api/events') return reply(event, scenario.eventStatus || 200, scenario.events ?? fixtures);
            if (url.pathname === '/api/events/availability') return reply(event, 200, fixtures.map(event => ({ idEvent: event.idEvent, capacity: 10, remaining: 10, open: true })));
            if (url.pathname === '/api/user/registrations/mine') return reply(event, 200, []);
            if (url.pathname === '/api/auth/login' || url.pathname === '/api/auth/register') {
                if (scenario.hold) { held.push(event); return; }
                if (url.pathname.endsWith('/login') && (scenario.status || 200) < 300) scenario.role = scenario.body?.role || 'USER';
                return reply(event, scenario.status || 200, scenario.body ?? { role: 'USER', email: 'test@example.org' }, scenario.type || 'application/json');
            }
            return reply(event, 503, { message: 'Route non prévue dans le test isolé.' });
        })().catch(error => errors.push(error.message));
    });
    await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/*' }, { urlPattern: '*pages/espace-*.html', resourceType: 'Document' }] });
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `{
        const original = window.fetch;
        window.__fetchOptions = [];
        window.fetch = function(url, options = {}) { window.__fetchOptions.push({url:String(url),credentials:options.credentials,method:options.method||'GET'}); return original.call(this,url,options); };
    }` });
    async function open(page, nextScenario = {}, width = 1440) {
        scenario = nextScenario; calls.length = 0;
        await send('Emulation.setDeviceMetricsOverride', { width, height: 1100, deviceScaleFactor: 1, mobile: false });
        await send('Page.navigate', { url: new URL(page, base).href });
        await until(`document.readyState === 'complete' && location.pathname.endsWith(${JSON.stringify(page.split('?')[0])})`);
        await evaluate('document.fonts.ready.then(() => true)');
        await until('window.EventCampusSession && document.querySelector("#siteNavigation").getAttribute("aria-busy") === "false"');
    }
    const mutations = () => calls.filter(call => call.method === 'POST');
    const fill = values => evaluate(`(${function(values) {
        for (const [id, value] of Object.entries(values)) {
            const input = document.getElementById(id); input.value = value; input.dispatchEvent(new Event('input', { bubbles: true }));
        }
    }.toString()})(${JSON.stringify(values)})`);
    try {
        for (const page of ['index.html', 'pages/connexion.html', 'pages/inscription.html']) {
            for (const width of [375, 768, 1440]) {
                await open(page, {}, width);
                if (page === 'index.html') await until('document.getElementById("homeEvents").getAttribute("aria-busy") === "false"');
                const result = await evaluate(`(() => {
                    const issues = [], ids = [...document.querySelectorAll('[id]')].map(node => node.id);
                    if (new Set(ids).size !== ids.length) issues.push('duplicate IDs');
                    if (document.documentElement.scrollWidth > innerWidth) issues.push('horizontal overflow');
                    for (const input of document.querySelectorAll('input,select,textarea')) {
                        if (!document.querySelector('label[for="'+input.id+'"]')) issues.push('missing label '+input.id);
                        for (const id of (input.getAttribute('aria-describedby')||'').split(' ').filter(Boolean)) if (!document.getElementById(id)) issues.push('missing description '+id);
                    }
                    for (const button of document.querySelectorAll('button')) {
                        if (!button.textContent.trim() && !button.getAttribute('aria-label')) issues.push('unnamed button');
                        if (button.checkVisibility() && button.getBoundingClientRect().height < 44) issues.push('small target');
                    }
                    return {issues,links:[...document.querySelectorAll('a[href]')].map(a=>a.href)};
                })()`);
                assert.deepEqual(result.issues, [], `${page}/${width}`);
                assert.equal(await evaluate('getComputedStyle(document.querySelector("#siteHeader .site-action")).color'), 'rgb(255, 255, 255)', `${page}/${width}: primary navigation contrast`);
                for (const href of result.links) {
                    const url = new URL(href);
                    if (url.origin === 'http://localhost' && url.pathname.startsWith('/EventCampus/frontend/')) {
                        const file = decodeURIComponent(url.pathname.slice('/EventCampus/frontend/'.length));
                        assert.ok(fs.existsSync(path.resolve(__dirname, '..', file)), `Broken link ${href}`);
                    }
                }
                await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
                assert.equal(await evaluate('getComputedStyle(document.querySelector(".ec-button")).transitionDuration'), '0s');
                await send('Emulation.setEmulatedMedia', { features: [] });
                if (width === 375) {
                    await evaluate('document.querySelector(".site-menu-toggle").focus()');
                    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', text: '\r', windowsVirtualKeyCode: 13 });
                    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
                    assert.equal(await evaluate('document.querySelector(".site-menu-toggle").getAttribute("aria-expanded")'), 'true');
                    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
                    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
                    assert.equal(await evaluate('document.querySelector(".site-menu-toggle").getAttribute("aria-expanded")'), 'false');
                }
                checks.push(`${page}: ${width}px / labels / links / motion / keyboard`);
            }
        }
        await open('index.html');
        await until('document.querySelectorAll("#homeEvents article").length === 3');
        assert.equal(await evaluate('document.querySelectorAll("#homeCategories a").length'), 3);
        assert.equal(calls.filter(call => call.url === '/api/events').length, 1);
        await evaluate('document.getElementById("homeSearch").value="Atelier"; document.querySelector(".eh-search").requestSubmit()');
        await until('location.search.includes("q=Atelier") && document.querySelectorAll("#eventsContainer article").length === 1');
        assert.equal(await evaluate('document.getElementById("eventSearch").value'), 'Atelier');
        await open('index.html');
        await until('document.querySelectorAll("#homeCategories a").length === 3');
        await evaluate('Array.from(document.querySelectorAll("#homeCategories a")).find(link => link.href.includes("category=92")).click()');
        await until('document.querySelectorAll("#eventsContainer article").length === 1');
        assert.equal(await evaluate('document.getElementById("eventCategoryFilter").value'), '92');
        checks.push('Homepage: real URL search and category bridge applied in catalogue');
        for (const role of ['USER', 'MODERATOR', 'ADMIN']) {
            await open('index.html', { role });
            await until('document.querySelector("[data-session-join]").textContent.includes("mon espace")');
            assert.ok((await evaluate('document.querySelector("[data-session-join]").href')).endsWith(`espace-${role.toLowerCase()}.html`));
        }
        await open('index.html', { events: [] });
        await until('document.getElementById("homeEvents").getAttribute("aria-busy") === "false"');
        assert.equal(await evaluate('document.querySelectorAll("#homeEvents article").length'), 0);
        assert.ok(await evaluate('!document.getElementById("homeEventsMessage").hidden'));
        await open('index.html', { eventStatus: 503, events: { message: 'Indisponible' } });
        await until('!document.getElementById("homeEventsRetry").hidden');
        scenario = {};
        await evaluate('document.getElementById("homeEventsRetry").click()');
        await until('document.querySelectorAll("#homeEvents article").length === 3');
        checks.push('Homepage: 3 session roles, empty state, error and retry');

        await open('pages/connexion.html', { hold: true });
        await evaluate('document.getElementById("loginForm").requestSubmit()');
        assert.equal(mutations().length, 0, 'Invalid login must not request API');
        await fill({ email: 'test@example.org', password: 'mot-de-passe-fictif' });
        await evaluate('document.querySelector("[data-password-toggle]").click()');
        assert.equal(await evaluate('document.getElementById("password").type'), 'text');
        await evaluate('document.querySelector("[data-password-toggle]").click();document.getElementById("loginForm").requestSubmit()');
        await until('document.getElementById("loginForm").getAttribute("aria-busy") === "true"');
        assert.equal(await evaluate('document.getElementById("loginButton").disabled'), true);
        await evaluate('document.getElementById("loginForm").dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}))');
        await until('window.__fetchOptions.some(x=>x.url.endsWith("/login"))');
        assert.equal(mutations().length, 1);
        assert.deepEqual(JSON.parse(mutations()[0].body), { email: 'test@example.org', password: 'mot-de-passe-fictif' });
        assert.equal(await evaluate('window.__fetchOptions.find(x=>x.url.endsWith("/login")).credentials'), 'include');
        await reply(held.shift(), 401, { message: 'Identifiants incorrects — réponse serveur de test.' });
        await until('document.getElementById("loginMessage").dataset.state === "error"');
        assert.ok(await evaluate('document.getElementById("loginMessage").textContent.includes("réponse serveur")'));
        assert.equal(await evaluate('document.activeElement.id'), 'loginMessage');
        assert.equal(await evaluate('document.getElementById("loginButton").disabled'), false);
        checks.push('Login: native validation, password toggle, payload, cookies, pending lock and server error');
        for (const role of ['USER', 'MODERATOR', 'ADMIN']) {
            await open('pages/connexion.html', { body: { role, email: 'test@example.org' } });
            await fill({ email: 'test@example.org', password: 'mot-de-passe-fictif' });
            await evaluate('document.getElementById("loginForm").requestSubmit()');
            await until(`location.pathname.endsWith('espace-${role.toLowerCase()}.html')`);
        }
        await open('pages/connexion.html', { body: { role: 'INCONNU' } });
        await fill({ email: 'test@example.org', password: 'mot-de-passe-fictif' });
        await evaluate('document.getElementById("loginForm").requestSubmit()');
        await until('document.getElementById("loginMessage").dataset.state === "error"');
        assert.ok(await evaluate('location.pathname.endsWith("connexion.html")'));
        checks.push('Login: three simulated role redirects and rejection of unknown role');

        await open('pages/inscription.html', { hold: true });
        await fill({ firstName: 'Test', lastName: 'Isolé', email: 'test@example.org', password: 'abcdefg', confirmPassword: 'abcdefg' });
        await evaluate('document.getElementById("registerForm").requestSubmit()');
        assert.equal(mutations().length, 0, 'Seven characters must be rejected');
        await fill({ firstName: 'Test', lastName: 'Isolé', email: 'test@example.org', password: 'abcdefgh', confirmPassword: 'différent' });
        await evaluate('document.getElementById("registerForm").requestSubmit()');
        assert.equal(mutations().length, 0);
        assert.equal(await evaluate('document.getElementById("confirmPassword").getAttribute("aria-invalid")'), 'true');
        await fill({ confirmPassword: 'abcdefgh' });
        await evaluate('document.querySelector("[data-password-toggle=confirmPassword]").click()');
        assert.equal(await evaluate('document.getElementById("confirmPassword").type'), 'text');
        await evaluate('document.getElementById("registerForm").requestSubmit()');
        await until('document.getElementById("registerButton").disabled');
        await evaluate('document.getElementById("registerForm").dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}))');
        assert.equal(mutations().length, 1);
        assert.deepEqual(JSON.parse(mutations()[0].body), { firstName: 'Test', lastName: 'Isolé', email: 'test@example.org', password: 'abcdefgh' });
        await reply(held.shift(), 400, { message: 'Cette adresse e-mail est déjà utilisée.' });
        await until('document.getElementById("registerMessage").dataset.state === "error"');
        assert.equal(await evaluate('document.getElementById("registerMessage").textContent'), 'Cette adresse e-mail est déjà utilisée.');
        assert.equal(await evaluate('document.getElementById("registerButton").disabled'), false);
        checks.push('Registration: confirmation mismatch, correction, toggle, no role in payload, duplicate guard and API JSON error');
        scenario = { status: 201, body: { message: 'Inscription réussie', email: 'test@example.org' } };
        await evaluate('document.getElementById("registerForm").requestSubmit()');
        await until('document.getElementById("registerMessage")?.dataset.state === "success"');
        assert.equal(await evaluate('document.getElementById("registerButton").disabled'), true);
        await until('location.pathname.endsWith("connexion.html")');
        checks.push('Registration: success only after HTTP 201 and delayed redirect to login');
        assert.deepEqual(errors, [], 'JavaScript exceptions');
        const output = path.resolve(__dirname, '../../docs/phase2-captures');
        fs.mkdirSync(output, { recursive: true });
        fs.writeFileSync(path.join(output, 'isolated-tests.json'), JSON.stringify({ checks, javaScriptErrors: errors, backendValidated: false, realMutationRequests: 0 }, null, 2) + '\n');
        console.log('PASS ' + checks.length + ' groups: ' + checks.join('\n'));
    } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

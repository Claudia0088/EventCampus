// Offline browser checks: mocked authentication, no backend or database requests.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const { spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'campus-header-'));
const pages = ['index.html', 'pages/evenements.html', 'pages/connexion.html', 'pages/inscription.html', 'pages/espace-user.html', 'pages/espace-moderator.html', 'pages/espace-admin.html', 'pages/mon-espace.html'];
const fixtures = [];
for (const page of pages) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    assert.equal((html.match(/id="siteHeader"/g) || []).length, 1, page);
    assert.equal((html.match(/js\/header\.js/g) || []).length, 1, page);
    assert.equal((html.match(/css\/header\.css/g) || []).length, 1, page);
    assert.equal((html.match(/<header\b/g) || []).length, 0, page + ': old header');
    for (const role of [null, 'USER', 'MODERATOR', 'ADMIN', 'EXPIRED']) {
        fixtures.push({ page, role, html });
    }
}
const runner = async function (fixtures) {
    const results = [];
    const styles = new Map();
    for (const fixture of fixtures) {
        document.getElementById('result').textContent = 'RUNNING ' + fixture.page + '/' + fixture.role;
        const frame = document.createElement('iframe');
        frame.style.cssText = 'width:390px;height:800px;border:0';
        const base = new URL(fixture.page, ROOT).href;
        const mock = `window.fetch=async(url,options={})=>{window.calls=(window.calls||[]).concat([{url:String(url),method:options.method||'GET'}]);return {status:${fixture.role && fixture.role !== 'EXPIRED' ? 200 : 401},ok:${!!fixture.role && fixture.role !== 'EXPIRED'},json:async()=>({role:${JSON.stringify(fixture.role)}})}};`;
        let html = fixture.html.replace(/<script\b[\s\S]*?<\/script>/g, '');
        html = html.replace('<head>', `<head><base href="${base}">`);
        html = html.replace('</body>', `<script>${mock}<\/script><script src="${new URL('js/header.js', ROOT).href}"><\/script></body>`);
        const loaded = new Promise(resolve => frame.onload = resolve);
        frame.srcdoc = html; document.body.append(frame); await loaded;
        await frame.contentWindow.EventCampusSession.ready;
        const doc = frame.contentDocument, win = frame.contentWindow;
        const header = doc.querySelector('.site-header');
        const labels = Array.from(header.querySelectorAll('nav a, nav button')).map(x => x.textContent);
        const connected = fixture.role && fixture.role !== 'EXPIRED';
        const expected = connected ? ['Accueil', 'Événements', 'Mon espace', 'Déconnexion'] : ['Accueil', 'Événements', 'Connexion', 'Inscription ↗'];
        const check = (condition, detail) => { if (!condition) throw Error(fixture.page + '/' + fixture.role + ': ' + detail); };
        check(JSON.stringify(labels) === JSON.stringify(expected), 'session links');
        check(doc.querySelectorAll('header').length === 1, 'duplicate header');
        for (const a of header.querySelectorAll('a')) check(a.href.startsWith(ROOT), 'broken link');
        if (connected) check(header.querySelector('.site-session-links a').href.endsWith('espace-' + fixture.role.toLowerCase() + '.html'), 'role destination');
        check(win.calls.length === 1 && win.calls[0].url.endsWith('/api/auth/me'), 'backend session');
        const toggle = header.querySelector('.site-menu-toggle'); toggle.click();
        check(toggle.getAttribute('aria-expanded') === 'true', 'mobile menu');
        check(header.getBoundingClientRect().width <= 391, 'mobile overflow');
        header.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        check(toggle.getAttribute('aria-expanded') === 'false', 'escape');
        if (connected) {
            win.fetch = async (url, options) => { check(url.endsWith('/api/auth/logout') && options.method === 'POST' && options.credentials === 'include', 'logout request'); return { ok: false, status: 503 }; };
            header.querySelector('.site-session-links button').click(); await new Promise(resolve => setTimeout(resolve, 0));
            check(!header.querySelector('[role="status"]').hidden, 'logout failure message');
        }
        frame.style.width = '1440px';
        await new Promise(resolve => setTimeout(resolve, 0));
        check(header.getBoundingClientRect().width <= 1441, 'desktop overflow');
        const computed = win.getComputedStyle(header);
        const brand = win.getComputedStyle(header.querySelector('.site-brand'));
        const signature = JSON.stringify([computed.padding, computed.fontFamily, computed.backgroundColor, brand.fontSize, brand.color]);
        // Phase 2 deliberately themes only the three migrated public pages.
        const state = (doc.body.classList.contains('ec-public-page') ? 'phase2/' : 'legacy/') + (connected ? 'connected' : 'visitor');
        if (styles.has(state)) check(styles.get(state) === signature, 'inconsistent header appearance');
        else styles.set(state, signature);
        results.push(fixture.page + ':' + (fixture.role || 'VISITOR'));
        frame.remove();
    }
    document.getElementById('result').textContent = 'PASS ' + results.length;
};
const file = path.join(directory, 'test.html');
fs.writeFileSync(file, `<html><body><pre id="result">RUNNING</pre><script>const ROOT=${JSON.stringify(pathToFileURL(root + path.sep).href)};(${runner.toString()})(${JSON.stringify(fixtures).replace(/</g, '\\u003c')}).catch(e=>document.getElementById('result').textContent='FAIL '+e.message);</script></body></html>`);
(async () => {
    const { startBrowser } = require('./helpers/chrome.cjs');
    const browser = await startBrowser();
    try {
        await browser.send('Page.navigate', { url: pathToFileURL(file).href });
        await browser.until('document.getElementById("result") && /^(PASS|FAIL) /.test(document.getElementById("result").textContent)', '40 header/session fixtures');
        const report = await browser.evaluate('document.getElementById("result").textContent');
        assert.equal(report, 'PASS 40');
        console.log('PASS: 40 page/session combinations, mobile/desktop, role links and logout failure.');
    } finally { await browser.close(); }
    assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(directory).startsWith('campus-header-'));
    fs.rmSync(directory, { recursive: true, force: true });
})().catch(error => { console.error(error); process.exitCode = 1; });

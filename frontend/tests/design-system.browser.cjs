/* Offline gallery QA. Chrome only reads local HTML/CSS/JS; no application API. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawnSync } = require('node:child_process');
const gallery = pathToFileURL(path.resolve(__dirname, '../pages/design-system.html')).href;
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'campus-design-system-'));
async function run(url) {
    const results = [];
    const check = (value, message) => { if (!value) throw new Error(message); };
    for (const width of [375, 768, 1440]) {
        const frame = document.createElement('iframe');
        frame.style.cssText = `width:${width}px;height:960px;border:0;display:block`;
        frame.src = url;
        document.body.append(frame);
        await new Promise(resolve => frame.onload = resolve);
        const w = frame.contentWindow, d = w.document;
        await d.fonts.ready;
        const css = element => w.getComputedStyle(element);
        check(d.documentElement.scrollWidth <= width, `${width}: horizontal overflow ${d.documentElement.scrollWidth}`);
        check(css(d.body).backgroundColor === 'rgb(246, 247, 251)', `${width}: CSS not loaded`);
        const ids = [...d.querySelectorAll('[id]')].map(node => node.id);
        check(ids.length === new Set(ids).size, `${width}: duplicate IDs`);
        for (const control of d.querySelectorAll('input,select,textarea')) {
            check(d.querySelector(`label[for="${control.id}"]`), `${width}: unlabelled ${control.id}`);
            for (const id of (control.getAttribute('aria-describedby') || '').split(' ').filter(Boolean)) {
                check(d.getElementById(id), `${width}: missing description ${id}`);
            }
        }
        for (const button of d.querySelectorAll('button')) {
            check(button.textContent.trim() || button.getAttribute('aria-label'), `${width}: unnamed button`);
            check(button.type !== 'submit' || button.closest('form'), `${width}: submit without form`);
            check(button.getBoundingClientRect().height >= 44 || !button.checkVisibility(), `${width}: short button`);
        }
        for (const icon of d.querySelectorAll('svg')) check(icon.getAttribute('aria-hidden') === 'true', `${width}: exposed decorative icon`);
        const toggle = d.getElementById('dsPasswordToggle');
        toggle.click();
        check(d.getElementById('dsPassword').type === 'text' && toggle.getAttribute('aria-pressed') === 'true', `${width}: show password`);
        toggle.click();
        check(d.getElementById('dsPassword').type === 'password', `${width}: hide password`);
        for (const opener of d.querySelectorAll('#dialogs [data-open-dialog]')) {
            opener.focus(); opener.click();
            const dialog = d.getElementById(opener.dataset.openDialog);
            check(dialog.open, `${width}: dialog did not open`);
            check(dialog.contains(d.activeElement), `${width}: dialog initial focus`);
            check(dialog.querySelector('[autofocus]').textContent.trim() !== '', `${width}: missing safe default`);
            dialog.querySelector('[data-close-dialog]').click();
            await new Promise(resolve => w.setTimeout(resolve, 20));
            check(!dialog.open && d.activeElement === opener, `${width}: return focus`);
        }
        const confirm = d.querySelector('[data-open-dialog="dsConfirm"]');
        confirm.click(); d.getElementById('dsConfirm').querySelector('[data-demo-confirm]').click();
        check(!d.getElementById('dsNotification').hidden, `${width}: notification`);
        d.getElementById('dsNotificationClose').click();
        check(d.getElementById('dsNotification').hidden, `${width}: notification close`);
        d.getElementById('dsName').value = 'Exemple';
        d.getElementById('dsEmail').value = 'exemple@example.org';
        d.getElementById('dsPassword').value = 'exemple-fictif';
        d.getElementById('dsDemoForm').requestSubmit();
        check(d.getElementById('dsFormResult').textContent.includes('ne transmet aucune donnée'), `${width}: local validation`);
        const sidebar = d.querySelector('.ec-sidebar nav');
        check(css(sidebar).display !== 'none', `${width}: hidden sidebar navigation`);
        const tableRegion = d.querySelector('.ec-table-wrap');
        check(tableRegion.tabIndex === 0 && css(tableRegion).overflowX === 'auto', `${width}: inaccessible table overflow`);
        const button = d.querySelector('.ec-button');
        button.focus();
        check(parseFloat(css(button).outlineWidth) >= 3, `${width}: focus outline`);
        check(!d.querySelector('script[src]:not([src="../js/design-system.js"])'), `${width}: business scripts included`);
        check(!d.querySelector('img[src*="qr"],canvas'), `${width}: unexpected QR image`);
        results.push({ width, overflow: false, labels: true, dialogs: true, focus: true, form: true });
        frame.remove();
    }
    document.getElementById('result').textContent = 'PASS ' + JSON.stringify(results);
}
const file = path.join(directory, 'test.html');
fs.writeFileSync(file, `<pre id="result">RUNNING</pre><script>(${run.toString()})(${JSON.stringify(gallery)}).catch(error => document.getElementById('result').textContent = 'FAIL ' + error.message);</script>`);
const browser = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const result = spawnSync(browser, ['--headless', '--no-sandbox', '--disable-gpu', '--disable-software-rasterizer', '--no-first-run', '--allow-file-access-from-files', '--user-data-dir=' + path.join(directory, 'profile'), '--virtual-time-budget=20000', '--dump-dom', pathToFileURL(file).href], { encoding: 'utf8', timeout: 45000, maxBuffer: 2 * 1024 * 1024 });
const report = result.stdout?.match(/<pre id="result">([^<]*)<\/pre>/)?.[1];
assert.ok(report?.startsWith('PASS '), report || result.error?.message || result.stderr?.slice(-1000));
console.log(report);
// Keep the temporary fixture/profile for diagnostics; never touch application data.

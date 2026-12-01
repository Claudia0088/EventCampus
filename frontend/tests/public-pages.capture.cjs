/* Screenshots of actual WAMP pages, with no injected event/account data.
   Only public read requests are allowed. API mutations are explicitly blocked. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { startBrowser, delay } = require('./helpers/chrome.cjs');
async function main() {
    const browser = await startBrowser();
    const { send, evaluate, until } = browser;
    const output = path.resolve(__dirname, '../../docs/phase2-captures');
    fs.mkdirSync(output, { recursive: true });
    const exceptions = [], networkErrors = [], report = [];
    browser.on(event => {
        if (event.method === 'Runtime.exceptionThrown') exceptions.push(event.params.exceptionDetails.text);
        if (event.method === 'Network.loadingFailed') networkErrors.push(event.params.errorText);
        if (event.method === 'Fetch.requestPaused') {
            const params = event.params;
            const operation = ['GET', 'HEAD', 'OPTIONS'].includes(params.request.method)
                ? send('Fetch.continueRequest', { requestId: params.requestId })
                : send('Fetch.failRequest', { requestId: params.requestId, errorReason: 'BlockedByClient' });
            operation.catch(error => exceptions.push(error.message));
        }
    });
    await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/*' }] });
    try {
        for (const [page, name] of [['index.html', 'accueil'], ['pages/connexion.html', 'connexion'], ['pages/inscription.html', 'inscription']]) {
            for (const width of [375, 768, 1440]) {
                await send('Emulation.setDeviceMetricsOverride', { width, height: 1100, deviceScaleFactor: 1, mobile: false });
                await send('Page.navigate', { url: new URL(page, 'http://localhost/EventCampus/frontend/').href });
                await until(`document.readyState === 'complete' && location.pathname.endsWith(${JSON.stringify(page)})`);
                await until('document.querySelector("#siteNavigation").getAttribute("aria-busy") === "false"');
                if (name === 'accueil') await until('document.getElementById("homeEvents").getAttribute("aria-busy") === "false"');
                await evaluate('document.fonts.ready.then(() => true)');
                await delay(100);
                const layout = await evaluate(`({viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,state:document.getElementById('homeEventsMessage')?.textContent||null,events:document.querySelectorAll('#homeEvents article').length})`);
                assert.equal(layout.viewport, width); assert.ok(layout.scrollWidth <= width, `${page}/${width}: overflow`);
                await evaluate('scrollTo(0,0)');
                const top = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
                fs.writeFileSync(path.join(output, `${name}-${width}.png`), Buffer.from(top.data, 'base64'));
                if (width !== 768) {
                    const full = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: layout.height, scale: 1 } });
                    fs.writeFileSync(path.join(output, `${name}-${width}-complet.png`), Buffer.from(full.data, 'base64'));
                }
                report.push({ page, width, ...layout });
            }
        }
        assert.deepEqual(exceptions, [], 'JavaScript exceptions');
        fs.writeFileSync(path.join(output, 'visual-validation.json'), JSON.stringify({ report, javaScriptExceptions: exceptions, networkErrors, dataSource: 'Actual public API responses or actual error/empty state. No fixtures injected.', backendAuthenticationValidated: false }, null, 2) + '\n');
        console.log('PASS 9 real-page viewports; screenshots saved to docs/phase2-captures. ' + JSON.stringify(report));
    } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

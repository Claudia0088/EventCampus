/* Explicit local browser QA and screenshots. No dependencies or business API. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function main() {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'campus-ds-cdp-'));
    const output = path.resolve(__dirname, '../../docs/design-system-captures');
    fs.mkdirSync(output, { recursive: true });
    const chrome = spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
        '--headless', '--no-sandbox', '--disable-gpu', '--disable-software-rasterizer',
        '--no-first-run', '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0',
        '--user-data-dir=' + profile, 'about:blank'
    ], { stdio: 'ignore', windowsHide: true });
    let socket;
    try {
        const activePort = path.join(profile, 'DevToolsActivePort');
        for (let i = 0; i < 100 && !fs.existsSync(activePort); i++) await delay(100);
        assert.ok(fs.existsSync(activePort), 'Chrome debugging endpoint unavailable');
        const port = Number(fs.readFileSync(activePort, 'utf8').split('\n')[0]);
        const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
        socket = new WebSocket(target.webSocketDebuggerUrl);
        await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
        let sequence = 0;
        const pending = new Map(), errors = [], requests = [];
        socket.addEventListener('message', event => {
            const data = JSON.parse(event.data);
            if (data.id) {
                const promise = pending.get(data.id);
                if (!promise) return;
                clearTimeout(promise.timeout); pending.delete(data.id);
                if (data.error) promise.reject(new Error(data.error.message)); else promise.resolve(data.result);
            }
            if (data.method === 'Runtime.exceptionThrown') errors.push(data.params.exceptionDetails.text);
            if (data.method === 'Network.requestWillBeSent') requests.push(data.params.request.url);
        });
        const send = (method, params = {}) => new Promise((resolve, reject) => {
            const id = ++sequence;
            const timeout = setTimeout(() => { pending.delete(id); reject(new Error(`Timeout: ${method}`)); }, 15000);
            pending.set(id, { resolve, reject, timeout }); socket.send(JSON.stringify({ id, method, params }));
        });
        const evaluate = async expression => {
            const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
            if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
            return result.result.value;
        };
        await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
        const report = [];
        for (const width of [375, 768, 1440]) {
            await send('Emulation.setDeviceMetricsOverride', { width, height: 1100, deviceScaleFactor: 1, mobile: false });
            await send('Page.navigate', { url: 'http://localhost/EventCampus/frontend/pages/design-system.html' });
            for (let i = 0; i < 100; i++) {
                if (await evaluate('document.readyState === "complete" && !!document.getElementById("dsPasswordToggle")')) break;
                await delay(50);
            }
            await evaluate('document.fonts.ready.then(() => true)');
            assert.equal(await evaluate('innerWidth'), width);
            assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'), `${width}: overflow`);
            await evaluate('scrollTo(0,0)');
            const screenshot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
            fs.writeFileSync(path.join(output, `gallery-${width}.png`), Buffer.from(screenshot.data, 'base64'));
            await evaluate('document.getElementById("cards").scrollIntoView()');
            const cards = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
            fs.writeFileSync(path.join(output, `cards-${width}.png`), Buffer.from(cards.data, 'base64'));
            await evaluate('document.querySelector("#dialogs [data-open-dialog]").focus()');
            await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', text: '\r', windowsVirtualKeyCode: 13 });
            await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
            assert.ok(await evaluate('document.getElementById("dsConfirm").open'), 'Enter opens dialog');
            for (let i = 0; i < 4; i++) {
                await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
                await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
                assert.ok(await evaluate('document.getElementById("dsConfirm").contains(document.activeElement) || document.activeElement === document.body'), 'Focus remains in modal context');
            }
            await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
            await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
            assert.ok(await evaluate('!document.getElementById("dsConfirm").open'), 'Escape closes dialog');
            await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
            assert.equal(await evaluate('getComputedStyle(document.querySelector(".ec-spinner")).animationName'), 'none');
            await send('Emulation.setEmulatedMedia', { features: [] });
            report.push({ width, overflow: false, keyboard: 'Enter / Tab / Escape', reducedMotion: true });
        }
        assert.deepEqual(errors, [], 'Browser JavaScript errors');
        assert.ok(!requests.some(url => url.includes('/api/')), 'Gallery contacted application API');
        assert.ok(!requests.some(url => /^https?:/.test(url) && !url.startsWith('http://localhost/')), 'External dependency');
        fs.writeFileSync(path.join(output, 'validation.json'), JSON.stringify({ report, javaScriptErrors: errors, apiRequests: 0, externalRequests: 0 }, null, 2) + '\n');
        console.log('PASS captures, keyboard, reduced motion, no JS errors / API / external requests: ' + JSON.stringify(report));
        await send('Browser.close');
    } finally {
        socket?.close();
        // Only the dedicated process started here is stopped; user browser is untouched.
        if (chrome.exitCode === null) chrome.kill();
    }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

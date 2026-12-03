/* Local isolated browser tests, using the installed Chrome and Node built-ins. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function startBrowser() {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'campus-phase2-'));
    const child = spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', [
        '--headless', '--no-sandbox', '--disable-gpu', '--disable-software-rasterizer', '--no-first-run', '--allow-file-access-from-files',
        '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'
    ], { stdio: 'ignore', windowsHide: true });
    const portFile = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await delay(100);
    if (!fs.existsSync(portFile)) { child.kill(); throw new Error('Chrome unavailable'); }
    const port = Number(fs.readFileSync(portFile, 'utf8').split('\n')[0]);
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
    let sequence = 0, fixturePatterns = [];
    const pending = new Map(), listeners = [];
    const localPrefix = 'http://localhost/EventCampus/frontend/';
    const frontendRoot = path.resolve(__dirname, '../..');
    const mimeTypes = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg' };
    socket.addEventListener('message', event => {
        const data = JSON.parse(event.data);
        if (data.id) {
            const task = pending.get(data.id); if (!task) return;
            clearTimeout(task.timeout); pending.delete(data.id);
            if (data.error) task.reject(new Error(data.error.message)); else task.resolve(data.result);
        } else {
            const request = data.params?.request;
            const matchesFixture = fixturePatterns.some(pattern => {
                const expression = (pattern.urlPattern || '*').split('*').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*');
                return new RegExp('^' + expression + '$').test(request?.url || '') && (!pattern.resourceType || pattern.resourceType === data.params.resourceType);
            });
            if (data.method === 'Fetch.requestPaused' && request.url.startsWith(localPrefix) && !matchesFixture) {
                const file = path.resolve(frontendRoot, decodeURIComponent(new URL(request.url).pathname.slice('/EventCampus/frontend/'.length)));
                const allowed = file.startsWith(frontendRoot + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile();
                send('Fetch.fulfillRequest', {
                    requestId: data.params.requestId, responseCode: allowed ? 200 : 404,
                    responseHeaders: [{ name: 'Content-Type', value: mimeTypes[path.extname(file)] || 'application/octet-stream' }],
                    body: allowed ? fs.readFileSync(file).toString('base64') : ''
                }).catch(() => {});
            } else listeners.forEach(listener => listener(data));
        }
    });
    const send = (method, params = {}) => new Promise((resolve, reject) => {
        if (method === 'Fetch.enable') {
            fixturePatterns = params.patterns || [];
            params = { ...params, patterns: [...fixturePatterns, { urlPattern: localPrefix + '*' }] };
        }
        const id = ++sequence;
        const timeout = setTimeout(() => { pending.delete(id); reject(new Error(`Timeout ${method}`)); }, 15000);
        pending.set(id, { resolve, reject, timeout }); socket.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async expression => {
        const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
        if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
        return result.result.value;
    };
    const until = async (expression, label = expression) => {
        for (let i = 0; i < 150; i++) { if (await evaluate(expression)) return; await delay(40); }
        throw new Error(`Condition not reached: ${label}`);
    };
    await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
    await send('Fetch.enable', { patterns: [] });
    return {
        send, evaluate, until, on: listener => listeners.push(listener),
        async close() {
            try { await Promise.race([send('Browser.close'), delay(300)]); } catch {}
            for (const task of pending.values()) { clearTimeout(task.timeout); task.resolve({}); }
            pending.clear(); socket.close(); if (child.exitCode === null) child.kill();
        }
    };
}
module.exports = { startBrowser, delay };

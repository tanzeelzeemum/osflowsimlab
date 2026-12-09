'use strict';

// OSFlow's browser smoke test. Requires Node 22+ and Chromium (Edge or Chrome).
// Usage: node dashboard_smoke.cjs http://127.0.0.1:8080 [screenshot-directory]
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const origin = new URL(process.argv[2] || 'http://127.0.0.1:8080');
const screenshots = process.argv[3] ? path.resolve(process.argv[3]) : null;
const browserPath = [
    process.env.OSFLOW_BROWSER,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean).find(candidate => fs.existsSync(candidate));

function checkEnvironment() {
    assert(origin.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(origin.hostname),
        'The smoke test requires a loopback HTTP origin');
    assert(!origin.username && !origin.password && origin.pathname === '/' &&
        !origin.search && !origin.hash, 'Pass an origin without credentials, a path, or a query');
    assert(browserPath, 'Edge or Chrome is required; set OSFLOW_BROWSER to its executable path');
    assert.equal(typeof WebSocket, 'function', 'A Node release with built-in WebSocket is required');
}

async function until(label, probe, timeout = 8000) {
    const end = Date.now() + timeout;
    let value;
    do {
        value = await probe();
        if (value) return value;
        await delay(25);
    } while (Date.now() < end);
    throw new Error('Timed out while checking ' + label);
}

class DevTools {
    constructor(url) {
        this.sequence = 0;
        this.pending = new Map();
        this.subscriptions = new Map();
        this.socket = new WebSocket(url);
        this.ready = new Promise((resolve, reject) => {
            this.socket.addEventListener('open', resolve, { once: true });
            this.socket.addEventListener('error', () => reject(new Error('Could not connect to DevTools')),
                { once: true });
        });
        this.socket.addEventListener('message', ({ data }) => {
            const message = JSON.parse(data);
            if (message.id) {
                const task = this.pending.get(message.id);
                if (!task) return;
                this.pending.delete(message.id);
                if (message.error) task.reject(new Error(message.error.message));
                else task.resolve(message.result);
                return;
            }
            for (const listener of this.subscriptions.get(message.method) || []) {
                listener(message.params);
            }
        });
        this.socket.addEventListener('close', () => {
            for (const task of this.pending.values()) task.reject(new Error('DevTools closed'));
            this.pending.clear();
        });
    }

    on(method, listener) {
        if (!this.subscriptions.has(method)) this.subscriptions.set(method, []);
        this.subscriptions.get(method).push(listener);
    }

    async send(method, params = {}) {
        await this.ready;
        const id = ++this.sequence;
        const timer = setTimeout(() => {
            const task = this.pending.get(id);
            if (!task) return;
            this.pending.delete(id);
            task.reject(new Error('DevTools did not respond to ' + method));
        }, 15000);
        try {
            return await new Promise((resolve, reject) => {
                this.pending.set(id, { resolve, reject });
                this.socket.send(JSON.stringify({ id, method, params }));
            });
        } finally {
            clearTimeout(timer);
        }
    }

    async evaluate(fn, ...args) {
        const expression = '(' + fn.toString() + ')(...'+ JSON.stringify(args) + ')';
        const response = await this.send('Runtime.evaluate', {
            expression,
            awaitPromise: true,
            returnByValue: true,
        });
        if (response.exceptionDetails) {
            const { text, exception } = response.exceptionDetails;
            throw new Error((exception && exception.description) || text);
        }
        return response.result.value;
    }
}

async function runInBrowser(verify) {
    checkEnvironment();
    const tempRoot = fs.realpathSync(os.tmpdir());
    const profile = fs.mkdtempSync(path.join(tempRoot, 'osflow-cdp-'));
    const logfile = path.join(profile, 'headless.log');
    const output = fs.openSync(logfile, 'w');
    const browser = spawn(browserPath, [
        '--headless=new',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-background-networking',
        '--disable-gpu',
        '--remote-debugging-address=127.0.0.1',
        '--remote-debugging-port=0',
        '--user-data-dir=' + profile,
        'about:blank',
    ], { stdio: ['ignore', output, output], windowsHide: true });
    fs.closeSync(output);
    let failedToSpawn = null;
    let devTools;
    browser.on('error', error => { failedToSpawn = error; });
    const exited = new Promise(resolve => {
        browser.once('exit', resolve);
        browser.once('error', resolve);
    });
    try {
        const activePort = path.join(profile, 'DevToolsActivePort');
        const port = await until('Chromium DevTools startup', () => {
            if (failedToSpawn) throw failedToSpawn;
            if (browser.exitCode !== null) {
                throw new Error('Chromium exited: ' + fs.readFileSync(logfile, 'utf8').slice(-3000));
            }
            if (!fs.existsSync(activePort)) return false;
            return Number(fs.readFileSync(activePort, 'utf8').split(/\r?\n/)[0]) || false;
        }, 15000);
        const tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
        const tab = tabs.find(target => target.type === 'page');
        assert(tab && tab.webSocketDebuggerUrl, 'Chromium did not provide a page target');
        devTools = new DevTools(tab.webSocketDebuggerUrl);
        await verify(devTools);
    } finally {
        if (devTools && devTools.socket.readyState === WebSocket.OPEN) {
            await devTools.send('Browser.close').catch(() => {});
            if (devTools.socket.readyState === WebSocket.OPEN) devTools.socket.close();
        }
        await Promise.race([exited, delay(3000)]);
        if (browser.exitCode === null && browser.signalCode === null) {
            browser.kill();
            await Promise.race([exited, delay(3000)]);
        }
        const resolvedProfile = fs.realpathSync(profile);
        if (path.dirname(resolvedProfile) === tempRoot && path.basename(resolvedProfile).startsWith('osflow-cdp-')) {
            fs.rmSync(resolvedProfile, { recursive: true, maxRetries: 4, retryDelay: 200 });
        }
    }
}

const moduleSelector = module => '[data-section="' + module + '"]';
const actionSelector = (module, action) => moduleSelector(module) + ' [data-action="' + action + '"]';

async function click(browser, selector) {
    const clicked = await browser.evaluate(query => {
        const element = document.querySelector(query);
        if (!element || element.disabled || !element.getClientRects().length) return false;
        element.click();
        return true;
    }, selector);
    assert(clicked, 'Expected an enabled, visible control ' + selector);
}

async function selectTab(browser, module) {
    await click(browser, '[data-tab="' + module + '"]');
    return until(module + ' navigation', () => browser.evaluate(selector => {
        const element = document.querySelector(selector);
        return !!(element && element.getClientRects().length);
    }, moduleSelector(module)));
}

async function setField(browser, selector, value) {
    const actual = await browser.evaluate((query, next) => {
        const element = document.querySelector(query);
        if (!element) return null;
        element.value = next;
        element.dispatchEvent(new Event('input', { bubbles: true }));
        element.dispatchEvent(new Event('change', { bubbles: true }));
        return element.value;
    }, selector, String(value));
    assert.equal(actual, String(value), 'Could not set ' + selector);
}

function position(browser, module) {
    return browser.evaluate(selector => {
        const label = document.querySelector(selector);
        return label ? { index: Number(label.dataset.index), total: Number(label.dataset.total) } : null;
    }, moduleSelector(module) + ' [data-position]');
}

async function disabled(browser, selector) {
    return browser.evaluate(query => document.querySelector(query)?.disabled === true, selector);
}

async function metric(browser, module, key) {
    const selector = moduleSelector(module) + ' [data-metric="' + key + '"] [data-value]';
    return browser.evaluate(query => document.querySelector(query)?.dataset.value || '',
        selector);
}

async function snapshot(browser, name) {
    if (!screenshots) return;
    await browser.evaluate(() => window.scrollTo(0, 0));
    const { cssContentSize } = await browser.send('Page.getLayoutMetrics');
    fs.mkdirSync(screenshots, { recursive: true });
    const capture = await browser.send('Page.captureScreenshot', {
        format: 'png', fromSurface: true, captureBeyondViewport: true,
        clip: { x: 0, y: 0, width: cssContentSize.width, height: cssContentSize.height, scale: 1 },
    });
    fs.writeFileSync(path.join(screenshots, 'osflow-' + name + '.png'), Buffer.from(capture.data, 'base64'));
}

function observeTraffic(browser) {
    const calls = [];
    const byId = new Map();
    browser.on('Network.requestWillBeSent', event => {
        const url = new URL(event.request.url);
        if (url.origin !== origin.origin || !url.pathname.startsWith('/api/')) return;
        const call = {
            path: url.pathname,
            method: event.request.method,
            input: event.request.postData ? JSON.parse(event.request.postData) : null,
        };
        calls.push(call);
        byId.set(event.requestId, call);
    });
    browser.on('Network.responseReceived', event => {
        const call = byId.get(event.requestId);
        if (call) call.status = event.response.status;
    });
    browser.on('Network.loadingFinished', event => {
        const call = byId.get(event.requestId);
        if (call) {
            call.finished = true;
            call.id = event.requestId;
        }
    });
    browser.on('Network.loadingFailed', event => {
        const call = byId.get(event.requestId);
        if (call) call.failed = event.errorText;
    });

    return {
        calls,
        async json(label, predicate) {
            const call = await until(label, () => calls.find(item =>
                predicate(item) && (item.finished || item.failed)));
            assert(!call.failed, label + ' failed: ' + call.failed);
            assert.equal(call.status, 200, label + ' HTTP status');
            const { body, base64Encoded } = await browser.send('Network.getResponseBody', { requestId: call.id });
            return { call, response: JSON.parse(base64Encoded ? Buffer.from(body, 'base64').toString() : body) };
        },
    };
}

async function runSimulation(browser, traffic, module, algorithm) {
    await selectTab(browser, module);
    await setField(browser, moduleSelector(module) + ' [name="algorithm"]', algorithm);
    const firstCall = traffic.calls.length;
    await click(browser, actionSelector(module, 'simulate'));
    const { response, call } = await traffic.json(module + ' ' + algorithm, entry =>
        traffic.calls.indexOf(entry) >= firstCall &&
        entry.path === '/api/' + module + '/run' &&
        entry.method === 'POST' && entry.input?.algorithm === algorithm);
    assert.equal(response.algorithm, algorithm, 'Backend algorithm identity');
    const total = (response.timeline || response.trace).length;
    assert(total > 0, 'Expected a nonempty backend trace');
    await until(module + ' trace playback ready', async () => {
        const playback = await position(browser, module);
        return playback?.index === 0 && playback.total === total;
    });
    const hasResult = await browser.evaluate(selector => {
        const element = document.querySelector(selector);
        return !!(element && element.getClientRects().length && element.textContent.trim());
    }, moduleSelector(module) + ' [data-result]');
    assert(hasResult, 'Expected a visible ' + module + ' result');
    return { response, input: call.input };
}

async function step(browser, module, index, total) {
    await click(browser, actionSelector(module, 'step'));
    await until(module + ' step ' + index, async () => {
        const current = await position(browser, module);
        return current?.index === index && current.total === total;
    });
}

async function attributeValues(browser, selector, key) {
    return browser.evaluate((query, name) => [...document.querySelectorAll(query)]
        .filter(element => element.getClientRects().length > 0).map(element => element.getAttribute(name)),
    selector, key);
}

async function checkResponsive(browser, width, height, mobile) {
    await browser.send('Emulation.setDeviceMetricsOverride', {
        width, height, screenWidth: width, screenHeight: height, deviceScaleFactor: 1, mobile,
    });
    // Resize may settle on the frame after CDP's command returns.
    await delay(75);
    const viewport = await browser.evaluate(() => ({
        viewportWidth: document.documentElement.clientWidth,
        pageWidth: document.documentElement.scrollWidth,
    }));
    assert(viewport.viewportWidth <= width + 1, 'Expected a real viewport at ' + width + 'px');
    assert(viewport.pageWidth <= viewport.viewportWidth + 1,
        'The dashboard overflows horizontally at ' + width + 'px: ' + JSON.stringify(viewport));
}

async function verify(browser) {
    const consoleErrors = [];
    browser.on('Runtime.exceptionThrown', ({ exceptionDetails }) =>
        consoleErrors.push(exceptionDetails.exception?.description || exceptionDetails.text));
    browser.on('Runtime.consoleAPICalled', event => {
        if (event.type === 'error') {
            consoleErrors.push(event.args.map(argument => argument.value || argument.description).join(' '));
        }
    });
    browser.on('Log.entryAdded', ({ entry }) => {
        if (entry.level === 'error' && entry.source === 'javascript') consoleErrors.push(entry.text);
    });
    const traffic = observeTraffic(browser);
    await browser.send('Runtime.enable');
    await browser.send('Log.enable');
    await browser.send('Page.enable');
    await browser.send('Network.enable', {
        maxTotalBufferSize: 24 * 1024 * 1024,
        maxResourceBufferSize: 12 * 1024 * 1024,
        maxPostDataSize: 1024 * 1024,
    });
    await browser.send('Page.navigate', { url: origin.href });
    const health = await traffic.json('health endpoint', call => call.path === '/api/health');
    assert.equal(health.response.status, 'ok');
    await until('online connection badge', () => browser.evaluate(() =>
        [...document.querySelectorAll('[data-health]')].some(element => /online/.test(element.textContent.toLowerCase()))));
    await selectTab(browser, 'overview');
    await checkResponsive(browser, 1365, 900, false);
    await snapshot(browser, 'desktop-overview');

    const fcfs = await runSimulation(browser, traffic, 'scheduling', 'fcfs');
    assert.deepEqual(fcfs.response.timeline.map(({ pid, start_time, end_time }) => [pid, start_time, end_time]),
        [[null, 0, 1], ['P1', 1, 5], ['P2', 5, 7]]);
    assert.deepEqual(fcfs.response.processes.map(process => process.waiting_time), [0, 3]);
    assert.equal(fcfs.response.summary.average_waiting_time, 1.5);
    assert.equal(await metric(browser, 'scheduling', 'average_waiting_time'), '1.5');
    const events = await browser.evaluate(selector => [...document.querySelectorAll(selector)].map(item =>
        [item.dataset.pid, Number(item.dataset.start), Number(item.dataset.end),
            parseFloat(item.style.flexBasis)]),
    moduleSelector('scheduling') + ' .gantt-segment');
    assert.equal(events.length, 3, 'Expected three visible Gantt intervals');
    assert.deepEqual(events.map(event => event.slice(0, 3)), [['', 0, 1], ['P1', 1, 5], ['P2', 5, 7]]);
    for (const [pid, start, end, width] of events) {
        assert(Math.abs(width - (end - start) / 7 * 100) < 0.01,
            'Gantt width must be proportional for ' + (pid || 'idle'));
    }
    await step(browser, 'scheduling', 1, 3);
    assert.deepEqual(await attributeValues(browser,
        moduleSelector('scheduling') + ' .gantt-segment.is-current', 'data-step'), ['1']);
    await click(browser, actionSelector('scheduling', 'reset'));
    assert.deepEqual(await position(browser, 'scheduling'), { index: 0, total: 3 });
    await snapshot(browser, 'desktop-scheduling');
    for (const algorithm of ['sjf', 'rr', 'priority']) {
        const run = await runSimulation(browser, traffic, 'scheduling', algorithm);
        assert.equal(run.response.processes.length, 2);
        if (algorithm === 'rr') assert(Number.isInteger(run.input.quantum) && run.input.quantum > 0);
    }
    const processRows = moduleSelector('scheduling') + ' tbody[data-editor="processes"] tr';
    await click(browser, moduleSelector('scheduling') + ' [data-add="processes"]');
    assert.equal(await browser.evaluate(query => document.querySelectorAll(query).length, processRows), 3);
    const removed = await browser.evaluate(query => {
        const control = [...document.querySelectorAll(query)].at(-1)?.querySelector('[data-remove]');
        if (!control || control.disabled) return false;
        control.click();
        return true;
    }, processRows);
    assert(removed && await browser.evaluate(query => document.querySelectorAll(query).length, processRows) === 2,
        'Scheduling rows should be addable and removable');
    await setField(browser, moduleSelector('scheduling') + ' [name="algorithm"]', 'rr');
    await setField(browser, moduleSelector('scheduling') + ' [name="quantum"]', '1');
    await setField(browser, processRows + ' [name="burst"]', '72');
    const dense = await runSimulation(browser, traffic, 'scheduling', 'rr');
    assert(dense.response.timeline.length > 70, 'Expected a dense backend schedule');
    const ganttCount = await browser.evaluate(selector => document.querySelectorAll(selector).length,
        moduleSelector('scheduling') + ' .gantt-segment');
    assert(ganttCount > 0 && ganttCount < dense.response.timeline.length,
        'A dense timeline should render only a readable window');
    console.log('CPU accepted FCFS, SJF, Round Robin, and Priority. FCFS Gantt matches 0–1, 1–5, 5–7.');

    for (const algorithm of ['first_fit', 'best_fit']) {
        const run = await runSimulation(browser, traffic, 'memory', algorithm);
        assert.equal(run.response.trace.length, 2);
    }
    const worst = await runSimulation(browser, traffic, 'memory', 'worst_fit');
    assert.equal(worst.response.trace[0].assigned_block.id, 'B1');
    assert.equal(worst.response.trace[1].success, false);
    assert.equal(worst.response.final_blocks[1].pid, null);
    assert.equal(worst.response.summary.total_internal_fragmentation, 45);
    assert.equal(await metric(browser, 'memory', 'total_internal_fragmentation'), '45');
    const partitions = moduleSelector('memory') + ' [data-partition]';
    const occupants = async () => (await attributeValues(browser, partitions, 'data-occupant'))
        .map(value => value || null);
    assert.deepEqual(await occupants(), [null, null], 'Both partitions start free');
    for (let index = 0; index < worst.response.trace.length; index++) {
        await step(browser, 'memory', index + 1, worst.response.trace.length);
        assert.deepEqual(await occupants(), worst.response.trace[index].blocks.map(block => block.pid),
            'Memory occupancy must come from the current backend snapshot');
    }
    const memoryEvent = await browser.evaluate(selector => document.querySelector(selector)?.textContent,
        moduleSelector('memory') + ' [data-memory-event]');
    assert.match(memoryEvent || '', /P2 could not be allocated.*No free partition is large enough/,
        'The failed allocation needs a readable reason');
    await snapshot(browser, 'desktop-memory');
    console.log('Memory accepted First Fit, Best Fit, and Worst Fit. Both Worst Fit snapshots match the API.');

    for (const algorithm of ['fifo', 'lru']) {
        const run = await runSimulation(browser, traffic, 'paging', algorithm);
        assert.equal(run.response.trace.length, 5);
    }
    const optimal = await runSimulation(browser, traffic, 'paging', 'optimal');
    assert.deepEqual(optimal.response.final_frames, [1, 3]);
    assert.equal(optimal.response.summary.total_hits, 2);
    assert.equal(optimal.response.summary.total_faults, 3);
    assert.equal(await metric(browser, 'paging', 'total_hits'), '2');
    assert.equal(await metric(browser, 'paging', 'total_faults'), '3');
    const frames = moduleSelector('paging') + ' [data-frame]';
    const visiblePages = async () => (await attributeValues(browser, frames, 'data-page'))
        .map(value => value !== null && value !== '' ? Number(value) : null);
    assert.deepEqual(await visiblePages(), [null, null], 'Both frames start empty');
    for (let index = 0; index < optimal.response.trace.length; index++) {
        await step(browser, 'paging', index + 1, optimal.response.trace.length);
        const event = optimal.response.trace[index];
        assert.deepEqual(await visiblePages(), event.frames,
            'Displayed frame state must match the backend trace');
        const labels = await browser.evaluate(selector => {
            const module = document.querySelector(selector);
            return ['current-page', 'page-status', 'evicted-page', 'cumulative']
                .map(key => module.querySelector('[data-' + key + ']')?.textContent.trim());
        }, moduleSelector('paging'));
        assert.deepEqual(labels, [
            'Page ' + event.requested_page,
            event.hit ? 'Hit' : 'Fault',
            'Evicted ' + (event.evicted_page ?? '—'),
            event.cumulative_hits + ' hits · ' + event.cumulative_faults + ' faults',
        ], 'Displayed paging event labels must match step ' + (index + 1));
        const written = await attributeValues(browser, frames + '.is-current', 'data-frame');
        assert.deepEqual(written, event.affected_frame === null ? [] : [String(event.affected_frame)],
            'The written frame should be highlighted');
    }
    assert.deepEqual(await attributeValues(browser, moduleSelector('paging') + ' [data-final-frame]',
        'data-page'), ['1', '3']);
    await checkResponsive(browser, 390, 844, true);
    await snapshot(browser, 'mobile-paging');
    for (const module of ['overview', 'scheduling', 'memory', 'paging']) {
        await selectTab(browser, module);
        await checkResponsive(browser, 390, 844, true);
    }
    console.log('Paging accepted FIFO, LRU, and Optimal. All five Optimal frame states match the API.');

    await click(browser, actionSelector('paging', 'reset'));
    assert.deepEqual(await position(browser, 'paging'), { index: 0, total: 5 });
    await click(browser, actionSelector('paging', 'play'));
    await until('automatic playback advancing', async () => {
        const state = await position(browser, 'paging');
        return state && state.index > 0;
    });
    await click(browser, actionSelector('paging', 'pause'));
    const paused = await position(browser, 'paging');
    assert(paused.index < paused.total, 'Pause should happen before the end');
    await delay(850);
    assert.deepEqual(await position(browser, 'paging'), paused);
    await step(browser, 'paging', paused.index + 1, 5);
    await click(browser, actionSelector('paging', 'reset'));
    assert.deepEqual(await position(browser, 'paging'), { index: 0, total: 5 });

    const references = moduleSelector('paging') + ' [name="references"]';
    await setField(browser, references, '0');
    assert(await disabled(browser, actionSelector('paging', 'step')), 'Input edits should invalidate old playback');
    const single = await runSimulation(browser, traffic, 'paging', 'optimal');
    assert.deepEqual(single.response.references, [0]);
    await step(browser, 'paging', 1, 1);
    assert(await disabled(browser, actionSelector('paging', 'step')), 'One-step playback must finish safely');
    await selectTab(browser, 'overview');
    await selectTab(browser, 'paging');
    assert.equal(await browser.evaluate(query => document.querySelector(query).value, references), '0');

    const sequence = Array.from({ length: 90 }, (_, index) => index % 7).join(', ');
    await setField(browser, references, sequence);
    const large = await runSimulation(browser, traffic, 'paging', 'fifo');
    assert.equal(large.response.trace.length, 90);
    await step(browser, 'paging', 1, 90);
    await checkResponsive(browser, 390, 844, true);
    await setField(browser, references, '1, -1');
    await click(browser, actionSelector('paging', 'simulate'));
    assert(await disabled(browser, actionSelector('paging', 'step')), 'Invalid input must never leave playback active');
    const invalidMessage = await until('invalid input feedback', () => browser.evaluate(selector => {
        const status = document.querySelector(selector);
        return status && status.getClientRects().length && /invalid|nonnegative|non-negative|whole|integer|must|check/i
            .test(status.textContent) && status.textContent.trim();
    }, moduleSelector('paging') + ' .request-status'));
    console.log('Playback, one-step and 90-step inputs, retained edits, and validation passed: ' + invalidMessage);

    // Hold a real C++ response at the browser network boundary while the form is edited.
    let pendingResponse;
    browser.on('Fetch.requestPaused', event => { pendingResponse = event; });
    await setField(browser, references, '9, 8, 7');
    await browser.send('Fetch.enable', { patterns: [{
        urlPattern: origin.origin + '/api/paging/run', requestStage: 'Response',
    }] });
    try {
        await click(browser, actionSelector('paging', 'simulate'));
        await until('paused backend response', () => pendingResponse?.responseStatusCode === 200);
        await setField(browser, references, '11');
    } finally {
        await browser.send('Fetch.disable');
    }
    await delay(400);
    assert(await disabled(browser, actionSelector('paging', 'step')),
        'An obsolete in-flight response must never reactivate the old trace');
    const replacement = await runSimulation(browser, traffic, 'paging', 'fifo');
    assert.deepEqual(replacement.response.references, [11]);

    // These requests check that the static dashboard server does not expose source or docs.
    for (const privatePath of ['/CMakeLists.txt', '/API.md', '/src/server_main.cpp', '/assets/unknown.js']) {
        const status = await browser.evaluate(async endpoint => (await fetch(endpoint)).status, privatePath);
        assert.equal(status, 404, 'Static hosting must reject ' + privatePath);
    }
    assert.deepEqual(consoleErrors, [], 'Browser JavaScript errors');
    console.log('All ten browser algorithm runs, four tabs, desktop and 390px layouts, source isolation, and browser console checks passed.');
}

if (require.main === module) {
    runInBrowser(verify).catch(error => {
        console.error(error);
        process.exitCode = 1;
    });
}

module.exports = {
    origin, until, runInBrowser, moduleSelector, actionSelector, click, selectTab,
    setField, position, disabled, snapshot, observeTraffic, runSimulation, checkResponsive,
};

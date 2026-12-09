'use strict';

// Usage: node comparison_smoke.cjs http://127.0.0.1:8080 [screenshot-directory]
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { expectedPresets } = require('./presets_tests.cjs');
const {
    origin, until, runInBrowser, moduleSelector, actionSelector, click, selectTab,
    setField, position, disabled, snapshot, observeTraffic, runSimulation, checkResponsive,
} = require('./dashboard_smoke.cjs');

const algorithms = {
    scheduling: { fcfs: 'FCFS', sjf: 'SJF', rr: 'Round Robin', priority: 'Priority' },
    memory: { first_fit: 'First Fit', best_fit: 'Best Fit', worst_fit: 'Worst Fit' },
    paging: { fifo: 'FIFO', lru: 'LRU', optimal: 'Optimal' },
};
const chartMetrics = {
    scheduling: {
        average_waiting_time: ['average_waiting_time'],
        average_turnaround_time: ['average_turnaround_time'],
        average_response_time: ['average_response_time'],
    },
    memory: {
        allocation_counts: ['successful_request_count', 'failed_request_count'],
        total_internal_fragmentation: ['total_internal_fragmentation'],
        utilization: ['user_data_utilization', 'reserved_partition_utilization'],
    },
    paging: {
        total_faults: ['total_faults'], total_hits: ['total_hits'], ratios: ['hit_ratio', 'fault_ratio'],
    },
};
const extraTableMetrics = {
    scheduling: ['cpu_utilization', 'throughput', 'cpu_busy_time', 'cpu_idle_time', 'total_elapsed_time'],
    memory: ['average_internal_fragmentation', 'free_block_count'],
    paging: [],
};
const ratios = new Set(['user_data_utilization', 'reserved_partition_utilization', 'hit_ratio', 'fault_ratio']);
const preset = '[data-preset-select]';
const presetState = '[data-preset-state]';
const restore = '[data-action="restore-preset"]';
const resultSelector = kind => moduleSelector(kind) + ' [data-comparison-result]';
const chartSelector = kind => resultSelector(kind) + ' [data-comparison-chart]';
const statusSelector = kind => moduleSelector(kind) + ' [data-comparison-status]';
const formField = (kind, name) => moduleSelector(kind) + ' [name="' + name + '"]';
const textOf = (browser, selector) => browser.evaluate(query =>
    document.querySelector(query)?.textContent.trim(), selector);
const valueOf = (browser, selector) => browser.evaluate(query => document.querySelector(query)?.value, selector);

function checkStatus(browser, kind, state) {
    return until(kind + ' comparison state ' + state, () => browser.evaluate((query, expected) => {
        const status = document.querySelector(query);
        return status?.dataset.state === expected && status.textContent.trim();
    }, statusSelector(kind), state));
}

async function inputsFromForm(browser, kind) {
    return browser.evaluate((selector, module) => {
        const form = document.querySelector(selector + ' [data-form]');
        const fields = form.elements;
        const rows = (editor, numeric) => [...form.querySelectorAll('[data-editor="' + editor + '"] tr')]
            .map(row => [...row.querySelectorAll('input')].map(({ name, value }) =>
                numeric.includes(name) ? Number(value) : value));
        if (module === 'scheduling') {
            return { processes: rows('processes', ['arrival', 'burst', 'priority']), quantum: Number(fields.quantum.value) };
        }
        if (module === 'memory') {
            return { blocks: rows('blocks', ['size']), requests: rows('requests', ['size']) };
        }
        return {
            frame_count: Number(fields.frame_count.value),
            references: fields.references.value.trim().split(/[\s,]+/).map(Number),
        };
    }, moduleSelector(kind), kind);
}

function requestFields(kind, workload) {
    if (kind === 'scheduling') {
        return { processes: workload.processes.map(([pid, arrival, burst, priority]) =>
            ({ pid, arrival, burst, priority })) };
    }
    if (kind === 'memory') {
        return {
            blocks: workload.blocks.map(([id, size]) => ({ id, size })),
            requests: workload.requests.map(([pid, size]) => ({ pid, size })),
        };
    }
    return workload;
}

async function checkBatch(browser, traffic, kind, workload, firstCall) {
    const entries = Object.keys(algorithms[kind]);
    const request = requestFields(kind, workload);
    const endpoint = '/api/' + kind + '/run';
    await checkStatus(browser, kind, 'success');
    const comparisons = await Promise.all(entries.map(async algorithm => {
        const { call, response } = await traffic.json(kind + ' comparison ' + algorithm, entry =>
            traffic.calls.indexOf(entry) >= firstCall && entry.path === endpoint &&
            entry.method === 'POST' && entry.input?.algorithm === algorithm);
        const expected = { algorithm, ...request };
        if (algorithm === 'rr') expected.quantum = workload.quantum;
        assert.deepEqual(call.input, expected, kind + ' ' + algorithm + ' did not use the expected shared input');
        assert.equal(response.algorithm, algorithm);
        return [algorithm, response];
    }));
    assert.equal(traffic.calls.slice(firstCall).filter(call => call.path === endpoint).length, entries.length,
        kind + ' should send one independent request per algorithm');
    return Object.fromEntries(comparisons);
}

function checkVisibleValue(text, key, raw) {
    const percent = ratios.has(key) || key === 'cpu_utilization';
    const expected = ratios.has(key) ? raw * 100 : raw;
    const match = text.match(/-?\d[\d,]*(?:\.\d+)?(?:e[-+]?\d+)?/i);
    assert(match, 'Expected a visible numeric value for ' + key + ': ' + text);
    const printed = Number(match[0].replaceAll(',', ''));
    assert(Math.abs(printed - expected) <= 0.00501 * Math.max(1, Math.abs(expected) / 1e7),
        key + ' label ' + text + ' should display ' + expected);
    assert.equal(text.includes('%'), percent, key + ' label must use the documented units');
}

async function checkRender(browser, kind, responses) {
    const displayed = await browser.evaluate(selector => {
        const root = document.querySelector(selector);
        const rows = [...root.querySelectorAll('[data-comparison-table] tr[data-algorithm]')].map(row => ({
            algorithm: row.dataset.algorithm,
            name: row.cells[0].textContent.trim(),
            metrics: [...row.querySelectorAll('[data-metric][data-value]')]
                .map(cell => [cell.dataset.metric, cell.dataset.value, cell.textContent.trim()]),
        }));
        const charts = [...root.querySelectorAll('[data-comparison-chart]')].map(chart => ({
            name: chart.dataset.comparisonChart,
            bars: [...chart.querySelectorAll('[data-algorithm][data-metric][data-value]')].map(bar => {
                const label = bar.querySelector('.comparison-bar-label > strong');
                const labelBox = label?.getBoundingClientRect();
                const chartBox = chart.getBoundingClientRect();
                return {
                    algorithm: bar.dataset.algorithm, metric: bar.dataset.metric, value: bar.dataset.value,
                    text: label?.textContent.trim(),
                    visible: !!labelBox?.width && labelBox.left >= chartBox.left - 1 &&
                        labelBox.right <= chartBox.right + 1,
                    width: parseFloat(bar.querySelector('.comparison-fill')?.style.width),
                };
            }),
        }));
        return { rows, charts, explanation: root.querySelector('[data-comparison-explanation]')?.textContent.trim() };
    }, resultSelector(kind));
    const chartGroups = chartMetrics[kind];
    const expectedKeys = [...new Set([...Object.values(chartGroups).flat(), ...extraTableMetrics[kind]])].sort();
    assert.deepEqual(displayed.rows.map(row => row.algorithm), Object.keys(responses));
    for (const row of displayed.rows) {
        assert(row.name.includes(algorithms[kind][row.algorithm]), 'Table algorithm label: ' + row.name);
        assert.deepEqual(row.metrics.map(cell => cell[0]).sort(), expectedKeys);
        for (const [key, raw, visibleText] of row.metrics) {
            const value = responses[row.algorithm].summary[key];
            assert.equal(raw, String(value), kind + ' table raw value of ' + row.algorithm + ' ' + key);
            checkVisibleValue(visibleText, key, value);
        }
    }
    assert.deepEqual(displayed.charts.map(chart => chart.name).sort(), Object.keys(chartGroups).sort());
    for (const chart of displayed.charts) {
        const expectedBars = Object.keys(responses).flatMap(algorithm =>
            chartGroups[chart.name].map(key => algorithm + '/' + key)).sort();
        assert.deepEqual(chart.bars.map(bar => bar.algorithm + '/' + bar.metric).sort(), expectedBars);
        const maximum = chartGroups[chart.name].every(key => ratios.has(key)) ? 1 :
            Math.max(...chart.bars.map(bar => responses[bar.algorithm].summary[bar.metric]));
        for (const bar of chart.bars) {
            const value = responses[bar.algorithm].summary[bar.metric];
            assert.equal(bar.value, String(value), kind + ' chart raw value of ' + bar.algorithm + ' ' + bar.metric);
            assert(bar.visible, kind + ' chart should be visible: ' + bar.metric);
            checkVisibleValue(bar.text, bar.metric, value);
            const width = maximum === 0 ? 0 : value / maximum * 100;
            assert(Math.abs(bar.width - width) < 0.01, 'Incorrect bar scale for ' + bar.metric);
        }
    }
    assert(displayed.explanation, kind + ' comparison should have an explanation');
    return displayed.explanation;
}

async function compare(browser, traffic, kind, workload, source) {
    await selectTab(browser, kind);
    const firstCall = traffic.calls.length;
    await click(browser, actionSelector(kind, 'compare'));
    const responses = await checkBatch(browser, traffic, kind, workload, firstCall);
    const explanation = await checkRender(browser, kind, responses);
    assert.match(await textOf(browser, moduleSelector(kind) + ' [data-comparison-source]'), source);
    return { responses, explanation };
}

async function checkLow(browser, kind, responses, explanation) {
    if (kind === 'scheduling') {
        for (const [algorithm, response] of Object.entries(responses)) {
            assert.deepEqual(response.summary, {
                average_waiting_time: 1.5, average_turnaround_time: 4.5,
                average_response_time: algorithm === 'rr' ? 0.5 : 1.5,
                cpu_utilization: 100, throughput: 2 / 6, cpu_busy_time: 6, cpu_idle_time: 0, total_elapsed_time: 6,
            });
        }
        for (const metric of ['average_waiting_time', 'average_turnaround_time']) {
            assert.equal(await browser.evaluate(query => !!document.querySelector(query),
                resultSelector(kind) + ' [data-finding="' + metric + '"][data-tie="true"]'), true);
        }
        assert.match(explanation, /round robin/i);
    } else if (kind === 'memory') {
        const allocation = { first_fit: ['B1', null], best_fit: ['B2', 'B1'], worst_fit: ['B1', null] };
        for (const [algorithm, response] of Object.entries(responses)) {
            const assigned = allocation[algorithm];
            assert.deepEqual(response.trace.map(step => step.assigned_block?.id ?? null), assigned);
            assert.equal(response.summary.total_internal_fragmentation, algorithm === 'best_fit' ? 15 : 45);
            const displayed = await browser.evaluate(query => [...document.querySelectorAll(query)].map(node =>
                [node.dataset.request, node.dataset.block || null, node.dataset.success]),
            resultSelector(kind) + ' [data-comparison-allocations] [data-algorithm="' + algorithm + '"] [data-request]');
            assert.deepEqual(displayed, assigned.map((block, index) =>
                ['P' + (index + 1), block, String(block !== null)]));
        }
        assert.match(explanation, /Best Fit/i);
    } else {
        for (const [algorithm, response] of Object.entries(responses)) {
            const faults = algorithm === 'fifo' ? 4 : 3;
            assert.equal(response.summary.total_faults, faults);
            assert.equal(response.summary.total_hits, 5 - faults);
            assert.equal(response.summary.fault_ratio, faults / 5);
            assert.equal(response.summary.hit_ratio, (5 - faults) / 5);
        }
        assert.match(explanation, /offline/i);
        assert.equal(await browser.evaluate(query => !!document.querySelector(query),
            resultSelector(kind) + ' [data-finding="total_faults"][data-tie="true"]'), true);
    }
    console.log('Low ' + kind + ' API summaries: ' + JSON.stringify(Object.fromEntries(
        Object.entries(responses).map(([algorithm, response]) => [algorithm, response.summary]))));
}

async function checkFrames(browser, responses) {
    for (const [algorithm, response] of Object.entries(responses)) {
        const displayed = await browser.evaluate(query => [...document.querySelectorAll(query)].map(node =>
            node.dataset.page === '' ? null : Number(node.dataset.page)),
        resultSelector('paging') + ' [data-comparison-table] tr[data-algorithm="' + algorithm + '"] [data-final-frame]');
        assert.deepEqual(displayed, response.final_frames);
    }
}

async function checkPresetEdits(browser, traffic) {
    await setField(browser, preset, 'low');
    await selectTab(browser, 'scheduling');
    await setField(browser, formField('scheduling', 'algorithm'), 'rr');
    await setField(browser, formField('scheduling', 'quantum'), '7');
    assert.match(await textOf(browser, presetState), /custom|modified/i);
    const edited = { ...expectedPresets.low.scheduling, quantum: 7 };
    const current = await compare(browser, traffic, 'scheduling', edited, /custom|modified/i);
    await setField(browser, formField('scheduling', 'algorithm'), 'priority');
    await checkStatus(browser, 'scheduling', 'success');
    await checkRender(browser, 'scheduling', current.responses);
    assert.match(await textOf(browser, presetState), /custom|modified/i);

    await setField(browser, formField('scheduling', 'burst'), '8');
    await checkStatus(browser, 'scheduling', 'stale');
    assert.equal(await browser.evaluate(query => document.querySelectorAll(query).length,
        chartSelector('scheduling')), 0, 'A workload edit must clear the previous comparison');
    await selectTab(browser, 'memory');
    await setField(browser, moduleSelector('memory') + ' [data-editor="requests"] [name="size"]', '52');
    await selectTab(browser, 'paging');
    await setField(browser, formField('paging', 'frame_count'), '3');
    await setField(browser, formField('paging', 'references'), '8, 7, 8');
    await selectTab(browser, 'overview');
    await selectTab(browser, 'scheduling');
    assert.equal(await valueOf(browser, formField('scheduling', 'burst')), '8');
    assert.equal(await valueOf(browser, formField('scheduling', 'quantum')), '7');
    await selectTab(browser, 'memory');
    assert.equal((await inputsFromForm(browser, 'memory')).requests[0][1], 52);
    await selectTab(browser, 'paging');
    assert.deepEqual(await inputsFromForm(browser, 'paging'), { frame_count: 3, references: [8, 7, 8] });

    const pagingRun = await runSimulation(browser, traffic, 'paging', 'fifo');
    await click(browser, actionSelector('paging', 'step'));
    await click(browser, actionSelector('paging', 'reset'));
    assert.deepEqual(await position(browser, 'paging'), { index: 0, total: pagingRun.response.trace.length });
    assert.match(await textOf(browser, presetState), /custom|modified/i, 'Simulation reset should keep edits');
    await click(browser, actionSelector('paging', 'play'));
    assert.equal(await disabled(browser, actionSelector('paging', 'pause')), false);
    await click(browser, restore);
    assert.match(await textOf(browser, presetState), /\bLow preset\b/i);
    assert.deepEqual(await position(browser, 'paging'), { index: 0, total: 0 });
    assert(await disabled(browser, actionSelector('paging', 'pause')));
    for (const kind of Object.keys(algorithms)) {
        assert.deepEqual(await inputsFromForm(browser, kind), expectedPresets.low[kind],
            'Restore must replace every editable ' + kind + ' input');
    }
    assert.equal(await valueOf(browser, formField('paging', 'algorithm')), 'fifo');
    assert.equal(await valueOf(browser, formField('scheduling', 'algorithm')), 'priority');

    await runSimulation(browser, traffic, 'paging', 'fifo');
    await click(browser, actionSelector('paging', 'play'));
    await setField(browser, preset, 'mixed');
    assert.deepEqual(await position(browser, 'paging'), { index: 0, total: 0 }, 'Selecting a new preset clears playback');
    assert(await disabled(browser, actionSelector('paging', 'play')));
    assert.equal(await valueOf(browser, formField('paging', 'algorithm')), 'fifo');
    console.log('Edits across modules, algorithm switches, navigation, separate reset and restore, and preset changes during playback passed.');
}

async function checkLocalValidation(browser, traffic) {
    const kind = 'paging';
    await selectTab(browser, kind);
    await setField(browser, preset, 'low');
    for (const value of ['', '1, -1']) {
        await setField(browser, formField(kind, 'references'), value);
        const callCount = traffic.calls.filter(call => call.path === '/api/paging/run').length;
        await click(browser, actionSelector(kind, 'compare'));
        assert.match(await checkStatus(browser, kind, 'error'), /at least|whole number|reference/i);
        assert.equal(traffic.calls.filter(call => call.path === '/api/paging/run').length, callCount);
        assert.equal(await browser.evaluate(query => document.querySelector(query)?.getAttribute('aria-invalid'),
            formField(kind, 'references')), 'true');
    }
    await click(browser, restore);
    console.log('Empty and negative page references produced field errors without contacting the API.');
}

async function checkPartialFailure(browser, traffic) {
    const kind = 'scheduling';
    await selectTab(browser, kind);
    await setField(browser, formField(kind, 'burst'), '50001');
    await setField(browser, formField(kind, 'quantum'), '1');
    const firstCall = traffic.calls.length;
    await click(browser, actionSelector(kind, 'compare'));
    assert.match(await checkStatus(browser, kind, 'partial'), /incomplete|partial|fail|3 of 4/i);
    const calls = traffic.calls.slice(firstCall).filter(call => call.path === '/api/scheduling/run');
    assert.equal(calls.length, 4);
    assert.deepEqual(Object.fromEntries(calls.map(call => [call.input.algorithm, call.status])),
        { fcfs: 200, sjf: 200, rr: 400, priority: 200 });
    const partialErrors = await browser.evaluate(selector => [...document.querySelectorAll(selector)].map(node =>
        [node.dataset.comparisonError, node.textContent.trim()]), resultSelector(kind) + ' [data-comparison-error]');
    assert.equal(partialErrors.length, 1);
    assert.equal(partialErrors[0][0], 'rr');
    assert.match(partialErrors[0][1], /50,000 execution slices/);
    const metricCounts = await browser.evaluate(selector => [...document.querySelectorAll(selector)].map(node =>
        [node.dataset.algorithm, node.querySelectorAll('[data-value]').length]),
    resultSelector(kind) + ' [data-comparison-table] tr[data-algorithm]');
    assert.deepEqual(Object.fromEntries(metricCounts), { fcfs: 8, sjf: 8, rr: 0, priority: 8 });
    assert.equal(await browser.evaluate(query => document.querySelectorAll(query).length,
        chartSelector(kind) + ' [data-algorithm="rr"][data-metric][data-value]'), 0);
    await click(browser, restore);
    console.log('One real backend HTTP 400 left three successful algorithms visible, identified Round Robin, and omitted its metrics.');
}

async function checkSuperseded(browser, traffic) {
    const kind = 'paging';
    const references = formField(kind, 'references');
    await selectTab(browser, kind);
    await setField(browser, references, '91');
    // Delay delivery after Chromium received real responses. Releasing them after cancellation
    // verifies the app ignores late completions even if network cancellation cannot prevent delivery.
    await browser.evaluate(() => {
        const original = window.fetch.bind(window);
        const releases = [];
        window.comparisonSmokeGate = {
            releases,
            release() {
                window.fetch = original;
                releases.splice(0).forEach(resolve => resolve());
            },
        };
        window.fetch = async (input, init) => {
            const response = await original(input, init);
            const refs = String(input) === '/api/paging/run' ? JSON.parse(init.body).references : [];
            if (refs.length !== 1 || refs[0] !== 91) return response;
            const body = await response.text();
            await new Promise(resolve => releases.push(resolve));
            return new Response(body, { status: response.status, headers: response.headers });
        };
    });
    const held = count => until(count + ' queued real responses', () =>
        browser.evaluate(total => window.comparisonSmokeGate.releases.length === total, count));
    try {
        const firstCall = traffic.calls.length;
        await click(browser, actionSelector(kind, 'compare'));
        await held(3);
        await checkStatus(browser, kind, 'pending');
        await click(browser, actionSelector(kind, 'compare'));
        await held(6);
        assert.equal(traffic.calls.slice(firstCall).filter(call => call.path === '/api/paging/run').length, 6);
        await setField(browser, references, '9, 8, 9, 7, 8, 9');
        await checkStatus(browser, kind, 'stale');
        const newWorkload = { frame_count: 2, references: [9, 8, 9, 7, 8, 9] };
        const newest = await compare(browser, traffic, kind, newWorkload, /custom|modified/i);
        await browser.evaluate(async () => {
            window.comparisonSmokeGate.release();
            await new Promise(resolve => setTimeout(resolve, 100));
        });
        await checkStatus(browser, kind, 'success');
        await checkRender(browser, kind, newest.responses);
    } finally {
        await browser.evaluate(() => window.comparisonSmokeGate.release());
    }
    await click(browser, restore);
    console.log('Rapid repeat and edited replacement requests passed. Six late backend responses left the latest charts intact.');
}

async function checkDisconnect(browser, traffic) {
    const kind = 'paging';
    const network = { latency: 0, downloadThroughput: -1, uploadThroughput: -1 };
    await browser.send('Network.emulateNetworkConditions', { ...network, offline: true });
    try {
        await click(browser, actionSelector(kind, 'compare'));
        await checkStatus(browser, kind, 'error');
        const errors = await browser.evaluate(selector => [...document.querySelectorAll(selector)].map(node =>
            [node.dataset.comparisonError, node.textContent.trim()]), resultSelector(kind) + ' [data-comparison-error]');
        assert.deepEqual(errors.map(([algorithm]) => algorithm), Object.keys(algorithms[kind]));
        assert(errors.every(([, message]) => /local server|contact|network/i.test(message)));
        assert.equal(await browser.evaluate(query => document.querySelectorAll(query).length, chartSelector(kind)), 0);
        await until('backend unavailable indicator', () => browser.evaluate(() =>
            document.querySelector('[data-connection]')?.dataset.connection === 'offline'));
    } finally {
        await browser.send('Network.emulateNetworkConditions', { ...network, offline: false });
    }
    await click(browser, '[data-action="health"]');
    await until('backend online again', () => browser.evaluate(() =>
        document.querySelector('[data-connection]')?.dataset.connection === 'online'));
    await compare(browser, traffic, kind, expectedPresets.low.paging, /Low preset/i);
    console.log('Simulated browser disconnection displayed three request failures and no charts, then recovered via the real server.');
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
    for (const domain of ['Runtime', 'Log', 'Page', 'Network']) await browser.send(domain + '.enable');
    await browser.send('Page.navigate', { url: origin.href });
    const health = await traffic.json('C++ server health', call => call.path === '/api/health');
    assert.equal(health.response.status, 'ok');
    await until('preset selector ready', () => browser.evaluate(query => !!document.querySelector(query), preset));
    const options = await browser.evaluate(query => [...document.querySelector(query).options]
        .filter(option => option.value).map(option => [option.value, option.textContent.trim()]), preset);
    assert.deepEqual(options, Object.entries(expectedPresets).map(([id, data]) => [id, data.name]));
    await checkResponsive(browser, 1365, 900, false);

    let baselineBatches = 0;
    let apiResults = 0;
    for (const [id, data] of Object.entries(expectedPresets)) {
        await setField(browser, preset, id);
        assert.match(await textOf(browser, presetState), new RegExp(data.name + ' preset', 'i'));
        for (const kind of Object.keys(algorithms)) {
            assert.deepEqual(await inputsFromForm(browser, kind), data[kind]);
            assert.equal(await browser.evaluate(query => document.querySelectorAll(query).length, chartSelector(kind)),
                0, 'Changing presets must clear all previous ' + kind + ' charts');
        }
        for (const kind of Object.keys(algorithms)) {
            const { responses, explanation } = await compare(browser, traffic, kind, data[kind],
                new RegExp(data.name + ' preset', 'i'));
            ++baselineBatches;
            apiResults += Object.keys(responses).length;
            if (kind === 'paging') await checkFrames(browser, responses);
            if (id === 'low') await checkLow(browser, kind, responses, explanation);
            if (id === 'mixed') await snapshot(browser, 'task13-desktop-' + kind + '-comparison');
        }
    }
    await checkResponsive(browser, 390, 844, true);
    for (const kind of Object.keys(algorithms)) {
        const { responses } = await compare(browser, traffic, kind, expectedPresets.mixed[kind], /Mixed preset/i);
        assert.equal(Object.keys(responses).length, Object.keys(algorithms[kind]).length);
        await checkResponsive(browser, 390, 844, true);
    }
    await snapshot(browser, 'task13-mobile-paging-comparison');
    console.log(baselineBatches + ' desktop comparison batches and ' + apiResults +
        ' successful C++ API responses covered all four presets and ten algorithms. All three comparisons also rendered at 390px.');

    await checkPresetEdits(browser, traffic);
    await checkLocalValidation(browser, traffic);
    await checkPartialFailure(browser, traffic);
    await checkSuperseded(browser, traffic);
    await checkDisconnect(browser, traffic);
    assert.deepEqual(consoleErrors, [], 'Browser JavaScript errors');
    console.log('Comparison browser smoke passed with no JavaScript console errors.');
}

runInBrowser(verify).catch(error => {
    console.error(error);
    process.exitCode = 1;
});

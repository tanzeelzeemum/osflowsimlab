import { displayValue, numeric, withScrollHint } from './views.js';

const names = new Intl.ListFormat('en-US', { style: 'long', type: 'conjunction' });

const modules = {
    scheduling: {
        metrics: [
            ['average_waiting_time', 'Average waiting time', 'time units'],
            ['average_turnaround_time', 'Average turnaround time', 'time units'],
            ['average_response_time', 'Average response time', 'time units'],
            ['cpu_utilization', 'CPU utilization', '%', 'percent'],
            ['throughput', 'Throughput', 'processes per time unit', 'throughput'],
            ['cpu_busy_time', 'CPU busy time', 'time units', 'integer'],
            ['cpu_idle_time', 'CPU idle time', 'time units', 'integer'],
            ['total_elapsed_time', 'Total elapsed time', 'time units', 'integer']
        ],
        charts: [
            ['average_waiting_time', 'Average waiting time', ['average_waiting_time']],
            ['average_turnaround_time', 'Average turnaround time', ['average_turnaround_time']],
            ['average_response_time', 'Average response time', ['average_response_time']]
        ]
    },
    memory: {
        metrics: [
            ['successful_request_count', 'Successful allocations', 'count', 'integer'],
            ['failed_request_count', 'Failed allocations', 'count', 'integer'],
            ['total_internal_fragmentation', 'Total internal fragmentation', 'memory units', 'integer'],
            ['average_internal_fragmentation', 'Average internal fragmentation', 'memory units'],
            ['free_block_count', 'Remaining free blocks', 'count', 'integer'],
            ['user_data_utilization', 'User-data utilization', '%', 'ratio'],
            ['reserved_partition_utilization', 'Reserved-partition utilization', '%', 'ratio']
        ],
        charts: [
            ['allocation_counts', 'Allocation counts', ['successful_request_count', 'failed_request_count']],
            ['total_internal_fragmentation', 'Total internal fragmentation', ['total_internal_fragmentation']],
            ['utilization', 'Memory utilization', ['user_data_utilization', 'reserved_partition_utilization']]
        ]
    },
    paging: {
        metrics: [
            ['total_faults', 'Page faults', 'count', 'integer'],
            ['total_hits', 'Page hits', 'count', 'integer'],
            ['fault_ratio', 'Fault ratio', '%', 'ratio'],
            ['hit_ratio', 'Hit ratio', '%', 'ratio']
        ],
        charts: [
            ['total_faults', 'Page faults', ['total_faults']],
            ['total_hits', 'Page hits', ['total_hits']],
            ['ratios', 'Hit and fault ratios', ['hit_ratio', 'fault_ratio']]
        ]
    }
};

function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

function whole(value) {
    return (typeof value === 'bigint' || Number.isSafeInteger(value)) && value >= 0;
}

function validMetric(value, type) {
    if (type === 'integer') return whole(value);
    if (!Number.isFinite(value) || value < 0) return false;
    if (type === 'ratio') return value <= 1;
    if (type === 'percent') return value <= 100;
    return true;
}

export function validateComparisonResponse(kind, algorithm, response) {
    if (response?.algorithm !== algorithm || !response.summary) {
        throw new Error('The simulator returned a result for a different algorithm or omitted the summary.');
    }
    for (const [key, label, , type] of modules[kind].metrics) {
        if (!validMetric(response.summary[key], type)) {
            throw new Error('Missing or invalid ' + label.toLowerCase() + ' in the simulation result.');
        }
    }
    if (kind === 'memory' && (!Array.isArray(response.trace) || !response.trace.length ||
            response.trace.some(step => typeof step?.pid !== 'string' || typeof step.success !== 'boolean' ||
                (step.success ? typeof step.assigned_block?.id !== 'string' : step.assigned_block !== null)))) {
        throw new Error('The result contains invalid allocation details.');
    }
    if (kind === 'paging' && (!Array.isArray(response.final_frames) || !response.final_frames.length ||
            response.final_frames.length !== response.frame_count ||
            response.final_frames.some(page => page !== null && !whole(page)))) {
        throw new Error('The result contains invalid final frame data.');
    }
}

function showRaw(element, value) {
    element.dataset.value = String(value);
    element.title = 'Original value ' + String(value);
}

function renderFinalFrames(frames) {
    const list = node('ol', 'comparison-frames');
    list.setAttribute('aria-label', 'Final frames in slot order');
    for (const [index, page] of frames.entries()) {
        const slot = node('li', 'comparison-frame');
        slot.dataset.finalFrame = String(index + 1);
        slot.dataset.page = page === null ? '' : String(page);
        slot.append(node('span', 'comparison-frame-slot', 'Slot ' + index),
            node('strong', '', page === null ? 'Empty' : numeric(page)));
        list.append(slot);
    }
    return list;
}

function renderTable(kind, metrics, outcomes) {
    const scroll = node('div', 'table-scroll comparison-table-scroll');
    scroll.tabIndex = 0;
    scroll.setAttribute('role', 'region');
    scroll.setAttribute('aria-label', 'Scrollable comparison metrics');
    const table = node('table', 'data-table comparison-table');
    table.dataset.comparisonTable = '';
    const caption = node('caption', 'sr-only', 'Simulation metrics by algorithm');
    const header = table.createTHead().insertRow();
    for (const [label, unit] of [['Algorithm'], ...metrics.map(([, label, unit]) => [label, unit]),
            ...(kind === 'paging' ? [['Final frames']] : [])]) {
        const cell = node('th', '', label);
        cell.scope = 'col';
        if (unit) cell.append(node('small', 'comparison-unit', unit));
        header.append(cell);
    }
    const body = table.createTBody();
    for (const { algorithm, name, response, error } of outcomes) {
        const row = body.insertRow();
        row.dataset.algorithm = algorithm;
        const nameCell = node('th', '', name);
        nameCell.scope = 'row';
        row.append(nameCell);
        if (!response) {
            const cell = row.insertCell();
            cell.colSpan = header.cells.length - 1;
            const message = node('span', 'comparison-error', error ?? 'The simulator did not return a result.');
            message.dataset.comparisonError = algorithm;
            cell.append(message);
            continue;
        }
        for (const [key, , , type] of metrics) {
            const value = response.summary[key];
            const cell = row.insertCell();
            cell.dataset.metric = key;
            cell.textContent = displayValue(value, type);
            showRaw(cell, value);
        }
        if (kind === 'paging') row.insertCell().append(renderFinalFrames(response.final_frames));
    }
    table.prepend(caption);
    scroll.append(table);
    return withScrollHint(scroll);
}

function renderChart([id, title, keys], metrics, successes) {
    const figure = node('figure', 'comparison-chart');
    figure.dataset.comparisonChart = id;
    figure.append(node('figcaption', '', title));
    const unit = metrics.get(keys[0])[2];
    const type = metrics.get(keys[0])[3];
    let maximum = 0;
    for (const { response } of successes) {
        for (const key of keys) {
            const value = response.summary[key];
            if (value > maximum) maximum = value;
        }
    }
    if (type === 'ratio') maximum = 1;

    const axis = node('div', 'comparison-axis');
    axis.append(node('span', '', displayValue(0, type)), node('span', '', unit === '%' ? 'Percent' : unit),
        node('span', '', displayValue(maximum, type)));
    figure.append(axis);
    for (const key of keys) {
        const [, label, , metricType] = metrics.get(key);
        if (keys.length > 1) figure.append(node('h4', 'comparison-series-title', label));
        const list = node('ul', 'comparison-bars');
        list.setAttribute('aria-label', label);
        for (const { algorithm, name, response } of successes) {
            const value = response.summary[key];
            const row = node('li', 'comparison-bar');
            row.dataset.algorithm = algorithm;
            row.dataset.metric = key;
            showRaw(row, value);
            const labelRow = node('div', 'comparison-bar-label');
            labelRow.append(node('span', 'comparison-bar-name', name),
                node('strong', '', displayValue(value, metricType)));
            const track = node('div', 'comparison-track');
            track.setAttribute('aria-hidden', 'true');
            const bar = node('span', 'comparison-fill');
            bar.style.width = (maximum === 0 ? 0 : Number(value) / Number(maximum) * 100) + '%';
            track.append(bar);
            row.append(labelRow, track);
            list.append(row);
        }
        figure.append(list);
    }
    return figure;
}

function allocationList(entries) {
    const list = node('ol', 'comparison-allocation-list');
    for (const entry of entries) {
        const item = node('li', 'comparison-allocation');
        item.dataset.request = entry.pid;
        item.dataset.success = String(entry.success);
        item.dataset.block = entry.assigned_block?.id ?? '';
        item.append(node('span', 'comparison-request', entry.pid),
            node('span', entry.success ? 'comparison-assigned' : 'comparison-unassigned',
                entry.success ? '→ ' + entry.assigned_block.id : 'failed'));
        list.append(item);
    }
    return list;
}

function renderAllocations(successes) {
    const section = node('section', 'comparison-detail');
    section.dataset.comparisonAllocations = '';
    section.append(node('h3', '', 'Allocation outcomes'));
    const grid = node('div', 'comparison-chart-grid');
    for (const { algorithm, name, response } of successes) {
        const card = node('div', 'comparison-allocation-card');
        card.dataset.algorithm = algorithm;
        card.append(node('h4', '', name), allocationList(response.trace.slice(0, 6)));
        if (response.trace.length > 6) {
            const more = node('details', 'comparison-allocation-more');
            more.append(node('summary', '', 'View ' + (response.trace.length - 6) + ' more requests'),
                allocationList(response.trace.slice(6)));
            card.append(more);
        }
        grid.append(card);
    }
    section.append(grid);
    return section;
}

function collectFindings(findings, successes, metric, highest) {
    const [key, label, unit, type] = metric;
    const groups = new Map();
    for (const run of successes) {
        const value = run.response.summary[key];
        if (!groups.has(value)) groups.set(value, []);
        groups.get(value).push(run.name);
    }
    const sharedOnly = key === 'cpu_utilization' || key === 'throughput';
    if (sharedOnly && (groups.size !== 1 || successes.length < 2)) return;
    const extreme = [...groups.keys()].reduce((best, value) =>
        (highest ? value > best : value < best) ? value : best);
    const rank = unit === 'count' ? (highest ? 'most' : 'fewest') : (highest ? 'highest' : 'lowest');

    for (const [value, group] of groups) {
        const leading = value === extreme;
        const tied = group.length > 1;
        if (!leading && !tied) continue;
        const allTied = tied && groups.size === 1;
        const subject = allTied ? 'All compared algorithms' : names.format(group);
        const ranked = leading && groups.size > 1;
        const verb = ranked ? (tied ? ' tie for ' : ' had ') : (tied ? ' match on ' : ' reported ');
        const heading = subject + verb;
        const prefix = ranked ? 'the ' + rank + ' ' : '';
        const singular = value === 1 || value === 1n;
        const suffix = unit === '%' || unit === 'count' ? '' : ' ' +
            (singular ? unit.replace(/units$/, 'unit').replace('processes', 'process') : unit);
        const metricName = key === 'cpu_utilization' ? label : label.toLowerCase();
        const text = prefix + metricName + ' (' + displayValue(value, type) + suffix + ')';
        const detail = node('span', '', text);
        if (leading) {
            detail.dataset.finding = key;
            detail.dataset.tie = String(tied);
        }
        if (!findings.has(heading)) findings.set(heading, []);
        findings.get(heading).push(detail);
    }
}

function findingList(findings) {
    const list = node('ul');
    for (const [heading, details] of findings) {
        const item = node('li', '', heading);
        details.forEach((detail, index) => {
            if (index) item.append(index === details.length - 1 ? ' and ' : ', ');
            item.append(detail);
        });
        item.append('.');
        list.append(item);
    }
    return list;
}

function describeSchedulingDifference(successes) {
    const [first, ...others] = successes;
    if (!Array.isArray(first.response.processes)) return;
    const baseline = new Map(first.response.processes.map(process => [process?.pid, process]));
    const comparisons = [
        ['response_time', 'response time'],
        ['waiting_time', 'waiting time'],
        ['turnaround_time', 'turnaround time']
    ];
    for (const [key, label] of comparisons) {
        for (const run of others) {
            if (!Array.isArray(run.response.processes)) continue;
            for (const process of run.response.processes) {
                if (typeof process?.pid !== 'string') continue;
                const previous = baseline.get(process.pid)?.[key];
                const current = process[key];
                if (whole(previous) && whole(current) && previous !== current) {
                    const display = value => numeric(value) + (value === 1 || value === 1n ? ' time unit' : ' time units');
                    return process.pid + ' had a ' + label + ' of ' + display(previous) + ' with ' + first.name +
                        ' and ' + display(current) + ' with ' + run.name + '.';
                }
            }
        }
    }
}

function renderExplanation(kind, metrics, successes, total) {
    const section = node('section', 'comparison-explanation');
    section.dataset.comparisonExplanation = '';
    section.append(node('h3', '', 'What the results show'));
    if (successes.length < total) {
        section.append(node('p', '', 'These findings cover the algorithms that returned results.'));
    }

    const findings = new Map();
    function add(key, highest = false) {
        collectFindings(findings, successes, metrics.get(key), highest);
    }
    if (kind === 'scheduling') {
        add('average_waiting_time');
        add('average_turnaround_time');
        add('average_response_time');
        add('cpu_utilization');
        add('throughput');
        section.append(findingList(findings), node('p', '', 'Scheduling can change when each process starts and finishes. Lower averages mean shorter delays on this workload.'));
        const example = describeSchedulingDifference(successes);
        if (example) section.append(node('p', '', example));
        section.append(node('p', '', 'Utilization and throughput can match because every policy runs ready work without a context-switch cost.'));
    } else if (kind === 'memory') {
        add('successful_request_count', true);
        add('failed_request_count');
        add('total_internal_fragmentation');
        section.append(findingList(findings), node('p', '', 'First Fit takes the first suitable partition, Best Fit the smallest and Worst Fit the largest. Unused space inside reserved partitions is internal fragmentation. User-data utilization counts only the data placed. Reserved utilization counts the full size of occupied partitions.'));
    } else {
        add('total_faults');
        add('total_hits', true);
        section.append(findingList(findings), node('p', '', 'FIFO evicts the earliest loaded page. LRU evicts the least recently used page. Optimal is an offline benchmark that evicts a page needed farthest in the future or never again.'));
    }
    return section;
}

export function renderComparison(kind, container, outcomes) {
    const { metrics, charts } = modules[kind];
    const successes = outcomes.filter(run => run.response);
    const content = document.createDocumentFragment();
    content.append(renderTable(kind, metrics, outcomes));
    if (successes.length) {
        const byKey = new Map(metrics.map(metric => [metric[0], metric]));
        const grid = node('div', 'comparison-chart-grid');
        grid.append(...charts.map(chart => renderChart(chart, byKey, successes)));
        content.append(grid);
        if (kind === 'memory') content.append(renderAllocations(successes));
        content.append(renderExplanation(kind, byKey, successes, outcomes.length));
    }
    container.replaceChildren(content);
}

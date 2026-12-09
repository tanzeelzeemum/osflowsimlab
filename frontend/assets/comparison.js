const integers = new Intl.NumberFormat('en-US');
const decimals = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 });
const scientific = new Intl.NumberFormat('en-US', { notation: 'scientific', maximumSignificantDigits: 6 });
const percentages = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 4 });
const names = new Intl.ListFormat('en-US', { style: 'long', type: 'conjunction' });

const modules = {
    scheduling: {
        metrics: [
            ['average_waiting_time', 'Average waiting time', 'time units'],
            ['average_turnaround_time', 'Average turnaround time', 'time units'],
            ['average_response_time', 'Average response time', 'time units'],
            ['cpu_utilization', 'CPU utilization', '%', 'percent'],
            ['throughput', 'Throughput', 'processes per time unit'],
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
        throw new Error('The backend returned a result for a different algorithm or omitted the summary.');
    }
    for (const [key, label, , type] of modules[kind].metrics) {
        if (!validMetric(response.summary[key], type)) {
            throw new Error('Missing or invalid ' + label.toLowerCase() + ' in the backend response.');
        }
    }
    if (kind === 'memory' && (!Array.isArray(response.trace) || !response.trace.length ||
            response.trace.some(step => typeof step?.pid !== 'string' || typeof step.success !== 'boolean' ||
                (step.success ? typeof step.assigned_block?.id !== 'string' : step.assigned_block !== null)))) {
        throw new Error('The backend response contains invalid allocation details.');
    }
    if (kind === 'paging' && (!Array.isArray(response.final_frames) || !response.final_frames.length ||
            response.final_frames.length !== response.frame_count ||
            response.final_frames.some(page => page !== null && !whole(page)))) {
        throw new Error('The backend response contains invalid final frame data.');
    }
}

function numeric(value) {
    if (typeof value === 'bigint' || Number.isSafeInteger(value)) return integers.format(value);
    return value > 0 && value < 0.000001 ? scientific.format(value) : decimals.format(value);
}

function displayValue(value, type) {
    if (type === 'percent') return numeric(value) + '%';
    if (type === 'ratio') {
        if (value > 0 && value < 0.0000005) return numeric(value * 100) + '%';
        return percentages.format(value);
    }
    return numeric(value);
}

function showRaw(element, value) {
    element.dataset.value = String(value);
    element.title = 'Backend value ' + String(value);
}

function renderFinalFrames(frames) {
    const list = node('ol', 'comparison-frames');
    list.setAttribute('aria-label', 'Final frames in slot order');
    for (const [index, page] of frames.entries()) {
        const slot = node('li', 'comparison-frame');
        slot.dataset.finalFrame = String(index + 1);
        slot.dataset.page = page === null ? '' : String(page);
        slot.append(node('span', 'comparison-frame-slot', 'Frame ' + (index + 1)),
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
    const caption = node('caption', 'sr-only', 'Backend metrics by algorithm');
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
            const message = node('span', 'comparison-error', error ?? 'The backend did not return a result.');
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
    return scroll;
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

function finding(successes, metric, highest = false) {
    const [key, label, unit, type] = metric;
    const groups = new Map();
    for (const run of successes) {
        const value = run.response.summary[key];
        if (!groups.has(value)) groups.set(value, []);
        groups.get(value).push(run.name);
    }
    const extreme = [...groups.keys()].reduce((best, value) =>
        (highest ? value > best : value < best) ? value : best);
    const format = value => {
        const suffix = unit === '%' || unit === 'count' ? '' : ' ' +
            ((value === 1 || value === 1n) && unit.endsWith(' units') ? unit.slice(0, -1) : unit);
        return displayValue(value, type) + suffix;
    };
    const leaders = groups.get(extreme);
    const position = highest ? 'highest' : 'lowest';
    const tied = leaders.length > 1;
    const metricLabel = label.toLowerCase();
    let text;
    if (successes.length === 1) {
        text = leaders[0] + ' reported ' + format(extreme) + ' for ' + metricLabel + '.';
    } else if (tied) {
        text = names.format(leaders) + ' tie for the ' + position + ' ' + metricLabel + ' at ' + format(extreme) + '.';
    } else {
        text = leaders[0] + ' has the ' + position + ' ' + metricLabel + ' at ' + format(extreme) + '.';
    }
    for (const [value, group] of groups) {
        if (value !== extreme && group.length > 1) {
            text += ' ' + names.format(group) + ' tie at ' + format(value) + '.';
        }
    }
    const item = node('li', '', text);
    item.dataset.finding = key;
    item.dataset.tie = String(tied);
    return item;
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

    const list = node('ul');
    function add(key, highest) {
        list.append(finding(successes, metrics.get(key), highest));
    }
    if (kind === 'scheduling') {
        add('average_waiting_time');
        add('average_turnaround_time');
        add('average_response_time');
        for (const key of ['cpu_utilization', 'throughput']) {
            const [, label, unit, type] = metrics.get(key);
            const value = successes[0].response.summary[key];
            if (successes.length > 1 && successes.every(run => run.response.summary[key] === value)) {
                const item = node('li', '', label + ' ties at ' + displayValue(value, type) +
                    (unit === '%' ? '' : ' ' + unit) + '.');
                item.dataset.finding = key;
                item.dataset.tie = 'true';
                list.append(item);
            }
        }
        section.append(list, node('p', '', 'The policies use arrival order, available burst length, time slices, or priority to decide which job runs. Those choices can change the first start, waiting time, and finish time of a job. Lower averages mean less time on the corresponding measure.'));
        const example = describeSchedulingDifference(successes);
        if (example) section.append(node('p', '', example));
        section.append(node('p', '', 'These policies run whenever work is ready and the model charges no context-switch cost. The same workload can therefore have identical CPU utilization and throughput across policies.'));
    } else if (kind === 'memory') {
        add('successful_request_count', true);
        add('failed_request_count');
        add('total_internal_fragmentation');
        section.append(list, node('p', '', 'First Fit takes the first partition that fits, Best Fit the smallest, and Worst Fit the largest. Each choice changes which partitions remain available for later requests. Internal fragmentation is unused space inside reserved partitions. User-data utilization is the share of total capacity holding requested data. Reserved-partition utilization counts the full capacity of occupied partitions.'));
    } else {
        add('total_faults');
        add('total_hits', true);
        section.append(list, node('p', '', 'FIFO evicts the oldest resident page. LRU evicts the page used least recently. Optimal has the full reference sequence in advance and evicts the page whose next use is farthest away, including pages never used again. It is an offline benchmark. Fewer faults mean more hits on the same reference sequence.'));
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

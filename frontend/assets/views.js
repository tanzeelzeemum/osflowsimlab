const integers = new Intl.NumberFormat("en-US");
const decimals = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 });
const rates = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 5 });
const percentages = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 4 });
const scientific = new Intl.NumberFormat("en-US", { notation: "scientific", maximumSignificantDigits: 4 });

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

export function numeric(value) {
    if (typeof value !== "bigint" && !Number.isFinite(value)) return "—";
    return typeof value === "bigint" || Number.isInteger(value)
        ? integers.format(value) : decimal(value);
}

function decimal(value, formatter = decimals) {
    return value > 0 && value < 0.00005 ? scientific.format(value) : formatter.format(value);
}

function percent(value) {
    if (!Number.isFinite(value)) return "—";
    return value > 0 && value < 0.0000005 ? scientific.format(value * 100) + "%" : percentages.format(value);
}

// CPU utilization arrives in percent units. Memory and paging ratios are fractions.
export function displayValue(value, type) {
    if (type === "ratio") return percent(value);
    if (type === "percent") return numeric(value) + "%";
    if (type === "throughput") return decimal(value, rates);
    return numeric(value);
}

let hintId = 0;

export function withScrollHint(scroll) {
    const hint = el("p", "scroll-hint", "Scroll sideways or use the arrow keys.");
    hint.id = "scroll-hint-" + ++hintId;
    hint.hidden = true;
    const indicator = el("span", "", "↔");
    indicator.setAttribute("aria-hidden", "true");
    hint.prepend(indicator);

    const observer = new ResizeObserver(() => {
        const overflow = scroll.scrollWidth > scroll.clientWidth + 1;
        hint.hidden = !overflow;
        if (overflow) scroll.setAttribute("aria-describedby", hint.id);
        else scroll.removeAttribute("aria-describedby");
    });
    // Pagination can resize the table or timeline without resizing its viewport.
    observer.observe(scroll);
    observer.observe(scroll.firstElementChild);
    const fragment = document.createDocumentFragment();
    fragment.append(hint, scroll);
    return fragment;
}

function section(container, title) {
    const node = el("section", "viz-section");
    node.append(el("h3", "viz-title", title));
    container.append(node);
    return node;
}

const primaryMetrics = new Set([
    "average_waiting_time", "average_turnaround_time", "average_response_time", "cpu_utilization",
    "successful_request_count", "failed_request_count", "total_internal_fragmentation",
    "user_data_utilization", "reserved_partition_utilization",
    "total_hits", "total_faults", "hit_ratio", "fault_ratio",
]);

function addMetrics(container, source, metrics, heading) {
    if (heading) container.append(el("h3", "metric-heading", heading));
    const grid = el("div", "metric-grid viz-metrics");
    grid.setAttribute("aria-label", heading || "Final simulation metrics");
    for (const [key, label, type] of metrics) {
        const card = el("div", "metric-card");
        card.dataset.metric = key;
        if (primaryMetrics.has(key)) card.classList.add("metric-primary");
        const text = displayValue(source[key], type);
        const value = el("strong", "metric-value", text);
        value.dataset.value = String(source[key]);
        value.title = String(source[key]);
        card.append(el("span", "metric-label", label), value);
        if (type === "throughput") card.append(el("span", "metric-unit", "Processes / time unit"));
        grid.append(card);
    }
    container.append(grid);
}

function badge(text, tone) {
    return el("span", "viz-badge viz-badge--" + tone, text);
}

function addTable(container, name, columns) {
    const scroll = el("div", "table-scroll viz-table-scroll");
    scroll.tabIndex = 0;
    scroll.setAttribute("role", "region");
    scroll.setAttribute("aria-label", name);
    const table = el("table", "data-table viz-table");
    const head = el("thead");
    const header = el("tr");
    for (const label of columns) {
        const cell = el("th", "", label);
        cell.scope = "col";
        header.append(cell);
    }
    head.append(header);
    const body = el("tbody");
    table.append(head, body);
    scroll.append(table);
    container.append(withScrollHint(scroll));
    return body;
}

function addRow(body, cells) {
    const row = el("tr");
    for (const content of cells) {
        const cell = el("td");
        if (content instanceof Node) cell.append(content);
        else cell.textContent = content;
        row.append(cell);
    }
    body.append(row);
    return row;
}

// Limit DOM size independently of how many events the server returns.
function pager(size, pageLength, onPage) {
    let page = 0;
    const count = Math.max(1, Math.ceil(size / pageLength));
    const row = el("div", "viz-pager");
    const previous = el("button", "viz-pager-button", "Previous");
    const next = el("button", "viz-pager-button", "Next");
    const range = el("span", "viz-page-range");
    range.setAttribute("aria-live", "polite");
    previous.type = next.type = "button";
    row.append(previous, range, next);
    row.hidden = count === 1;

    function show(target) {
        page = Math.min(Math.max(0, target), count - 1);
        const start = page * pageLength;
        const end = Math.min(start + pageLength, size);
        previous.disabled = page === 0;
        next.disabled = page === count - 1;
        range.textContent = (start + 1) + "–" + end + " of " + integers.format(size);
        onPage(start, end);
    }

    previous.addEventListener("click", () => show(page - 1));
    next.addEventListener("click", () => show(page + 1));
    show(0);
    return {
        element: row,
        follow(position) {
            const target = Math.floor(Math.max(0, position - 1) / pageLength);
            if (page !== target) show(target);
        },
    };
}

function stepTable(container, title, columns, entries, cellsFor) {
    const body = addTable(container, title, columns);
    let current = 0;
    let activeRow;

    function highlight(row) {
        if (activeRow) {
            activeRow.classList.remove("is-current");
            activeRow.removeAttribute("aria-current");
        }
        activeRow = row;
        if (row) {
            row.classList.add("is-current");
            row.setAttribute("aria-current", "step");
        }
    }

    const pages = pager(entries.length, 24, (start, end) => {
        body.replaceChildren();
        activeRow = undefined;
        for (let index = start; index < end; ++index) {
            const step = index + 1;
            const row = addRow(body, [numeric(step), ...cellsFor(entries[index])]);
            row.dataset.step = String(step);
            if (step === current) highlight(row);
        }
    });
    container.append(pages.element);
    return position => {
        current = position;
        pages.follow(position);
        highlight(body.querySelector('[data-step="' + current + '"]'));
    };
}

function renderScheduling(container, response) {
    addMetrics(container, response.summary, [
        ["average_waiting_time", "Average wait"],
        ["average_turnaround_time", "Average turnaround"],
        ["average_response_time", "Average response"],
        ["cpu_utilization", "CPU utilization", "percent"],
        ["throughput", "Throughput", "throughput"],
        ["cpu_busy_time", "Busy time"],
        ["cpu_idle_time", "Idle time"],
        ["total_elapsed_time", "Elapsed time"],
    ]);

    const chart = section(container, "CPU execution");
    const scroller = el("div", "viz-chart-scroll");
    scroller.tabIndex = 0;
    scroller.setAttribute("role", "region");
    scroller.setAttribute("aria-label", "Scrollable CPU execution chart");
    const panel = el("div", "gantt-panel");
    const track = el("div", "gantt-track");
    track.setAttribute("role", "list");
    track.setAttribute("aria-label", "Gantt execution intervals");
    const axis = el("div", "gantt-axis");
    axis.setAttribute("aria-hidden", "true");
    panel.append(track, axis);
    scroller.append(panel);
    const detail = el("p", "viz-step-note", "Step through the trace to highlight an interval.");
    detail.dataset.currentInterval = "";
    chart.append(detail, withScrollHint(scroller));

    const hues = new Map();
    for (const event of response.timeline) {
        if (!event.idle && !hues.has(event.pid)) {
            hues.set(event.pid, Math.round((262 + hues.size * 137.508) % 360));
        }
    }

    let current = 0;
    let activeSegment;
    const windows = pager(response.timeline.length, 24, (start, end) => {
        track.replaceChildren();
        axis.replaceChildren();
        activeSegment = undefined;
        const from = BigInt(response.timeline[start].start_time);
        const to = BigInt(response.timeline[end - 1].end_time);
        const range = Number(to - from);
        // Reserve space for the right-aligned final tick even for long time values.
        const tickWidth = numeric(to).length * 8 + 8;
        const minimumWidth = Math.max(360, (end - start) * 48, 2 * tickWidth);
        panel.style.minWidth = minimumWidth + "px";
        const labelSpacing = Math.max(40, tickWidth) / minimumWidth;
        const endSpacing = Math.max(40, 2 * tickWidth) / minimumWidth;
        let previousLabel = -1;

        for (let index = start; index < end; ++index) {
            const interval = response.timeline[index];
            const label = interval.idle ? "Idle" : interval.pid;
            const event = el("div", "gantt-segment" + (interval.idle ? " is-idle" : ""));
            const begin = BigInt(interval.start_time);
            const finish = BigInt(interval.end_time);
            event.style.flexBasis = Number(finish - begin) / range * 100 + "%";
            if (!interval.idle) event.style.setProperty("--lane-hue", String(hues.get(interval.pid)));
            event.dataset.step = String(index + 1);
            event.dataset.pid = interval.idle ? "" : interval.pid;
            event.dataset.start = String(interval.start_time);
            event.dataset.end = String(interval.end_time);
            event.title = label + " · " + interval.start_time + "–" + interval.end_time;
            event.setAttribute("role", "listitem");
            event.setAttribute("aria-label", event.title);
            event.append(el("span", "gantt-segment-label", label));
            if (index + 1 === current) {
                event.classList.add("is-current");
                event.setAttribute("aria-current", "step");
                activeSegment = event;
            }
            track.append(event);

            const offset = Number(begin - from) / range;
            const showLabel = offset - previousLabel >= labelSpacing && 1 - offset >= endSpacing;
            const tick = el("span", "gantt-tick", showLabel ? numeric(interval.start_time) : "");
            tick.style.left = offset * 100 + "%";
            if (showLabel) previousLabel = offset;
            axis.append(tick);
        }
        const finalTick = el("span", "gantt-tick gantt-tick--last", numeric(to));
        finalTick.style.left = "100%";
        axis.append(finalTick);
    });
    chart.append(windows.element);

    const timeline = section(container, "Execution timeline");
    const updateTrace = stepTable(timeline, "Execution intervals", ["Step", "Process", "Start", "End"],
        response.timeline, event => [
            event.idle ? badge("Idle", "idle") : event.pid,
            numeric(event.start_time), numeric(event.end_time),
        ]);

    const processes = section(container, "Process metrics");
    const records = addTable(processes, "Process metrics",
        ["Process", "Arrival", "Burst", "Priority", "Completion", "Turnaround", "Waiting", "Response"]);
    const processPages = pager(response.processes.length, 24, (start, end) => {
        records.replaceChildren();
        for (const process of response.processes.slice(start, end)) {
            addRow(records, [process.pid, numeric(process.arrival), numeric(process.burst),
                numeric(process.priority), numeric(process.completion_time),
                numeric(process.turnaround_time), numeric(process.waiting_time), numeric(process.response_time)]);
        }
    });
    processes.append(processPages.element);

    return position => {
        current = position;
        const event = response.timeline[position - 1];
        windows.follow(position);
        if (activeSegment) {
            activeSegment.classList.remove("is-current");
            activeSegment.removeAttribute("aria-current");
        }
        activeSegment = track.querySelector('[data-step="' + position + '"]');
        if (activeSegment) {
            activeSegment.classList.add("is-current");
            activeSegment.setAttribute("aria-current", "step");
            // Follow the interval inside the chart without moving the page.
            const visibleLeft = scroller.getBoundingClientRect().left + scroller.clientLeft;
            const bounds = activeSegment.getBoundingClientRect();
            if (bounds.right <= visibleLeft || bounds.left >= visibleLeft + scroller.clientWidth) {
                scroller.scrollLeft += bounds.left - visibleLeft;
            }
        } else if (position === 0) {
            scroller.scrollLeft = 0;
        }
        detail.textContent = event
            ? (event.idle ? "Idle" : event.pid) + " · " + numeric(event.start_time) + "–" + numeric(event.end_time)
            : "Step through the trace to highlight an interval.";
        updateTrace(position);
    };
}

function failureReason(reason) {
    switch (reason) {
    case "no_free_partitions": return "All partitions are occupied.";
    case "insufficient_partition_capacity": return "No free partition is large enough.";
    default: return reason ?? "—";
    }
}

function renderMemory(container, response, input) {
    addMetrics(container, response.summary, [
        ["successful_request_count", "Successful requests"],
        ["failed_request_count", "Failed requests"],
        ["allocated_block_count", "Occupied partitions"],
        ["free_block_count", "Free partitions"],
    ], "Allocation outcomes");
    addMetrics(container, response.summary, [
        ["total_internal_fragmentation", "Internal fragmentation"],
        ["average_internal_fragmentation", "Average fragmentation"],
        ["user_data_utilization", "User-data utilization", "ratio"],
        ["reserved_partition_utilization", "Reserved utilization", "ratio"],
    ], "Memory efficiency");
    addMetrics(container, response.summary, [
        ["total_memory_capacity", "Total capacity"],
        ["total_allocated_capacity", "Reserved capacity"],
        ["total_free_capacity", "Free capacity"],
        ["total_placed_memory", "Placed memory"],
    ], "Capacity information");

    const visualization = section(container, "Fixed-partition map");
    const detail = el("p", "viz-step-note");
    detail.dataset.memoryEvent = "";
    const partitions = el("div", "viz-partitions");
    partitions.setAttribute("aria-label", "Current memory partitions");
    visualization.append(detail, partitions);
    const initial = (input?.blocks ?? response.final_blocks).map(block => ({
        id: block.id, size: block.size, pid: null,
    }));

    const assignments = new Map();
    for (const step of response.trace) {
        if (step.assigned_block) assignments.set(step.assigned_block.id, step);
    }
    const cards = initial.map(block => {
        const node = el("div", "viz-partition");
        node.dataset.partition = block.id;
        const title = el("div", "viz-partition-title");
        title.append(el("strong", "", block.id), el("span", "", numeric(block.size) + " units"));
        const occupant = el("div", "viz-occupant");
        const fragment = el("div", "viz-fragment");
        node.append(title, occupant, fragment);
        partitions.append(node);
        return { node, occupant, fragment };
    });

    const trace = section(container, "Allocation trace");
    trace.classList.add("allocation-trace");
    const updateTrace = stepTable(trace, "Allocation decisions",
        ["Step", "Process", "Request", "Decision", "Partition", "Internal waste", "Failure reason"],
        response.trace, step => [
            step.pid, numeric(step.requested_size),
            step.success ? badge("Allocated", "good") : badge("Failed", "bad"),
            step.assigned_block?.id ?? "—",
            numeric(step.internal_fragmentation), failureReason(step.failure_reason),
        ]);

    const update = position => {
        const step = response.trace[position - 1];
        const state = step?.blocks ?? initial;
        detail.textContent = step
            ? (step.success ? step.pid + " reserves " + step.assigned_block.id + "."
                : step.pid + " could not be allocated. " + failureReason(step.failure_reason))
            : "Initial state · all partitions are free.";
        for (let i = 0; i < cards.length; ++i) {
            const block = state[i];
            const card = cards[i];
            const occupied = block.pid !== null;
            const changed = step?.assigned_block?.id === block.id;
            card.node.dataset.occupant = occupied ? block.pid : "";
            card.node.classList.toggle("is-occupied", occupied);
            card.node.classList.toggle("is-current", changed);
            card.occupant.textContent = occupied ? "Occupied by " + block.pid : "Free";
            card.fragment.textContent = occupied
                ? "Internal waste " + numeric(assignments.get(block.id)?.internal_fragmentation) + " units"
                : "Available as one partition";
        }
        updateTrace(position);
    };
    update(0);
    return update;
}

function frameCards(container, count, final = false) {
    const grid = el("div", "viz-frames" + (final ? " viz-frames--final" : ""));
    grid.setAttribute("aria-label", final ? "Final frame slots" : "Current frame slots");
    container.append(grid);
    return Array.from({ length: count }, (_, index) => {
        const card = el("div", "viz-frame");
        card.dataset[final ? "finalFrame" : "frame"] = String(index);
        const value = el("strong", "viz-frame-value");
        card.append(el("span", "viz-frame-label", "Slot " + index), value);
        grid.append(card);
        return { card, value };
    });
}

function showFrames(cards, frames, affected = null) {
    for (let index = 0; index < cards.length; ++index) {
        const { card, value } = cards[index];
        const page = frames[index];
        const occupied = page !== null;
        value.textContent = occupied ? numeric(page) : "Empty";
        card.dataset.page = occupied ? String(page) : "";
        card.classList.toggle("is-empty", !occupied);
        card.classList.toggle("is-current", affected === index);
    }
}

function renderPaging(container, response) {
    addMetrics(container, response.summary, [
        ["total_hits", "Page hits"],
        ["total_faults", "Page faults"],
        ["hit_ratio", "Hit ratio", "ratio"],
        ["fault_ratio", "Fault ratio", "ratio"],
        ["total_references", "References"],
    ]);

    const visualization = section(container, "Frame history");
    const eventBar = el("div", "viz-paging-event");
    const currentPage = el("strong", "viz-current-page");
    currentPage.dataset.currentPage = "";
    const status = badge("Ready", "idle");
    status.dataset.pageStatus = "";
    const eviction = el("span", "viz-evicted");
    eviction.dataset.evictedPage = "";
    const totals = el("span", "viz-cumulative");
    totals.dataset.cumulative = "";
    eventBar.append(currentPage, status, eviction, totals);
    visualization.append(eventBar);
    const frameCount = response.final_frames.length;
    const current = frameCards(visualization, frameCount);
    const initial = Array(frameCount).fill(null);

    const trace = section(container, "Reference trace");
    const updateTrace = stepTable(trace, "Page references",
        ["Step", "Page", "Result", "Evicted", "Updated slot", "Cumulative hits", "Cumulative faults"],
        response.trace, step => [
            numeric(step.requested_page), step.hit ? badge("Hit", "good") : badge("Fault", "bad"),
            step.evicted_page === null ? "—" : numeric(step.evicted_page),
            step.affected_frame === null ? "—" : numeric(step.affected_frame),
            numeric(step.cumulative_hits), numeric(step.cumulative_faults),
        ]);
    const final = section(container, "Final frame state");
    showFrames(frameCards(final, frameCount, true), response.final_frames);

    const update = position => {
        const step = response.trace[position - 1];
        currentPage.textContent = step ? "Page " + numeric(step.requested_page) : "Initial state";
        status.textContent = step ? (step.hit ? "Hit" : "Fault") : "Ready";
        status.className = "viz-badge viz-badge--" + (step ? (step.hit ? "good" : "bad") : "idle");
        eviction.textContent = !step || step.evicted_page === null
            ? "Evicted —" : "Evicted " + numeric(step.evicted_page);
        totals.textContent = numeric(step?.cumulative_hits ?? 0) + " hits · " +
            numeric(step?.cumulative_faults ?? 0) + " faults";
        showFrames(current, step?.frames ?? initial, step?.affected_frame ?? null);
        updateTrace(position);
    };
    update(0);
    return update;
}

export function renderSimulation(kind, container, response, input) {
    container.replaceChildren();
    const events = kind === "scheduling" ? response?.timeline : response?.trace;
    const detail = kind === "scheduling" ? response?.processes
        : (kind === "memory" ? response?.final_blocks : response?.final_frames);
    if (!Array.isArray(events) || events.length === 0 || !response.summary || !Array.isArray(detail)) {
        container.append(el("p", "viz-step-note", "No simulation steps to replay."));
        return () => {};
    }
    if (kind === "scheduling") return renderScheduling(container, response);
    if (kind === "memory") return renderMemory(container, response, input);
    return renderPaging(container, response);
}

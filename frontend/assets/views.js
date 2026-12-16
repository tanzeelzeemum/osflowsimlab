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

// Educational copy explains the native policies. It never selects a winner.
const policies = {
    fcfs: [
        "First-Come, First-Served (FCFS)",
        "Run the earliest arrival to completion. Equal arrivals keep their input order.",
        "Simple for similar jobs. A long job can delay many short ones, illustrating the waiting pattern behind the convoy effect. I/O is not modeled.",
        "Give three jobs arrival 0 and bursts 8, 1, 1. Move the long job last and compare waits."
    ],
    sjf: [
        "Shortest Job First (non-preemptive SJF)",
        "Among ready jobs, run the shortest burst to completion. Break ties by earlier arrival, then row order.",
        "Can shorten average waits when bursts vary and are known. In a continuous stream of short jobs, long jobs risk starvation (indefinite delay). These finite runs finish.",
        "Start jobs of lengths 6 and 3 together. Add a one-unit job at time 1. Why must it wait for the running job?"
    ],
    rr: [
        "Round Robin (RR)",
        "Give the front job up to one quantum. Arrivals join in time order, then row order for ties. Include arrivals at the slice end before returning the unfinished job to the back.",
        "Regular turns suit interactive jobs. Smaller quanta create more turns while large ones approach FCFS. OSFlow charges no time for switching jobs.",
        "Keep the workload fixed. Compare response times and interval counts with quanta 1, 2 and 5."
    ],
    priority: [
        "Non-preemptive Priority Scheduling",
        "Run the ready job with the smallest priority number to completion. Break ties by arrival, then row order.",
        "Useful for jobs with different urgency. A continuous supply of urgent jobs risks starvation for others. These finite runs finish. Waiting never raises priority (no aging).",
        "Choose High. Compare the waits for priorities 1 and 4, then give everyone equal priority."
    ],
    first_fit: [
        "First Fit",
        "Scan free partitions in input order. Reserve the first that can hold the request, even if another fits more closely.",
        "The search can stop early when many blocks fit. Row order may leave a later large request without space.",
        "Try requests 55 and 90 with blocks 100 and 60. Reverse the block order and compare successes."
    ],
    best_fit: [
        "Best Fit",
        "Reserve the smallest free partition large enough. Equal capacities follow input order.",
        "For varied sizes this minimizes waste on the current placement. It may require checking every partition and cannot guarantee the best whole run.",
        "With blocks 100 and 60, place 55 then 90. Which block remains available after the first request?"
    ],
    worst_fit: [
        "Worst Fit",
        "Reserve the largest free partition that fits. Equal capacities follow input order.",
        "With many small requests this keeps smaller partitions available, but can waste space and block later large requests.",
        "Compare all with blocks 100 and 60 and requests 55 and 90. Which policy keeps 100 free for 90?"
    ],
    fifo: [
        "First-In, First-Out (FIFO)",
        "Fill empty slots in order. When full, remove the earliest loaded page. Hits do not change load order.",
        "Simple when tracking access history is costly. Even a popular page can leave. More frames can sometimes cause more faults (Belady’s anomaly).",
        "Choose High and FIFO. Record faults with three frames, then change only the frame count to four. What changed?"
    ],
    lru: [
        "Least Recently Used (LRU)",
        "Fill empty slots in order. When full, remove the page with the oldest last access. Every hit refreshes that time.",
        "Works well when recent pages are reused soon. Tracking accesses takes bookkeeping and past access cannot predict every future request.",
        "Use two frames and 1, 2, 1, 3, 1. Compare the fourth step with FIFO. How did the third access matter?"
    ],
    optimal: [
        "Optimal Page Replacement",
        "Fill empty slots in order. When full, remove the page needed farthest ahead, preferring pages never needed again. Equal choices favor the first slot.",
        "An offline benchmark for a known sequence. It minimizes faults for that sequence and frame count, but requires future knowledge unavailable in general live use.",
        "With two frames and 1, 2, 1, 3, 1, look beyond page 3. Which resident page will you need again?"
    ]
};

const inputs = {
    scheduling: [
        ["Processes", "Enter 1–1,000 jobs. A job is ready when it has arrived and is waiting for the CPU. Use whole simulated time units."],
        ["Arrival and burst", "Arrival is when a job becomes available (0 or later). Burst is the CPU time needed (at least 1). P1 arriving at 1 with burst 4 could finish at 5."],
        ["Priority", "Only Priority uses this ranking. Enter an integer from −2,147,483,648 to 2,147,483,647. For example, 1 outranks 2."],
        ["Quantum", "Enter a positive whole number, such as 2 units per turn. Round Robin and Compare all need it. FCFS, SJF and Priority alone ignore it. Limit Round Robin to 50,000 slices."]
    ],
    memory: [
        ["Partitions", "Enter 1–128 blocks. Block ID names a partition (B1). Capacity is its size, such as 100 memory units."],
        ["Requests", "Enter 1–512 rows. PID identifies the requesting process (P1). Requested size is how many units it needs, such as 55."],
        ["Sizes", "Use positive whole numbers in the same unit. Each block holds one request for the entire run. Blocks cannot be combined or split."]
    ],
    paging: [
        ["Frame count", "Choose 1–128 page slots. With two frames, a third distinct page can force a replacement."],
        ["Page references", "Enter 1–5,000 accesses in order. In 1, 2, 1 the first page is requested twice. Page 0 is valid. Frame count × references must be at most 250,000."]
    ]
};

const metrics = {
    scheduling: [
        ["Execution timeline", "Each step covers Start to End in time units. Process identifies the running job or Idle. Arrival, burst and priority repeat your inputs. Completion is the end of the job’s last interval."],
        ["Turnaround", "Completion − arrival. This includes running and waiting."],
        ["Waiting", "Turnaround − burst. This includes every wait between turns."],
        ["Response", "First execution start − arrival. This counts only the delay before the first turn. For each average, sum that measurement across jobs and divide by the process count."],
        ["Time totals", "Busy time adds running intervals. Idle time adds gaps with no ready job. Elapsed time = busy + idle, starting at zero including any initial idle time."],
        ["CPU utilization", "Busy time / elapsed time × 100. This is the simulated percentage spent running jobs."],
        ["Throughput", "Completed processes / elapsed time, in processes per time unit."],
        ["FCFS example", "P1 arrives at 1 with burst 4 and runs 1–5. P2 arrives at 2 with burst 2 and runs 5–7. Turnarounds are 4 and 5 (mean 4.5). Both waits and first response delays are 0 and 3 (mean 1.5). With one idle unit, utilization is 6/7 ≈ 85.71% and throughput is 2/7 ≈ 0.28571."]
    ],
    memory: [
        ["Allocation trace", "Each step shows the process, requested units, decision, assigned partition and internal waste. A failure leaves blocks unchanged. Either all blocks are occupied or every free block is too small."],
        ["Counts", "Successful requests each occupy one partition. Failed requests get none. Free partitions = total partitions − occupied partitions."],
        ["Capacity", "Total capacity sums all partitions. Reserved capacity sums occupied partitions. Free capacity = total − reserved. Placed memory sums successful request sizes. All sizes use your memory units."],
        ["Internal fragmentation", "Reserved capacity − placed memory. This unused space belongs to occupied blocks and cannot serve another request. Average fragmentation = total internal fragmentation / successful requests, or 0 if none succeed."],
        ["User-data utilization", "Placed memory / total capacity × 100."],
        ["Reserved utilization", "Reserved capacity / total capacity × 100. A high percentage can include wasted space. Check successful requests and placed memory too."],
        ["Worst Fit example", "With blocks 100 and 60, request 55 takes 100 and wastes 45. Request 90 fails because only 60 is free. Data uses 55/160 = 34.375% while 100/160 = 62.5% is reserved."]
    ],
    paging: [
        ["Reference trace", "References count accesses, including repeats. Each step shows the requested page. A hit means it is already in a frame. A fault means it must be loaded."],
        ["Frame changes", "A fault fills an empty slot or evicts a resident page if full. Evicted names the removed page. Updated slot identifies the write, starting at slot 0. A dash means none. Hits leave contents unchanged."],
        ["Totals", "Cumulative hits and faults count events through that step. Final frames show each slot after the last access."],
        ["Hit ratio", "Hits / references × 100. Higher means more accesses found their page."],
        ["Fault ratio", "Faults / references × 100. Lower means fewer loads for the same sequence."],
        ["Optimal example", "Two frames and 1, 2, 1, 3, 1 give two initial faults, a hit, a fault replacing 2 with 3, then a hit on 1. Final slots hold 1 and 3. Hits are 2/5 (40%) and faults 3/5 (60%)."]
    ]
};

function help(topic, title, entries) {
    const details = el("details", "learn");
    details.dataset.help = topic;
    details.append(el("summary", "", title), el("div"));
    fillHelp(details, entries);
    return details;
}

function fillHelp(details, entries) {
    details.lastElementChild.replaceChildren(...entries.map(([term, text]) => {
        const p = el("p");
        p.append(el("strong", "", term), " ", text);
        return p;
    }));
}

export function installLearning(kind, form, output) {
    const select = form.elements.algorithm;
    const about = help("algorithm", "About this algorithm", []);
    function refresh() {
        const [name, rule, tradeoff, example] = policies[select.value];
        fillHelp(about, [[name, rule], ["When to use it", tradeoff], ["Try it", example]]);
    }
    refresh();
    select.addEventListener("change", refresh);
    const fields = [...inputs[kind]];
    if (kind !== "paging") fields.push(["Identifiers", "PID means process ID. Use unique, nonblank names within each list, up to 64 UTF-8 bytes each."]);
    fields.push(["Number limits", "Whole numbers cannot exceed 9,007,199,254,740,991. Smaller field limits still apply."]);
    const editorHelp = el("div", "learn-row");
    editorHelp.append(about, help("inputs", "Input help", fields));
    select.closest(".field").after(editorHelp);

    const resultHelp = el("div", "learn-row");
    resultHelp.append(help("metrics", "Understanding these metrics", metrics[kind]),
        help("playback", "Playback help", [
            ["Run simulation", "Calculate the full result. Play starts or resumes the trace. Pause holds the current step."],
            ["Step", "Stop automatic playback and advance one CPU interval, allocation or page access."],
            ["Reset", "Rewind the trace without changing inputs. Restore preset replaces all three workloads and clears results."]
        ]));
    output.querySelector(".playback").after(resultHelp);
}

// Only describe the event returned for this run. Never read the live form.
function explainCPU(event, process, input) {
    const interval = numeric(event.start_time) + "–" + numeric(event.end_time);
    if (event.idle) return interval + " · No job is ready. The CPU waits for the next arrival.";
    const name = event.pid;
    let rule;
    switch (input.algorithm) {
    case "fcfs": rule = "FCFS takes the earliest ready arrival. " + name + " arrived at " + numeric(process.arrival) + "."; break;
    case "sjf": rule = name + " has the shortest ready burst (" + numeric(process.burst) + ")."; break;
    case "priority": rule = name + " has the lowest priority number among ready jobs (" + numeric(process.priority) + ")."; break;
    case "rr":
        rule = name + " takes the next turn with a quantum of " + numeric(input.quantum) + ".";
        if (event.end_time !== process.completion_time) {
            return interval + " · " + rule + " The quantum expires. Arrivals through this boundary join before " + name + " returns to the queue.";
        }
        break;
    }
    return interval + " · " + rule + " " + name + " finishes at " + numeric(event.end_time) + ".";
}

function explainMemory(step, algorithm) {
    const request = step.pid + " needs " + numeric(step.requested_size) + (step.requested_size === 1 ? " unit. " : " units. ");
    if (!step.success) return request + failureReason(step.failure_reason) + " No partition changes.";
    const choice = {first_fit: "first", best_fit: "smallest", worst_fit: "largest"}[algorithm];
    const block = step.assigned_block;
    return request + block.id + " is the " + choice + " suitable free partition. Reserving its full capacity (" +
        numeric(block.size) + ") leaves " + numeric(step.internal_fragmentation) + " unused inside it.";
}

function explainPage(step, input, position) {
    const page = "Page " + numeric(step.requested_page);
    if (step.hit) {
        const effect = input.algorithm === "lru" ? " This refreshes its recency." :
            input.algorithm === "fifo" ? " Its load order stays the same." : "";
        return "Hit · " + page + " is already present. No frame changes." + effect;
    }
    const slot = "slot " + numeric(step.affected_frame);
    const victim = step.evicted_page;
    if (victim === null) return "Fault · " + page + " was absent. It fills empty " + slot + " without an eviction.";
    let reason = "FIFO removes the earliest loaded page.";
    if (input.algorithm === "lru") {
        const last = input.references.lastIndexOf(victim, position - 2);
        reason = "LRU removes the least recently accessed page, last used at step " + (last + 1) + ".";
    } else if (input.algorithm === "optimal") {
        const next = input.references.indexOf(victim, position);
        reason = next < 0 ? "Optimal removes a page that never appears again. Equal choices favor the first slot." :
            "Optimal removes the page needed farthest ahead, at step " + (next + 1) + ".";
    }
    return "Fault · " + page + " was absent. It replaces page " + numeric(victim) + " in " + slot + ". " + reason;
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
    const note = el("p", "summary-note", "Metrics show the full run, even at Step 0. Playback shows one step at a time.");
    const why = help("decision", "Why this decision?", []);
    container.append(note, why);
    const render = { scheduling: renderScheduling, memory: renderMemory, paging: renderPaging }[kind];
    const update = render(container, response, input);
    const jobs = kind === "scheduling" ? new Map(detail.map(job => [job.pid, job])) : null;
    let position = 0;
    function describe() {
        const event = events[position - 1];
        let message = "No decision yet. Choose Step to inspect the first event.";
        if (event) {
            if (jobs) message = explainCPU(event, jobs.get(event.pid), input);
            else if (kind === "memory") message = explainMemory(event, input.algorithm);
            else message = explainPage(event, input, position);
        }
        fillHelp(why, [["Step " + position, message]]);
    }
    why.addEventListener("toggle", () => { if (why.open) describe(); });
    return next => {
        position = next;
        update(next);
        if (why.open) describe();
    };
}

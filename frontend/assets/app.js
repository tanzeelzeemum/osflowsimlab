import { ApiError, getHealth, runSimulation } from './api.js';
import { createPlayback } from './playback.js';
import { installLearning, renderSimulation } from './views.js';
import { renderComparison, validateComparisonResponse } from './comparison.js';
import { workloadPresets } from './presets.js';

const configurations = {
    scheduling: { title: 'CPU Scheduling', algorithms: ['fcfs', 'sjf', 'rr', 'priority'], trace: 'timeline' },
    memory: { title: 'Memory Allocation', algorithms: ['first_fit', 'best_fit', 'worst_fit'], trace: 'trace' },
    paging: { title: 'Page Replacement', algorithms: ['fifo', 'lru', 'optimal'], trace: 'trace' }
};

const editors = {
    processes: {
        title: 'process', max: 1000,
        fields: [['pid', 'Process ID'], ['arrival', 'Arrival time', 0], ['burst', 'Burst time', 1],
            ['priority', 'Priority', -2147483648, 2147483647]],
        samples: [['P1', 1, 4, 2], ['P2', 2, 2, 1]], defaults: [null, 0, 1, 0], prefix: 'P'
    },
    blocks: {
        title: 'partition', max: 128, fields: [['id', 'Block ID'], ['size', 'Capacity', 1]],
        samples: [['B1', 100], ['B2', 60]], defaults: [null, 100], prefix: 'B'
    },
    requests: {
        title: 'request', max: 512, fields: [['pid', 'Process ID'], ['size', 'Requested size', 1]],
        samples: [['P1', 55], ['P2', 90]], defaults: [null, 1], prefix: 'P'
    }
};

const outputTemplate = document.querySelector('#output-template');
const emptyTemplate = document.querySelector('#empty-template');
const comparisonTemplate = document.querySelector('#comparison-template');
const sectionElements = Array.from(document.querySelectorAll('[data-section]'));
const workloadPanel = document.querySelector('[data-workload-panel]');
const presetSelect = workloadPanel.querySelector('[data-preset-select]');
const restorePreset = workloadPanel.querySelector('[data-action="restore-preset"]');
const presetState = workloadPanel.querySelector('[data-preset-state]');
const modules = new Map();
const modifiedModules = new Set();
let activeSection = 'overview';
let activePreset;
let recentModule;

class FormError extends Error {
    constructor(message, field) {
        super(message);
        this.field = field;
    }
}

function element(tag, content, className) {
    const node = document.createElement(tag);
    if (content !== undefined) node.textContent = content;
    if (className) node.className = className;
    return node;
}

function integer(value, label, field, minimum, maximum = Number.MAX_SAFE_INTEGER) {
    const trimmed = value.trim();
    const number = Number(trimmed);
    if (!/^-?\d+$/.test(trimmed) || !Number.isSafeInteger(number) || number < minimum || number > maximum) {
        const range = maximum < Number.MAX_SAFE_INTEGER || number > maximum
            ? `from ${minimum} to ${maximum}` : `of ${minimum} or more`;
        const kind = minimum < 0 ? 'an integer' : 'a whole number';
        throw new FormError(`${label} must be ${kind} ${range}.`, field);
    }
    return number;
}

function readRows(state, name) {
    const grid = state.form.querySelector(`[data-editor="${name}"]`);
    const spec = editors[name];
    const add = state.form.querySelector(`[data-add="${name}"]`);
    const identifiers = new Set();
    if (!grid.rows.length) throw new FormError(`Add at least one ${spec.title}.`, add);
    if (grid.rows.length > spec.max) throw new FormError(`Only ${spec.max} ${spec.title} entries are supported.`, add);

    return Array.from(grid.rows, (row, index) => {
        const record = {};
        for (const [key, label, min, max] of spec.fields) {
            const field = row.querySelector(`[name="${key}"]`);
            if (min !== undefined) {
                record[key] = integer(field.value, `${label} in row ${index + 1}`, field, min, max);
                continue;
            }
            const id = field.value;
            if (!id.trim()) throw new FormError(`${label} in row ${index + 1} is required.`, field);
            if (new TextEncoder().encode(id).length > 64) {
                throw new FormError(`Shorten the ${label} in row ${index + 1} to 64 UTF-8 bytes or fewer.`, field);
            }
            if (identifiers.has(id)) throw new FormError(`${label} in row ${index + 1} is already in use. Choose a unique ID.`, field);
            identifiers.add(id);
            record[key] = id;
        }
        return record;
    });
}

function readWorkload(state) {
    if (state.kind === 'scheduling') {
        return { processes: readRows(state, 'processes') };
    }
    if (state.kind === 'memory') {
        return { blocks: readRows(state, 'blocks'), requests: readRows(state, 'requests') };
    }
    const frames = state.form.elements.frame_count;
    const frame_count = integer(frames.value, 'Frame count', frames, 1, 128);
    const field = state.form.elements.references;
    const value = field.value.trim();
    if (!value) throw new FormError('Enter at least one page reference.', field);
    const tokens = value.split(/\s*,\s*|\s+/);
    if (tokens.length > 5000 || tokens.length * frame_count > 250000) {
        throw new FormError('Use at most 5,000 page references. The frame count multiplied by the number of references must not exceed 250,000.', field);
    }
    const references = tokens.map((token, index) => integer(token, `Page reference ${index + 1}`, field, 0));
    return { frame_count, references };
}

function readQuantum(state) {
    const field = state.form.elements.quantum;
    return integer(field.value, 'Round Robin quantum', field, 1);
}

function readInput(state) {
    const field = state.form.elements.algorithm;
    const algorithm = field.value;
    if (!state.config.algorithms.includes(algorithm)) {
        throw new FormError('Choose an algorithm for this module.', field);
    }
    const input = { algorithm, ...readWorkload(state) };
    if (algorithm === 'rr') input.quantum = readQuantum(state);
    return input;
}

function status(state, type, message) {
    state.status.dataset.state = type;
    state.status.textContent = message;
}

function emptyResult(state, message) {
    const content = emptyTemplate.content.cloneNode(true);
    const preview = {
        scheduling: 'the CPU timeline and process timings',
        memory: 'partition assignments and unused space',
        paging: 'frame changes, hits and faults'
    };
    if (message) content.querySelector('h3').textContent = 'Simulation details';
    content.querySelector('[data-empty-message]').textContent = message ||
        `Select Run simulation to see ${preview[state.kind]}, or choose Compare all to see results side by side.`;
    state.result.replaceChildren(content);
}

function badge(state, type, message) {
    state.badge.dataset.status = type;
    state.badge.textContent = message;
}

function clearOutput(state, message) {
    state.renderAt = null;
    state.lastPosition = -1;
    state.hasResult = false;
    state.playback.load(0);
    emptyResult(state, message);
}

function markEdited(state) {
    const hadWork = state.hasResult || state.pending !== null;
    ++state.revision;
    state.pending?.abort();
    state.pending = null;
    state.submit.disabled = false;
    state.submit.textContent = 'Run simulation';
    state.form.removeAttribute('aria-busy');
    if (hadWork) {
        clearOutput(state, 'Inputs changed. Run a new simulation to update the results.');
        badge(state, 'stale', 'Inputs changed');
        status(state, 'stale', 'Select Run simulation to apply these inputs.');
    } else if (state.status.dataset.state === 'error') {
        status(state, '', '');
    }
}

function updatePresetState() {
    presetState.textContent = !activePreset ? 'Custom workload' : modifiedModules.size ?
        `Custom · based on ${activePreset.name}` : `${activePreset.name} preset`;
    restorePreset.disabled = !activePreset || !modifiedModules.size;
}

function clearRecent() {
    document.querySelector('[data-recent]').replaceChildren(
        element('p', 'Run a simulation to see its summary here.', 'muted'));
    recentModule = undefined;
}

function clearFieldErrors(state) {
    if (state.fieldError) {
        const { field, description, note, summary } = state.fieldError;
        if (description === null) field.removeAttribute('aria-describedby');
        else field.setAttribute('aria-describedby', description);
        note.remove();
        summary.classList.remove('sr-only');
        state.fieldError = null;
    }
    state.form.querySelectorAll('[aria-invalid]').forEach((field) => field.removeAttribute('aria-invalid'));
}

function showFieldError(state, field, message, summary) {
    clearFieldErrors(state);
    const note = element('span', message, 'field-error');
    note.id = `${state.kind}-field-error`;
    const description = field.getAttribute('aria-describedby');
    field.setAttribute('aria-describedby', description ? `${description} ${note.id}` : note.id);
    field.setAttribute('aria-invalid', 'true');
    // Keep row errors readable even when a numeric input is only a few digits wide.
    const anchor = field.closest('.editor-table') || field;
    anchor.after(note);
    summary.classList.add('sr-only');
    state.fieldError = { field, description, note, summary };
    if (activeSection === state.kind) field.focus();
}

function markWorkloadEdited(state) {
    modifiedModules.add(state.kind);
    updatePresetState();
    clearFieldErrors(state);
    markEdited(state);
    invalidateComparison(state);
    if (recentModule === state.kind) clearRecent();
}

function playbackMessage(kind, { position, total, running }, previous) {
    const unit = { scheduling: 'CPU interval', memory: 'allocation decision', paging: 'page reference' }[kind];
    let phase = 'Paused';
    if (position === total) phase = 'Playback complete';
    else if (running) phase = 'Playing';
    else if (previous === -1) phase = 'Ready to play';
    else if (position === 0 && previous > 0) phase = 'Playback reset';
    return `${phase} · ${total} ${unit}${total === 1 ? '' : 's'}`;
}

function updateControls(state, progress) {
    const { position, total, running } = progress;
    const previous = state.lastPosition;
    state.position.dataset.index = position;
    state.position.dataset.total = total;
    state.position.textContent = total ? `Step ${position} of ${total}` : 'No trace';
    state.buttons.play.disabled = !total || position === total || running;
    state.buttons.pause.disabled = !running;
    state.buttons.step.disabled = !total || position === total || running;
    state.buttons.reset.disabled = !total || (!running && position === 0);
    if (state.renderAt && position !== state.lastPosition) {
        try {
            state.renderAt(position);
            state.lastPosition = position;
        } catch {
            clearOutput(state, 'Run a new simulation to reload the trace.');
            badge(state, 'error', 'Trace unavailable');
            status(state, 'error', 'The trace could not be displayed. Run the simulation again.');
            return;
        }
    }
    if (state.hasResult && total) {
        // Announce transitions, not every tick of the playback timer.
        const message = playbackMessage(state.kind, progress, previous);
        if (state.status.textContent !== message) status(state, 'success', message);
    }
}

function labelRows(grid, spec, add) {
    for (const [index, row] of Array.from(grid.rows).entries()) {
        const controls = row.querySelectorAll('input');
        spec.fields.forEach((field, column) => controls[column].setAttribute('aria-label',
            `${field[1]}, ${spec.title} ${index + 1}`));
        row.querySelector('[data-remove]').setAttribute('aria-label', `Remove ${spec.title} ${index + 1}`);
    }
    add.disabled = grid.rows.length >= spec.max;
}

function addRow(state, grid, spec, add, values) {
    const row = grid.insertRow();
    spec.fields.forEach(([name, _label, min], index) => {
        const field = element('input');
        field.name = name;
        field.value = values[index];
        field.autocomplete = 'off';
        if (min === undefined) field.maxLength = 64;
        else field.inputMode = 'numeric';
        row.insertCell().append(field);
    });
    const remove = element('button', '×', 'remove-button');
    remove.type = 'button';
    remove.dataset.remove = '';
    remove.addEventListener('click', () => {
        const next = row.nextElementSibling ?? row.previousElementSibling;
        row.remove();
        labelRows(grid, spec, add);
        markWorkloadEdited(state);
        (next?.querySelector('[data-remove]') ?? add).focus();
    });
    row.insertCell().append(remove);
    labelRows(grid, spec, add);
    return row;
}

function installEditors(state) {
    for (const grid of state.form.querySelectorAll('[data-editor]')) {
        const name = grid.dataset.editor;
        const spec = editors[name];
        const add = state.form.querySelector(`[data-add="${name}"]`);
        for (const sample of spec.samples) addRow(state, grid, spec, add, sample);
        add.addEventListener('click', () => {
            if (grid.rows.length >= spec.max) return;
            const used = new Set(Array.from(grid.querySelectorAll(`input[name="${spec.fields[0][0]}"]`),
                (field) => field.value));
            let suffix = 1;
            while (used.has(`${spec.prefix}${suffix}`)) ++suffix;
            const values = [...spec.defaults];
            values[0] = `${spec.prefix}${suffix}`;
            const row = addRow(state, grid, spec, add, values);
            markWorkloadEdited(state);
            row.querySelector('input').focus();
        });
    }
}

function loadPreset(preset) {
    const keepFocus = document.activeElement === restorePreset;
    activePreset = preset;
    modifiedModules.clear();
    for (const state of modules.values()) {
        const workload = preset[state.kind];
        for (const grid of state.form.querySelectorAll('[data-editor]')) {
            const name = grid.dataset.editor;
            const add = state.form.querySelector(`[data-add="${name}"]`);
            grid.replaceChildren();
            for (const values of workload[name]) addRow(state, grid, editors[name], add, values);
        }
        if (state.kind === 'scheduling') state.form.elements.quantum.value = workload.quantum;
        if (state.kind === 'paging') {
            state.form.elements.frame_count.value = workload.frame_count;
            state.form.elements.references.value = workload.references.join(', ');
        }
        clearFieldErrors(state);
        markEdited(state);
        invalidateComparison(state);
    }
    clearRecent();
    updatePresetState();
    if (keepFocus) presetSelect.focus();
}

function fieldFromApi(state, path) {
    if (typeof path !== 'string') return undefined;
    const indexed = /^(processes|blocks|requests)\[(\d+)\]\.([a-z_]+)$/.exec(path);
    if (indexed) {
        const editor = state.form.querySelector(`[data-editor="${indexed[1]}"]`);
        return editor?.rows[Number(indexed[2])]?.querySelector(`[name="${indexed[3]}"]`);
    }
    if (path?.startsWith('references[')) return state.form.elements.references;
    if (['algorithm', 'quantum', 'frame_count', 'references'].includes(path)) return state.form.elements[path];
    if (Object.hasOwn(editors, path)) return state.form.querySelector(`[data-add="${path}"]`);
    return undefined;
}

function updateRecent(state, response, name) {
    const recent = document.querySelector('[data-recent]');
    const summary = response.summary;
    let line;
    if (state.kind === 'scheduling') line = `Average waiting time ${summary.average_waiting_time}`;
    else if (state.kind === 'memory') line = `${summary.successful_request_count} allocated · ${summary.failed_request_count} failed`;
    else line = `${summary.total_hits} hits · ${summary.total_faults} faults`;
    recent.replaceChildren(element('p', `${state.config.title} · ${name}`, 'muted'),
        element('strong', line, 'recent-value'));
    recentModule = state.kind;
}

async function submitSimulation(event, state) {
    event.preventDefault();
    if (state.pending) return;
    const revision = ++state.revision;
    clearFieldErrors(state);
    try {
        const input = readInput(state);
        const name = state.form.elements.algorithm.selectedOptions[0].textContent;
        const pending = new AbortController();
        state.pending = pending;
        state.submit.disabled = true;
        state.submit.textContent = 'Running…';
        state.form.setAttribute('aria-busy', 'true');
        clearOutput(state, 'Preparing your results…');
        badge(state, '', 'Processing');
        status(state, 'pending', 'Running the simulation…');

        const response = await runSimulation(state.kind, input, pending.signal);
        if (state.revision !== revision) return;
        const trace = response?.[state.config.trace];
        if (!Array.isArray(trace) || !response.summary || response.algorithm !== input.algorithm) {
            throw new ApiError('The simulator returned an invalid result. Try again.');
        }
        if (!trace.length) {
            clearOutput(state, 'There are no steps to replay. Check your inputs and try again.');
            badge(state, '', 'Empty trace');
            status(state, 'error', 'No simulation steps were returned.');
            return;
        }

        state.renderAt = renderSimulation(state.kind, state.result, response, input);
        state.hasResult = true;
        state.playback.load(trace.length);
        if (!state.hasResult) return;
        badge(state, 'ready', name);
        updateRecent(state, response, name);
    } catch (error) {
        if (revision !== state.revision) return;
        const detail = error instanceof ApiError ? error.details[0] : undefined;
        const field = error instanceof FormError ? error.field : fieldFromApi(state, detail?.field);
        const message = error instanceof ApiError || error instanceof FormError ? error.message :
            'The results could not be displayed. Check the input and run again.';
        clearOutput(state, field ? 'Correct the highlighted input, then select Run simulation.' :
            'Review the message in the input panel and try again.');
        badge(state, 'error', 'Simulation unavailable');
        status(state, 'error', detail?.field && !['body', 'content_type'].includes(detail.field) ?
            `${detail.field} — ${message}` : message);
        if (field) showFieldError(state, field, message, state.status);
        if (error instanceof ApiError && error.connection) checkHealth();
    } finally {
        if (revision === state.revision) {
            state.pending = null;
            state.submit.disabled = false;
            state.submit.textContent = 'Run simulation';
            state.form.removeAttribute('aria-busy');
        }
    }
}

function comparisonStatus(comparison, type, message) {
    comparison.status.dataset.state = type;
    comparison.status.textContent = message;
}

function invalidateComparison(state) {
    const comparison = state.comparison;
    comparison.pending?.abort();
    comparison.pending = null;
    comparison.result.replaceChildren();
    comparison.source.textContent = '';
    comparison.inputError.textContent = '';
    if (!comparison.panel.hidden) {
        comparisonStatus(comparison, 'stale', 'Inputs changed. Select Compare all to update these results.');
    }
}

function comparisonSource(state, input, quantum) {
    const dataset = activePreset && !modifiedModules.has(state.kind) ? `${activePreset.name} preset` : 'Custom workload';
    if (state.kind === 'scheduling') return `${dataset} · Processes ${input.processes.length} · RR quantum ${quantum}`;
    if (state.kind === 'memory') return `${dataset} · Partitions ${input.blocks.length} · Requests ${input.requests.length}`;
    return `${dataset} · Frames ${input.frame_count} · References ${input.references.length}`;
}

async function compareAlgorithm(state, algorithm, workload, quantum, signal) {
    const name = state.form.elements.algorithm.querySelector(`option[value="${algorithm}"]`).textContent;
    const input = { algorithm, ...workload };
    if (algorithm === 'rr') input.quantum = quantum;
    try {
        const response = await runSimulation(state.kind, input, signal);
        validateComparisonResponse(state.kind, algorithm, response);
        return { algorithm, name, response };
    } catch (error) {
        return { algorithm, name, error: error instanceof Error ? error.message : 'The algorithm request failed.',
            connection: error instanceof ApiError && error.connection };
    }
}

async function submitComparison(state) {
    const comparison = state.comparison;
    invalidateComparison(state);
    clearFieldErrors(state);
    comparison.panel.hidden = false;
    let workload, quantum;
    try {
        workload = readWorkload(state);
        if (state.kind === 'scheduling') quantum = readQuantum(state);
    } catch (error) {
        const message = error instanceof FormError ? error.message : 'Check the workload inputs and try again.';
        comparison.inputError.textContent = message;
        comparisonStatus(comparison, 'error', message);
        if (error instanceof FormError && error.field) {
            showFieldError(state, error.field, message, comparison.inputError);
        }
        return;
    }

    const pending = new AbortController();
    comparison.pending = pending;
    comparison.source.textContent = comparisonSource(state, workload, quantum);
    comparisonStatus(comparison, 'pending', 'Comparing algorithms on the same workload…');
    comparison.heading.focus({ preventScroll: true });
    comparison.panel.scrollIntoView({ block: 'start', behavior: 'instant' });

    try {
        const outcomes = await Promise.all(state.config.algorithms.map((algorithm) =>
            compareAlgorithm(state, algorithm, workload, quantum, pending.signal)));
        if (comparison.pending !== pending) return;
        const successes = outcomes.filter(({ response }) => response).length;
        if (outcomes.some(({ connection }) => connection)) checkHealth();
        renderComparison(state.kind, comparison.result, outcomes);
        if (successes === outcomes.length) {
            comparisonStatus(comparison, 'success', `Completed all ${successes} algorithms.`);
        } else if (successes) {
            comparisonStatus(comparison, 'partial', `Incomplete comparison. ${successes} of ${outcomes.length} algorithms returned results.`);
        } else {
            comparisonStatus(comparison, 'error', 'No results to compare. Check the messages below.');
        }
    } catch {
        if (comparison.pending !== pending) return;
        comparison.result.replaceChildren();
        comparisonStatus(comparison, 'error', 'The comparison could not be displayed. Try again.');
    } finally {
        if (comparison.pending === pending) comparison.pending = null;
    }
}

function installModule(kind, config) {
    const section = document.querySelector(`[data-section="${kind}"]`);
    const form = section.querySelector('[data-form]');
    const output = section.querySelector('[data-output]');
    output.append(outputTemplate.content.cloneNode(true));
    const panel = comparisonTemplate.content.firstElementChild.cloneNode(true);
    const heading = panel.querySelector('h2');
    heading.id = `${kind}-comparison-heading`;
    panel.setAttribute('aria-labelledby', heading.id);
    section.append(panel);
    const state = {
        kind, config, form, output,
        result: output.querySelector('[data-result]'), badge: output.querySelector('[data-result-state]'),
        position: output.querySelector('[data-position]'), submit: form.querySelector('[data-action="simulate"]'),
        status: form.querySelector('.request-status'), pending: null, revision: 0, renderAt: null,
        lastPosition: -1, hasResult: false, buttons: {}, fieldError: null,
        comparison: { panel, heading, status: panel.querySelector('[data-comparison-status]'),
            source: panel.querySelector('[data-comparison-source]'), result: panel.querySelector('[data-comparison-result]'),
            inputError: form.querySelector('[data-comparison-input-error]'), pending: null }
    };
    state.playback = createPlayback((progress) => updateControls(state, progress));
    for (const action of ['play', 'pause', 'step', 'reset']) {
        const button = output.querySelector(`[data-action="${action}"]`);
        state.buttons[action] = button;
        button.addEventListener('click', () => state.playback[action]());
    }
    const algorithm = form.elements.algorithm;
    form.addEventListener('input', (event) => {
        if (event.target !== algorithm) markWorkloadEdited(state);
    });
    form.addEventListener('change', (event) => {
        if (event.target === algorithm) {
            clearFieldErrors(state);
            markEdited(state);
        }
    });
    form.addEventListener('submit', (event) => submitSimulation(event, state));
    form.querySelector('[data-action="compare"]').addEventListener('click', () => submitComparison(state));
    installEditors(state);
    installLearning(kind, form, output);
    clearOutput(state);
    modules.set(kind, state);
}

function navigate(shouldFocus = true) {
    const hash = location.hash.slice(1);
    if (hash === 'workspace') return;
    const next = modules.has(hash) ? hash : 'overview';
    if (next !== activeSection) modules.get(activeSection)?.playback.pause();
    activeSection = next;
    if (modules.has(next)) document.querySelector('[data-selected-module]').textContent = modules.get(next).config.title;
    for (const section of sectionElements) section.hidden = section.dataset.section !== next;
    document.querySelector(`[data-section="${next}"] > header`).after(workloadPanel);
    for (const link of document.querySelectorAll('[data-tab]')) {
        if (link.dataset.tab === next) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    }
    if (shouldFocus) document.querySelector(`[data-section="${next}"] h1`).focus({ preventScroll: true });
    scrollTo({ top: 0, behavior: 'instant' });
}

const health = document.querySelector('[data-health]');
const healthButton = document.querySelector('[data-action="health"]');
const connection = document.querySelector('[data-connection]');
let healthRequest;

async function checkHealth() {
    if (healthRequest) return;
    const pending = new AbortController();
    healthRequest = pending;
    healthButton.disabled = true;
    try {
        const result = await getHealth(pending.signal);
        if (result?.status !== 'ok' || result.application !== 'OSFlow') throw new Error('Invalid health response');
        connection.dataset.connection = 'online';
        health.textContent = 'Simulator online';
    } catch {
        connection.dataset.connection = 'offline';
        health.textContent = 'Simulator offline';
    } finally {
        healthRequest = null;
        healthButton.disabled = false;
    }
}

for (const [kind, config] of Object.entries(configurations)) installModule(kind, config);
for (const [id, preset] of Object.entries(workloadPresets)) {
    const option = element('option', preset.name);
    option.value = id;
    presetSelect.append(option);
}
presetSelect.addEventListener('change', () => {
    if (Object.hasOwn(workloadPresets, presetSelect.value)) loadPreset(workloadPresets[presetSelect.value]);
});
restorePreset.addEventListener('click', () => loadPreset(activePreset));
window.addEventListener('hashchange', () => navigate());
document.querySelector('.skip-link').addEventListener('click', (event) => {
    event.preventDefault();
    const workspace = document.querySelector('#workspace');
    workspace.focus({ preventScroll: true });
    workspace.scrollIntoView({ block: 'start', behavior: 'instant' });
});
healthButton.addEventListener('click', checkHealth);
document.addEventListener('visibilitychange', () => {
    if (document.hidden) modules.get(activeSection)?.playback.pause();
    else checkHealth();
});
navigate(false);
checkHealth();
setInterval(() => { if (!document.hidden) checkHealth(); }, 20_000);

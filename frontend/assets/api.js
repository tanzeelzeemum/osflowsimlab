const timeoutMs = 15_000;

export class ApiError extends Error {
    constructor(message, details = [], connection = false) {
        super(message);
        this.details = details;
        this.connection = connection;
    }
}

function parseResponse(text) {
    return JSON.parse(text, (_key, value, context) => {
        if (typeof value !== 'number' || !Number.isInteger(value) || Number.isSafeInteger(value)) {
            return value;
        }
        // The simulator can return 64-bit integers even if individual inputs are small.
        if (context?.source && /^-?\d+$/.test(context.source)) {
            return BigInt(context.source);
        }
        if (!context) {
            throw new ApiError('This browser cannot display the large values in this result exactly.');
        }
        return value;
    });
}

async function request(path, input, signal) {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    let timedOut = false;
    if (signal?.aborted) cancel();
    signal?.addEventListener('abort', cancel, { once: true });
    const timeout = setTimeout(() => {
        timedOut = true;
        controller.abort();
    }, timeoutMs);

    try {
        const options = { signal: controller.signal, cache: 'no-store', headers: { Accept: 'application/json' } };
        if (input !== undefined) {
            options.method = 'POST';
            options.headers['Content-Type'] = 'application/json';
            options.body = JSON.stringify(input);
        }
        const response = await fetch(path, options);
        const text = await response.text();
        let body;
        try {
            body = parseResponse(text);
        } catch (error) {
            if (error instanceof ApiError) throw error;
            throw new ApiError(response.ok ? 'The simulator returned an unreadable result.' :
                `The simulator returned HTTP ${response.status}.`);
        }
        if (!response.ok) {
            const message = typeof body?.error?.message === 'string' ? body.error.message :
                `The simulator returned HTTP ${response.status}.`;
            throw new ApiError(message, Array.isArray(body?.error?.details) ? body.error.details : []);
        }
        return body;
    } catch (error) {
        if (signal?.aborted || error instanceof ApiError) throw error;
        if (timedOut) throw new ApiError('The simulator took too long to respond. Try again.', [], true);
        throw new ApiError('Could not contact the simulation service. Check your connection and try again.', [], true);
    } finally {
        clearTimeout(timeout);
        signal?.removeEventListener('abort', cancel);
    }
}

export const getHealth = (signal) => request('/api/health', undefined, signal);
export const runSimulation = (kind, input, signal) => request(`/api/${kind}/run`, input, signal);

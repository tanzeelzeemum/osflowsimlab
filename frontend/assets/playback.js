const playbackInterval = 600;

export function createPlayback(update) {
    let timer = null;
    let total = 0;
    let position = 0;

    function notify() {
        update({ position, total, running: timer !== null });
    }

    function stopTimer() {
        if (timer !== null) clearInterval(timer);
        timer = null;
    }

    function advance() {
        if (position < total) ++position;
        if (position === total) stopTimer();
        notify();
    }

    return {
        load(length) {
            stopTimer();
            total = length;
            position = 0;
            notify();
        },
        play() {
            if (timer !== null || position >= total) return;
            timer = setInterval(advance, playbackInterval);
            notify();
        },
        pause() {
            if (timer === null) return;
            stopTimer();
            notify();
        },
        step() {
            stopTimer();
            advance();
        },
        reset() {
            stopTimer();
            position = 0;
            notify();
        }
    };
}

// Games draw in 800 × 560 logical pixels, at twice the resolution for sharp edges.
export function surface(canvas = document.createElement("canvas")) {
    canvas.width = 1600;
    canvas.height = 1120;
    const ctx = canvas.getContext("2d");
    ctx.scale(2, 2);
    return ctx;
}

export function oval(ctx, x, y, rx, ry, color, angle = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, angle, 0, 2 * Math.PI);
    ctx.fill();
}

export function glow(ctx, x, y, size, color) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, size);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, color.slice(0, 7) + "00");
    oval(ctx, x, y, size, size, gradient);
}

// Fixed simulation steps keep collisions and movement independent of refresh rate.
export function run(game) {
    const find = selector => document.querySelector(".arcade " + selector);
    const canvas = find("canvas");
    const ctx = surface(canvas);
    const start = find("#start"), pause = find("#pause"), resume = find("#resume");
    const sound = find("#sound"), curtain = find(".curtain");
    const outputs = ["score", "best", "lives", "level", "progress", "power"].map(id => find("#" + id));
    const recordKey = game.name + ".best";
    const held = new Map();
    let state = "ready", best = 0, audio, muted = false, time = 0;
    let last = performance.now(), elapsed = 0;
    try { best = Number(localStorage.getItem(recordKey)) || 0; } catch { /* Private session */ }

    function enableAudio() {
        if (muted || !window.AudioContext) return;
        audio ??= new AudioContext();
        if (audio.state === "suspended") audio.resume();
    }

    game.beep = (frequency, duration = 0.09, end = frequency, type = "sine") => {
        if (!audio || muted) return;
        const tone = audio.createOscillator(), gain = audio.createGain();
        const now = audio.currentTime;
        tone.type = type;
        tone.frequency.setValueAtTime(frequency, now);
        tone.frequency.exponentialRampToValueAtTime(end, now + duration);
        gain.gain.setValueAtTime(0.055, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        tone.connect(gain).connect(audio.destination);
        tone.start();
        tone.stop(now + duration);
    };

    function renderStats() {
        best = Math.max(best, game.score);
        const values = [game.score, best, "♥".repeat(game.lives), game.level, game.progress, game.power];
        outputs.forEach((output, i) => {
            if (output.textContent !== String(values[i])) output.textContent = values[i];
        });
    }

    let saved = best;
    function saveRecord() {
        if (best <= saved) return;
        try {
            localStorage.setItem(recordKey, String(best));
            saved = best;
        } catch { /* Keep the score in memory. */ }
    }

    function change(next) {
        held.clear();
        state = next;
        pause.disabled = state === "over" || state === "ready";
        pause.textContent = state === "paused" ? "Resume" : "Pause";
        start.hidden = state !== "ready";
        find(".meter").hidden = !start.hidden;
        curtain.hidden = state !== "over" && state !== "paused";
        if (!curtain.hidden) {
            find(".curtain h2").textContent = state === "over" ? "Game over" : "Paused";
            resume.textContent = state === "over" ? "Play again" : "Resume";
            saveRecord();
        }
        elapsed = 0;
        last = performance.now();
    }

    function begin() {
        enableAudio();
        saveRecord();
        game.reset();
        time = 0;
        change("playing");
        game.beep(330, 0.25, 880);
    }

    function toggle() {
        if (state === "playing") change("paused");
        else if (state === "paused") change("playing");
    }

    start.onclick = find("#restart").onclick = begin;
    pause.onclick = toggle;
    resume.onclick = () => state === "paused" ? toggle() : begin();
    sound.onclick = () => {
        muted = !muted;
        sound.textContent = muted ? "Sound off" : "Sound on";
        sound.setAttribute("aria-pressed", String(!muted));
        enableAudio();
        game.beep(660);
    };
    window.addEventListener("blur", () => {
        if (state === "playing") change("paused");
    });
    document.addEventListener("visibilitychange", () => {
        if (document.hidden && state === "playing") change("paused");
    });
    window.addEventListener("pagehide", saveRecord);

    function press(id, key) {
        if (state !== "playing") return;
        held.set(id, key);
        game.press(key);
    }
    game.held = key => Array.from(held.values()).includes(key);

    document.addEventListener("keydown", event => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const key = event.code;
        if (key === "KeyP" || key === "KeyR") {
            if (!event.repeat) key === "KeyP" ? toggle() : begin();
        } else if (state === "playing" && (key.startsWith("Arrow") || key === "Space")) {
            event.preventDefault();
            if (!event.repeat) press(key, key);
        } else if (key === "Enter" && event.target === document.body && !event.repeat) {
            if (state === "paused") toggle();
            else if (state !== "playing") begin();
        }
    });
    document.addEventListener("keyup", event => held.delete(event.code));
    document.querySelectorAll(".pad button").forEach(button => {
        button.onpointerdown = event => {
            button.setPointerCapture(event.pointerId);
            press(event.pointerId, button.dataset.key);
        };
        button.onlostpointercapture = event => held.delete(event.pointerId);
        button.onclick = event => {
            if (event.detail === 0 && state === "playing") game.press(button.dataset.key);
        };
    });

    if (game.swipe) {
        let origin;
        canvas.onpointerdown = event => {
            canvas.setPointerCapture(event.pointerId);
            origin = event;
        };
        canvas.onpointermove = event => {
            if (!origin || state !== "playing") return;
            const dx = event.clientX - origin.clientX, dy = event.clientY - origin.clientY;
            if (Math.hypot(dx, dy) < 14) return;
            game.press(Math.abs(dx) > Math.abs(dy)
                ? dx < 0 ? "ArrowLeft" : "ArrowRight"
                : dy < 0 ? "ArrowUp" : "ArrowDown");
            origin = event;
        };
        canvas.onlostpointercapture = () => origin = null;
    }

    function frame(now) {
        const delta = Math.max(0, Math.min(0.1, (now - last) / 1000));
        last = now;
        if (state === "playing") {
            elapsed += delta;
            while (elapsed >= 1 / 120 && game.lives > 0) {
                game.step(1 / 120);
                elapsed -= 1 / 120;
            }
            renderStats();
            if (!game.lives) change("over");
        }
        if (state === "playing" || state === "ready") {
            time += delta;
            game.draw(ctx, time);
        }
        requestAnimationFrame(frame);
    }
    game.reset();
    renderStats();
    requestAnimationFrame(frame);
}

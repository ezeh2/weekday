(() => {
    "use strict";

    const cols = 10, rows = 20, cell = 60;
    const game = document.querySelector(".terits");
    const board = game.querySelector("#board").getContext("2d");
    const preview = game.querySelector("#next").getContext("2d");
    const prompt = game.querySelector(".prompt");
    const play = game.querySelector("#play");
    const pause = game.querySelector("#pause");
    const colors = ["", "#41deed", "#ff609f", "#ffbd48", "#9c78ff", "#50e89b", "#588fff", "#ff8159"];
    // A negative tile is a bonus star. Zero is empty.
    const shapes = [
        [[1, 1, 1]], [[2, 0], [2, 2]], [[3, 3], [3, 3]],
        [[0, 4, 0], [4, 4, 4], [0, 4, 0]], [[0, 5, 5], [5, 5, 0]],
        [[6, 0, 0], [6, 6, 6]], [[7, 0, 7], [7, 7, 7]], [[1, 1]],
        [[2, 2, 2], [0, 2, 0]], [[3, 0, 0], [3, 0, 0], [3, 3, 3]]
    ];
    const emptyRow = () => Array(cols).fill(0);
    const emptyBoard = () => Array.from({ length: rows }, emptyRow);
    let grid = emptyBoard();
    let state = "ready", score = 0, lines = 0, best = 0;
    let active, next = shapes[6], bag = [];
    let timer;

    try {
        best = Number(localStorage.getItem("terits.best")) || 0;
    } catch { /* Storage may be disabled. */ }

    function level() {
        return 1 + Math.floor(lines / 6);
    }

    function updateStats() {
        if (score > best) {
            best = score;
            try {
                localStorage.setItem("terits.best", String(best));
            } catch { /* Keep the session score. */ }
        }
        for (const [key, value] of Object.entries({ score, best, lines, level: level() })) {
            game.querySelector("#" + key).textContent = value;
        }
    }

    function pickPiece() {
        if (!bag.length) bag = shapes.slice();
        const index = Math.floor(Math.random() * bag.length);
        const shape = bag.splice(index, 1)[0].map(row => row.slice());
        if (Math.random() < 0.35) {
            const row = shape[Math.floor(Math.random() * shape.length)];
            row[row.findIndex(Boolean)] *= -1;
        }
        return shape;
    }

    function fits(shape, x, y) {
        return shape.every((row, j) => row.every((tile, i) =>
            !tile || grid[y + j]?.[x + i] === 0
        ));
    }

    function move(dx, dy) {
        if (!fits(active.shape, active.x + dx, active.y + dy)) return false;
        active.x += dx;
        active.y += dy;
        return true;
    }

    function rotate() {
        const { shape, x, y } = active;
        const turned = shape[0].map((_, i) => shape.map(row => row[i]).reverse());
        for (const offset of [0, -1, 1, -2, 2]) {
            if (fits(turned, x + offset, y)) {
                active = { shape: turned, x: x + offset, y };
                return;
            }
        }
    }

    function spawn() {
        const x = Math.floor((cols - next[0].length) / 2);
        active = { shape: next, x, y: 0 };
        next = pickPiece();
        drawPreview();
        if (!fits(active.shape, x, 0)) {
            active = null;
            setState("over");
        } else {
            scheduleFall();
        }
    }

    function lock() {
        const { shape, x, y } = active;
        shape.forEach((row, j) => row.forEach((tile, i) => {
            if (tile) grid[y + j][x + i] = tile;
        }));
        let stars = 0;
        grid = grid.filter(row => {
            if (row.includes(0)) return true;
            stars += row.filter(tile => tile < 0).length;
            return false;
        });
        const cleared = rows - grid.length;
        score += 5 + 100 * (cleared ** 2 * level() + stars);
        lines += cleared;
        while (grid.length < rows) grid.unshift(emptyRow());
        updateStats();
        spawn();
    }

    function scheduleFall() {
        clearTimeout(timer);
        timer = setTimeout(() => {
            if (move(0, 1)) scheduleFall();
            else lock();
            drawBoard();
        }, Math.max(110, 850 * 0.83 ** (level() - 1)));
    }

    function setState(value) {
        state = value;
        clearTimeout(timer);
        prompt.hidden = state === "playing";
        pause.disabled = state === "ready" || state === "over";
        pause.textContent = state === "paused" ? "Resume" : "Pause";
        if (state === "paused" || state === "over") {
            game.querySelector("#status").textContent = state === "paused" ? "Paused" : "Game over";
            play.textContent = state === "paused" ? "Resume" : "Play again";
        }
    }

    function start() {
        grid = emptyBoard();
        bag = [];
        score = lines = 0;
        setState("playing");
        updateStats();
        // The first piece matches the illustration on the start screen.
        active = { shape: shapes[8], x: 3, y: 0 };
        next = shapes[6];
        scheduleFall();
        drawBoard();
    }

    function togglePause() {
        if (state === "playing") setState("paused");
        else if (state === "paused") {
            setState("playing");
            scheduleFall();
        }
    }

    function perform(action) {
        if (action === "restart") return start();
        if (action === "pause") return togglePause();
        if (state !== "playing") return;
        switch (action) {
            case "left": move(-1, 0); break;
            case "right": move(1, 0); break;
            case "rotate": rotate(); break;
            case "down":
                if (!move(0, 1)) lock();
                break;
            case "drop":
                while (move(0, 1)) score += 2;
                lock();
                break;
        }
        drawBoard();
    }

    const keys = {
        arrowleft: "left", arrowright: "right", arrowup: "rotate",
        arrowdown: "down", " ": "drop", p: "pause", r: "restart"
    };
    document.addEventListener("keydown", event => {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const action = keys[event.key.toLowerCase()];
        if (!action || (state !== "playing" && action !== "restart" && action !== "pause")) return;
        event.preventDefault();
        if (event.repeat && !["left", "right", "down"].includes(action)) return;
        perform(action);
    });
    play.addEventListener("click", () => state === "paused" ? togglePause() : start());
    pause.addEventListener("click", togglePause);
    game.querySelectorAll("[data-action]").forEach(button => {
        button.addEventListener("click", () => perform(button.dataset.action));
    });
    window.addEventListener("blur", () => {
        if (state === "playing") setState("paused");
    });
    document.addEventListener("visibilitychange", () => {
        if (document.hidden && state === "playing") setState("paused");
    });

    function drawTile(ctx, x, y, tile, ghost) {
        const color = colors[Math.abs(tile)];
        ctx.beginPath();
        ctx.roundRect(x + 2, y + 2, 56, 56, 9);
        if (ghost) {
            ctx.strokeStyle = color;
            ctx.lineWidth = 3;
            ctx.stroke();
            return;
        }
        ctx.fillStyle = color;
        ctx.fill();
        ctx.fillStyle = "#080d4055";
        ctx.beginPath();
        ctx.roundRect(x + 2, y + 39, 56, 19, [0, 0, 9, 9]);
        ctx.fill();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(x + 2, y + 4, 56, 45, 9);
        ctx.fill();
        ctx.fillStyle = "#ffffff75";
        ctx.fillRect(x + 10, y + 6, 40, 5);
        if (tile < 0) {
            ctx.fillStyle = "#251746";
            ctx.font = "bold 38px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("★", x + 30, y + 43);
        }
    }

    function drawShape(ctx, shape, x, y, ghost = false) {
        shape.forEach((row, j) => row.forEach((tile, i) => {
            if (tile) drawTile(ctx, (x + i) * cell, (y + j) * cell, tile, ghost);
        }));
    }

    function drawPreview() {
        preview.clearRect(0, 0, 300, 180);
        drawShape(preview, next, (5 - next[0].length) / 2, (3 - next.length) / 2);
    }

    function drawBoard() {
        board.fillStyle = "#080a22";
        board.fillRect(0, 0, 600, 1200);
        board.fillStyle = "#1b1c3c";
        for (let i = 1; i < rows; i++) board.fillRect(0, i * cell, 600, 2);
        for (let i = 1; i < cols; i++) board.fillRect(i * cell, 0, 2, 1200);
        drawShape(board, grid, 0, 0);
        if (!active) return;
        const { shape, x, y } = active;
        if (state === "playing") {
            let landing = y;
            while (fits(shape, x, landing + 1)) landing++;
            board.globalAlpha = 0.55;
            drawShape(board, shape, x, landing, true);
            board.globalAlpha = 1;
        }
        drawShape(board, shape, x, y);
    }

    grid.splice(-6, 6,
        [0,0,0,0,0,0,0,0,0,6],
        [4,0,0,0,0,0,0,6,6,6],
        [4,4,0,0,0,0,0,0,3,3],
        [4,0,5,5,0,0,0,0,3,-3],
        [2,5,5,7,0,7,0,1,1,1],
        [2,2,0,7,7,7,0,6,6,6]);
    active = { shape: shapes[8], x: 3, y: 3 };
    updateStats();
    drawBoard();
    drawPreview();

    // Paint the sky once per resize, independently of the game clock.
    const sky = game.querySelector("#sky");
    new ResizeObserver(() => {
        const w = sky.width = sky.clientWidth;
        const h = sky.height = sky.clientHeight;
        const ctx = sky.getContext("2d");
        const horizon = h * 0.78;
        const gradient = ctx.createLinearGradient(0, 0, 0, h);
        gradient.addColorStop(0, "#090b26");
        gradient.addColorStop(0.5, "#241553");
        gradient.addColorStop(0.78, "#a344a8");
        gradient.addColorStop(1, "#0c0a28");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < w * h / 2600; i++) {
            const x = Math.random() * w, y = Math.random() * horizon;
            ctx.fillStyle = i % 5 ? "#d5e3ff77" : "#ffffffcc";
            ctx.fillRect(x, y, 1.5, 1.5);
            if (i % 24 === 0) {
                ctx.fillRect(x - 3, y, 8, 1);
                ctx.fillRect(x, y - 3, 1, 8);
            }
        }
        for (let layer = 0; layer < 3; layer++) {
            ctx.beginPath();
            ctx.moveTo(0, horizon);
            for (let i = 0; i <= 28; i++) {
                const y = horizon - h * (0.17 - layer * 0.06 + 0.06 * Math.sin(i * 1.5 + layer) + Math.random() * 0.07);
                ctx.lineTo(i * w / 28, Math.min(y, horizon));
            }
            ctx.lineTo(w, horizon);
            ctx.fillStyle = ["#502475", "#31195d", "#171139"][layer];
            ctx.fill();
            ctx.strokeStyle = "#dc80ff66";
            ctx.stroke();
        }
        ctx.fillStyle = "#0b0a27";
        ctx.fillRect(0, horizon, w, h);
        ctx.beginPath();
        for (let i = -24; i <= 24; i++) {
            ctx.moveTo(w / 2 + i * w / 48, horizon);
            ctx.lineTo(w / 2 + i * w / 10, h);
        }
        for (let i = 0; i < 10; i++) {
            const y = horizon + (h - horizon) * (i / 10) ** 2;
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
        }
        ctx.strokeStyle = "#6f42aa88";
        ctx.stroke();
    }).observe(sky);
})();

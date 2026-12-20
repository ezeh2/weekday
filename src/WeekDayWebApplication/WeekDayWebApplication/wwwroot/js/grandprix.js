(() => {
    "use strict";

    const canvas = document.querySelector("#raceCanvas");
    const ctx = canvas.getContext("2d");
    const overlay = document.querySelector("#raceOverlay");
    const status = document.querySelector("#raceStatus");
    const startButton = document.querySelector("#raceStart");
    const pauseButton = document.querySelector("#racePause");
    const restartButton = document.querySelector("#raceRestart");
    const picker = document.querySelector(".track-picker");
    const countdownView = document.querySelector("#raceCountdown");
    const outputs = Object.fromEntries(["Position", "Lap", "Speed", "Time", "Best"].map(name =>
        [name.toLowerCase(), document.querySelector("#race" + name)]));

    const width = canvas.width;
    const height = canvas.height;
    const segmentLength = 180;
    const roadWidth = 2000;
    const cameraHeight = 980;
    const cameraDepth = 1 / Math.tan(50 * Math.PI / 360);
    const cameraDistance = cameraHeight * cameraDepth;
    const drawDistance = 170;
    const totalLaps = 3;
    const maxSpeed = 10800;
    const rivalColors = ["#f5cb42", "#35c0ef", "#f86ba9", "#70dc70", "#ad78ee", "#ff7d43"];
    const keys = new Set();

    const trackPlans = {
        harbor: {
            name: "Harbor Sprint",
            sky: ["#6dd0e8", "#d9f2ee"],
            ground: ["#39736d", "#2c615d"],
            sections: [[70, 0, 0], [65, .55, 250], [55, -.8, -250], [75, 0, 0], [80, 1.05, 120], [55, -.65, 0], [65, -.35, -120], [85, .75, 0], [70, 0, 0]]
        },
        alpine: {
            name: "Alpine Circuit",
            sky: ["#7ba6d8", "#e6edf3"],
            ground: ["#4f7541", "#3b6237"],
            sections: [[55, 0, 500], [60, .95, 600], [50, -.85, -350], [65, 1.2, 300], [45, -.9, -650], [70, .45, 400], [55, -1.1, -500], [70, .65, -300], [70, 0, 900], [55, -.55, 0]]
        },
        desert: {
            name: "Desert Ring",
            sky: ["#e69a55", "#f8d6a0"],
            ground: ["#ba7535", "#9c5d2d"],
            sections: [[100, 0, 0], [95, .4, 160], [100, 0, -160], [85, -.45, 0], [120, 0, 0], [95, .72, 220], [90, -.35, -220], [120, 0, 0], [90, -.55, 0]]
        }
    };

    let selected = "harbor";
    let track = buildTrack(trackPlans[selected]);
    let state = "ready";
    let playerDistance = 0;
    let playerX = 0;
    let speed = 0;
    let raceTime = 0;
    let lapStarted = 0;
    let previousLap = 0;
    let bestLap = loadBest(selected);
    let countdown = 0;
    let opponents = [];
    let lastFrame = performance.now();
    let accumulator = 0;
    let previewTime = 0;
    let visible = [];

    function buildTrack(plan) {
        const segments = [];
        let y = 0;
        for (const [length, bend, rise] of plan.sections) {
            const startY = y;
            const endY = y + rise;
            for (let i = 0; i < length; i++) {
                const percent = i / length;
                const eased = (1 - Math.cos(percent * Math.PI)) / 2;
                segments.push({
                    index: segments.length,
                    curve: bend * Math.sin(percent * Math.PI),
                    y: startY + (endY - startY) * eased
                });
            }
            y = endY;
        }
        const length = segments.length * segmentLength;
        return { plan, segments, length };
    }

    function resetRace() {
        playerDistance = 0;
        playerX = 0;
        speed = 0;
        raceTime = 0;
        lapStarted = 0;
        previousLap = 0;
        bestLap = loadBest(selected);
        countdown = 3.4;
        opponents = rivalColors.map((color, i) => ({
            color,
            distance: 280 + i * 235,
            lane: -.78 + (i % 3) * .78,
            baseLane: -.78 + (i % 3) * .78,
            speed: maxSpeed * (.72 + i * .018 + Math.random() * .025),
            number: i + 2
        }));
        state = "running";
        overlay.hidden = true;
        pauseButton.disabled = false;
        pauseButton.textContent = "Pause";
        updateDashboard();
    }

    function loadBest(name) {
        try { return Number(localStorage.getItem("grandprix.best." + name)) || 0; }
        catch { return 0; }
    }

    function saveBest() {
        if (!bestLap) return;
        try { localStorage.setItem("grandprix.best." + selected, String(bestLap)); }
        catch { /* The race still works when browser storage is disabled. */ }
    }

    function showOverlay(title, buttonText, showTracks) {
        status.textContent = title;
        startButton.textContent = buttonText;
        picker.hidden = !showTracks;
        overlay.hidden = false;
    }

    function pause() {
        if (state === "running") {
            state = "paused";
            pauseButton.textContent = "Resume";
            showOverlay("Race paused", "Resume", false);
        } else if (state === "paused") {
            state = "running";
            pauseButton.textContent = "Pause";
            overlay.hidden = true;
            lastFrame = performance.now();
        }
    }

    function finish() {
        state = "finished";
        speed = 0;
        pauseButton.disabled = true;
        const place = currentPosition();
        showOverlay(place === 1 ? "Victory!" : "Finished in position " + place, "Race again", true);
        saveBest();
    }

    function update(dt) {
        if (countdown > 0) {
            countdown -= dt;
            countdownView.textContent = countdown > 1 ? Math.ceil(countdown) : countdown > 0 ? "GO!" : "";
            return;
        }
        countdownView.textContent = "";
        raceTime += dt;

        const accelerating = keys.has("ArrowUp");
        const braking = keys.has("ArrowDown");
        if (accelerating) speed += 5200 * dt;
        else speed -= 1250 * dt;
        if (braking) speed -= 7600 * dt;
        speed = Math.max(0, Math.min(maxSpeed, speed));

        const speedPercent = speed / maxSpeed;
        const steer = (keys.has("ArrowRight") ? 1 : 0) - (keys.has("ArrowLeft") ? 1 : 0);
        playerX += steer * dt * (1.25 + 1.75 * speedPercent);
        const segment = segmentAt(playerDistance);
        playerX -= segment.curve * speedPercent * dt * .34;
        if (Math.abs(playerX) > 1.05) speed = Math.max(2200, speed - 6100 * dt);
        playerX = Math.max(-2.05, Math.min(2.05, playerX));
        playerDistance += speed * dt;

        for (const rival of opponents) {
            const curvePenalty = Math.abs(segmentAt(rival.distance).curve) * .09;
            rival.distance += rival.speed * (1 - curvePenalty) * dt;
            rival.lane = rival.baseLane + Math.sin(rival.distance / 5400 + rival.number) * .13;
            const gap = rival.distance - playerDistance;
            if (gap > 0 && gap < 190 && Math.abs(rival.lane - playerX) < .27) {
                speed *= .48;
                playerX += playerX < rival.lane ? -.16 : .16;
                rival.distance += 70;
            }
            rival.distance = Math.min(rival.distance, track.length * totalLaps + 500);
        }

        const completedLap = Math.floor(playerDistance / track.length);
        if (completedLap > previousLap && completedLap <= totalLaps) {
            const lapTime = raceTime - lapStarted;
            lapStarted = raceTime;
            previousLap = completedLap;
            if (!bestLap || lapTime < bestLap) bestLap = lapTime;
            saveBest();
        }
        if (playerDistance >= track.length * totalLaps) finish();
        updateDashboard();
    }

    function segmentAt(distance) {
        const index = Math.floor(mod(distance, track.length) / segmentLength);
        return track.segments[index];
    }

    function mod(value, divisor) {
        return ((value % divisor) + divisor) % divisor;
    }

    function currentPosition() {
        return 1 + opponents.filter(rival => rival.distance > playerDistance).length;
    }

    function formatTime(value) {
        if (!value) return "--:--.---";
        const minutes = Math.floor(value / 60);
        const seconds = Math.floor(value % 60);
        const millis = Math.floor((value % 1) * 1000);
        return String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0") + "." + String(millis).padStart(3, "0");
    }

    function updateDashboard() {
        outputs.position.textContent = currentPosition() + " / 7";
        outputs.lap.textContent = Math.min(totalLaps, Math.floor(playerDistance / track.length) + 1) + " / " + totalLaps;
        outputs.speed.textContent = Math.round(speed / maxSpeed * 328);
        outputs.time.textContent = formatTime(raceTime || .0001).replace("00:00.000", "00:00.000");
        outputs.best.textContent = formatTime(bestLap);
    }

    function project(worldX, worldY, worldZ, cameraX, cameraY, cameraZ) {
        const dz = Math.max(.1, worldZ - cameraZ);
        const scale = cameraDepth / dz;
        return {
            scale,
            x: width / 2 + scale * (worldX - cameraX) * width / 2,
            y: height / 2 - scale * (worldY - cameraY) * height / 2,
            w: scale * roadWidth * width / 2
        };
    }

    function render() {
        drawBackground();
        visible = projectRoad();
        drawRoad(visible);
        drawRoadside(visible);
        drawRivals(visible);
        drawPlayer();
        drawMiniMap();
    }

    function drawBackground() {
        const plan = track.plan;
        const sky = ctx.createLinearGradient(0, 0, 0, 430);
        sky.addColorStop(0, plan.sky[0]);
        sky.addColorStop(1, plan.sky[1]);
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, width, 430);
        const offset = -mod(playerDistance / 120 + segmentAt(playerDistance).curve * 120, width);
        drawMountains(offset, selected === "desert" ? "#8d543a" : "#536f78", 310, 64);
        drawMountains(offset * .55 + 320, selected === "alpine" ? "#6e7e83" : "#697b76", 350, 42);
        ctx.fillStyle = plan.ground[0];
        ctx.fillRect(0, 350, width, height - 350);
        if (selected === "harbor") {
            ctx.fillStyle = "#4aa2b2";
            ctx.fillRect(0, 351, width, 35);
            ctx.fillStyle = "#bde7e4aa";
            for (let x = offset; x < width + 100; x += 95) ctx.fillRect(x, 361, 48, 2);
        }
    }

    function drawMountains(offset, color, baseline, amplitude) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, baseline);
        for (let x = -160; x <= width + 160; x += 80) {
            const px = x + mod(offset, 160);
            const peak = baseline - amplitude * (.55 + .45 * Math.sin((x + 300) * .021));
            ctx.lineTo(px, peak);
            ctx.lineTo(px + 80, baseline);
        }
        ctx.lineTo(width, baseline);
        ctx.closePath();
        ctx.fill();
    }

    function projectRoad() {
        const trackDistance = mod(playerDistance, track.length);
        const lapOffset = playerDistance - trackDistance;
        const baseIndex = Math.floor(trackDistance / segmentLength);
        const basePercent = mod(trackDistance, segmentLength) / segmentLength;
        const playerY = track.segments[baseIndex].y;
        const cameraZ = playerDistance - cameraDistance;
        let x = 0;
        let dx = -track.segments[baseIndex].curve * basePercent;
        const projected = [];
        for (let n = 0; n < drawDistance; n++) {
            const index = (baseIndex + n) % track.segments.length;
            const nextIndex = (index + 1) % track.segments.length;
            const wrapped = index < baseIndex ? track.length : 0;
            const z1 = lapOffset + index * segmentLength + wrapped;
            let z2 = lapOffset + nextIndex * segmentLength + (nextIndex <= baseIndex ? track.length : 0);
            if (z2 <= z1) z2 += track.length;
            const segment = track.segments[index];
            const p1 = project(0, segment.y, z1, playerX * roadWidth - x, playerY + cameraHeight, cameraZ);
            x += dx;
            dx += segment.curve * 2.5;
            const p2 = project(0, track.segments[nextIndex].y, z2, playerX * roadWidth - x, playerY + cameraHeight, cameraZ);
            projected.push({ index, n, p1, p2, segment });
        }
        return projected;
    }

    function drawRoad(projected) {
        for (let i = projected.length - 1; i >= 0; i--) {
            const item = projected[i];
            const { p1, p2, index } = item;
            if (p1.y <= p2.y) continue;
            const band = Math.floor(index / 3) % 2;
            const plan = track.plan;
            ctx.fillStyle = plan.ground[band];
            ctx.fillRect(0, p2.y, width, p1.y - p2.y + 1);
            polygon(band ? "#f3f3ef" : "#e33a32",
                p1.x - p1.w * 1.12, p1.y, p1.x - p1.w, p1.y,
                p2.x - p2.w, p2.y, p2.x - p2.w * 1.12, p2.y);
            polygon(band ? "#f3f3ef" : "#e33a32",
                p1.x + p1.w, p1.y, p1.x + p1.w * 1.12, p1.y,
                p2.x + p2.w * 1.12, p2.y, p2.x + p2.w, p2.y);
            polygon(band ? "#3b3e45" : "#41444b",
                p1.x - p1.w, p1.y, p1.x + p1.w, p1.y,
                p2.x + p2.w, p2.y, p2.x - p2.w, p2.y);
            if (Math.floor(index / 8) % 2 === 0) {
                const lane1 = p1.w * .012;
                const lane2 = p2.w * .012;
                for (const lane of [-1 / 3, 1 / 3]) {
                    polygon("#e9e9dcbb",
                        p1.x + p1.w * lane - lane1, p1.y,
                        p1.x + p1.w * lane + lane1, p1.y,
                        p2.x + p2.w * lane + lane2, p2.y,
                        p2.x + p2.w * lane - lane2, p2.y);
                }
            }
        }
    }

    function drawRoadside(projected) {
        for (let i = projected.length - 1; i >= 2; i--) {
            const item = projected[i];
            if (item.index % 17 !== 0 || item.p1.y < 345 || item.p1.y > height) continue;
            const side = item.index % 34 ? -1 : 1;
            const size = Math.min(85, item.p1.w * .14);
            const x = item.p1.x + side * item.p1.w * 1.34;
            const y = item.p1.y;
            if (selected === "desert") drawCactus(x, y, size);
            else if (item.index % 51 === 0) drawFlag(x, y, size, side);
            else drawTree(x, y, size);
        }
    }

    function drawRivals(projected) {
        const byIndex = new Map(projected.map(item => [item.index, item]));
        const cars = [];
        for (const rival of opponents) {
            const ahead = rival.distance - playerDistance;
            if (ahead <= 0 || ahead > drawDistance * segmentLength) continue;
            const z = mod(rival.distance, track.length);
            const index = Math.floor(z / segmentLength);
            const item = byIndex.get(index);
            if (!item) continue;
            const percent = mod(z, segmentLength) / segmentLength;
            const roadX = lerp(item.p1.x, item.p2.x, percent);
            const roadY = lerp(item.p1.y, item.p2.y, percent);
            const roadW = lerp(item.p1.w, item.p2.w, percent);
            cars.push({ rival, x: roadX + rival.lane * roadW * .78, y: roadY, scale: roadW / roadWidth });
        }
        cars.sort((a, b) => a.y - b.y);
        for (const car of cars) drawRaceCar(car.x, car.y, car.scale, car.rival.color, car.rival.number, false);
    }

    function drawPlayer() {
        const bounce = speed ? Math.sin(previewTime * 28) * Math.min(2.5, speed / 3500) : 0;
        drawRaceCar(width / 2 - playerX * 11, height - 56 + bounce, .78, "#e9342c", 1, true);
    }

    function drawRaceCar(x, y, scale, color, number, player) {
        const s = Math.max(.05, scale * (player ? 1.15 : 1));
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(s, s);
        ctx.fillStyle = "#111319";
        ctx.fillRect(-61, -18, 22, 42);
        ctx.fillRect(39, -18, 22, 42);
        ctx.fillStyle = color;
        polygonPath([-70, -4, -51, -18, -26, -22, -17, -49, 17, -49, 26, -22, 51, -18, 70, -4, 57, 8, 31, 4, 25, 24, -25, 24, -31, 4, -57, 8]);
        ctx.fillStyle = "#e8edf2";
        ctx.fillRect(-72, -9, 144, 10);
        ctx.fillStyle = color;
        ctx.fillRect(-34, -58, 68, 12);
        ctx.fillStyle = "#161d29";
        polygonPath([-19, -44, -10, -67, 10, -67, 19, -44]);
        ctx.fillStyle = "#8ddfff";
        polygonPath([-12, -48, -7, -61, 7, -61, 12, -48]);
        ctx.fillStyle = "white";
        ctx.beginPath();
        ctx.arc(0, -15, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#16191e";
        ctx.font = "bold 15px Arial";
        ctx.textAlign = "center";
        ctx.fillText(number, 0, -10);
        if (player && speed > 300) {
            ctx.fillStyle = "#75d9ff";
            polygonPath([-22, 25, -8, 25, -14, 54 + Math.random() * 10]);
            polygonPath([8, 25, 22, 25, 14, 54 + Math.random() * 10]);
        }
        ctx.restore();
    }

    function drawTree(x, y, size) {
        ctx.fillStyle = "#49341f";
        ctx.fillRect(x - size * .07, y - size * .45, size * .14, size * .5);
        ctx.fillStyle = "#164a35";
        ctx.beginPath();
        ctx.arc(x, y - size * .65, size * .42, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#287052";
        ctx.beginPath();
        ctx.arc(x - size * .13, y - size * .77, size * .27, 0, Math.PI * 2);
        ctx.fill();
    }

    function drawCactus(x, y, size) {
        ctx.strokeStyle = "#34633c";
        ctx.lineWidth = Math.max(2, size * .16);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y - size * .8);
        ctx.moveTo(x, y - size * .45);
        ctx.lineTo(x - size * .25, y - size * .58);
        ctx.lineTo(x - size * .25, y - size * .72);
        ctx.moveTo(x, y - size * .34);
        ctx.lineTo(x + size * .25, y - size * .45);
        ctx.stroke();
    }

    function drawFlag(x, y, size, side) {
        ctx.strokeStyle = "#e5e8ea";
        ctx.lineWidth = Math.max(1, size * .035);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y - size);
        ctx.stroke();
        ctx.fillStyle = "#f23b33";
        ctx.beginPath();
        ctx.moveTo(x, y - size);
        ctx.lineTo(x + side * size * .55, y - size * .85);
        ctx.lineTo(x, y - size * .68);
        ctx.fill();
    }

    function drawMiniMap() {
        const boxX = width - 155;
        const boxY = 22;
        ctx.fillStyle = "#090c12aa";
        ctx.beginPath();
        ctx.roundRect(boxX, boxY, 128, 58, 9);
        ctx.fill();
        ctx.fillStyle = "#cbd1d9";
        ctx.font = "bold 13px monospace";
        ctx.textAlign = "left";
        ctx.fillText(track.plan.name.toUpperCase(), boxX + 12, boxY + 21);
        ctx.fillStyle = "#6d7480";
        ctx.fillRect(boxX + 12, boxY + 34, 104, 7);
        ctx.fillStyle = "#ff3b30";
        ctx.fillRect(boxX + 12, boxY + 34, 104 * mod(playerDistance, track.length) / track.length, 7);
        ctx.fillStyle = "#fff";
        ctx.fillRect(boxX + 10 + 104 * mod(playerDistance, track.length) / track.length, boxY + 31, 4, 13);
    }

    function polygon(color, ...points) {
        ctx.fillStyle = color;
        polygonPath(points);
    }

    function polygonPath(points) {
        ctx.beginPath();
        ctx.moveTo(points[0], points[1]);
        for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
        ctx.closePath();
        ctx.fill();
    }

    function lerp(a, b, percent) { return a + (b - a) * percent; }

    function frame(now) {
        const dt = Math.min(.08, Math.max(0, (now - lastFrame) / 1000));
        lastFrame = now;
        previewTime += dt;
        if (state === "running") {
            accumulator += dt;
            while (accumulator >= 1 / 120) {
                update(1 / 120);
                accumulator -= 1 / 120;
            }
        }
        render();
        requestAnimationFrame(frame);
    }

    document.querySelectorAll(".track").forEach(button => {
        button.addEventListener("click", () => {
            if (state === "running" || state === "paused") return;
            selected = button.dataset.track;
            track = buildTrack(trackPlans[selected]);
            bestLap = loadBest(selected);
            document.querySelectorAll(".track").forEach(item => item.classList.toggle("active", item === button));
            updateDashboard();
        });
    });

    startButton.addEventListener("click", () => state === "paused" ? pause() : resetRace());
    pauseButton.addEventListener("click", pause);
    restartButton.addEventListener("click", resetRace);
    document.addEventListener("keydown", event => {
        if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyP", "KeyR"].includes(event.code)) return;
        event.preventDefault();
        if (event.code === "KeyP" && !event.repeat) pause();
        else if (event.code === "KeyR" && !event.repeat) resetRace();
        else keys.add(event.code);
    });
    document.addEventListener("keyup", event => keys.delete(event.code));
    window.addEventListener("blur", () => {
        keys.clear();
        if (state === "running") pause();
    });
    document.addEventListener("visibilitychange", () => {
        if (document.hidden && state === "running") pause();
    });

    window.grandPrixGame = {
        snapshot: () => ({ state, selected, playerDistance, playerX, speed, raceTime, lap: previousLap + 1, position: currentPosition(), rivals: opponents.length })
    };

    updateDashboard();
    requestAnimationFrame(frame);
})();

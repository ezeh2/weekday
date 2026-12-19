import { run, surface, oval, glow } from "./arcade.js";

const layout = `...................
.##.###.###.###.##.
....#.........#....
.##.#.##.#.##.#.##.
..#...#.....#...#..
#.#.###.#.#.###.#.#
...................
.###.##.#.#.##.###.
...#....#.#....#...
.#.##.#.#.#.#.##.#.
.#....#.....#....#.
.###.###.#.###.###.
...................`.split("\n");
const directions = {
    ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]
};
const steps = Object.values(directions);
const pixel = n => 40 + n * 40;
const position = actor => [actor.x + actor.dx * actor.fraction, actor.y + actor.dy * actor.fraction];
const bugColors = ["#ff668e", "#c785ff", "#ff9258", "#ff668e", "#d88aff"];

function actor(x, y) {
    return { x, y, dx: 0, dy: 0, fraction: 0 };
}

// Each actor travels from a tile center to the next. Intersections are exact,
// even if the final part of a step crosses a tile boundary.
function advance(a, distance, choose, arrive) {
    if (!a.fraction) {
        [a.dx, a.dy] = choose();
        if (!a.dx && !a.dy) return;
    }
    a.fraction += distance;
    if (a.fraction < 1) return;
    a.x += a.dx;
    a.y += a.dy;
    a.fraction = 0;
    arrive?.();
}

class Grove {
    name = "pacman";
    swipe = true;
    get progress() { return this.sparks.size + " sparks"; }
    get power() {
        if (!this.moving) return "Tap an arrow";
        return this.shield > 0 ? "Shield " + Math.ceil(this.shield) + "s" : "";
    }

    reset() {
        this.score = 0;
        this.level = 1;
        this.lives = 3;
        this.build();
    }

    build() {
        this.map = layout.slice();
        if (this.level % 2 === 0) this.map.reverse();
        if (this.level % 4 >= 2) this.map = this.map.map(row => [...row].reverse().join(""));
        this.sparks = new Map();
        for (let y = 0; y < 13; y++) {
            for (let x = 0; x < 19; x++) {
                if (this.open(x, y) && !(x === 9 && y === 6)) {
                    this.sparks.set(y * 19 + x, { x, y, flower: (x === 0 || x === 18) && (y === 0 || y === 12) });
                }
            }
        }
        this.background = garden(this.map);
        this.respawn();
    }

    open(x, y) {
        return this.map[y]?.[x] === ".";
    }

    respawn() {
        this.player = actor(9, 6);
        this.beetles = [actor(3, 0), actor(15, 12), actor(18, 4)];
        if (this.level >= 2) this.beetles.push(actor(0, 8));
        if (this.level >= 4) this.beetles.push(actor(18, 8));
        this.turn = null;
        this.shield = 0;
        this.moving = false;
    }

    press(key) {
        const d = directions[key];
        if (!d) return;
        const p = this.player;
        if (!this.moving && !this.open(p.x + d[0], p.y + d[1])) return;
        this.moving = true;
        this.turn = d;
        if (p.fraction && p.dx === -d[0] && p.dy === -d[1]) {
            p.x += p.dx;
            p.y += p.dy;
            [p.dx, p.dy] = d;
            p.fraction = 1 - p.fraction;
        }
    }

    steer(p) {
        if (this.turn && this.open(p.x + this.turn[0], p.y + this.turn[1])) {
            const direction = this.turn;
            this.turn = null;
            return direction;
        }
        return this.open(p.x + p.dx, p.y + p.dy) ? [p.dx, p.dy] : [0, 0];
    }

    patrol(bug) {
        const choices = steps.filter(([dx, dy]) => this.open(bug.x + dx, bug.y + dy)
            && !(dx === -bug.dx && dy === -bug.dy));
        if (!choices.length) return [-bug.dx, -bug.dy];
        if (Math.random() < Math.min(.72, .28 + .07 * this.level)) {
            const distance = ([dx, dy]) => Math.hypot(bug.x + dx - this.player.x, bug.y + dy - this.player.y);
            choices.sort((a, b) => distance(a) - distance(b));
            return this.shield > 0 ? choices.at(-1) : choices[0];
        }
        return choices[Math.floor(Math.random() * choices.length)];
    }

    collect() {
        const key = this.player.y * 19 + this.player.x;
        const spark = this.sparks.get(key);
        if (!spark) return;
        this.sparks.delete(key);
        this.score += spark.flower ? 60 : 10;
        if (spark.flower) {
            this.shield = 6;
            this.beep(450, .32, 1400);
        } else {
            this.beep(this.sparks.size % 2 ? 740 : 880, .07, 990);
        }
    }

    step(dt) {
        if (!this.moving) return;
        this.shield = Math.max(0, this.shield - dt);
        advance(this.player, 5 * dt, () => this.steer(this.player), () => this.collect());
        if (!this.sparks.size) {
            this.score += 500;
            this.level++;
            this.beep(520, .6, 1560);
            this.build();
            return;
        }
        const [x, y] = position(this.player);
        for (const bug of this.beetles) {
            advance(bug, Math.min(3.8, 1.8 + this.level * .2) * dt, () => this.patrol(bug));
            const [bx, by] = position(bug);
            if (!this.shield && Math.hypot(x - bx, y - by) < .69) {
                this.lives--;
                this.beep(360, .48, 64, "triangle");
                if (this.lives) this.respawn();
                return;
            }
        }
    }

    draw(ctx, time) {
        ctx.drawImage(this.background, 0, 0, 800, 560);
        for (const spark of this.sparks.values()) {
            const x = pixel(spark.x), y = pixel(spark.y);
            if (spark.flower) {
                glow(ctx, x, y, 29, "#29caffaa");
                for (let i = 0; i < 6; i++) {
                    const angle = i * Math.PI / 3 + time * .55;
                    oval(ctx, x + Math.cos(angle) * 8, y + Math.sin(angle) * 8, 6, 4, "#54ceff", angle);
                }
                oval(ctx, x, y, 5, 5, "#e2ffff");
            } else {
                const size = 3.6 + .6 * Math.sin(time * 3 + x + y);
                oval(ctx, x, y, size + 3, size + 3, "#ffbf3722");
                oval(ctx, x, y, size, size, "#ffe18d");
            }
        }
        this.beetles.forEach((bug, i) => beetle(ctx, bug, bugColors[i], time));
        firefly(ctx, this.player, this.shield, time);
    }
}

// Cache the layered foliage. Only the insects, flowers and sparks animate.
function garden(map) {
    const ctx = surface();
    ctx.fillStyle = "#06181e";
    ctx.fillRect(0, 0, 800, 560);
    glow(ctx, 390, 280, 480, "#18404c");
    for (let i = 0; i < 1600; i++) {
        oval(ctx, Math.random() * 800, Math.random() * 560, 2, 1, "#7cdbb51c", i);
    }
    const blocks = [];
    for (let y = -1; y <= 13; y++) {
        for (let x = -1; x <= 19; x++) {
            if (map[y]?.[x] !== ".") blocks.push([pixel(x), pixel(y)]);
        }
    }
    for (const [color, r, offset] of [["#031418", 23, 4], ["#147161", 21, 2], ["#237b60", 20, -1]]) {
        ctx.fillStyle = color;
        for (const [x, y] of blocks) {
            ctx.beginPath();
            ctx.roundRect(x - r, y - r + offset, 2 * r, 2 * r, 12);
            ctx.fill();
        }
    }
    const palette = ["#0f5248", "#176250", "#208662", "#369b68", "#4cb878"];
    for (const [x, y] of blocks) {
        for (let i = 0; i < 23; i++) {
            const angle = i * 2.4;
            const r = 18 * Math.sqrt(i / 23);
            const px = x + Math.cos(angle) * r, py = y + Math.sin(angle) * r;
            const color = palette[Math.floor(Math.random() * 3) + (py < y ? 2 : 0)];
            oval(ctx, px, py, 7, 4.2, color, angle);
        }
        if (Math.random() < .27) {
            for (let i = 0; i < 5; i++) {
                oval(ctx, x + 4 * Math.cos(i * 1.257), y + 4 * Math.sin(i * 1.257), 3, 3, "#f7a4ce");
            }
            oval(ctx, x, y, 2.5, 2.5, "#ffe0a3");
        }
    }
    return ctx.canvas;
}

function beetle(ctx, bug, color, t) {
    const [x, y] = position(bug);
    ctx.save();
    ctx.translate(pixel(x), pixel(y));
    ctx.rotate(Math.atan2(bug.dy, bug.dx) + Math.PI / 2);
    glow(ctx, 0, 0, 25, color + "55");
    for (const side of [-1, 1]) {
        for (let i = -1; i <= 1; i++) {
            oval(ctx, side * 12, 6 * i, 6, 1.7, "#ffbea1", Math.sin(t * 17 + i) * .4);
        }
        oval(ctx, side * 7, -13, 1.3, 6, color, side * .65);
    }
    oval(ctx, 0, -6, 11, 10, "#281631");
    oval(ctx, 0, 4, 13, 12, "#25132f");
    for (const side of [-1, 1]) {
        oval(ctx, side * 6, 4, 5, 10, color, -side * .2);
        oval(ctx, side * 7, 2, 2.6, 2.6, "#331937");
        oval(ctx, side * 4, -10, 2.8, 3, "#fff6cc");
    }
    ctx.restore();
}

function firefly(ctx, p, shield, t) {
    const [x, y] = position(p);
    ctx.save();
    ctx.translate(pixel(x), pixel(y));
    if (shield > 0 && (shield > 1 || Math.sin(t * 22) > 0)) {
        oval(ctx, 0, 0, 22, 22, "#53dbff44");
        ctx.strokeStyle = "#87eeff";
        ctx.lineWidth = 2;
        ctx.stroke();
    }
    ctx.rotate(p.dx || p.dy ? Math.atan2(p.dy, p.dx) + Math.PI / 2 : 0);
    glow(ctx, 0, 6, 40, "#f2ff66c0");
    for (const side of [-1, 1]) {
        oval(ctx, side * 11, -1, 7, 12, "#cafff2", side * (1 + .45 * Math.cos(t * 26)));
        oval(ctx, side * 6, -14, 1, 6, "#fffaca", side * .5);
    }
    oval(ctx, 0, 6, 9, 12, "#fcbe3c");
    oval(ctx, 0, 8, 7, 8, "#ffff87");
    oval(ctx, 0, -6, 10, 10, "#122139");
    for (const side of [-1, 1]) oval(ctx, side * 4, -8, 2.5, 3.5, "white");
    ctx.restore();
}

run(new Grove());

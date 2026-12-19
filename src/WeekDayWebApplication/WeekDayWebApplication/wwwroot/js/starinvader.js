import { run, surface, glow, oval } from "./arcade.js";

class Orbit {
    name = "starinvader";
    get progress() { return this.drones.length ? this.drones.length + " drones" : "Wave clear!"; }
    get power() {
        const powers = [];
        if (this.shield > 0) powers.push("Shield " + Math.ceil(this.shield));
        if (this.triple > 0) powers.push("×3 " + Math.ceil(this.triple));
        return powers.join(" · ");
    }

    reset() {
        this.score = 0;
        this.level = 1;
        this.lives = 3;
        this.x = 400;
        this.shield = this.triple = this.invulnerable = this.cooldown = 0;
        this.effects = [];
        this.drops = [];
        this.kills = 0;
        this.wave();
    }

    wave() {
        this.clock = this.delay = 0;
        this.attack = 1.6;
        this.drones = [];
        this.shots = [];
        this.bolts = [];
        // Each squadron flies a staggered arc. Later waves add an armored rank.
        const ranks = Math.min(5, 3 + Math.floor(this.level / 2));
        for (let row = 0; row < ranks; row++) {
            for (let i = 0; i < 7 - row; i++) {
                const x = 400 + (i - (6 - row) / 2) * 95;
                const y = 72 + row * 55 + Math.abs(x - 400) * .09;
                this.drones.push({ x, y, homeX: x, homeY: y, row, hp: row === 0 && this.level >= 3 ? 2 : 1 });
            }
        }
    }

    press(key) {
        if (key === "Space") this.fire();
        if (key === "ArrowLeft" || key === "ArrowRight") this.move(key === "ArrowLeft" ? -8 : 8);
    }

    move(amount) {
        this.x = Math.min(770, Math.max(30, this.x + amount));
    }

    fire() {
        if (this.cooldown > 0 || !this.drones.length) return;
        for (const dx of this.triple > 0 ? [-105, 0, 105] : [0]) {
            this.shots.push({ x: this.x, y: 473, dx });
        }
        this.cooldown = .165;
        this.beep(730, .095, 185, "triangle");
    }

    burst(x, y, color) {
        for (let i = 0; i < 16; i++) {
            const speed = 35 + Math.random() * 140;
            this.effects.push({ x, y, dx: Math.cos(i * 2.4) * speed, dy: Math.sin(i * 2.4) * speed, color, life: .43 });
        }
    }

    step(dt) {
        this.clock += dt;
        for (const timer of ["cooldown", "shield", "triple", "invulnerable"]) this[timer] -= dt;
        this.move(360 * dt * (Number(this.held("ArrowRight")) - Number(this.held("ArrowLeft"))));
        if (this.held("Space")) this.fire();

        for (const drone of this.drones) {
            const phase = this.clock * Math.min(2.5, .78 + .08 * this.level) + drone.row * .63;
            drone.x = drone.homeX + Math.sin(phase) * (70 + drone.row * 14);
            drone.y = drone.homeY + Math.sin(phase * 2 + drone.homeX / 100) * 14;
        }
        this.attack -= dt;
        if (this.attack <= 0 && this.drones.length) {
            const source = this.drones[Math.floor(Math.random() * this.drones.length)];
            const dy = Math.min(310, 150 + 12 * this.level);
            const dx = (this.x - source.x) / (500 - source.y) * dy;
            this.bolts.push({ x: source.x, y: source.y, dx, dy });
            this.attack = Math.max(.34, 1.22 - .09 * this.level);
            this.beep(240, .16, 90);
        }
        this.shots = this.shots.filter(shot => {
            shot.y -= 630 * dt;
            shot.x += shot.dx * dt;
            const index = this.drones.findIndex(d => Math.abs(d.x - shot.x) < 23 && Math.abs(d.y - shot.y) < 19);
            if (index === -1) return shot.y > -8;
            const drone = this.drones[index];
            this.burst(drone.x, drone.y, "#ffad62");
            if (--drone.hp === 0) {
                this.drones.splice(index, 1);
                this.score += 100 + 10 * drone.row;
                this.beep(195, .18, 55, "sawtooth");
                if (++this.kills % 3 === 0) {
                    this.drops.push({ x: drone.x, y: drone.y, shield: this.kills % 6 === 3 });
                }
            }
            return false;
        });

        this.drops = this.drops.filter(drop => {
            drop.y += 142 * dt;
            if (Math.abs(drop.x - this.x) < 38 && Math.abs(drop.y - 500) < 26) {
                if (drop.shield) this.shield = 7;
                else this.triple = 8;
                this.score += 50;
                this.beep(460, .35, 1500);
                return false;
            }
            return drop.y < 560;
        });

        if (!this.drones.length) {
            if (!this.delay) {
                this.score += this.level * 250;
                this.bolts = [];
                this.beep(330, .65, 1320);
            }
            this.delay += dt;
            if (this.delay > 2) {
                this.level++;
                this.wave();
            }
        }
        this.bolts = this.bolts.filter(bolt => {
            bolt.x += bolt.dx * dt;
            bolt.y += bolt.dy * dt;
            const radius = this.shield > 0 ? 44 : 21;
            if (Math.hypot(this.x - bolt.x, 500 - bolt.y) > radius) return bolt.y < 560;
            if (this.shield <= 0 && this.invulnerable <= 0) {
                this.lives--;
                this.invulnerable = 2;
                this.beep(300, .5, 34, "triangle");
                this.burst(this.x, 500, "#ff6262");
            } else this.burst(bolt.x, bolt.y, "#77eaff");
            return false;
        });
        this.effects = this.effects.filter(p => {
            p.life -= dt;
            p.x += p.dx * dt;
            p.y += p.dy * dt;
            return p.life > 0;
        });
    }

    draw(ctx, t) {
        ctx.drawImage(space, 0, 0, 800, 560);
        for (const d of this.drones) drawDrone(ctx, d, t);
        for (const shot of this.shots) {
            glow(ctx, shot.x, shot.y, 15, "#4efaff99");
            oval(ctx, shot.x, shot.y, 2.5, 10, "#a7ffff", shot.dx / 630);
        }
        for (const bolt of this.bolts) {
            glow(ctx, bolt.x, bolt.y, 18, "#ff354dcc");
            oval(ctx, bolt.x, bolt.y, 6, 6, "#ff5b57");
            oval(ctx, bolt.x, bolt.y, 3, 3, "#fff1ad");
        }
        for (const p of this.effects) {
            const size = p.life * 9;
            oval(ctx, p.x, p.y, size, size, p.color);
        }
        for (const drop of this.drops) {
            const color = drop.shield ? "#5bdfff" : "#ffce55";
            glow(ctx, drop.x, drop.y, 27, color + "99");
            ctx.save();
            ctx.translate(drop.x, drop.y);
            ctx.scale(.85 + .16 * Math.cos(t * 6), 1);
            polygon(ctx, color, [0,-16, 12,0, 0,16, -12,0]);
            polygon(ctx, "#ffffffbb", [0,-11, 0,6, -7,0]);
            ctx.restore();
        }
        drawShip(ctx, this, t);
    }
}

function polygon(ctx, color, points) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i+1]);
    ctx.closePath();
    ctx.fill();
}

function drawDrone(ctx, d, t) {
    ctx.save();
    ctx.translate(d.x, d.y);
    const color = ["#ff8159", "#bf89ff", "#4cd0e9", "#ffbe55", "#ff6999"][d.row];
    const lift = Math.sin(t * 4 + d.row) * 3;
    for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        polygon(ctx, "#353157", [5,-4, 21,-12+lift, 17,7, 10,12, 5,5]);
        polygon(ctx, color, [9,-4, 23,-15+lift, 19,5, 14,10, 16,-3, 9,1]);
        polygon(ctx, "#ffeed7", [11,-5, 23,-15+lift, 19,-9+lift]);
        oval(ctx, 10, 10, 2, 4 + lift * .5, "#ffae70");
        ctx.restore();
    }
    polygon(ctx, color, [-14,0, -8,-12, 8,-12, 14,0, 6,10, -6,10]);
    polygon(ctx, "#161331", [-11,-3, 11,-3, 7,5, -7,5]);
    oval(ctx, 0, 1, 5, 3, "#fcf5cf");
    if (d.hp > 1) {
        oval(ctx, 0, 0, 26, 18, "#8be3ff33");
        ctx.strokeStyle = "#a7f6fc";
        ctx.stroke();
    }
    ctx.restore();
}

function drawShip(ctx, ship, t) {
    ctx.save();
    ctx.translate(ship.x, 500);
    if (ship.shield > 0) {
        oval(ctx, 0, 0, 43, 43, "#26bcff38");
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#85ecff";
        ctx.stroke();
    }
    if (ship.invulnerable > 0 && Math.cos(24 * t) < 0) ctx.globalAlpha = .42;
    glow(ctx, 0, 16, 38, "#40cfff77");
    for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        polygon(ctx, "#52cdff", [3,16, 14,16, 9,34+Math.sin(t*35)*5]);
        polygon(ctx, "#e0fbff", [5,16, 12,16, 9,26]);
        polygon(ctx, "#91afd9", [0,-10, 30,10, 30,20, 4,13]);
        polygon(ctx, "#f5fcff", [0,-12, 27,7, 29,12, 6,4]);
        polygon(ctx, "#fe7848", [21,1, 25,-9, 31,21, 22,16]);
        polygon(ctx, "#5462a4", [2,-4, 14,9, 14,18, 4,18]);
        ctx.restore();
    }
    polygon(ctx, "#ffffff", [0,-32, 11,0, 7,14, 0,18, -7,14, -11,0]);
    polygon(ctx, "#287fc2", [0,-20, 6,0, 0,7, -6,0]);
    polygon(ctx, "#61ecfa", [0,-16, 0,2, -4,-1]);
    ctx.restore();
}

function backdrop() {
    const ctx = surface();
    ctx.fillStyle = "#080d27";
    ctx.fillRect(0, 0, 800, 560);
    glow(ctx, 220, 260, 420, "#38266a");
    glow(ctx, 590, 390, 360, "#214779");
    for (let i = 0; i < 620; i++) {
        const x = Math.random() * 800, y = Math.random() * 560;
        const r = .3 + Math.random();
        oval(ctx, x, y, r, r, "#dfe9ff99");
        if (i % 23 === 0) {
            oval(ctx, x, y, .7, 4, "#dfe9ffdd");
            oval(ctx, x, y, 4, .7, "#dfe9ffdd");
        }
    }
    ctx.save();
    ctx.translate(142, 317);
    ctx.rotate(-.35);
    const planet = ctx.createLinearGradient(0, -92, 0, 92);
    planet.addColorStop(0, "#e59592");
    planet.addColorStop(.45, "#844e98");
    planet.addColorStop(1, "#39275e");
    glow(ctx, 0, 0, 150, "#f481b85c");
    oval(ctx, 0, 0, 92, 92, planet);
    ctx.save();
    ctx.clip();
    for (let i = 0; i < 40; i++) {
        ctx.fillStyle = i % 3 ? "#ffa4a51a" : "#37124922";
        ctx.fillRect(-92, Math.random() * 184 - 92, 184, Math.random() * 7);
    }
    oval(ctx, 22, 36, 108, 118, "#110f396e");
    ctx.restore();
    ctx.lineWidth = 7;
    ctx.strokeStyle = "#df9bd286";
    ctx.beginPath();
    ctx.ellipse(0, 0, 160, 30, 0, -.96, Math.PI + .96);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 178, 37, 0, -1.04, Math.PI + 1.04);
    ctx.stroke();
    ctx.restore();
    // Station hull along the bottom of the play area.
    for (let i = 0; i < 40; i++) {
        const y = 547 + Math.random() * 10;
        ctx.fillStyle = "#536490";
        ctx.fillRect(i * 20, y, 19, 16);
        ctx.fillStyle = "#151932";
        ctx.fillRect(i * 20, y + 2, 19, 16);
        ctx.fillStyle = i % 2 ? "#ffc591" : "#5cd1fe";
        ctx.fillRect(i * 20 + 4, y + 5, 6, 2);
    }
    return ctx.canvas;
}

const space = backdrop();
run(new Orbit());

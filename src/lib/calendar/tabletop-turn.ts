const clamp = (x: number) => Math.min(1, Math.max(0, x));
function ease(x: number) {
    x = clamp(x);
    return x * x * (3 - 2 * x);
}

// Integrate the tangent of the page from the punched edge out. The free
// edge lifts first, then pulls the spine over the rings and settles behind.
export function curl(paper: HTMLElement, under: HTMLElement, mode: 'forward' | 'backward' | 'drag') {
    const panel = paper.parentElement!;
    const liftOldSheet = mode === 'forward';
    const surface = liftOldSheet ? under : paper;
    const height = 24;
    const sheet = surface.firstElementChild!;
    const layer = document.createElement('div');
    layer.className = 'flight';
    layer.inert = true;
    layer.setAttribute('aria-hidden', 'true');
    const shade = document.createElement('div');
    shade.className = 'shade';
    layer.append(shade);
    const strips = Array.from({ length: 20 }, (_, i) => {
        const band = document.createElement('div');
        band.className = 'band';
        const copy = document.createElement('div');
        copy.className = 'print';
        copy.style.top = `${-i * height}px`;
        copy.append(sheet.cloneNode(true));
        const light = document.createElement('div');
        light.className = 'light';
        band.append(copy, light);
        layer.append(band);
        return { band, light };
    });
    panel.append(layer);
    paper.style.opacity = liftOldSheet ? '1' : '0';
    under.hidden = liftOldSheet;
    under.style.transform = 'translateZ(20px)';
    let raf = 0;
    let progress = 0;
    function draw(t: number) {
        progress = t;
        const p = mode === 'backward' ? 1 - t : t;
        const arc = (Math.PI * 318) / 180;
        const hinge = ease((p - 0.18) / 0.73);
        const tip = ease(p / 0.82);
        const root = hinge * arc;
        const lift = Math.sin(Math.PI * p);
        const radius = Math.hypot(24, 21);
        const phi = Math.atan2(21, 24) + 4.11 * hinge;
        let y = Math.cos(phi) * radius,
            z = Math.sin(phi) * radius;
        const flex = Math.sin(Math.PI * clamp(p / 0.68));
        const twist = 15 * flex ** 2;
        let lowest = 0;
        const tangent = (v: number) =>
            root +
            (tip - hinge) * arc * (0.28 * v + 0.72 * v * v) +
            0.31 * flex * v ** 4 -
            0.16 * Math.sin(4 * Math.PI * p) * lift * v;
        for (let i = 0; i < strips.length; i++) {
            const { band, light } = strips[i]!;
            const v = Math.max(0, (i - 1) / 19);
            const a = tangent(i === 0 ? 0 : (i - 0.5) / 19);
            const c = Math.cos(a),
                s = Math.sin(a);
            if (!i) {
                y -= height * c;
                z -= height * s;
            }
            const skew = (twist * v * v) / 720;
            const dz = 0.5 * skew;
            const dy = -0.75 * skew;
            band.style.transform = `matrix3d(1,${dy},${dz},0,0,${c},${s},0,0,${-s},${c},0,0,${y - 360 * dy},${z - 360 * dz},1)`;
            const reverse = Math.cos(a + 0.09) < 0;
            const value = (a: number) =>
                clamp(0.02 + 0.49 * (1 - Math.cos(a)) - 0.26 * Math.sin(a) + 0.08 * Math.sin(2 * a));
            const top = value(tangent(v));
            const bottom = value(tangent(i / 19));
            const tint = (v: number) =>
                reverse
                    ? `rgb(${Math.round(255 - 52 * v)} ${Math.round(252 - 65 * v)} ${Math.round(232 - 71 * v)} / 94%)`
                    : `rgb(64 34 12 / ${0.49 * v})`;
            light.style.background = `linear-gradient(180deg,${tint(top)},${tint(bottom)})`;
            y += height * c;
            z += height * s;
            lowest = Math.max(lowest, y + 0.14 * z);
        }
        shade.style.transform = `translateZ(20.6px) scaleY(${clamp(lowest / 480)})`;
        shade.style.opacity = `${0.86 * Math.sin(Math.PI * clamp(p / 0.61)) ** 0.7}`;
    }
    function cancel() {
        cancelAnimationFrame(raf);
        layer.remove();
        paper.style.opacity = '';
        under.hidden = true;
        under.replaceChildren();
    }
    function settle(to: number, done: () => void) {
        const start = progress;
        const duration = Math.max(155, Math.abs(to - start) * 1000);
        let then: number | undefined;
        function frame(now: number) {
            then ??= now;
            const t = clamp((now - then) / duration);
            const f = t + 0.095 * Math.sin(2 * Math.PI * t);
            draw(start + (to - start) * f);
            if (t < 1) raf = requestAnimationFrame(frame);
            else {
                cancel();
                done();
            }
        }
        raf = requestAnimationFrame(frame);
    }
    draw(0);
    return { draw, cancel, settle };
}

// The two boards lean 21° from the spine. Project the binding rings with
// the same camera as the CSS panels, so they stay attached during rotation.
export function createStand(root: HTMLElement, initialYaw: number, update: () => void) {
    const get = (selector: string) => root.querySelector<HTMLElement>(selector)!;
    const small = matchMedia('(max-width:650px)');
    const motion = matchMedia('(prefers-reduced-motion: no-preference)');
    let yaw = initialYaw;
    let targetYaw = yaw;
    let scale = 1;
    let rotation = 0;
    const radians = Math.PI / 180;
    const camera = -16 * radians;
    let d = 3000;
    const stage = get('#stage'),
        world = get('#world'),
        wire = root.querySelector('canvas')!,
        grip = get('#grip');
    const width = 1040,
        height = 850;
    const ctx = wire.getContext('2d');

    ctx?.setTransform(2, 0, 0, 2, width, height);
    const absAngle = () => Math.abs(((((yaw + 180) % 360) + 360) % 360) - 180);
    const back = () => absAngle() > 90;
    const safe = (n: number, a: number, b: number) => Math.max(a, Math.min(n, b));
    function project(x: number, y: number, z: number): [number, number] {
        const t = yaw * radians;
        const X = Math.cos(t) * x + Math.sin(t) * z;
        const Z = -Math.sin(t) * x + Math.cos(t) * z;
        const depth = Z * Math.cos(camera) + y * Math.sin(camera);
        const k = d / (d - depth);
        return [X * k, (y * Math.cos(camera) - Z * Math.sin(camera)) * k];
    }
    function rings() {
        if (!ctx) return;
        ctx.clearRect(-width / 2, -height / 2, width, height);
        const facing = back() ? -1 : 1;
        const pts: [number, number][] = [];
        for (let i = 0; i <= 60; i++) {
            const a = (-130 + (i * 247) / 60) * radians;
            pts.push([-248 - 33.4 * Math.cos(a), facing * 33.4 * Math.sin(a)]);
        }
        const wireGrad = ctx.createLinearGradient(0, -282, 0, -232);
        for (const [offset, c] of [
            [0, '#a69a87'],
            [0.14, '#fcf6e4'],
            [0.31, '#363741'],
            [0.46, '#aeaa9b'],
            [0.69, '#fffbea'],
            [1, '#554e43'],
        ] as const)
            wireGrad.addColorStop(offset, c);
        for (let i = -7; i <= 7; i++) {
            const x = i * 44;
            const [ex, ey] = project(x, ...pts.at(-1)!);
            ctx.fillStyle = '#2d1b10';
            ctx.beginPath();
            ctx.ellipse(ex, ey, Math.max(2, 10 * Math.abs(Math.cos(yaw * radians))), 6.5, 0, 0, Math.PI * 2);
            ctx.fill();
            for (const dx of [-4, 4]) {
                ctx.beginPath();
                const side = Math.abs(absAngle() - 90);
                for (let j = side < 18 ? 0 : facing === 1 ? 6 : 8; j < pts.length; j++) {
                    ctx.lineTo(...project(x + dx, ...pts[j]!));
                }
                ctx.lineCap = 'round';
                ctx.strokeStyle = '#211f1d';
                ctx.lineWidth = 5.4;
                ctx.stroke();
                ctx.save();
                ctx.translate(-0.55, -0.65);
                ctx.strokeStyle = wireGrad;
                ctx.lineWidth = 2.6;
                ctx.stroke();
                ctx.restore();
            }
        }
    }
    function draw() {
        world.style.transform = `scale(${scale}) perspective(${d}px) rotateX(-16deg) rotateY(${yaw}deg)`;
        get('#paper').inert = absAngle() > 73;
        get('.rear').setAttribute('aria-hidden', String(!back()));
        const side = Math.sin(yaw * radians);
        get('.edge.l').hidden = side < 0;
        get('.edge.r').hidden = side > 0;
        rings();
    }
    function size() {
        if (stage.clientWidth === 0) return;
        d = small.matches ? 6000 : 3000;
        const horizontal = small.matches ? stage.clientWidth - 8 : stage.clientWidth - 154;
        scale = Math.min(1.27, horizontal / (small.matches ? 845 : 890), stage.clientHeight / 790);
        update();
        wire.style.width = `${width * scale}px`;
        wire.style.height = `${height * scale}px`;
        grip.style.width = `${scale * 860}px`;
        grip.style.height = `${scale * 670}px`;
        draw();
    }
    function setAngle(target: number) {
        cancelAnimationFrame(rotation);
        targetYaw = target;
        const start = yaw,
            then = performance.now();
        const change = target - start;
        const duration = Math.min(800, 310 + Math.abs(change) * 2.5);
        function step(ts: number) {
            const p = motion.matches ? safe((ts - then) / duration, 0, 1) : 1;
            yaw = start + change * (1 - (1 - p) ** 3);
            draw();
            if (p < 1) rotation = requestAnimationFrame(step);
            else update();
        }
        rotation = requestAnimationFrame(step);
    }
    function face(angle = 0) {
        setAngle(yaw + ((((angle - yaw) % 360) + 540) % 360) - 180);
    }
    let drag: { x: number; angle: number; id: number } | null = null,
        moved = false;
    stage.onpointerdown = (e) => {
        if (!e.isPrimary || e.button !== 0) return;

        moved = false;
        drag = { x: e.clientX, angle: yaw, id: e.pointerId };
    };
    stage.onpointermove = (e) => {
        if (!drag || drag.id !== e.pointerId) return;
        const delta = e.clientX - drag.x;
        if (!moved && Math.abs(delta) < 5) return;
        if (!moved) {
            cancelAnimationFrame(rotation);
            stage.setPointerCapture(e.pointerId);
            moved = true;
            stage.classList.add('pulled');
        }
        yaw = drag.angle + delta / (scale * 3.4);
        targetYaw = yaw;
        draw();
    };
    function release(e: PointerEvent) {
        if (drag?.id !== e.pointerId) return;
        drag = null;
        stage.classList.remove('pulled');
        update();
    }
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);

    new ResizeObserver(size).observe(stage);
    return { face, back, absAngle, moved: () => moved, rotate: (delta: number) => setAngle(targetYaw + delta) };
}

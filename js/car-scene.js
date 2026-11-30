const BODY = 'M150 505C148 470 160 440 190 432C260 420 330 395 410 322C470 276 560 262 640 268C720 274 770 330 815 392C900 405 990 425 1030 452C1052 466 1058 485 1056 505L1056 514L150 514Z';
const PIVOT = '605 505';
const WHEEL_RADIUS = 82;
const START_X = -1180;

function wheel(id, cx) {
  const spokes = 'M0-50v-12M0 50v12M-50 0h-12M50 0h12M-35-35l-8-8M35 35l8 8M35-35l8-8M-35 35l-8 8';
  return `<g id="${id}" transform="translate(${cx} 520)">
    <g class="cs-rot">
      <circle r="82" fill="#101114"/>
      <circle r="52" fill="url(#cs-rim)"/>
      <circle r="14" fill="#6e7075"/>
      <path class="cs-spokes" d="${spokes}" stroke="#7b7d82" stroke-width="5" stroke-linecap="round" fill="none"/>
    </g>
    <circle class="cs-wblur" r="76" fill="url(#cs-wblur)" opacity="0"/>
  </g>`;
}

const MARKUP = `<svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <defs>
    <radialGradient id="cs-bg" cx="50%" cy="38%" r="75%"><stop offset="0" stop-color="#f6f6f4"/><stop offset="1" stop-color="#d3d3cf"/></radialGradient>
    <linearGradient id="cs-floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfcfca"/><stop offset="1" stop-color="#bdbdb7"/></linearGradient>
    <linearGradient id="cs-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.55" stop-color="#e9e9e6"/><stop offset="1" stop-color="#bfc0bb"/></linearGradient>
    <linearGradient id="cs-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a414b"/><stop offset="0.6" stop-color="#171a20"/><stop offset="1" stop-color="#0d0f13"/></linearGradient>
    <linearGradient id="cs-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f4f4f2"/><stop offset="1" stop-color="#8c8e92"/></linearGradient>
    <radialGradient id="cs-shadow"><stop offset="0" stop-color="#000" stop-opacity="0.38"/><stop offset="0.6" stop-color="#000" stop-opacity="0.16"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
    <radialGradient id="cs-wblur"><stop offset="0" stop-color="#8c8e92" stop-opacity="0.9"/><stop offset="1" stop-color="#2a2b2f" stop-opacity="0.9"/></radialGradient>
    <linearGradient id="cs-beam" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0.85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <clipPath id="cs-clip"><path d="${BODY}"/></clipPath>
  </defs>

  <rect x="-300" width="1800" height="800" fill="url(#cs-bg)"/>
  <rect x="-300" y="598" width="1800" height="202" fill="url(#cs-floor)"/>
  <rect x="-300" y="596" width="1800" height="4" fill="#fff" opacity="0.5"/>

  <g id="cs-car" transform="translate(${START_X} 0)">
    <g id="cs-lines" opacity="0">
      <g stroke="#8d8d88" stroke-width="4" stroke-linecap="round" opacity="0.55">
        <line x1="-60" y1="448" x2="140" y2="448"/>
        <line x1="-20" y1="478" x2="140" y2="478"/>
        <line x1="-90" y1="508" x2="140" y2="508"/>
        <line x1="-10" y1="538" x2="140" y2="538"/>
        <line x1="-50" y1="568" x2="140" y2="568"/>
      </g>
    </g>
    <ellipse cx="605" cy="604" rx="520" ry="30" fill="url(#cs-shadow)"/>
    <polygon id="cs-beam" points="1040,452 1260,396 1260,556 1052,494" fill="url(#cs-beam)" opacity="0"/>

    <g id="cs-body">
      <path d="${BODY}" fill="url(#cs-body)"/>
      <g clip-path="url(#cs-clip)">
        <circle cx="330" cy="520" r="98" fill="#16181c"/>
        <circle cx="870" cy="520" r="98" fill="#16181c"/>
        <path d="M150 500C400 478 760 478 1056 498L1056 514L150 514Z" fill="#000" opacity="0.1"/>
      </g>
      <path d="M432 330C486 290 562 280 640 284C706 288 748 334 788 390L452 392Z" fill="url(#cs-glass)"/>
      <path d="M470 340C520 306 580 298 640 300C690 303 724 336 756 376L560 380Z" fill="#fff" opacity="0.07"/>
      <path d="M545 296L548 392" stroke="#0d0f13" stroke-width="5" opacity="0.85"/>
      <path d="M432 330C486 290 562 280 640 284C706 288 748 334 788 390" fill="none" stroke="#f7f7f5" stroke-width="3" opacity="0.7"/>
      <path d="M548 396L548 492M742 396L742 494" stroke="#b5b6b1" stroke-width="2.5" fill="none"/>
      <path d="M200 458C420 442 720 442 1022 474" stroke="#b9bab5" stroke-width="3" fill="none"/>
      <path d="M520 428h40M712 430h40" stroke="#a9aaa5" stroke-width="5" stroke-linecap="round"/>
      <path d="M1000 456C1022 458 1042 466 1050 478L1020 476C1010 470 1002 462 1000 456Z" fill="#eef4ff"/>
      <path d="M1000 456C1022 458 1042 466 1050 478" fill="none" stroke="#9fc2ff" stroke-width="3" opacity="0.8"/>
      <path d="M152 452L194 448" stroke="#d6343a" stroke-width="7" stroke-linecap="round"/>
      <path d="M818 394L838 405" stroke="#b9bab5" stroke-width="3" stroke-linecap="round"/>
    </g>

    ${wheel('cs-wheel-r', 330)}
    ${wheel('cs-wheel-f', 870)}
  </g>
</svg>`;

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function createCarScene() {
  const el = document.createElement('div');
  el.className = 'tv__scene';
  el.innerHTML = MARKUP;
  const svg = el.firstElementChild;
  const $ = (s) => svg.querySelector(s);
  const parts = {
    car: $('#cs-car'),
    body: $('#cs-body'),
    lines: $('#cs-lines'),
    beam: $('#cs-beam'),
    rots: [...svg.querySelectorAll('.cs-rot')],
    spokes: [...svg.querySelectorAll('.cs-spokes')],
    blurs: [...svg.querySelectorAll('.cs-wblur')],
  };

  function set({ x, wheelDeg, pitch, bob, speed, beam }) {
    parts.car.setAttribute('transform', `translate(${x.toFixed(2)} 0)`);
    parts.body.setAttribute('transform', `translate(0 ${bob.toFixed(2)}) rotate(${pitch.toFixed(3)} ${PIVOT})`);
    const rot = `rotate(${wheelDeg.toFixed(1)})`;
    parts.rots.forEach((r) => r.setAttribute('transform', rot));
    parts.spokes.forEach((s) => s.setAttribute('opacity', (1 - 0.9 * Math.min(1, speed * 1.6)).toFixed(2)));
    parts.blurs.forEach((b) => b.setAttribute('opacity', (0.6 * Math.min(1, speed * 1.8)).toFixed(2)));
    parts.lines.setAttribute('opacity', Math.min(1, speed * 1.4).toFixed(2));
    parts.lines.setAttribute('transform', `translate(140 0) scale(${(0.2 + speed * 0.8).toFixed(2)} 1) translate(-140 0)`);
    parts.beam.setAttribute('opacity', beam.toFixed(2));
  }

  /* The car rolls in from off-screen left, decelerating to a stop. Wheel angle follows the
     distance travelled (so the tyres never slip), the nose dips while braking, then the
     suspension settles. The returned promise resolves once the car has come to rest. */
  function driveIn({ delay = 300, duration = 2200, reduceMotion = false } = {}) {
    const rest = { x: 0, wheelDeg: (-START_X / WHEEL_RADIUS) * (180 / Math.PI), pitch: 0, bob: 0, speed: 0, beam: 0 };
    let raf = 0;
    let stopped = false;
    let resolveDone;
    const done = new Promise((r) => { resolveDone = r; });

    if (reduceMotion) {
      set(rest);
      resolveDone();
      return { done, stop() {} };
    }

    const start = performance.now() + delay;
    let finished = false;
    set({ ...rest, x: START_X, wheelDeg: 0, speed: 1 });

    function frame(now) {
      if (stopped) return;
      raf = requestAnimationFrame(frame);
      const elapsed = now - start;
      if (elapsed < 0) return;
      const p = Math.min(1, elapsed / duration);
      const eased = 1 - (1 - p) ** 3;
      const x = START_X * (1 - eased);
      const speed = (1 - p) ** 2;
      const wheelDeg = ((x - START_X) / WHEEL_RADIUS) * (180 / Math.PI);

      let pitch;
      let bob;
      let beam;
      if (p < 1) {
        pitch = 1.3 * smooth(0.15, 0.8, p);
        bob = Math.sin(x * 0.045) * 1.4 * speed;
        beam = 0.6 * smooth(0, 0.12, p);
      } else {
        const tau = (elapsed - duration) / 1000;
        pitch = 1.3 * Math.exp(-5.5 * tau) * Math.cos(13 * tau);
        bob = Math.sin(now / 240) * 0.5;
        beam = 0.6 * Math.exp(-1.4 * tau);
        if (!finished && tau > 0.45) { finished = true; resolveDone(); }
      }
      set({ x, wheelDeg: p < 1 ? wheelDeg : rest.wheelDeg, pitch, bob, speed: p < 1 ? speed : 0, beam });
    }
    raf = requestAnimationFrame(frame);

    return {
      done,
      stop() { stopped = true; cancelAnimationFrame(raf); },
    };
  }

  return { el, driveIn };
}

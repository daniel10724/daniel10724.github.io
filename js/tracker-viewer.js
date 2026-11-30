import { h } from './util.js';
import { icon } from './icons.js';
import { fromB64, decryptBytes, gunzip } from './crypto.js';
import { createCarScene } from './car-scene.js';

const MIN_INTRO_MS = 1600;
const ZOOM_MS = 1500;
const ZOOM_ORIGIN = '51% 42%';

/* Controls that write, import, export or save in the tracker page. Everything the
   viewer needs (filters, galleries, 3D models, documents, theme) is left alone. */
const WRITE_ACTS = [
  'new', 'edit', 'delete', 'reset', 'export', 'json-export', 'json-import',
  'studio-close', 'studio-tab', 'expand', 'pick-files', 'pick-models', 'pick-docs',
  'auto-arrange', 'auto-group', 'img-cover', 'img-left', 'img-right', 'img-del',
  'model-rm', 'file-rm', 'cad-attach', 'add-update', 'file-chip', 'file-relink',
  'file-unlink', 'embed-pick', 'embed-rm', 'tag-add', 'tag-sug-all', 'tag-sug-clear',
  'tag-rm', 'metric-add', 'metric-rm', 'log-add', 'log-rm', 'set-depth', 'set-status', 'set-layout',
];

const PATCH_SCRIPT = `(function(){
var WRITE=${JSON.stringify(Object.fromEntries(WRITE_ACTS.map((a) => [a, 1])))};
try{Object.defineProperty(window,'indexedDB',{configurable:true,value:{open:function(){throw new DOMException('This copy is view-only','SecurityError');}}});}catch(e){}
try{window.showOpenFilePicker=undefined;window.showSaveFilePicker=undefined;window.showDirectoryPicker=undefined;}catch(e){}
document.addEventListener('click',function(e){var el=e.target&&e.target.closest?e.target.closest('[data-act]'):null;if(el&&WRITE[el.getAttribute('data-act')]){e.preventDefault();e.stopImmediatePropagation();}},true);
['drop','paste','cut'].forEach(function(n){window.addEventListener(n,function(e){e.preventDefault();e.stopImmediatePropagation();},true);});
function tidy(){
document.querySelectorAll('[contenteditable]').forEach(function(n){n.removeAttribute('contenteditable');});
document.querySelectorAll('.toast').forEach(function(t){if(/storage is unavailable/i.test(t.textContent))t.remove();});
var bar=document.querySelector('.tb-in');
if(bar&&!bar.querySelector('.ro-badge')){var b=document.createElement('span');b.className='ro-badge';b.textContent='View only';var sp=bar.querySelector('.spacer');bar.insertBefore(b,sp?sp.nextSibling:null);}
}
new MutationObserver(tidy).observe(document,{childList:true,subtree:true});
})();`;

const HIDDEN_ACTS = ['new', 'edit', 'delete', 'reset', 'export', 'json-export', 'json-import', 'file-chip', 'file-relink', 'file-unlink', 'cad-attach'];

const PATCH_STYLE = `${HIDDEN_ACTS.map((a) => `[data-act="${a}"]`).join(',')},#file-chip,#m-unlink{display:none!important}
.menu hr{display:none!important}
[contenteditable],[data-site]{pointer-events:none!important;box-shadow:none!important}
.ro-badge{margin-left:10px;padding:4px 10px;border-radius:999px;font:600 11px/1 system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;white-space:nowrap;color:var(--accent,#7c9cff);background:color-mix(in srgb,var(--accent,#7c9cff) 14%,transparent);border:1px solid color-mix(in srgb,var(--accent,#7c9cff) 32%,transparent)}`;

const PATCH = `<script>${PATCH_SCRIPT.replace(/<\/script/gi, '<\\/script')}</script><style>${PATCH_STYLE}</style>`;

function buildViewOnlyBlob(bytes) {
  const probe = new TextDecoder().decode(bytes.subarray(0, 4096));
  const idx = probe.indexOf('<head>');
  const patch = new TextEncoder().encode(PATCH);
  if (idx < 0) return new Blob([patch, bytes], { type: 'text/html' });
  const cut = new TextEncoder().encode(probe.slice(0, idx + 6)).length;
  return new Blob([bytes.subarray(0, cut), patch, bytes.subarray(cut)], { type: 'text/html' });
}

async function download(url, signal, onProgress) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`The tracker file could not be downloaded (${res.status}).`);
  const total = Number(res.headers.get('Content-Length')) || 0;
  if (!res.body) return new Uint8Array(await res.arrayBuffer());
  const reader = res.body.getReader();
  const chunks = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    onProgress(got, total);
  }
  const out = new Uint8Array(got);
  let offset = 0;
  for (const c of chunks) { out.set(c, offset); offset += c.length; }
  return out;
}

const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
const nextPaint = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - ((-2 * p + 2) ** 3) / 2);

async function waitForRender(frame, timeout) {
  const start = performance.now();
  while (performance.now() - start < timeout) {
    try {
      const view = frame.contentDocument?.querySelector('#view');
      if (view && view.children.length) return;
    } catch { return; }
    await sleep(100);
  }
}

export function openEmbeddedTracker({ intern, keyB64 }) {
  const t = intern.tracker;
  const controller = new AbortController();
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let blobUrl = null;
  let closed = false;
  const startedAt = performance.now();

  const label = h('div', { class: 'tv__company' }, intern.company);
  const text = h('div', { class: 'tv__text', 'aria-live': 'polite' }, 'Connecting...');
  const fill = h('span');
  const status = h('div', { class: 'tv__status' }, label, text, h('div', { class: 'tv__bar' }, fill));
  const scene = t.intro ? null : createCarScene();
  let drive = null;
  const card = h('figure', { class: 'tv__card' },
    scene ? scene.el : h('img', { src: t.intro, alt: '', draggable: 'false' }),
    h('span', { class: 'tv__glint' }));
  card.style.transformOrigin = ZOOM_ORIGIN;
  const stage = h('div', { class: 'tv__stage' }, card);
  const bg = h('div', { class: 'tv__bg' });
  const intro = h('div', { class: 'tv__intro' }, bg, stage, status);
  const frame = h('iframe', { class: 'tv__frame', title: `${intern.company} project tracker (view only)`, allow: 'fullscreen' });
  const back = h('button', { type: 'button', class: 'pill tv__back', onclick: () => close() }, icon('arrow-left'), 'Back to portfolio');
  const root = h('div', { class: 'tv', role: 'dialog', 'aria-modal': 'true', 'aria-label': `${intern.company} project tracker` }, frame, intro, back);

  function setProgress(p, message) {
    fill.style.transform = `scaleX(${Math.min(1, Math.max(0, p))})`;
    if (message) text.textContent = message;
  }

  function close() {
    if (closed) return;
    closed = true;
    drive?.stop();
    controller.abort();
    document.removeEventListener('keydown', onKey);
    root.remove();
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    document.body.style.overflow = '';
  }

  function onKey(e) {
    if (e.key === 'Escape') close();
  }

  function fail(message) {
    status.classList.add('is-error');
    label.textContent = 'Could not open the tracker';
    text.textContent = message;
    fill.parentElement.hidden = true;
  }

  function reveal() {
    status.style.opacity = '0';
    if (reduceMotion) {
      intro.style.transition = 'opacity .4s ease';
      intro.style.opacity = '0';
      return sleep(420);
    }
    const rect = card.getBoundingClientRect();
    const target = Math.max(innerWidth / (rect.width * 0.2), innerHeight / (rect.height * 0.13));
    const lnTarget = Math.log(target);
    return new Promise((resolve) => {
      const t0 = performance.now();
      function step(now) {
        const p = Math.min(1, (now - t0) / ZOOM_MS);
        card.style.transform = `scale(${Math.exp(lnTarget * ease(p))})`;
        const f = Math.min(1, Math.max(0, (p - 0.68) / 0.32));
        const smooth = f * f * (3 - 2 * f);
        intro.style.opacity = String(1 - smooth);
        bg.style.opacity = String(1 - Math.min(1, p * 1.6));
        frame.style.opacity = String(smooth);
        frame.style.transform = `scale(${1.06 - 0.06 * smooth})`;
        if (p < 1 && !closed) requestAnimationFrame(step);
        else resolve();
      }
      requestAnimationFrame(step);
    });
  }

  async function run() {
    try {
      const encrypted = await download(t.file, controller.signal, (got, total) => {
        const p = total ? got / total : 0.4;
        setProgress(p * 0.78, total ? `Downloading ${mb(got)} of ${mb(total)}` : `Downloading ${mb(got)}`);
      });
      setProgress(0.8, 'Decrypting');
      await nextPaint();
      let bytes = await decryptBytes(encrypted, fromB64(keyB64));
      if (t.gz) {
        setProgress(0.88, 'Unpacking');
        await nextPaint();
        bytes = await gunzip(bytes);
      }
      setProgress(0.94, 'Starting the tracker');
      await nextPaint();
      blobUrl = URL.createObjectURL(buildViewOnlyBlob(bytes));
      await new Promise((resolve) => {
        frame.addEventListener('load', resolve, { once: true });
        frame.src = blobUrl;
      });
      await waitForRender(frame, 6000);
      setProgress(1, 'Ready');
      if (drive) {
        await drive.done;
        await sleep(150);
      } else {
        await sleep(Math.max(0, MIN_INTRO_MS - (performance.now() - startedAt)));
      }
      if (closed) return;
      await reveal();
      drive?.stop();
      if (closed) return;
      intro.remove();
      frame.style.cssText = '';
      frame.classList.add('is-live');
      back.classList.add('is-live');
      frame.focus();
    } catch (err) {
      if (closed || err.name === 'AbortError') return;
      console.error(err);
      fail(err.message || 'Something went wrong while loading the tracker.');
    }
  }

  document.addEventListener('keydown', onKey);
  document.body.style.overflow = 'hidden';
  document.body.append(root);
  back.focus();
  drive = scene ? scene.driveIn({ reduceMotion }) : null;
  run();
  return { close };
}

import { h, append, clear, initials, safeHref, richText, toast, ext } from './util.js';
import { icon } from './icons.js';
import { state, load, subscribe, setEditing, getProject, coverOf } from './store.js';
import { openModal, openLightbox } from './ui.js';
import { unlockText } from './crypto.js';
import { openEmbeddedTracker } from './tracker-viewer.js';
import { trimmedLogo } from './logo.js';
import * as editor from './editor.js';

let viewer = null;
let navCleanup = null;
let revealObserver = null;
let lastRouteKey = null;

function parseRoute() {
  if (/^#\/about\/?(?:[?#]|$)/.test(location.hash)) return { name: 'about' };
  const m = location.hash.match(/^#\/project\/([^/?#]+)/);
  return m ? { name: 'project', id: decodeURIComponent(m[1]) } : { name: 'home' };
}

function scrollToId(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function copyText(text) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  const ta = h('textarea', { style: { position: 'fixed', opacity: 0 } });
  ta.value = text;
  document.body.append(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
  return Promise.resolve();
}

function reveal(el) {
  el.classList.add('reveal');
  revealObserver?.observe(el);
  return el;
}

function panel(cls, id, ...children) {
  return h('section', { class: `panel ${cls}`, id }, children);
}

/* ---------- Shared pieces ---------- */

function linkList(links) {
  const nav = h('div', { class: 'linklist' });
  (links || []).forEach((l, i) => {
    if (i) nav.append(h('span', { class: 'sep' }, '/'));
    nav.append(h('a', { href: safeHref(l.url), target: '_blank', rel: 'noopener noreferrer' }, l.label || l.url));
  });
  return nav;
}

function editPill(label, onclick) {
  return h('button', { type: 'button', class: 'pill pill--sm edit-only', onclick }, icon('edit'), label);
}

function brandMark(internship) {
  if (!internship.logo) return internship.company;
  const img = h('img', { src: internship.logo, alt: internship.company, style: { visibility: 'hidden' } });
  const show = (src) => { if (src !== internship.logo) img.src = src; img.style.visibility = ''; };
  trimmedLogo(internship.logo).then(show);
  setTimeout(() => show(internship.logo), 2500);
  return img;
}

/* ---------- Home ---------- */

function heroPanel(profile, hasProjects) {
  const copyBtn = h('button', { type: 'button', class: 'pill pill--sm' }, 'Copy');
  copyBtn.addEventListener('click', async () => {
    await copyText(profile.email);
    copyBtn.textContent = 'Copied';
    setTimeout(() => (copyBtn.textContent = 'Copy'), 1600);
  });

  const topbar = h(
    'header',
    { class: 'topbar' },
    h('div', { class: 'topbar__left' },
      profile.email ? [h('a', { class: 'mail-link', href: `mailto:${profile.email}` }, profile.email), copyBtn] : null,
      profile.cv ? h('a', { class: 'pill pill--sm', href: safeHref(profile.cv), target: '_blank', rel: 'noopener' }, 'CV') : null,
      editPill('Edit profile', () => editor.editProfile())),
    h('nav', { class: 'topbar__right', 'aria-label': 'Social links' }, linkList(profile.links)),
  );

  const avatar = profile.avatar
    ? h('img', { class: 'avatar', src: profile.avatar, alt: profile.name })
    : h('div', { class: 'avatar', 'aria-hidden': 'true' }, initials(profile.name));

  const sub = [profile.role, profile.location].filter(Boolean).join('  /  ');

  return panel(
    'panel--hero', 'top',
    topbar,
    h('div', { class: 'hero__body' },
      h('div', { class: 'avatar-wrap' }, avatar, h('span', { class: 'tag-float' }, profile.name)),
      h('h1', { class: 'headline' }, profile.headline),
      sub ? h('p', { class: 'hero__sub' }, sub) : null,
      h('div', { class: 'hero__cta' },
        h('button', { type: 'button', class: 'pill pill--dark', onclick: () => scrollToId(hasProjects ? 'work' : 'contact') },
          hasProjects ? 'Latest Projects' : 'Get in touch', icon('arrow-ur')))),
  );
}

function wordmarksPanel(internships) {
  const seen = new Set();
  const items = internships.filter((i) => i.company && !seen.has(i.company.toLowerCase()) && seen.add(i.company.toLowerCase()));
  if (!items.length) return null;
  return panel('panel--light', null,
    h('div', { class: 'wordmarks' }, items.map((i) => h('span', { class: 'wordmark' }, brandMark(i)))));
}

/* items: { id, label } scroll to a section on this page, { label, href } switch page, 'sep' for a divider.
   tracked: [elementId, itemId] pairs in document order, used to highlight the section in view. */
function sectionNav(items, tracked) {
  const scrollItems = items.filter((it) => it !== 'sep' && !it.href);
  let lock = null;

  const nav = h('nav', { class: 'sectionnav', 'aria-label': 'Sections' },
    items.map((it) => {
      if (it === 'sep') return h('span', { class: 'sectionnav__sep', 'aria-hidden': 'true' });
      return h('button', {
        type: 'button',
        class: it.href ? 'sectionnav__page' : '',
        dataset: { target: it.id || '' },
        onclick: () => {
          if (it.href) { location.hash = it.href; return; }
          lock = { id: it.id, until: performance.now() + 1100 };
          update();
          if (it.id === 'top') window.scrollTo({ top: 0, behavior: 'smooth' });
          else scrollToId(it.id);
        },
      }, it.label);
    }));
  const buttons = [...nav.querySelectorAll('button')];

  function update() {
    const known = new Set(scrollItems.map((it) => it.id));
    let current = scrollItems[0].id;
    for (const [elId, target] of tracked) {
      const el = document.getElementById(elId);
      if (el && known.has(target) && el.getBoundingClientRect().top <= innerHeight * 0.25) current = target;
    }
    const doc = document.documentElement;
    if (doc.scrollHeight > innerHeight + 200 && innerHeight + scrollY >= doc.scrollHeight - 4) current = scrollItems[scrollItems.length - 1].id;
    if (lock && performance.now() < lock.until) current = lock.id;
    buttons.forEach((b) => b.classList.toggle('is-active', !!b.dataset.target && b.dataset.target === current));
  }
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  navCleanup = () => {
    window.removeEventListener('scroll', update);
    window.removeEventListener('resize', update);
  };
  requestAnimationFrame(() => requestAnimationFrame(update));
  return nav;
}

function aboutPanel(profile) {
  const focus = profile.focus || [];
  return panel('', 'focus',
    reveal(h('p', { class: 'statement' }, profile.intro)),
    focus.length ? reveal(h('div', { class: 'label-line' }, h('span', { class: 'tag-float' }, 'Focus'))) : null,
    focus.length
      ? reveal(h('div', { class: 'focus-grid' }, focus.map((f) =>
        h('div', { class: 'focus-item' },
          h('div', { class: 'focus-item__icon' }, icon(f.icon)),
          h('h4', null, f.title),
          h('p', null, f.text)))))
      : null);
}

function projectCard(p) {
  const cover = coverOf(p);
  const media = p.media || [];
  const counts = [
    ['image', media.filter((m) => m.type === 'image').length],
    ['video', media.filter((m) => m.type !== 'image').length],
    ['cube', (p.models || []).length],
    ['file', (p.documents || []).length],
  ].filter(([, n]) => n);

  return reveal(h('article', { class: 'project-card' },
    h('div', { class: 'project-card__cover' },
      cover ? h('img', { src: cover, alt: '', loading: 'lazy' }) : icon((p.models || []).length ? 'cube' : 'image'),
      h('div', { class: 'project-card__badges' }, counts.map(([ic, n]) => h('span', { class: 'badge' }, icon(ic), n)))),
    h('div', { class: 'project-card__body' },
      h('div', { class: 'project-card__head' },
        h('h3', null, h('a', { class: 'project-card__link', href: `#/project/${encodeURIComponent(p.id)}` }, p.title)),
        p.year ? h('span', { class: 'project-card__year' }, p.year) : null),
      p.summary ? h('p', null, p.summary) : null,
      (p.tags || []).length ? h('div', { class: 'tags' }, p.tags.slice(0, 4).map((t) => h('span', { class: 'tag' }, t))) : null),
    h('div', { class: 'card-tools' },
      h('button', { type: 'button', class: 'iconbtn iconbtn--sm', title: 'Move earlier', onclick: () => editor.moveProject(p.id, -1) }, icon('left')),
      h('button', { type: 'button', class: 'iconbtn iconbtn--sm', title: 'Move later', onclick: () => editor.moveProject(p.id, 1) }, icon('right')),
      h('button', { type: 'button', class: 'iconbtn iconbtn--sm', title: 'Edit project', onclick: () => editor.editProject(p.id) }, icon('edit')))));
}

function workPanel(projects) {
  return panel('panel--mid', 'work',
    reveal(h('h2', { class: 'section-title' }, 'Selected work')),
    reveal(h('p', { class: 'section-sub' }, 'Projects with photos, video, documentation and interactive 3D models.')),
    h('div', { style: { height: '36px' } }),
    h('div', { class: 'project-grid' },
      projects.map(projectCard),
      h('button', { type: 'button', class: 'add-card edit-only', onclick: () => editor.editProject(null) }, icon('plus'), 'Add project')),
    projects.length ? null : h('p', { class: 'empty' }, 'No projects yet. Turn on Edit mode to add your first one.'));
}

function internshipRow(i) {
  const t = i.tracker;
  const action = t
    ? h('button', { type: 'button', class: 'pill pill--dark', onclick: () => openTracker(i) },
      icon(t.url ? 'link' : 'lock'), t.label || 'Project tracker')
    : null;

  return reveal(h('article', { class: 'exp-row' },
    h('div', null,
      h('div', { class: 'exp-row__top' },
        h('h3', null, i.company),
        i.period ? h('span', { class: 'exp-row__period' }, i.period) : null),
      i.role ? h('div', { class: 'exp-row__role' }, i.role) : null,
      i.summary ? h('p', null, i.summary) : null),
    h('div', { class: 'exp-row__actions' }, action, editPill('Edit', () => editor.editInternship(i.id)))));
}

function experiencePanel(internships) {
  return panel('', 'experience',
    reveal(h('h2', { class: 'section-title' }, 'Internships & experience')),
    internships.some((i) => i.tracker)
      ? reveal(h('p', { class: 'section-sub' }, 'Roles with a project tracker link to it below. Protected trackers need a password.'))
      : null,
    h('div', { style: { height: '36px' } }),
    h('div', { class: 'exp-list' },
      internships.map(internshipRow),
      h('button', { type: 'button', class: 'add-card edit-only', style: { minHeight: '96px' }, onclick: () => editor.editInternship(null) }, icon('plus'), 'Add internship')),
    internships.length ? null : h('p', { class: 'empty' }, 'No internships added yet.'));
}

function contactPanel(profile) {
  const firstLink = (profile.links || [])[0];
  return panel('panel--light', 'contact',
    reveal(h('div', { class: 'cta' },
      h('div', { class: 'cta__icon' }, icon('chat')),
      h('h2', { class: 'section-title' }, 'Have a project or role in mind?'),
      h('p', { class: 'section-sub', style: { marginTop: 0 } }, 'Tell me what you are building. I would like to hear about it.'),
      h('div', { class: 'cta__actions' },
        profile.email ? h('a', { class: 'pill pill--dark', href: `mailto:${profile.email}` }, icon('mail'), 'Email me') : null,
        firstLink ? h('a', { class: 'pill', style: { padding: '12px 24px', fontSize: '14px' }, href: safeHref(firstLink.url), target: '_blank', rel: 'noopener noreferrer' }, firstLink.label) : null))));
}

function footer(profile) {
  return h('footer', { class: 'footer' },
    h('span', null, `\u00A9 ${new Date().getFullYear()} ${profile.name}`),
    h('a', { href: '#/', onclick: (e) => { e.preventDefault(); if (parseRoute().name === 'project') location.hash = '#/'; else window.scrollTo({ top: 0, behavior: 'smooth' }); } }, 'Back to top'));
}

function renderHome(shell) {
  const { profile, projects, internships } = state.site;
  document.title = `${profile.name} - ${profile.role}`;
  shell.classList.add('shell--home');
  append(shell, [
    sectionNav(
      [
        { id: 'top', label: 'Home' },
        { id: 'work', label: 'Work' },
        { id: 'experience', label: 'Experience' },
        { id: 'contact', label: 'Contact' },
        'sep',
        { label: 'About me', href: '#/about' },
      ],
      [['top', 'top'], ['work', 'work'], ['experience', 'experience'], ['contact', 'contact']]),
    heroPanel(profile, projects.length > 0),
    wordmarksPanel(internships),
    aboutPanel(profile),
    workPanel(projects),
    experiencePanel(internships),
    contactPanel(profile),
    footer(profile),
  ]);
}

/* ---------- About page (personal, not technical) ---------- */

function renderAbout(shell) {
  const { profile, about } = state.site;
  document.title = `About - ${profile.name}`;
  shell.classList.add('shell--home');

  const bio = (about.bio || '').trim();
  const facts = (about.facts || []).filter((f) => f.label && f.value);
  const hobbies = (about.hobbies || []).filter((x) => x.title);
  const photos = (about.photos || []).filter((p) => p.src).map((p) => ({ type: 'image', src: p.src, caption: p.caption || '' }));
  const hasStory = bio || facts.length;
  const empty = !hasStory && !hobbies.length && !photos.length;
  const portrait = about.portrait || profile.avatar;
  const first = (profile.name || '').split(' ')[0];

  const avatar = profile.avatar
    ? h('img', { class: 'avatar', src: profile.avatar, alt: profile.name })
    : h('div', { class: 'avatar', 'aria-hidden': 'true' }, initials(profile.name));

  const navItems = [{ label: 'Portfolio', href: '#/' }, 'sep', { id: 'top', label: 'About me' }];
  if (hobbies.length) navItems.push({ id: 'hobbies', label: 'Hobbies' });
  if (photos.length) navItems.push({ id: 'photos', label: 'Photos' });

  append(shell, [
    sectionNav(navItems, [['top', 'top'], ['hobbies', 'hobbies'], ['photos', 'photos']]),

    panel('panel--hero', 'top',
      h('header', { class: 'topbar' },
        h('div', { class: 'topbar__left' },
          h('a', { class: 'pill pill--sm', href: '#/' }, icon('arrow-left'), 'Portfolio'),
          editPill('Edit about page', () => editor.editAbout())),
        h('nav', { class: 'topbar__right', 'aria-label': 'Social links' }, linkList(profile.links))),
      h('div', { class: 'hero__body' },
        h('div', { class: 'avatar-wrap' }, avatar, h('span', { class: 'tag-float' }, 'About me')),
        h('h1', { class: 'headline' }, about.headline || 'Beyond the engineering.'),
        profile.location ? h('p', { class: 'hero__sub' }, profile.location) : null)),

    empty
      ? panel('', 'story',
        h('p', { class: 'empty' }, state.canEdit
          ? 'Nothing here yet. Use "Edit about page" to add your story, hobbies and photos.'
          : 'Nothing here yet. Check back soon.'))
      : null,

    hasStory
      ? panel('', 'story',
        reveal(h('div', { class: 'about-grid' },
          h('div', { class: 'about-photo' }, portrait ? h('img', { src: portrait, alt: profile.name, loading: 'lazy' }) : initials(profile.name)),
          h('div', { class: 'about-copy' },
            h('span', { class: 'tag-float' }, 'My story'),
            h('h2', null, `Hi, I'm ${first}.`),
            bio ? richText(bio) : null,
            facts.length ? h('dl', { class: 'facts-list' }, facts.map((f) => h('div', null, h('dt', null, f.label), h('dd', null, f.value)))) : null,
            profile.email
              ? h('div', { class: 'about-actions' }, h('a', { class: 'pill pill--dark', href: `mailto:${profile.email}` }, icon('mail'), 'Say hello'))
              : null))))
      : null,

    hobbies.length
      ? panel('', 'hobbies',
        reveal(h('div', { class: 'label-line', style: { marginTop: 0 } }, h('span', { class: 'tag-float' }, 'Outside of work'))),
        reveal(h('div', { class: 'focus-grid' }, hobbies.map((x) =>
          h('div', { class: 'focus-item' },
            h('div', { class: 'focus-item__icon' }, icon(x.icon)),
            h('h4', null, x.title),
            x.text ? h('p', null, x.text) : null)))))
      : null,

    photos.length
      ? panel('panel--mid', 'photos',
        reveal(h('div', { class: 'label-line', style: { marginTop: 0 } }, h('span', { class: 'tag-float' }, 'Snapshots'))),
        reveal(h('div', { class: 'gallery' }, photos.map((m, i) => galleryItem(m, photos, i)))))
      : null,

    footer(profile),
  ]);
}

/* ---------- Project page ---------- */

function youtubeThumb(src) {
  const m = src.match(/youtube(?:-nocookie)?\.com\/embed\/([\w-]+)/);
  return m ? `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg` : '';
}

function galleryItem(item, items, i) {
  let inner;
  if (item.type === 'image') {
    inner = h('img', { src: item.src, alt: item.caption || '', loading: 'lazy' });
  } else if (item.type === 'video') {
    inner = [h('video', { src: `${item.src}#t=0.1`, preload: 'metadata', muted: true, playsinline: true }), h('span', { class: 'play' }, h('span', null, icon('play')))];
  } else {
    const thumb = youtubeThumb(item.src);
    inner = [thumb ? h('img', { src: thumb, alt: '', loading: 'lazy' }) : null, h('span', { class: 'play' }, h('span', null, icon('play')))];
  }
  return h('button', { type: 'button', class: 'gallery__item', 'aria-label': item.caption || `Open ${item.type}`, onclick: () => openLightbox(items, i) },
    inner, item.caption ? h('span', { class: 'gallery__cap' }, item.caption) : null);
}

function docRow(d) {
  const e = ext(d.src);
  return h('a', { class: 'doc-row', href: safeHref(d.src), target: '_blank', rel: 'noopener' },
    h('span', { class: 'doc-row__icon' }, icon('file')),
    h('span', { class: 'doc-row__text' }, h('div', { class: 'doc-row__name' }, d.title || d.src.split('/').pop()), h('div', { class: 'doc-row__ext' }, e || 'file')),
    icon(e === 'pdf' ? 'arrow-ur' : 'download'));
}

async function mountViewer(host, models) {
  const { MeshViewer } = await import('./viewer.js');
  if (!host.isConnected) return;
  viewer = new MeshViewer(models);
  host.append(viewer.el);
}

function renderProject(shell, p) {
  const { profile, projects } = state.site;
  document.title = `${p.title} - ${profile.name}`;

  const meta = [['Year', p.year], ['Role', p.role], ['Context', p.org]].filter(([, v]) => v);
  shell.append(
    panel('panel--hero', null,
      h('div', { class: 'back-row' },
        h('a', { class: 'pill', href: '#/' }, icon('arrow-left'), 'All projects'),
        h('div', { class: 'back-row__right' }, editPill('Edit project', () => editor.editProject(p.id)))),
      h('div', { class: 'project-hero' },
        h('h1', null, p.title),
        p.summary ? h('p', { class: 'lead' }, p.summary) : null,
        (p.tags || []).length ? h('div', { class: 'tags', style: { marginTop: '20px' } }, p.tags.map((t) => h('span', { class: 'tag' }, t))) : null,
        meta.length ? h('dl', { class: 'meta-grid' }, meta.map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v)))) : null)),
  );

  if ((p.models || []).length) {
    const host = h('div');
    shell.append(panel('panel--light', 'model',
      h('div', { class: 'panel-head' }, h('div', null, h('h2', null, 'Interactive 3D model'), h('p', null, 'Inspect the mesh: switch shading, slice a section, and measure the bounding size.'))),
      host));
    mountViewer(host, p.models).catch((err) => {
      console.error(err);
      host.append(h('p', { class: 'empty' }, 'The 3D viewer could not start in this browser (WebGL required).'));
    });
  }

  const media = p.media || [];
  if (media.length) {
    shell.append(panel('', 'gallery',
      reveal(h('div', { class: 'panel-head' }, h('h2', null, 'Gallery'), h('p', null, `${media.length} item${media.length > 1 ? 's' : ''}`))),
      reveal(h('div', { class: 'gallery' }, media.map((m, i) => galleryItem(m, media, i))))));
  }

  const docs = p.documents || [];
  const links = p.links || [];
  if (p.description || docs.length || links.length) {
    shell.append(panel('panel--mid', 'details',
      h('div', { class: 'details-grid' },
        reveal(h('div', null, h('div', { class: 'panel-head' }, h('h2', null, 'Overview')), p.description ? richText(p.description) : h('p', { class: 'empty', style: { textAlign: 'left', padding: 0 } }, 'No description yet.'))),
        reveal(h('div', null,
          docs.length ? [h('div', { class: 'panel-head' }, h('h2', null, 'Documents')), h('div', { class: 'doc-list' }, docs.map(docRow))] : null,
          links.length ? h('div', { class: 'link-pills' }, links.map((l) => h('a', { class: 'pill', href: safeHref(l.url), target: '_blank', rel: 'noopener noreferrer' }, icon('link'), l.label || l.url))) : null)))));
  }

  const idx = projects.findIndex((x) => x.id === p.id);
  const next = projects.length > 1 ? projects[(idx + 1) % projects.length] : null;
  shell.append(
    panel('panel--light', null,
      reveal(h('div', { class: 'next-project' },
        h('a', { class: 'pill', href: '#/' }, icon('arrow-left'), 'All projects'),
        next ? h('a', { class: 'pill pill--dark', href: `#/project/${encodeURIComponent(next.id)}` }, `Next: ${next.title}`, icon('arrow-right')) : null))),
    footer(profile),
  );
}

function renderNotFound(shell) {
  document.title = 'Project not found';
  shell.append(panel('panel--hero', null,
    h('div', { class: 'hero__body' },
      h('h1', { class: 'headline' }, 'Project not found'),
      h('div', { class: 'hero__cta' }, h('a', { class: 'pill pill--dark', href: '#/' }, icon('arrow-left'), 'Back home')))));
}

/* ---------- Protected trackers ---------- */

function trackerCacheKey(t) {
  return `pf-tracker:${t.locked.ct.slice(0, 24)}`;
}

function openTracker(intern) {
  const t = intern.tracker;
  if (t.url) {
    window.open(safeHref(t.url), '_blank', 'noopener,noreferrer');
    return;
  }
  const cached = sessionStorage.getItem(trackerCacheKey(t));
  if (cached) {
    if (t.file) openEmbeddedTracker({ intern, keyB64: cached });
    else window.open(cached, '_blank', 'noopener,noreferrer');
    return;
  }

  const input = h('input', { type: 'password', autocomplete: 'off', placeholder: 'Password', 'aria-label': 'Password', required: true });
  const error = h('div', { class: 'error-text', role: 'alert' });
  const submit = h('button', { type: 'submit', class: 'pill pill--dark' }, icon('unlock'), 'Unlock');
  const form = h('form', { style: { display: 'flex', flexDirection: 'column', gap: '12px', width: '100%' } },
    input, t.hint ? h('div', { class: 'hint', style: { fontSize: '12px', color: 'var(--muted)' } }, `Hint: ${t.hint}`) : null, error, submit);

  const modal = openModal({
    title: '',
    size: 'modal--sm',
    body: h('div', { class: 'modal-center', style: { display: 'flex', flexDirection: 'column', gap: '14px', padding: '0 4px 8px' } },
      h('div', { class: 'cta__icon', style: { width: '64px', height: '64px', fontSize: '26px' } }, icon('lock')),
      h('h2', { style: { fontSize: '22px', fontWeight: 600, letterSpacing: '-0.02em' } }, 'Protected tracker'),
      h('p', { style: { color: 'var(--muted)', fontSize: '14px' } }, `${intern.company} - ${t.label || 'Project tracker'}. Enter the password to continue.`),
      form),
  });
  modal.el.setAttribute('aria-label', 'Protected tracker');
  modal.el.querySelector('.modal__head').style.paddingBottom = '0';

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    error.textContent = '';
    submit.disabled = true;
    submit.lastChild.textContent = 'Unlocking...';
    try {
      const secret = await unlockText(t.locked, input.value);
      if (t.file) {
        sessionStorage.setItem(trackerCacheKey(t), secret);
        modal.close();
        openEmbeddedTracker({ intern, keyB64: secret });
        return;
      }
      const url = safeHref(secret);
      if (url === '#') throw new Error('The stored link is not a valid web address.');
      sessionStorage.setItem(trackerCacheKey(t), url);
      clear(modal.bodyEl).append(h('div', { class: 'modal-center', style: { display: 'flex', flexDirection: 'column', gap: '14px', alignItems: 'center', textAlign: 'center' } },
        h('div', { class: 'cta__icon', style: { width: '64px', height: '64px', fontSize: '26px' } }, icon('check')),
        h('h2', { style: { fontSize: '22px', fontWeight: 600 } }, 'Unlocked'),
        h('p', { style: { color: 'var(--muted)', fontSize: '14px' } }, 'The tracker is opening in a new tab. If nothing happened, use the button below.'),
        h('a', { class: 'pill pill--dark', href: url, target: '_blank', rel: 'noopener noreferrer', onclick: () => setTimeout(() => modal.close(), 100) }, 'Open tracker', icon('arrow-ur'))));
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      error.textContent = err.message;
      submit.disabled = false;
      submit.lastChild.textContent = 'Unlock';
      input.select();
    }
  });
}

/* ---------- Dock ---------- */

function renderDock() {
  const host = clear(document.getElementById('dock'));
  if (!state.canEdit) return;
  const on = state.editing;
  const dock = h('div', { class: 'dock', role: 'toolbar', 'aria-label': 'Edit tools' },
    h('button', { type: 'button', class: on ? 'is-on' : '', onclick: () => { setEditing(!state.editing); renderDock(); } },
      icon(on ? 'check' : 'edit'), on ? 'Done' : 'Edit site'),
    on ? [
      h('span', { class: 'sep' }),
      h('button', { type: 'button', onclick: () => editor.editProfile() }, icon('user'), 'Profile'),
      h('button', { type: 'button', onclick: () => editor.editAbout() }, icon('heart'), 'About'),
      h('button', { type: 'button', onclick: () => editor.editProject(null) }, icon('plus'), 'Project'),
      h('button', { type: 'button', onclick: () => editor.editInternship(null) }, icon('briefcase'), 'Internship'),
    ] : null);
  host.append(dock);
}

/* ---------- Render loop ---------- */

function setupReveal() {
  revealObserver?.disconnect();
  revealObserver = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) {
        e.target.classList.add('is-in');
        revealObserver.unobserve(e.target);
      }
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
}

function render({ keepScroll = false } = {}) {
  const y = window.scrollY;
  viewer?.dispose();
  viewer = null;
  navCleanup?.();
  navCleanup = null;
  setupReveal();

  const route = parseRoute();
  const shell = h('div', { class: 'shell' });
  if (route.name === 'project') {
    const p = getProject(route.id);
    p ? renderProject(shell, p) : renderNotFound(shell);
  } else if (route.name === 'about') {
    renderAbout(shell);
  } else {
    renderHome(shell);
  }

  const panels = shell.querySelectorAll(':scope > .panel');
  panels.forEach((el, i) => el.style.setProperty('--z', panels.length - i));
  clear(document.getElementById('app')).append(shell);

  const key = route.name === 'project' ? `p:${route.id}` : route.name;
  if (keepScroll && key === lastRouteKey) window.scrollTo(0, y);
  else window.scrollTo(0, 0);
  lastRouteKey = key;
}

async function init() {
  await load();
  document.body.classList.toggle('editing', state.editing);
  render();
  renderDock();
  window.addEventListener('hashchange', () => render());
  subscribe(() => { render({ keepScroll: true }); renderDock(); });
}

init().catch((err) => {
  console.error(err);
  toast('Failed to load the portfolio data.', 'error');
});

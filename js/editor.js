import { h, clear, slugify, cleanUrl, mediaTypeOf, embedUrl, ext, toast } from './util.js';
import { icon, ICON_NAMES, HOBBY_ICONS } from './icons.js';
import { state, saveSite, uploadFile, deleteMedia, collectPaths } from './store.js';
import { openModal, confirmDialog } from './ui.js';
import { lockText, toB64, gzip, encryptBytes, randomContentKey } from './crypto.js';

/* ---------- Shared building blocks ---------- */

function field(label, control, hint) {
  return h('div', { class: 'field' }, h('label', null, label), control, hint ? h('div', { class: 'hint' }, hint) : null);
}

function bindText(obj, key, attrs = {}) {
  return h('input', { type: 'text', value: obj[key] ?? '', oninput: (e) => { obj[key] = e.target.value; }, ...attrs });
}

function bindArea(obj, key, attrs = {}) {
  const el = h('textarea', { oninput: (e) => { obj[key] = e.target.value; }, ...attrs });
  el.value = obj[key] ?? '';
  return el;
}

function sectionLabel(text) {
  return h('div', { class: 'section-label' }, text);
}

function swap(list, a, b) {
  [list[a], list[b]] = [list[b], list[a]];
}

function miniBtn(ic, title, onclick, active = false) {
  return h('button', { type: 'button', class: `iconbtn iconbtn--sm${active ? ' is-active' : ''}`, title, 'aria-label': title, onclick }, icon(ic));
}

function rowActions(list, i, rerender, ...extra) {
  return h('div', { class: 'actions' },
    extra,
    i > 0 ? miniBtn('up', 'Move up', () => { swap(list, i, i - 1); rerender(); }) : null,
    i < list.length - 1 ? miniBtn('down', 'Move down', () => { swap(list, i, i + 1); rerender(); }) : null,
    miniBtn('trash', 'Remove', () => { list.splice(i, 1); rerender(); }));
}

function thumbFor(item) {
  const t = item.type;
  if (t === 'image') return h('img', { src: item.src, alt: '' });
  if (t === 'video') return h('video', { src: `${item.src}#t=0.1`, preload: 'metadata', muted: true });
  if (t === 'embed') return icon('video');
  if (t === 'model') return icon('cube');
  return icon('file');
}

function dropzone({ label, accept, multiple = true, session, onUploaded }) {
  const status = h('div', { class: 'upload-status' });
  const input = h('input', { type: 'file', accept, multiple });
  const zone = h('label', { class: 'drop' }, icon('plus'), label, input);

  async function handle(fileList) {
    let files = [...fileList];
    if (!multiple) files = files.slice(0, 1);
    if (!files.length) return;
    zone.style.pointerEvents = 'none';
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const prefix = `Uploading ${f.name} (${i + 1}/${files.length})`;
      try {
        status.textContent = `${prefix}...`;
        const path = await uploadFile(f, (p) => { status.textContent = `${prefix} ${Math.round(p * 100)}%`; });
        session.uploads.push(path);
        onUploaded(path, f);
      } catch (err) {
        toast(`${f.name}: ${err.message}`, 'error');
      }
    }
    status.textContent = '';
    zone.style.pointerEvents = '';
    input.value = '';
  }

  input.addEventListener('change', () => handle(input.files));
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('is-over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('is-over'));
  zone.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('is-over'); handle(e.dataTransfer.files); });
  return h('div', null, zone, status);
}

function singleAsset(draft, key, { label, accept, session, image = false }) {
  const root = h('div', { class: 'list-editor' });
  function render() {
    clear(root);
    if (draft[key]) {
      root.append(h('div', { class: 'list-item' },
        h('div', { class: 'thumb' }, image ? h('img', { src: draft[key], alt: '' }) : icon('file')),
        h('div', { class: 'fields' }, h('span', { style: { fontSize: '13px', overflow: 'hidden', textOverflow: 'ellipsis' } }, draft[key].split('/').pop())),
        h('div', { class: 'actions' }, miniBtn('trash', 'Remove', () => { draft[key] = ''; render(); }))));
    }
    root.append(dropzone({
      label: draft[key] ? `Replace ${label}` : `Upload ${label}`,
      accept, multiple: false, session,
      onUploaded: (path) => { draft[key] = path; render(); },
    }));
  }
  render();
  return root;
}

function linksEditor(list) {
  const root = h('div', { class: 'list-editor' });
  function render() {
    clear(root);
    list.forEach((l, i) => {
      root.append(h('div', { class: 'list-item', style: { gridTemplateColumns: '1fr auto' } },
        h('div', { class: 'fields' },
          bindText(l, 'label', { placeholder: 'Label (e.g. GitHub)' }),
          bindText(l, 'url', { placeholder: 'https://...', type: 'url' })),
        rowActions(list, i, render)));
    });
    root.append(h('button', { type: 'button', class: 'pill pill--sm', style: { alignSelf: 'flex-start' }, onclick: () => { list.push({ label: '', url: '' }); render(); } }, icon('plus'), 'Add link'));
  }
  render();
  return root;
}

function cleanLinks(list) {
  return list
    .map((l) => ({ label: (l.label || '').trim(), url: cleanUrl(l.url) }))
    .filter((l) => l.url)
    .map((l) => ({ ...l, label: l.label || l.url.replace(/^https?:\/\//, '') }));
}

function openEditor({ title, size = '', session, body, onSave, onDelete, saveLabel = 'Save' }) {
  const errorEl = h('div', { class: 'error-text', role: 'alert' });
  const saveBtn = h('button', { type: 'button', class: 'pill pill--dark' }, saveLabel);
  const cancelBtn = h('button', { type: 'button', class: 'pill', onclick: () => modal.close('cancel') }, 'Cancel');
  const deleteBtn = onDelete
    ? h('button', { type: 'button', class: 'pill pill--danger', onclick: async () => {
      if (!(await confirmDialog('This will permanently delete the item and its uploaded files.'))) return;
      try { await onDelete(); modal.close('saved'); } catch (err) { errorEl.textContent = err.message; }
    } }, icon('trash'), 'Delete')
    : h('span');

  const modal = openModal({
    title,
    size,
    body: [body, errorEl],
    footer: [deleteBtn, h('div', { class: 'grp' }, cancelBtn, saveBtn)],
    onClose: async (result) => {
      if (result !== 'saved') await Promise.all(session.uploads.map(deleteMedia));
    },
  });

  saveBtn.addEventListener('click', async () => {
    errorEl.textContent = '';
    saveBtn.disabled = true;
    const status = (message) => { saveBtn.textContent = message || saveLabel; };
    try {
      const problem = await onSave({ status });
      status();
      if (problem) { errorEl.textContent = problem; saveBtn.disabled = false; return; }
      modal.close('saved');
      toast('Saved');
    } catch (err) {
      console.error(err);
      status();
      errorEl.textContent = err.message || 'Save failed';
      saveBtn.disabled = false;
    }
  });
  return modal;
}

async function commit(session, mutate) {
  const before = state.site;
  const next = structuredClone(before);
  mutate(next);
  await saveSite(next);
  const kept = collectPaths(next);
  const orphans = new Set([...collectPaths(before), ...session.uploads].filter((p) => !kept.has(p)));
  await Promise.all([...orphans].map(deleteMedia));
}

/* ---------- Profile ---------- */

export function editProfile() {
  const session = { uploads: [] };
  const d = structuredClone(state.site.profile);
  d.links ||= [];
  d.focus ||= [];

  const focusRoot = h('div', { class: 'list-editor' });
  function renderFocus() {
    clear(focusRoot);
    d.focus.forEach((f, i) => {
      const sel = h('select', { onchange: (e) => { f.icon = e.target.value; }, 'aria-label': 'Icon' },
        ICON_NAMES.map((n) => h('option', { value: n, selected: n === f.icon }, n)));
      focusRoot.append(h('div', { class: 'list-item', style: { gridTemplateColumns: '1fr auto' } },
        h('div', { class: 'fields' }, sel, bindText(f, 'title', { placeholder: 'Title' }), bindText(f, 'text', { placeholder: 'Short description', style: { flexBasis: '100%' } })),
        rowActions(d.focus, i, renderFocus)));
    });
    focusRoot.append(h('button', { type: 'button', class: 'pill pill--sm', style: { alignSelf: 'flex-start' }, onclick: () => { d.focus.push({ icon: 'cube', title: '', text: '' }); renderFocus(); } }, icon('plus'), 'Add focus area'));
  }
  renderFocus();

  const body = h('div', { style: { display: 'contents' } },
    h('div', { class: 'row row-2' }, field('Name', bindText(d, 'name')), field('Role / title', bindText(d, 'role', { placeholder: 'Mechanical Engineer' }))),
    field('Hero headline', bindText(d, 'headline'), 'Large text at the top of the homepage.'),
    field('Intro statement', bindArea(d, 'intro', { rows: 3 })),
    h('div', { class: 'row row-2' }, field('Email', bindText(d, 'email', { type: 'email' })), field('Location', bindText(d, 'location', { placeholder: 'City, Country' }))),
    sectionLabel('Photo and CV'),
    field('Profile photo', singleAsset(d, 'avatar', { label: 'photo', accept: 'image/*', session, image: true })),
    field('CV / resume (PDF)', singleAsset(d, 'cv', { label: 'CV', accept: '.pdf,application/pdf', session })),
    sectionLabel('Links'),
    linksEditor(d.links),
    sectionLabel('Focus areas'),
    focusRoot);

  openEditor({
    title: 'Edit profile',
    size: 'modal--lg',
    session,
    body,
    onSave: async () => {
      if (!d.name.trim()) return 'Name is required.';
      const profile = {
        ...d,
        name: d.name.trim(),
        role: d.role.trim(),
        email: d.email.trim(),
        links: cleanLinks(d.links),
        focus: d.focus.filter((f) => f.title.trim()).map((f) => ({ ...f, title: f.title.trim(), text: (f.text || '').trim() })),
      };
      await commit(session, (s) => { s.profile = profile; });
    },
  });
}

/* ---------- About page (personal) ---------- */

export function editAbout() {
  const session = { uploads: [] };
  const d = structuredClone(state.site.about);
  d.facts ||= [];
  d.hobbies ||= [];
  d.photos ||= [];

  const factsRoot = h('div', { class: 'list-editor' });
  function renderFacts() {
    clear(factsRoot);
    d.facts.forEach((f, i) => {
      factsRoot.append(h('div', { class: 'list-item', style: { gridTemplateColumns: '1fr auto' } },
        h('div', { class: 'fields' },
          bindText(f, 'label', { placeholder: 'Label (e.g. Hometown)' }),
          bindText(f, 'value', { placeholder: 'Value' })),
        rowActions(d.facts, i, renderFacts)));
    });
    factsRoot.append(h('button', { type: 'button', class: 'pill pill--sm', style: { alignSelf: 'flex-start' }, onclick: () => { d.facts.push({ label: '', value: '' }); renderFacts(); } }, icon('plus'), 'Add fact'));
  }
  renderFacts();

  const hobbiesRoot = h('div', { class: 'list-editor' });
  function renderHobbies() {
    clear(hobbiesRoot);
    d.hobbies.forEach((x, i) => {
      const sel = h('select', { onchange: (e) => { x.icon = e.target.value; }, 'aria-label': 'Icon' },
        HOBBY_ICONS.map((n) => h('option', { value: n, selected: n === x.icon }, n)));
      hobbiesRoot.append(h('div', { class: 'list-item', style: { gridTemplateColumns: '1fr auto' } },
        h('div', { class: 'fields' }, sel, bindText(x, 'title', { placeholder: 'Hobby (e.g. Hiking)' }), bindText(x, 'text', { placeholder: 'A line about it (optional)', style: { flexBasis: '100%' } })),
        rowActions(d.hobbies, i, renderHobbies)));
    });
    hobbiesRoot.append(h('button', { type: 'button', class: 'pill pill--sm', style: { alignSelf: 'flex-start' }, onclick: () => { d.hobbies.push({ icon: 'heart', title: '', text: '' }); renderHobbies(); } }, icon('plus'), 'Add hobby'));
  }
  renderHobbies();

  const photosRoot = h('div', { class: 'list-editor' });
  function renderPhotos() {
    clear(photosRoot);
    d.photos.forEach((p, i) => {
      photosRoot.append(h('div', { class: 'list-item' },
        h('div', { class: 'thumb' }, h('img', { src: p.src, alt: '' })),
        h('div', { class: 'fields' }, bindText(p, 'caption', { placeholder: 'Caption (optional)' })),
        rowActions(d.photos, i, renderPhotos)));
    });
  }
  renderPhotos();

  const body = h('div', { style: { display: 'contents' } },
    field('Page headline', bindText(d, 'headline', { placeholder: 'Beyond the engineering.' })),
    field('Photo', singleAsset(d, 'portrait', { label: 'photo', accept: 'image/*', session, image: true }), 'Shown beside your story. Falls back to your profile photo.'),
    field('My story', bindArea(d, 'bio', { rows: 8, placeholder: 'Where you grew up, what you love, what keeps you busy outside of work.' }),
      'Blank line = new paragraph. Start a line with "- " for bullets.'),
    sectionLabel('Quick facts'),
    factsRoot,
    sectionLabel('Hobbies and interests'),
    hobbiesRoot,
    sectionLabel('Photos'),
    photosRoot,
    dropzone({
      label: 'Upload photos', accept: 'image/*', session,
      onUploaded: (path) => {
        if (mediaTypeOf(path) !== 'image') return toast('Only images can be added here.', 'error');
        d.photos.push({ src: path, caption: '' });
        renderPhotos();
      },
    }));

  openEditor({
    title: 'Edit about page',
    size: 'modal--lg',
    session,
    body,
    onSave: async () => {
      const about = {
        headline: (d.headline || '').trim(),
        portrait: d.portrait || '',
        bio: (d.bio || '').trim(),
        facts: d.facts.map((f) => ({ label: (f.label || '').trim(), value: (f.value || '').trim() })).filter((f) => f.label && f.value),
        hobbies: d.hobbies.filter((x) => (x.title || '').trim()).map((x) => ({ icon: x.icon, title: x.title.trim(), text: (x.text || '').trim() })),
        photos: d.photos.map((p) => ({ src: p.src, caption: (p.caption || '').trim() })),
      };
      await commit(session, (s) => { s.about = about; });
    },
  });
}

/* ---------- Projects ---------- */

export function editProject(id) {
  const session = { uploads: [] };
  const existing = id ? state.site.projects.find((p) => p.id === id) : null;
  const d = existing
    ? structuredClone(existing)
    : { title: '', summary: '', year: String(new Date().getFullYear()), role: '', org: '', tags: [], description: '', cover: '', media: [], documents: [], models: [], links: [] };
  d.media ||= [];
  d.documents ||= [];
  d.models ||= [];
  d.links ||= [];
  const tagState = { value: (d.tags || []).join(', ') };

  const mediaRoot = h('div', { class: 'list-editor' });
  function renderMedia() {
    clear(mediaRoot);
    const firstImage = d.media.find((m) => m.type === 'image');
    d.media.forEach((m, i) => {
      const isCover = m.type === 'image' && (d.cover ? d.cover === m.src : firstImage === m);
      mediaRoot.append(h('div', { class: 'list-item' },
        h('div', { class: 'thumb' }, thumbFor(m)),
        h('div', { class: 'fields' }, bindText(m, 'caption', { placeholder: m.type === 'embed' ? 'Caption (video link)' : 'Caption (optional)' })),
        rowActions(d.media, i, renderMedia, m.type === 'image' ? miniBtn('star', isCover ? 'Cover image' : 'Use as cover', () => { d.cover = m.src; renderMedia(); }, isCover) : null)));
    });
  }
  renderMedia();

  const embedInput = h('input', { type: 'url', placeholder: 'Paste a YouTube or Vimeo link' });
  const addEmbed = () => {
    const url = embedUrl(embedInput.value);
    if (!url) return toast('Enter a valid https YouTube or Vimeo link.', 'error');
    d.media.push({ type: 'embed', src: url, caption: '' });
    embedInput.value = '';
    renderMedia();
  };

  const docsRoot = h('div', { class: 'list-editor' });
  function renderDocs() {
    clear(docsRoot);
    d.documents.forEach((doc, i) => {
      docsRoot.append(h('div', { class: 'list-item' },
        h('div', { class: 'thumb' }, icon('file')),
        h('div', { class: 'fields' }, bindText(doc, 'title', { placeholder: 'Document title' }), h('span', { class: 'chip' }, ext(doc.src).toUpperCase())),
        rowActions(d.documents, i, renderDocs)));
    });
  }
  renderDocs();

  const modelsRoot = h('div', { class: 'list-editor' });
  function renderModels() {
    clear(modelsRoot);
    d.models.forEach((m, i) => {
      modelsRoot.append(h('div', { class: 'list-item' },
        h('div', { class: 'thumb' }, icon('cube')),
        h('div', { class: 'fields' },
          bindText(m, 'title', { placeholder: 'Model title' }),
          h('span', { class: 'chip' }, (m.format || '').toUpperCase()),
          h('label', { class: 'small-check', title: 'Tick for CAD exports where Z points up (typical for STL/PLY)' },
            h('input', { type: 'checkbox', checked: !!m.zUp, onchange: (e) => { m.zUp = e.target.checked; } }), 'Z-up')),
        rowActions(d.models, i, renderModels)));
    });
  }
  renderModels();

  const stripName = (f) => f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');

  const body = h('div', { style: { display: 'contents' } },
    field('Title', bindText(d, 'title', { placeholder: 'Project name' })),
    field('Short summary', bindArea(d, 'summary', { rows: 2, placeholder: 'One or two sentences shown on the card.' })),
    h('div', { class: 'row row-3' },
      field('Year', bindText(d, 'year')),
      field('Role', bindText(d, 'role', { placeholder: 'Lead designer' })),
      field('Context', bindText(d, 'org', { placeholder: 'Internship, class, personal...' }))),
    field('Tags', h('input', { type: 'text', value: tagState.value, placeholder: 'CAD, FEA, Python', oninput: (e) => { tagState.value = e.target.value; } }), 'Comma separated.'),
    field('Description', bindArea(d, 'description', { rows: 8, placeholder: 'Describe the problem, your approach and results.' }),
      'Blank line = new paragraph. Start a line with "## " for a heading or "- " for bullets.'),
    sectionLabel('Photos and videos'),
    mediaRoot,
    dropzone({
      label: 'Upload photos or videos', accept: 'image/*,video/*', session,
      onUploaded: (path) => {
        const type = mediaTypeOf(path);
        if (type !== 'image' && type !== 'video') return toast('Use the 3D model or Documents sections for that file type.', 'error');
        d.media.push({ type, src: path, caption: '' });
        renderMedia();
      },
    }),
    h('div', { class: 'inline-actions' }, h('div', { style: { flex: 1, minWidth: '220px' } }, embedInput), h('button', { type: 'button', class: 'pill', onclick: addEmbed }, icon('video'), 'Add video link')),
    sectionLabel('Interactive 3D models'),
    modelsRoot,
    dropzone({
      label: 'Upload 3D model (.stl, .glb, .obj, .ply)', accept: '.stl,.glb,.gltf,.obj,.ply', session,
      onUploaded: (path, file) => {
        const format = ext(path);
        if (format === 'gltf') toast('Standalone .gltf files cannot load external textures. Prefer .glb.', 'error');
        d.models.push({ title: stripName(file), src: path, format, zUp: format === 'stl' || format === 'ply' });
        renderModels();
      },
    }),
    sectionLabel('Supporting documents'),
    docsRoot,
    dropzone({
      label: 'Upload documents (PDF, Office, CSV, ZIP, STEP...)', accept: '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.md,.csv,.zip,.step,.stp,.dxf', session,
      onUploaded: (path, file) => { d.documents.push({ title: stripName(file), src: path }); renderDocs(); },
    }),
    sectionLabel('Links'),
    linksEditor(d.links));

  openEditor({
    title: existing ? 'Edit project' : 'New project',
    size: 'modal--lg',
    session,
    body,
    onDelete: existing ? async () => {
      await commit(session, (s) => { s.projects = s.projects.filter((p) => p.id !== existing.id); });
      if (location.hash.startsWith('#/project/')) location.hash = '#/';
    } : null,
    onSave: async () => {
      if (!d.title.trim()) return 'Title is required.';
      const project = {
        ...d,
        title: d.title.trim(),
        summary: (d.summary || '').trim(),
        tags: tagState.value.split(',').map((t) => t.trim()).filter(Boolean),
        links: cleanLinks(d.links),
        documents: d.documents.map((x) => ({ ...x, title: (x.title || '').trim() || x.src.split('/').pop() })),
        models: d.models.map((x) => ({ ...x, title: (x.title || '').trim() || 'Model' })),
      };
      if (project.cover && !project.media.some((m) => m.src === project.cover)) project.cover = '';

      let newId = existing?.id;
      await commit(session, (s) => {
        if (existing) {
          s.projects = s.projects.map((p) => (p.id === existing.id ? project : p));
        } else {
          const base = slugify(project.title) || 'project';
          let candidate = base;
          for (let n = 2; s.projects.some((p) => p.id === candidate); n++) candidate = `${base}-${n}`;
          project.id = candidate;
          newId = candidate;
          s.projects.unshift(project);
        }
      });
      if (!existing) location.hash = `#/project/${encodeURIComponent(newId)}`;
    },
  });
}

export async function moveProject(id, dir) {
  const list = state.site.projects;
  const i = list.findIndex((p) => p.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  try {
    await commit({ uploads: [] }, (s) => swap(s.projects, i, j));
  } catch (err) {
    toast(err.message, 'error');
  }
}

/* ---------- Internships ---------- */

export function editInternship(id) {
  const session = { uploads: [] };
  const existing = id ? state.site.internships.find((x) => x.id === id) : null;
  const d = existing
    ? structuredClone(existing)
    : { company: '', role: '', period: '', summary: '', logo: '' };
  const old = existing?.tracker;
  const oldLink = old && !old.file ? old : null;
  const oldEmbed = old?.file ? old : null;
  const t = {
    on: !!old,
    kind: oldLink ? 'link' : 'embed',
    label: old?.label || '',
    access: oldLink?.url ? 'public' : 'password',
    url: oldLink?.url || '',
    password: '',
    hint: old?.hint || '',
    file: null,
  };
  const introHolder = { intro: oldEmbed?.intro || '' };

  const trackerRoot = h('div', { style: { display: 'contents' } });
  function renderTracker() {
    clear(trackerRoot);
    trackerRoot.append(h('label', { class: 'small-check', style: { fontSize: '13px' } },
      h('input', { type: 'checkbox', checked: t.on, onchange: (e) => { t.on = e.target.checked; renderTracker(); } }), 'This internship has a project tracker to link to'));
    if (!t.on) return;

    trackerRoot.append(
      h('div', { class: 'row row-2' },
        field('Button label', bindObj(t, 'label', { placeholder: 'Project tracker' })),
        field('Tracker type', h('select', { onchange: (e) => { t.kind = e.target.value; t.file = null; renderTracker(); } },
          h('option', { value: 'embed', selected: t.kind === 'embed' }, 'Embedded page (HTML file, view-only)'),
          h('option', { value: 'link', selected: t.kind === 'link' }, 'Link to an external tracker')))));

    if (t.kind === 'embed') {
      const idleHint = oldEmbed
        ? 'The current encrypted tracker stays in place unless you choose a new file.'
        : 'Your master file is never published. Visitors get an encrypted, view-only copy.';
      const fileField = field(oldEmbed ? 'Replace tracker HTML file (optional)' : 'Tracker HTML file',
        h('input', {
          type: 'file', accept: '.html,.htm,text/html',
          onchange: (e) => {
            t.file = e.target.files[0] || null;
            fileField.querySelector('.hint').textContent = t.file
              ? `Selected: ${t.file.name} (${(t.file.size / 1048576).toFixed(1)} MB)`
              : idleHint;
          },
        }), idleHint);
      trackerRoot.append(
        fileField,
        field('Password', bindObj(t, 'password', { type: 'password', autocomplete: 'new-password', placeholder: oldEmbed && !t.file ? 'Leave blank to keep the current password' : 'At least 8 characters' }),
          'The file is compressed and encrypted in your browser (AES-256) before it is saved, so it cannot be read without this password. Changing the password means choosing the HTML file again.'),
        field('Password hint (optional, visible to everyone)', bindObj(t, 'hint', { placeholder: 'e.g. The team code name' })),
        field('Loading screen image (optional)', singleAsset(introHolder, 'intro', { label: 'image', accept: 'image/*', session, image: true }),
          'Leave empty for the built-in car that drives in before the zoom. An uploaded image replaces the car and is shown as a still picture.'));
      return;
    }

    const lockedKept = oldLink?.locked && t.access === 'password';
    trackerRoot.append(
      field('Access', h('select', { onchange: (e) => { t.access = e.target.value; renderTracker(); } },
        h('option', { value: 'password', selected: t.access === 'password' }, 'Password protected'),
        h('option', { value: 'public', selected: t.access === 'public' }, 'Public link (no password)'))),
      field('Tracker URL', bindObj(t, 'url', { type: 'url', placeholder: lockedKept ? 'Leave blank to keep the current link' : 'https://tracker.example.com/...' })),
    );
    if (t.access === 'password') {
      trackerRoot.append(
        field('Password', bindObj(t, 'password', { type: 'password', autocomplete: 'new-password', placeholder: lockedKept ? 'Leave blank to keep the current password' : 'At least 8 characters' }),
          'The link is encrypted in your site data with this password (AES-256). Share the password separately with people who should have access.'),
        field('Password hint (optional, visible to everyone)', bindObj(t, 'hint', { placeholder: 'e.g. The project code name' })));
    } else {
      trackerRoot.append(h('div', { class: 'note' }, 'Anyone who visits your portfolio will be able to open this link.'));
    }
  }
  renderTracker();

  const body = h('div', { style: { display: 'contents' } },
    h('div', { class: 'row row-2' }, field('Company', bindText(d, 'company')), field('Period', bindText(d, 'period', { placeholder: 'Summer 2025' }))),
    field('Role', bindText(d, 'role', { placeholder: 'Mechanical Engineering Intern' })),
    field('Summary', bindArea(d, 'summary', { rows: 3, placeholder: 'What you worked on and delivered.' })),
    field('Logo (optional)', singleAsset(d, 'logo', { label: 'logo', accept: 'image/*', session, image: true }), 'If empty, the company name is shown as a wordmark.'),
    sectionLabel('Project tracker'),
    trackerRoot);

  openEditor({
    title: existing ? 'Edit internship' : 'New internship',
    session,
    body,
    onDelete: existing ? async () => {
      await commit(session, (s) => { s.internships = s.internships.filter((x) => x.id !== existing.id); });
    } : null,
    onSave: async ({ status }) => {
      if (!d.company.trim()) return 'Company is required.';
      let tracker;
      if (t.on) {
        const label = t.label.trim() || 'Project tracker';
        const hint = t.hint.trim();
        const rawUrl = t.url.trim() || oldLink?.url || '';
        if (t.kind === 'embed') {
          if (oldEmbed && !t.file && !t.password) {
            tracker = { ...oldEmbed, label, hint, intro: introHolder.intro };
          } else {
            if (!t.file) return oldEmbed ? 'To change the password, choose the tracker HTML file again.' : 'Choose the tracker HTML file.';
            if (t.password.length < 8) return 'Choose a password with at least 8 characters.';
            status('Reading file...');
            const raw = new Uint8Array(await t.file.arrayBuffer());
            if (!/<html[\s>]/i.test(new TextDecoder().decode(raw.subarray(0, 2048)))) return 'That does not look like an HTML page.';
            status('Compressing...');
            const packed = await gzip(raw);
            status('Encrypting...');
            const key = randomContentKey();
            const sealed = await encryptBytes(packed, key);
            const path = await uploadFile(new File([sealed], 'tracker.enc'), (p) => status(`Uploading ${Math.round(p * 100)}%`));
            session.uploads.push(path);
            status('Saving...');
            tracker = { label, hint, kind: 'embed', file: path, gz: true, intro: introHolder.intro, locked: await lockText(toB64(key), t.password) };
          }
          if (!tracker.intro) delete tracker.intro;
        } else if (t.access === 'public') {
          const url = cleanUrl(rawUrl);
          if (!/^https?:\/\//i.test(url)) return 'Enter a valid tracker URL.';
          tracker = { label, url };
        } else if (oldLink?.locked && !t.url.trim() && !t.password) {
          tracker = { label, hint, locked: oldLink.locked };
        } else {
          const url = cleanUrl(rawUrl);
          if (!/^https?:\/\//i.test(url)) return 'Enter a valid tracker URL.';
          if (t.password.length < 8) return 'Choose a password with at least 8 characters.';
          tracker = { label, hint, locked: await lockText(url, t.password) };
        }
        if (!hint) delete tracker.hint;
      }

      const item = { ...d, company: d.company.trim(), role: d.role.trim(), period: d.period.trim(), summary: (d.summary || '').trim() };
      if (tracker) item.tracker = tracker; else delete item.tracker;

      await commit(session, (s) => {
        if (existing) {
          s.internships = s.internships.map((x) => (x.id === existing.id ? { ...item, id: existing.id } : x));
        } else {
          const base = slugify(item.company) || 'internship';
          let candidate = base;
          for (let n = 2; s.internships.some((x) => x.id === candidate); n++) candidate = `${base}-${n}`;
          s.internships.unshift({ ...item, id: candidate });
        }
      });
    },
  });
}

function bindObj(obj, key, attrs = {}) {
  return bindText(obj, key, attrs);
}

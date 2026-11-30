const EDIT_HEADERS = { 'X-Portfolio-Edit': '1' };
const listeners = new Set();

export const state = {
  site: null,
  canEdit: false,
  editing: localStorage.getItem('pf-editing') === '1',
};

export const DEFAULT_SITE = {
  profile: {
    name: 'Your Name',
    role: 'Engineer',
    headline: 'Engineering products from first sketch to production.',
    intro: 'I design, analyze and build hardware and software systems. Explore selected projects, internship work and interactive 3D models below.',
    email: '',
    location: '',
    avatar: '',
    cv: '',
    links: [],
    focus: [
      { icon: 'cube', title: 'CAD & Design', text: 'Parametric part and assembly design built for manufacturing.' },
      { icon: 'chart', title: 'Simulation', text: 'FEA, thermal and CFD studies that validate designs early.' },
      { icon: 'cpu', title: 'Embedded & Controls', text: 'Firmware, sensing and control loops that run on real hardware.' },
      { icon: 'gear', title: 'Test & Build', text: 'Prototyping, fixtures and test campaigns that close the loop.' },
    ],
  },
  about: {
    headline: 'Beyond the engineering.',
    portrait: '',
    bio: '',
    facts: [],
    hobbies: [],
    photos: [],
  },
  projects: [],
  internships: [],
};

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function emit() {
  listeners.forEach((fn) => fn());
}

export function setEditing(on) {
  state.editing = !!on && state.canEdit;
  localStorage.setItem('pf-editing', state.editing ? '1' : '0');
  document.body.classList.toggle('editing', state.editing);
}

export async function load() {
  try {
    const res = await fetch('data/site.json', { cache: 'no-store' });
    state.site = res.ok ? await res.json() : structuredClone(DEFAULT_SITE);
  } catch {
    state.site = structuredClone(DEFAULT_SITE);
  }
  state.site.profile = { ...structuredClone(DEFAULT_SITE.profile), ...state.site.profile };
  state.site.about = { ...structuredClone(DEFAULT_SITE.about), ...state.site.about };
  state.site.projects ||= [];
  state.site.internships ||= [];

  try {
    const res = await fetch('api/ping', { cache: 'no-store' });
    state.canEdit = res.ok && (await res.json()).edit === true;
  } catch {
    state.canEdit = false;
  }
  setEditing(state.editing);
}

export async function saveSite(site) {
  const res = await fetch('api/site', {
    method: 'PUT',
    headers: { ...EDIT_HEADERS, 'Content-Type': 'application/json' },
    body: JSON.stringify(site, null, 2),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Save failed (${res.status})`);
  state.site = site;
  emit();
}

export function uploadFile(file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', `api/media?name=${encodeURIComponent(file.name)}`);
    for (const [k, v] of Object.entries(EDIT_HEADERS)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onerror = () => reject(new Error('Upload failed'));
    xhr.onload = () => {
      let body = {};
      try { body = JSON.parse(xhr.responseText); } catch { /* ignore */ }
      if (xhr.status === 200 && body.path) resolve(body.path);
      else reject(new Error(body.error || `Upload failed (${xhr.status})`));
    };
    xhr.send(file);
  });
}

export async function deleteMedia(path) {
  try {
    await fetch(`api/media?path=${encodeURIComponent(path)}`, { method: 'DELETE', headers: EDIT_HEADERS });
  } catch { /* best effort */ }
}

export function collectPaths(value, out = new Set()) {
  if (typeof value === 'string') {
    if (/^data\/media\/[A-Za-z0-9._-]+$/.test(value)) out.add(value);
  } else if (Array.isArray(value)) {
    value.forEach((v) => collectPaths(v, out));
  } else if (value && typeof value === 'object') {
    Object.values(value).forEach((v) => collectPaths(v, out));
  }
  return out;
}

export function getProject(id) {
  return state.site.projects.find((p) => p.id === id);
}

export function coverOf(project) {
  if (project.cover) return project.cover;
  const first = (project.media || []).find((m) => m.type === 'image');
  return first ? first.src : '';
}

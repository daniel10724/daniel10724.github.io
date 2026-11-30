const ITERATIONS = 250000;
const enc = new TextEncoder();
const dec = new TextDecoder();

export function toB64(buf) {
  let s = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

export function fromB64(str) {
  const s = atob(str);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function requireSubtle() {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Password protection needs a secure context (https:// or localhost).');
  }
}

async function deriveKey(password, salt, iterations) {
  const material = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function lockText(text, password) {
  requireSubtle();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, ITERATIONS);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text));
  return { v: 1, iter: ITERATIONS, salt: toB64(salt), iv: toB64(iv), ct: toB64(ct) };
}

export async function unlockText(box, password) {
  requireSubtle();
  const key = await deriveKey(password, fromB64(box.salt), box.iter || ITERATIONS);
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(box.iv) }, key, fromB64(box.ct));
    return dec.decode(plain);
  } catch {
    throw new Error('Incorrect password');
  }
}

/* ---------- Large payloads (embedded tracker pages) ----------
   The file is gzipped and encrypted with a random 256-bit content key. Only that
   small key is wrapped with the password (see lockText), so a wrong password is
   rejected before any large download, and the password can change without
   re-uploading the file. File layout: 12-byte IV followed by AES-GCM ciphertext. */

export function randomContentKey() {
  return crypto.getRandomValues(new Uint8Array(32));
}

async function contentKey(keyBytes, usage) {
  requireSubtle();
  return crypto.subtle.importKey('raw', keyBytes, 'AES-GCM', false, [usage]);
}

async function pipeThrough(bytes, transform) {
  const stream = new Blob([bytes]).stream().pipeThrough(transform);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export function gzip(bytes) {
  return pipeThrough(bytes, new CompressionStream('gzip'));
}

export function gunzip(bytes) {
  return pipeThrough(bytes, new DecompressionStream('gzip'));
}

export async function encryptBytes(bytes, keyBytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await contentKey(keyBytes, 'encrypt');
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv, 0);
  out.set(ct, iv.length);
  return out;
}

export async function decryptBytes(bytes, keyBytes) {
  const key = await contentKey(keyBytes, 'decrypt');
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, key, bytes.subarray(12)));
  } catch {
    throw new Error('The tracker file could not be decrypted. It may be damaged or out of date.');
  }
}

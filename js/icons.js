const P = {
  'arrow-ur': 'M7 17L17 7M8 7h9v9',
  'arrow-left': 'M19 12H5M11 6l-6 6 6 6',
  'arrow-right': 'M5 12h14M13 6l6 6-6 6',
  mail: 'M5 5h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2zM3 7l9 6.5L21 7',
  copy: 'M11 9h7a2 2 0 012 2v7a2 2 0 01-2 2h-7a2 2 0 01-2-2v-7a2 2 0 012-2zM5 15V6a2 2 0 012-2h9',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  lock: 'M7 11h10a2 2 0 012 2v6a2 2 0 01-2 2H7a2 2 0 01-2-2v-6a2 2 0 012-2zM8 11V8a4 4 0 018 0v3',
  unlock: 'M7 11h10a2 2 0 012 2v6a2 2 0 01-2 2H7a2 2 0 01-2-2v-6a2 2 0 012-2zM8 11V8a4 4 0 017.5-1.9',
  cube: 'M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM12 12l8-4.5M12 12v9M12 12L4 7.5',
  image: 'M6 4h12a3 3 0 013 3v10a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3zM9 8.5a1.5 1.5 0 100 3 1.5 1.5 0 000-3zM21 16l-5-5-8 8',
  video: 'M5 6h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2zM15 10.5l6-3.5v10l-6-3.5',
  file: 'M7 3h7l5 5v11a2 2 0 01-2 2H7a2 2 0 01-2-2V5a2 2 0 012-2zM14 3v5h5M9 13h6M9 17h6',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14',
  plus: 'M12 5v14M5 12h14',
  edit: 'M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v6M14 11v6',
  x: 'M6 6l12 12M18 6L6 18',
  play: 'M8 5l11 7-11 7V5z',
  expand: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  rotate: 'M20 11a8 8 0 10-2.3 5.7M20 4v7h-7',
  grid: 'M4 4h16v16H4zM4 12h16M12 4v16',
  layers: 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5',
  ruler: 'M3 17L17 3l4 4L7 21l-4-4zM8 12l2 2M11 9l2 2M14 6l2 2',
  cpu: 'M8 6h8a2 2 0 012 2v8a2 2 0 01-2 2H8a2 2 0 01-2-2V8a2 2 0 012-2zM9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4',
  gear: 'M12 8.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1',
  code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16',
  pen: 'M4 20l1-5L16.5 3.5a2.1 2.1 0 013 3L8 18l-4 2zM14 6l3 3',
  bolt: 'M13 3L5 14h6l-1 7 8-11h-6l1-7z',
  compass: 'M12 3a9 9 0 100 18 9 9 0 000-18zM15.5 8.5l-2 5-5 2 2-5 5-2z',
  chart: 'M4 20V4M4 20h16M8 16l4-5 3 3 5-7',
  link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  chat: 'M5 4h14a2 2 0 012 2v9a2 2 0 01-2 2h-8l-5 4v-4H5a2 2 0 01-2-2V6a2 2 0 012-2z',
  user: 'M12 4a4 4 0 100 8 4 4 0 000-8zM4 21a8 8 0 0116 0',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z',
  scissors: 'M6 7a3 3 0 100-6 3 3 0 000 6zM6 23a3 3 0 100-6 3 3 0 000 6zM8 6l12 12M8 18L20 6',
  briefcase: 'M4 8h16a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1zM9 8V5h6v3M3 13h18',
  flip: 'M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 017-2.5A4 4 0 0119 10c0 5.6-7 10-7 10z',
  music: 'M9 18V6l10-2v12M6 21a3 3 0 100-6 3 3 0 000 6zM16 19a3 3 0 100-6 3 3 0 000 6z',
  camera: 'M4 8h3l1.5-2h7L17 8h3a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1zM12 10.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7z',
  mountain: 'M3 19l6-11 4 7 3-4 5 8H3z',
  ball: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 3v18M3 12h18M5.5 5.5c3 3 3 10 0 13M18.5 5.5c-3 3-3 10 0 13',
  book: 'M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3V4zM5 17a3 3 0 013-3h11',
  plane: 'M21 3L3 10l7 3 3 7 8-17zM10 13L21 3',
  coffee: 'M4 9h12v6a4 4 0 01-4 4H8a4 4 0 01-4-4V9zM16 10h2a2 2 0 010 4h-2M8 3v3M12 3v3',
  gamepad: 'M7 8h10a4 4 0 014 4v2a3 3 0 01-5.2 2L14 15h-4l-1.8 1A3 3 0 013 14v-2a4 4 0 014-4zM8 10.5v3M6.5 12h3M16 11.5h.01M18 13.5h.01',
  bike: 'M6 18a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM18 18a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM6 14.5l4-7h6l2 6.5M10 7.5l3 7H6M8.5 5H11',
  utensils: 'M7 3v8M5 3v5a2 2 0 004 0V3M7 11v10M17 21V3c-2.5 1.5-3 5-3 8h3',
};

export const ICON_NAMES = ['cube', 'chart', 'cpu', 'gear', 'code', 'pen', 'bolt', 'compass', 'layers', 'ruler', 'grid', 'briefcase'];
export const HOBBY_ICONS = ['heart', 'music', 'camera', 'mountain', 'ball', 'book', 'plane', 'coffee', 'gamepad', 'bike', 'utensils', 'star', 'compass', 'pen'];

export function icon(name, cls = '') {
  const span = document.createElement('span');
  span.style.display = 'contents';
  span.innerHTML = `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[name] || P.cube}"/></svg>`;
  return span.firstChild;
}

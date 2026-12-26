const paths = {
  star: 'm12 3 2.85 5.8 6.4.9-4.6 4.55 1.05 6.4L12 17.6l-5.7 3.05 1.05-6.4L2.75 9.7l6.4-.9Z',
  recent: 'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2',
  copy: 'M9 9h11v12H9zM5 16H4V3h11v2',
  sidebar: 'M3 4h18v16H3zM9 4v16',
  sort: 'm8 4-4 4m4-4 4 4M8 4v16m8 0-4-4m4 4 4-4m-4 4V4',
  eye: 'M2 12Q12-3 22 12Q12 27 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  hidden: 'M3 3l18 18M6 7q-2 1-4 5 5 8 14 6m-6-13q7-1 12 7l-2 3',

  connections: 'M5 3h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm0 10h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2ZM7 7h.5M7 17h.5',
  terminal: 'm4 6 6 6-6 6m9 0h7',
  sftp: 'M3 7V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7ZM3 10h18',
  ai: 'M10 4Q11 12 18 13Q11 14 10 22Q9 14 2 13Q9 12 10 4ZM19 2v6m-3-3h6',
  monitor: 'M2 12h5l3-9 4 18 3-9h5',
  settings: 'M3 6h3m4 0h11M3 12h11m4 0h3M3 18h5m4 0h9M10 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm8 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm-6 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M6 18 18 6',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
  edit: 'm15 5 4 4M4 20l5-1L21 7l-4-4L5 15Z',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
  download: 'M12 3v13m-5-5 5 5 5-5M4 15v5h16v-5',
  file: 'M5 3h9l5 5v13H5ZM14 3v6h5',
  back: 'M4 12h16M11 5l-7 7 7 7',
  refresh: 'M20 10a8 8 0 1 0 0 5M20 4v6h-6',
  check: 'm4 13 5 5L20 6',
};

export function Icon({ name, size = 16 }: { name: keyof typeof paths; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

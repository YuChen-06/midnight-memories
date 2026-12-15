const paths: Record<string, string> = {
  index: 'M4 5h3v14H4zM10 5h3v14h-3zM15 6l3-1 4 13-3 1z',
  letter: 'M2 5h20v14H2zM2 5l10 8 10-8M2 19l7-8m6 0 7 8',
  music: 'M9 16V5l11-2v11M9 16a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0m11-2a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0',
  snow: 'M12 1v22M2.5 6.5l19 11m0-11-19 11M9 3l3 3 3-3M9 21l3-3 3 3M3 10l3.8-1-.9-4M18 19l-.9-4 3.9-1M3 14l3.8 1-.9 4M18 5l-.9 4 3.9 1',
  mountain: 'M1 20 10.4 4 20 20ZM7 10l3.4 2.7L14 10M14.6 10.8 17 7l6 13h-3',
  heart: 'M12 21C9 18 2 13.6 2 8.5 2 2.8 9 1 12 6.6 15 1 22 2.8 22 8.5 22 13.6 15 18 12 21Z',
  tree: 'M12 1 6 9h3l-5 5h4l-6 6h20l-6-6h4l-5-5h3ZM12 20v3',
  moon: 'M20.8 14A9 9 0 0 1 10 3 9.2 9.2 0 1 0 20.8 14ZM17 2v6m-3-3h6M21 9v2m-1-1h2',
  pause: 'M8.5 5.5v13m7-13v13',
  hand: 'M5 13V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v9l2-3a1.7 1.7 0 0 1 3 1.6l-4 7Q16 22 12 22q-7 0-7-9Z',
  play: 'M7 4.5 19 12 7 19.5Z',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
  shrink: 'M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5',
  help: 'M8 8.4a4 4 0 1 1 6.1 3.4q-2.1 1-2.1 3M12 19h.01',
  close: 'M5 5l14 14M5 19 19 5',
  previous: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  back: 'M20 12H4m7-7-7 7 7 7',
  drag: 'M2 12h20M12 2v20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3',
  mouse: 'M5 9a7 7 0 1 1 14 0v6a7 7 0 1 1-14 0ZM12 6v4',
  pointer: 'M4 3l6 17 2.6-7.4L20 10Z',
}

export function iconPath(name: string) {
  return Object.hasOwn(paths, name) ? paths[name] : paths.snow
}

export const manifest = fetch(new URL('../assets/manifest.json', import.meta.url))
  .then(response => response.ok ? response.json() : {})
  .catch(() => ({}));

export const assetURL = path => new URL(path, new URL('../assets/', import.meta.url)).href;

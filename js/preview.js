import { room } from './room.js';
import { enablePreviewRelay } from './sync.js';

enablePreviewRelay();

for (const element of document.querySelectorAll('[data-surface]')) {
  const url = new URL(element.dataset.surface, location.href);
  if (room !== 'default') url.searchParams.set('room', room);
  if (element.tagName === 'IFRAME') {
    url.searchParams.set('embedded', '1');
    element.src = url;
  } else element.href = url;
}

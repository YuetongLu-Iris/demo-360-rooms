const playbackEvent = 'dream-home-turntable-playback';

function previewWall() {
  const frame = window.frameElement;
  return frame?.matches('.preview-panel') ? frame.ownerDocument.querySelector('.preview-wall') : null;
}

export function turntableIsPlaying() {
  const wall = previewWall();
  const audio = (wall ? wall.contentWindow : window)?.tzAudio;
  return audio?.dataset.playing === 'true';
}

export function subscribeTurntablePlayback(listener) {
  const wall = previewWall();
  (wall ? window.parent : window).addEventListener(playbackEvent, listener);
  wall?.addEventListener('load', listener);
}

export function monitorTurntablePlayback(audio) {
  function setPlaying(playing) {
    if ((audio.dataset.playing === 'true') === playing) return;
    audio.dataset.playing = String(playing);
    window.dispatchEvent(new Event(playbackEvent));
    if (window.frameElement?.matches('.preview-wall')) window.parent.dispatchEvent(new Event(playbackEvent));
  }
  const clear = () => setPlaying(false);
  audio.addEventListener('playing', () => setPlaying(!audio.paused));
  for (const event of ['pause', 'waiting', 'ended', 'error', 'emptied']) audio.addEventListener(event, clear);
  return clear;
}

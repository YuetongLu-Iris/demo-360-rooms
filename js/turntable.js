export function createTurntablePlayer(audio, enable) {
  let requested = '';
  let loaded = '';
  let attempt = 0;

  function play() {
    if (!requested) return;
    const id = ++attempt;
    const playback = audio.play();
    playback.then(() => {
      if (id === attempt) enable.hidden = true;
    }, error => {
      if (id === attempt) enable.hidden = error.name !== 'NotAllowedError';
    });
    return playback;
  }

  enable.addEventListener('click', play);
  return (preview = '') => {
    if (requested === preview) return;
    requested = preview;
    ++attempt;
    enable.hidden = true;
    if (!requested) {
      if (!audio.paused) audio.pause();
      return;
    }
    if (loaded !== requested) {
      audio.src = requested;
      loaded = requested;
    }
    return play();
  };
}

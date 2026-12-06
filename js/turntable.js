export function turntablePreview(state) {
  const step = state.routine?.step;
  return step === 2 || (step !== 1 && state.story?.playing) ? state.tastes?.song?.preview : undefined;
}

export function turntableControlLabel(state) {
  if (!state.tastes?.song?.preview || typeof state.story?.playing !== 'boolean') return '';
  return state.story.playing ? 'Stop song' : 'Start song';
}

export function createTurntablePlayer(audio, interactions) {
  let requested = '';
  let loaded = '';
  let attempt = 0;
  let blocked = false;

  function play() {
    if (!requested) return;
    const id = ++attempt;
    blocked = false;
    return audio.play().catch(error => {
      if (id === attempt) blocked = error.name === 'NotAllowedError';
    });
  }

  const retry = () => { if (blocked) play(); };
  interactions.addEventListener('click', retry);
  interactions.addEventListener('keydown', retry);
  return (preview = '') => {
    if (requested === preview) return;
    requested = preview;
    ++attempt;
    blocked = false;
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

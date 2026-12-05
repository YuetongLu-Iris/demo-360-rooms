export function createSessionClock(localNow = () => performance.timeOrigin + performance.now()) {
  let offset = null;
  return {
    localNow,
    now: (localTime = localNow()) => localTime + (offset ?? 0),
    get offset() { return offset; },
    setOffset(value) { offset = value; },
  };
}

export function serverClockOffset(serverTime, sentAt, receivedAt) {
  return serverTime - (sentAt + receivedAt) / 2;
}

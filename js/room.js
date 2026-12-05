const value = new URLSearchParams(window.location?.search).get('room');
export const room = /^[A-Za-z0-9_-]{1,64}$/.test(value ?? '') ? value : 'default';

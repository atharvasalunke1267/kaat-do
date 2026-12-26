// What the factory page and the refunds page have in common.

import { h } from '../dom.js';

const KEY = 'kaat-do/operator-key';

export async function api(path, body) {
  const key = sessionStorage.getItem(KEY);
  const res = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: { ...(key && { authorization: `Bearer ${key}` }), ...(body && { 'content-type': 'application/json' }) },
    body: body && JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

// Redraws a part only when what it shows has changed, so that keyboard focus
// and open sections survive the regular updates.
export function makeDraw() {
  const drawn = new Map();
  return (place, data, render) => {
    const now = JSON.stringify(data);
    if (drawn.get(place) === now) return;
    drawn.set(place, now);
    const focused = place.contains(document.activeElement) && document.activeElement.dataset.key;
    place.replaceChildren(...[render()].flat().filter(Boolean));
    if (focused) place.querySelector(`[data-key="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
  };
}

// `tryKey` asks the server again and says whether the key was accepted.
export function signIn(tryKey) {
  const input = h('input', { type: 'password', name: 'key', autocomplete: 'off', required: true, 'aria-label': 'Operator key' });
  return h('details', { class: 'sign-in' },
    h('summary', {}, 'I am the operator'),
    h('form', {
      onsubmit: async (e) => {
        e.preventDefault();
        sessionStorage.setItem(KEY, input.value.trim());
        if (!await tryKey()) sessionStorage.removeItem(KEY);
      },
    }, input, h('button', { class: 'secondary', type: 'submit' }, 'Use this key')));
}

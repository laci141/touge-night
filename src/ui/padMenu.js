// Menus with a controller: the focus moves to the nearest control in the direction pushed.

const CONTROLS = 'button:not([tabindex="-1"]):not(:disabled), input:not(:disabled), textarea';
const box = (node) => (node.closest('label') ?? node).getBoundingClientRect();

/** The window on top, or the garage. */
const page = () => [...document.querySelectorAll('.tn-screen')].filter((s) => !s.hidden).at(-1) ?? document.getElementById('menu');

function controls() {
  return [...page().querySelectorAll(CONTROLS)].filter((node) => (node.closest('label') ?? node).getClientRects().length);
}

/** Distance from one box to another seen in one direction; Infinity when it is not on that side. */
export function reach(from, to, direction) {
  const upright = direction === 'up' || direction === 'down';
  const [a0, a1, b0, b1, c0, c1, d0, d1] = upright
    ? [from.top, from.bottom, to.top, to.bottom, from.left, from.right, to.left, to.right]
    : [from.left, from.right, to.left, to.right, from.top, from.bottom, to.top, to.bottom];
  const forward = direction === 'down' || direction === 'right';
  const ahead = forward ? (b0 + b1 - a0 - a1) / 2 : (a0 + a1 - b0 - b1) / 2;
  const gap = Math.max(0, forward ? b0 - a1 : a0 - b1);
  // Rows and columns: what overlaps the other way is on the same line.
  if (ahead < 2 || gap === 0 && Math.min(a1, b1) - Math.max(a0, b0) > Math.min(a1 - a0, b1 - b0) * 0.5) return Infinity;
  const aside = Math.max(0, d0 - c1, c0 - d1);
  if (upright && aside > 60) return Infinity; // up and down stay in their panel; left and right change it
  return gap + aside * 2.5 + Math.abs(c0 + c1 - d0 - d1) * 0.05;
}

function focus(node) {
  node.focus({ preventScroll: true });
  (node.closest('label') ?? node).scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

export function moveFocus(direction) {
  const all = controls();
  const now = document.activeElement;
  if (!all.includes(now)) {
    const first = all.find((node) => node.classList.contains('primary')) ?? all.find((node) => node.checked) ?? all[0];
    if (first) focus(first);
    return;
  }
  if (now.type === 'range' && (direction === 'left' || direction === 'right')) {
    now[direction === 'right' ? 'stepUp' : 'stepDown']();
    now.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  const from = box(now);
  let best = null;
  let least = Infinity;
  for (const node of all) {
    if (node === now) continue;
    const cost = reach(from, box(node), direction);
    if (cost < least) { least = cost; best = node; }
  }
  if (best) focus(best);
}

export function pickFocus() {
  const node = document.activeElement;
  if (!controls().includes(node)) { moveFocus('down'); return; }
  const { id } = node;
  node.click();
  // Some choices are drawn again when one is picked, and the page may have changed.
  if (!node.isConnected && id) document.getElementById(id)?.focus({ preventScroll: true });
  else if (!controls().includes(document.activeElement)) moveFocus('down');
}

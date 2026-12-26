// Tiny element builder. Text always goes in as text nodes, never as HTML.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'class') el.className = value;
    else if (key === 'vars') for (const [name, v] of Object.entries(value)) el.style.setProperty(name, v);
    else if (key in el && key !== 'list' && key !== 'form') el[key] = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

const SVG = 'http://www.w3.org/2000/svg';
export function icon(name) {
  const paths = {
    handset: 'M2 15.5C2 10.5 6.500 8 12 8s10 2.500 10 7.500c0 1.300-.9 2.200-2.200 2l-3-.4a1.800 1.800 0 0 1-1.600-1.800v-1.700a10 10 0 0 0-6.400 0v1.700c0 .9-.7 1.700-1.600 1.800l-3 .4C2.900 17.700 2 16.800 2 15.500Z',
    mic: 'M12 15a3.500 3.500 0 0 0 3.500-3.500v-5a3.500 3.500 0 1 0-7 0v5A3.500 3.500 0 0 0 12 15Zm6.500-3.500a6.500 6.500 0 0 1-5.500 6.400V21h-2v-3.100a6.500 6.500 0 0 1-5.500-6.400h2a4.500 4.500 0 0 0 9 0h2Z',
    door: 'M4 3h11v4h-2V5H6v14h7v-2h2v4H4V3Zm12.500 5.500L20 12l-3.500 3.500-1.400-1.400 1.100-1.100H10v-2h6.200l-1.100-1.100 1.400-1.400Z',
    check: 'M9.500 18.500 3.500 12.500l2-2 4 4 9-9 2 2-11 11Z',
    cross: 'm6 4 6 6 6-6 2 2-6 6 6 6-2 2-6-6-6 6-2-2 6-6-6-6 2-2Z',
    back: 'M9 3v4h5.500a5.500 5.500 0 0 1 0 11H9v-2.800h5.500a2.700 2.700 0 0 0 0-5.400H9v4L3 8.400 9 3Z',
    pause: 'M6 4h4.500v16H6V4Zm7.500 0H18v16h-4.500V4Z',
  };
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `icon icon-${name}`);
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', paths[name]);
  svg.append(path);
  return svg;
}

(function (root) {
  'use strict';

  function angle(value, max) {
    const limit = Number.isFinite(max) && max > 0 ? max : 1;
    const current = Number.isFinite(value) ? value : 0;
    return -120 + (240 * Math.max(0, Math.min(limit, current))) / limit;
  }

  function scaleNumbers(max) {
    const limit = Number.isFinite(max) && max > 0 ? max : 1;
    return Array.from({ length: 6 }, (_, i) => Number(((limit * i) / 5).toPrecision(2)));
  }

  function point(degrees, radius) {
    const radians = ((degrees - 90) * Math.PI) / 180;
    return [100 + radius * Math.cos(radians), 100 + radius * Math.sin(radians)];
  }

  function arcPath(start, end, max, radius = 78) {
    const a = angle(start, max);
    const b = angle(end, max);
    const first = point(a, radius);
    const last = point(b, radius);
    return `M ${first[0].toFixed(3)} ${first[1].toFixed(3)} A ${radius} ${radius} 0 ${b - a > 180 ? 1 : 0} 1 ${last[0].toFixed(3)} ${last[1].toFixed(3)}`;
  }

  function gauge(el, options) {
    let config = { max: 100, unit: '', label: '', ...options };
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 200 180');
    svg.setAttribute('aria-hidden', 'true');
    el.classList.add('gauge');
    el.setAttribute('role', 'meter');
    el.setAttribute('aria-valuemin', '0');
    const decorations = document.createElementNS(ns, 'g');
    svg.appendChild(decorations);
    const needle = document.createElementNS(ns, 'path');
    needle.setAttribute('d', 'M 96 104 L 100 37 L 104 104 Z');
    needle.setAttribute('class', 'gauge-needle');
    svg.appendChild(needle);
    const hub = document.createElementNS(ns, 'circle');
    hub.setAttribute('cx', '100');
    hub.setAttribute('cy', '100');
    hub.setAttribute('r', '6');
    hub.setAttribute('class', 'gauge-hub');
    svg.appendChild(hub);
    const valueText = document.createElementNS(ns, 'text');
    valueText.setAttribute('x', '100');
    valueText.setAttribute('y', '138');
    valueText.setAttribute('class', 'gauge-value');
    svg.appendChild(valueText);
    const label = document.createElementNS(ns, 'text');
    label.setAttribute('x', '100');
    label.setAttribute('y', '156');
    label.setAttribute('class', 'gauge-label');
    svg.appendChild(label);
    const extra = document.createElement('div');
    extra.className = 'gauge-extra';
    el.replaceChildren(svg, extra);
    let scaleKey = '';
    function drawScale() {
      const max = config.max > 0 && Number.isFinite(config.max) ? config.max : 1;
      const bounds = Array.isArray(config.zones) && config.zones.length >= 2 ? config.zones : [max * 0.7, max * 0.85];
      const first = Math.max(0, Math.min(max, Number(bounds[0]) || 0));
      const second = Math.max(first, Math.min(max, Number(bounds[1]) || 0));
      const key = JSON.stringify([max, first, second]);
      if (key === scaleKey) return;
      scaleKey = key;
      decorations.replaceChildren();
      [
        [0, first, 'good'],
        [first, second, 'warn'],
        [second, max, 'bad']
      ].forEach(([from, to, color]) => {
        if (to <= from) return;
        const path = document.createElementNS(ns, 'path');
        path.setAttribute('d', arcPath(from, to, max));
        path.setAttribute('class', 'gauge-zone gauge-zone-' + color);
        decorations.appendChild(path);
      });
      for (let i = 0; i <= 25; i++) {
        const major = i % 5 === 0;
        const degrees = -120 + (i * 240) / 25;
        const a = point(degrees, major ? 65 : 69);
        const b = point(degrees, 74);
        const line = document.createElementNS(ns, 'line');
        ['x1', 'y1', 'x2', 'y2'].forEach((name, index) => line.setAttribute(name, [...a, ...b][index]));
        line.setAttribute('class', 'gauge-tick');
        decorations.appendChild(line);
        if (major) {
          const pos = point(degrees, 54);
          const text = document.createElementNS(ns, 'text');
          text.setAttribute('x', pos[0]);
          text.setAttribute('y', pos[1]);
          text.setAttribute('class', 'gauge-scale');
          text.textContent = scaleNumbers(max)[i / 5];
          decorations.appendChild(text);
        }
      }
    }
    function update(value, changes = {}) {
      config = { ...config, ...changes };
      const max = Number.isFinite(config.max) && config.max > 0 ? config.max : 1;
      drawScale();
      const valid = typeof value === 'number' && Number.isFinite(value);
      needle.style.transform = `rotate(${angle(value, max)}deg)`;
      el.classList.toggle('gauge-empty', !valid);
      el.setAttribute('aria-label', config.label);
      el.setAttribute('aria-valuemax', String(max));
      if (valid) el.setAttribute('aria-valuenow', String(Math.max(0, Math.min(max, value))));
      else el.removeAttribute('aria-valuenow');
      valueText.textContent = valid ? (config.format ? config.format(value) : value.toFixed(1) + config.unit) : '—';
      label.textContent = config.label;
      extra.textContent = config.extra || '';
    }
    update(config.value);
    return { update };
  }

  const exported = { gauge, angle, scaleNumbers, arcPath };
  if (typeof module !== 'undefined') module.exports = exported;
  if (typeof window !== 'undefined') root.gauge = gauge;
})(typeof window !== 'undefined' ? window : globalThis);

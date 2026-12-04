/** Geometry findings are review evidence, not proof of a defect. */
export async function checkLayout(page, where, opts = {}) {
  return page.evaluate(({ where, limit }) => {
    const findings = [], seen = new Map();
    const rect = el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
    const visible = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 2 && r.height > 2 && s.display !== 'none' && s.visibility === 'visible' && +s.opacity > 0 && !el.closest('[inert],.motion-layer,.sr-only'); };
    const shown = el => { const r = el.getBoundingClientRect(), st = getComputedStyle(el); return r.width > 0 && r.height > 0 && st.display !== 'none' && st.visibility === 'visible'; };
    const name = el => (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 100);
    const selector = el => { if (el.id) return `#${CSS.escape(el.id)}`; const parts = []; while (el && el !== document.body) { let p = el.localName; if (el.classList.length) p += '.' + [...el.classList].map(CSS.escape).join('.'); const siblings = el.parentElement ? [...el.parentElement.children].filter(e => e.localName === el.localName) : []; if (siblings.length > 1) p += `:nth-of-type(${siblings.indexOf(el) + 1})`; parts.unshift(p); el = el.parentElement; } return parts.join(' > '); };
    let dropped = 0;
    const add = (kind, detail, elements, severity = 'medium', force = false) => { const sel = selector(elements[0]); const key = kind + '|' + sel; if (seen.has(key)) { seen.get(key).count++; return; } if (findings.length >= limit && !force) { dropped++; return; } const f = { where, kind, severity, detail, selector: sel, boxes: elements.map(rect), count: 1 }; seen.set(key, f); findings.push(f); };
    const overlap = (a, b, n) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > n && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > n;
    const inside = (a, b) => a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom;
    const els = [...document.querySelectorAll('body *')].filter(visible), runs = [];
    const cardSelector = '[data-animation-card],[data-card],[data-held-card],.fan,.held';
    for (const el of els) for (const node of el.childNodes) { if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim() || el.closest(cardSelector)) continue; const range = document.createRange(); range.selectNodeContents(node); for (const r of range.getClientRects()) if (r.width && r.height) runs.push({ el, r, text: node.textContent.trim() }); }
    for (let i = 0; i < runs.length; i++) for (let j = i + 1; j < runs.length; j++) { const a = runs[i], b = runs[j]; if (a.el !== b.el && !a.el.contains(b.el) && !b.el.contains(a.el) && overlap(a.r, b.r, 2)) add('text-overlap', `${name(a.el)} / ${name(b.el)}`, [a.el, b.el]); }
    const cards = els.filter(el => { if (el.matches('[data-animation-card],[data-card],[data-held-card]')) return true; if (!el.matches('.card')) return false; const r = el.getBoundingClientRect(), ratio = r.width / r.height; return ratio > .55 && ratio < .85 && r.width < 220; });
    for (const el of els) {
      const r = el.getBoundingClientRect(), s = getComputedStyle(el), stage = document.querySelector('.stage'), rail = document.querySelector('.table .rail');
      if (stage && stage.contains(el) && !inside(r, { left: stage.getBoundingClientRect().left - 1, top: stage.getBoundingClientRect().top - 1, right: stage.getBoundingClientRect().right + 1, bottom: stage.getBoundingClientRect().bottom + 1 })) add('off-stage', name(el), [el]);
      if (rail && el !== rail && !el.contains(rail) && el.matches('[data-animation-seat],button,label,[class*="banner"],[data-animation-card]')) { const q = rail.getBoundingClientRect(), rs = getComputedStyle(rail); const inner = { left: q.left + parseFloat(rs.borderLeftWidth), right: q.right - parseFloat(rs.borderRightWidth), top: q.top + parseFloat(rs.borderTopWidth), bottom: q.bottom - parseFloat(rs.borderBottomWidth) }; if (overlap(r, q, 0) && !inside(r, inner) && overlap(r, inner, 0)) add('rim-cross', name(el), [el, rail]); }
      if (el.matches('button,a[href],input,select,summary,[role="button"],[role="tab"]')) { const fan = el.closest('.fan') && el.matches(cardSelector); if (fan ? r.width < 24 : r.width < 44 || r.height < 44) add('tap-target', `${name(el)}: ${Math.round(r.width)} × ${Math.round(r.height)}`, [el]); }
      if (el.matches('input:not([type=radio]):not([type=checkbox]),select,textarea') && el.labels?.length && [...el.labels].every(l => l.closest('.sr-only') || getComputedStyle(l).position === 'absolute' && l.getBoundingClientRect().width < 2)) add('no-visible-label', `${name(el) || el.value}: only a screen-reader label, nothing visible says what it is`, [el]);
      if (el.matches('input,select,textarea') && !el.labels?.length && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby')) add('no-label', name(el) || el.value || el.outerHTML.slice(0, 100), [el]);
      const xcut = el.scrollWidth > el.clientWidth + 1, ycut = el.scrollHeight > el.clientHeight + 1;
      if ((xcut && /hidden|clip|auto/.test(s.overflowX)) || (ycut && /hidden|clip|auto/.test(s.overflowY)) || (xcut && s.textOverflow === 'ellipsis')) if (el.textContent.trim()) add('clipped', `${s.textOverflow === 'ellipsis' ? 'ellipsis: ' : ''}${name(el)}`, [el]);
      if (r.width >= 12 && r.height >= 12 && !el.textContent.trim() && !el.querySelector('img,svg,canvas,video') && !el.matches('img,svg,canvas,video,input,textarea,select') && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby') && !el.closest('[aria-hidden="true"],.rail,.back,.dot,.backdrop') && !el.matches('.empty,.backdrop') && (parseFloat(s.borderTopWidth) > 0 || !['transparent', 'rgba(0, 0, 0, 0)'].includes(s.backgroundColor))) add('empty-box', name(el), [el]);
      if (!el.closest(cardSelector) && (el.matches('label,[class*="badge"],[class*="count"],[class*="pill"],[class*="icon"]') || (el.childNodes.length && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())))) for (const card of cards) if (!el.contains(card) && !card.contains(el) && overlap(r, card.getBoundingClientRect(), 4)) add('over-card', `${name(el)} overlaps ${name(card)}`, [el, card]);
    }
    const rgb = color => { const m = color.match(/[\d.]+/g); return m ? m.map(Number) : [0, 0, 0, 0]; };
    const lum = c => c.slice(0, 3).map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    for (const { el } of runs) {
      const style = getComputedStyle(el), fg = rgb(style.color); let bg = [255, 255, 255]; const layers = []; let node = el, complex = false;
      while (node) { const st = getComputedStyle(node); if (st.backgroundImage !== 'none' || +st.opacity < 1) complex = true; layers.push(rgb(st.backgroundColor)); node = node.parentElement; }
      if (complex) continue;
      for (const layer of layers.reverse()) { const a = layer[3] ?? 1; bg = bg.map((v, i) => layer[i] * a + v * (1 - a)); }
      const a = fg[3] ?? 1, blended = bg.map((v, i) => fg[i] * a + v * (1 - a)); const l1 = lum(blended), l2 = lum(bg), ratio = (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05);
      const large = parseFloat(style.fontSize) >= 24 || (parseFloat(style.fontSize) >= 18.66 && parseInt(style.fontWeight) >= 700), disabled = !!el.closest(':disabled,[aria-disabled="true"]');
      if (ratio < (large ? 3 : 4.5)) add('contrast', `${disabled ? 'disabled: ' : ''}${name(el)}: ${ratio.toFixed(2)}:1`, [el], disabled ? 'info' : 'medium');
    }
    for (const run of runs) { const {el, r, text} = run; if (text.length <= 20) { const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (hit && hit !== el && !el.contains(hit) && !hit.contains(el) && !hit.closest('svg') && !(hit.matches('input[type=radio],input[type=checkbox]') && el.closest('label')?.contains(hit))) add('covered', `${name(el)} covered by ${name(hit)}`, [el, hit]); } if (/^[-+]?\d[\d,]*(?:\s*(?:points|pts))?$/i.test(text) && !el.closest('[data-animation-seat]') && el.parentElement && el.parentElement.textContent.trim() === text) add('unlabeled-metric', text, [el]); }
    const viewer = window.__ttViewer, stage = document.querySelector('.stage');
    if (viewer && window.__ttHasHand) { const seat = document.querySelector(`[data-animation-seat="${CSS.escape(viewer.id)}"]`), failures = []; if (!seat || !shown(seat)) failures.push('seat missing or hidden'); else { if (stage && !inside(seat.getBoundingClientRect(), stage.getBoundingClientRect())) failures.push('outside stage'); const total = viewer.total > 0 ? `+${viewer.total.toLocaleString('en-US')}` : viewer.total.toLocaleString('en-US'); if (!seat.textContent.includes(total)) failures.push(`total ${total} missing`); const r = seat.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (hit && hit !== seat && !seat.contains(hit)) failures.push('covered'); } if (failures.length) add('missing-own-score', failures.join('; '), [seat || stage || document.body], 'high', true); }
    if (viewer && window.__ttHasHand) {
      const named = [...document.querySelectorAll('body *')].filter(e => visible(e) && [...e.childNodes].some(n => n.nodeType === 3 && /^(you|tú|ikaw)$/i.test(n.textContent.trim()) ) );
      const byName = [...document.querySelectorAll('body *')].filter(e => visible(e) && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim() === viewer.name) && !e.closest('[role=dialog],.sheet,.card,[data-card],[data-held-card],[data-animation-card],.fan,.held,.board,.pile,.stack'));
      const tiles = new Set(byName.map(e => e.closest('[data-animation-seat],.reveal-col,section,article,.panel,li') ?? e));
      const mineSeat = document.querySelector(`[data-animation-seat="${CSS.escape(viewer.id)}"]`);
      const youPanels = named.filter(e => !e.closest('[data-animation-seat],.seat,[role=dialog],.sheet'));
      if (mineSeat && visible(mineSeat) && youPanels.length) add('duplicate-tile', `the viewer is shown twice: a seat tile and a separate "${youPanels[0].textContent.trim().slice(0, 12)}" panel`, [mineSeat, youPanels[0]], 'medium', true);
      if (tiles.size > 1) add('duplicate-tile', `"${viewer.name}" is the title of ${tiles.size} separate tiles/panels at once`, [...tiles].slice(0, 2), 'medium', true);
    }
    if (dropped) findings.push({ where, kind: 'truncated', severity: 'info', detail: `${dropped} more distinct findings were not listed (cap ${limit}); an absent finding on this page is not proof it passed`, selector: '', boxes: [], count: dropped });
    return findings;
  }, { where, limit: opts.limit ?? 40 });
}

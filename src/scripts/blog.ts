// Blog index interactions (pages/blog/index.astro):
// - a cover preview that trails the pointer over the post list, leaning with its speed;
// - the featured post tilting towards the pointer, with a spotlight that follows it;
// - topic filters that re-flow the list, animated with view transitions where available.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

// ---------- Floating preview ----------
const follower = document.querySelector<HTMLElement>('[data-follower]');
const index = document.querySelector<HTMLElement>('[data-index]');
if (follower && index && fine && !still) {
  const layers = [...follower.querySelectorAll<HTMLElement>('.layer')];
  const pos = { x: 0, y: 0, tx: 0, ty: 0, rot: 0 };
  let active = -1, frame = 0, running = false;

  const tick = () => {
    const dx = pos.tx - pos.x;
    pos.x += dx * 0.14; pos.y += (pos.ty - pos.y) * 0.14;
    pos.rot += (Math.max(-12, Math.min(12, dx * 0.12)) - pos.rot) * 0.12;
    follower.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0) rotate(${pos.rot}deg)`;
    if (active >= 0 || Math.abs(dx) > 0.5) frame = requestAnimationFrame(tick);
    else running = false;
  };
  const kick = () => { if (!running) { running = true; frame = requestAnimationFrame(tick); } };
  const place = (e: PointerEvent) => {
    // Sit to the right of the pointer, or to the left near the right edge.
    const w = follower.offsetWidth, h = follower.offsetHeight;
    pos.tx = e.clientX + 28 + w > innerWidth ? e.clientX - w - 28 : e.clientX + 28;
    pos.ty = Math.min(innerHeight - h - 16, Math.max(16, e.clientY - h / 2));
  };

  index.addEventListener('pointermove', (e) => {
    place(e);
    const row = (e.target as HTMLElement).closest<HTMLElement>('.row');
    const i = row ? Number(row.dataset.i) : -1;
    if (i !== active) {
      if (active < 0) { pos.x = pos.tx; pos.y = pos.ty; } // appear where the pointer is
      layers.forEach((l, k) => l.classList.toggle('on', k === i));
      active = i;
      follower.classList.toggle('on', i >= 0);
    }
    kick();
  });
  index.addEventListener('pointerleave', () => {
    active = -1;
    follower.classList.remove('on');
    layers.forEach((l) => l.classList.remove('on'));
  });
  addEventListener('scroll', () => { if (active >= 0) { follower.classList.remove('on'); active = -1; } }, { passive: true });
  void frame;
}

// ---------- Featured post tilt and spotlight ----------
const lead = document.querySelector<HTMLElement>('[data-lead]');
if (lead && fine && !still) {
  lead.addEventListener('pointermove', (e) => {
    const r = lead.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    lead.style.setProperty('--ry', `${(x - 0.5) * 5}deg`);
    lead.style.setProperty('--rx', `${(0.5 - y) * 5}deg`);
    lead.style.setProperty('--sx', `${x * 100}%`);
    lead.style.setProperty('--sy', `${y * 100}%`);
  });
  lead.addEventListener('pointerleave', () => { lead.style.setProperty('--rx', '0deg'); lead.style.setProperty('--ry', '0deg'); });
}

// ---------- Topic filters ----------
const filters = document.querySelector<HTMLElement>('[data-filters]');
if (filters) {
  const posts = [...document.querySelectorAll<HTMLElement>('[data-post]')];
  const empty = document.querySelector<HTMLElement>('[data-empty]');
  const apply = (topic: string) => {
    let shown = 0;
    for (const p of posts) {
      const match = !topic || (p.dataset.tags ?? '').split(' ').includes(topic);
      p.hidden = !match;
      if (match) { shown++; p.classList.add('in'); }
    }
    if (empty) empty.hidden = shown > 0;
    for (const b of filters.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.topic === topic));
  };
  filters.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    const go = () => apply(b.dataset.topic ?? '');
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (doc.startViewTransition && !still) doc.startViewTransition(go); else go();
  });
}

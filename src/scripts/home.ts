// Scroll-driven parts of the home page:
// - the manifesto pins and lights up word by word as you scroll through it;
// - the journey pins and its timeline slides sideways, with a rail that fills as you go.
// Both stay plain, readable sections with reduced motion or on narrow screens (the journey).
const still = matchMedia('(prefers-reduced-motion: reduce)');
const wide = matchMedia('(min-width: 52rem)');
const clamp = (v: number) => Math.min(1, Math.max(0, v));
// 0 when the section's top reaches the top of the screen, 1 when its bottom reaches the bottom.
const progress = (el: HTMLElement) => {
  const r = el.getBoundingClientRect();
  return clamp(-r.top / Math.max(1, r.height - innerHeight));
};

const manifesto = document.querySelector<HTMLElement>('[data-manifesto]');
const journey = document.querySelector<HTMLElement>('[data-journey]');

// The portrait leans towards the pointer, with a glare that follows it.
const tilt = document.querySelector<HTMLElement>('[data-tilt] .frame');
if (tilt && !still.matches && matchMedia('(hover: hover)').matches) {
  addEventListener('pointermove', (e) => {
    const r = tilt.getBoundingClientRect();
    const x = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (innerWidth / 2)));
    const y = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (innerHeight / 2)));
    tilt.style.setProperty('--ry', `${x * 10}deg`);
    tilt.style.setProperty('--rx', `${-y * 8}deg`);
    tilt.style.setProperty('--gx', `${50 + x * 40}%`);
    tilt.style.setProperty('--gy', `${50 + y * 40}%`);
  }, { passive: true });
}

if (!still.matches) {
  const words = manifesto ? [...manifesto.querySelectorAll<HTMLElement>('.words span')] : [];
  manifesto?.classList.add('live');

  const track = journey?.querySelector<HTMLElement>('[data-track]');
  const fill = journey?.querySelector<HTMLElement>('[data-fill]');
  const stops = track ? [...track.children] as HTMLElement[] : [];
  let pinned = false, distance = 0;

  const layout = () => {
    if (!journey || !track) return;
    pinned = wide.matches;
    journey.classList.toggle('live', pinned);
    if (!pinned) { journey.style.height = ''; track.style.transform = ''; return; }
    // The section is as tall as the sideways distance, plus one screen to sit pinned in.
    distance = Math.max(0, track.scrollWidth - innerWidth);
    journey.style.height = `${distance + innerHeight}px`;
  };

  let queued = false;
  const update = () => {
    queued = false;
    if (manifesto && words.length) {
      // Finish lighting a little before the pin releases.
      const lit = clamp(progress(manifesto) / 0.8) * words.length;
      words.forEach((w, i) => w.classList.toggle('on', i < lit));
    }
    if (pinned && journey && track) {
      const p = progress(journey);
      track.style.transform = `translate3d(${-p * distance}px, 0, 0)`;
      if (fill) fill.style.transform = `scaleX(${p})`;
      // A stop lights up once it slides past two thirds of the screen.
      for (const s of stops) s.classList.toggle('on', s.getBoundingClientRect().left < innerWidth * 0.66);
    }
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };

  layout();
  update();
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', () => { layout(); queue(); });
  wide.addEventListener('change', () => { layout(); queue(); });
  document.fonts?.ready.then(() => { layout(); queue(); });
}

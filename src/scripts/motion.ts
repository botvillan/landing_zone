// Site-wide motion: smooth wheel scrolling, the header that firms up once you scroll,
// and cards, rows and sections that rise into view.
// Nothing here hides content without JavaScript, and reduced motion turns it all off.
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

const root = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

if (!still) new Lenis({ autoRaf: true, anchors: true, allowNestedScroll: true, lerp: 0.09 });

const scrolled = () => root.toggleAttribute('data-scrolled', scrollY > 8);
scrolled();
addEventListener('scroll', scrolled, { passive: true });

if (!still && 'IntersectionObserver' in window) {
  // Only things below the fold get the reveal, so nothing on screen at load blinks out and back.
  // Cards animate with pure CSS where scroll-driven animations exist (see global.css).
  const cards = CSS.supports('animation-timeline: view()') ? '' : '.cards > li, ';
  const items = [...document.querySelectorAll<HTMLElement>(`${cards}.bar, .rows li, .reveal-me`)]
    .filter((el) => el.getBoundingClientRect().top > innerHeight * 0.92);
  const io = new IntersectionObserver((entries) => {
    let i = 0;
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const el = e.target as HTMLElement;
      el.style.setProperty('--delay', `${i++ * 70}ms`);
      el.classList.add('in');
      io.unobserve(el);
    }
  }, { rootMargin: '0px 0px -8% 0px' });
  for (const el of items) {
    el.classList.add('reveal');
    io.observe(el);
  }
}

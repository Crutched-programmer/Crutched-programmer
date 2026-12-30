(() => {
  const links = [...document.querySelectorAll('.site-header a[href^="#"]')];
  const sections = [...document.querySelectorAll('.section')];
  const root = document.documentElement;
  const themeToggle = document.querySelector('.theme-toggle');
  const themeLabel = themeToggle.querySelector('.theme-label');
  const themeIcon = themeToggle.querySelector('.theme-icon');
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const themeKey = 'portfolio-theme';

  const updateThemeColor = () => {
    const accent = getComputedStyle(root).getPropertyValue('--active-accent').trim();
    themeColor.setAttribute('content', root.dataset.theme === 'light' ? accent : '#000000');
  };

  const setTheme = theme => {
    const isLight = theme === 'light';
    root.dataset.theme = isLight ? 'light' : 'dark';
    themeToggle.setAttribute('aria-pressed', String(isLight));
    themeToggle.setAttribute('aria-label', `Switch to ${isLight ? 'dark' : 'light'} mode`);
    themeLabel.textContent = isLight ? 'dark' : 'light';
    themeIcon.textContent = isLight ? '◐' : '☼';
    updateThemeColor();
  };

  const savedTheme = localStorage.getItem(themeKey);
  setTheme(savedTheme === 'light' ? 'light' : 'dark');

  themeToggle.addEventListener('click', () => {
    const nextTheme = root.dataset.theme === 'light' ? 'dark' : 'light';
    localStorage.setItem(themeKey, nextTheme);
    setTheme(nextTheme);
  });

  links.forEach(link => {
    link.addEventListener('click', event => {
      const target = document.querySelector(link.getAttribute('href'));
      if (!target) return;
      event.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  if (typeof IntersectionObserver === 'function') {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) entry.target.classList.add('is-visible');
      });
    }, { threshold: 0.08 });

    sections.forEach(section => observer.observe(section));
  }

  // Tiny active-section cue without introducing any extra colours.
  const setActive = () => {
    const y = window.scrollY + 140;
    let current = sections[0];

    for (const section of sections) {
      if (section.offsetTop <= y) current = section;
    }

    root.style.setProperty('--active-accent', getComputedStyle(current).getPropertyValue('--accent').trim());
    updateThemeColor();

    links.forEach(link => {
      link.style.borderColor =
        link.getAttribute('href') === `#${current.id}` ? 'currentColor' : 'transparent';
    });
  };

  window.addEventListener('scroll', setActive, { passive: true });
  setActive();
})();

// ── Cartridge console (Host-it) + vinyl deck (music) ──
// Same pattern for both: a shelf/stack of items, drag-and-drop
// (click/tap as fallback) onto a slot, and a pixel screen that
// reflects the inserted item.

const wireDrop = (slot, onDrop) => {
  if (!slot) return;
  slot.addEventListener('dragover', e => { e.preventDefault(); slot.classList.add('hover'); });
  slot.addEventListener('dragleave', () => slot.classList.remove('hover'));
  slot.addEventListener('drop', e => {
    e.preventDefault();
    slot.classList.remove('hover');
    const id = e.dataTransfer.getData('text/plain');
    if (id) onDrop(id);
  });
};

// First interaction dims the how-to hints
const markUsed = id => document.getElementById(id)?.classList.add('used');

// Project console: each cartridge IS a project. Drop one into
// the slot (or the TV itself) and its original card is cloned
// from the hidden vault onto the screen.
(() => {
  const vault = document.getElementById('project-vault');
  const slotEl = document.getElementById('tv-card-slot');
  if (!vault || !slotEl) return;

  const cards = [...vault.querySelectorAll('.project-card')];
  const shelf = document.getElementById('cart-shelf');
  const catEl = document.getElementById('tv-cat');
  const screen = document.getElementById('tv-screen');
  const tabColors = ['#7fd1c0', '#9ec5ff', '#ffd3b6', '#dcedc1', '#b8a7e8', '#ffaaa5', '#f2e05a', '#e8a7c8'];
  let carts = [];

  const load = i => {
    const card = cards[i];
    if (!card) return;
    slotEl.innerHTML = '';
    slotEl.appendChild(card.cloneNode(true));
    const meta = card.querySelector('.project-meta span');
    if (catEl && meta) catEl.textContent = meta.textContent.toUpperCase();
    carts.forEach((c, x) => c.classList.toggle('active', x === i));
  };

  cards.forEach((card, i) => {
    if (!shelf) return;
    const name = card.querySelector('h3');
    const b = document.createElement('button');
    b.className = 'cartridge';
    b.draggable = true;
    b.innerHTML = `<span class="cart-tab" style="background:${tabColors[i % tabColors.length]}"></span><b>${name ? name.textContent : '???'}</b>`;
    shelf.appendChild(b);
    carts.push(b);
    b.addEventListener('dragstart', e => e.dataTransfer.setData('text/plain', String(i)));
    b.addEventListener('click', () => { markUsed('cart-hint'); load(i); });
  });

  wireDrop(document.getElementById('console-slot'), i => { markUsed('cart-hint'); load(+i); });
  wireDrop(screen, i => { markUsed('cart-hint'); load(+i); }); // dropping on the TV itself counts too
  load(0);
})();

// Vinyl deck: discs -> slot, pixel OLED shows the song info
(() => {
  const slot = document.getElementById('vinyl-slot');
  const deck = document.getElementById('vinyl-deck');
  if (!slot || !deck) return;

  const title = document.getElementById('oled-title');
  const sub = document.getElementById('oled-sub');
  const idx = document.getElementById('oled-idx');
  const spinLabel = document.getElementById('spin-label');
  const now = document.getElementById('vinyl-now');
  const frames = [...document.querySelectorAll('.vinyl-frames iframe')];
  const discs = [...document.querySelectorAll('.vinyl')];

  const play = d => {
    frames.forEach(f => { f.hidden = f.dataset.release !== d.dataset.release; });
    discs.forEach(x => x.classList.toggle('active', x === d));
    title.textContent = d.dataset.release.toUpperCase();
    sub.textContent = d.dataset.meta || '';
    idx.textContent = `TRK ${(discs.indexOf(d) + 1).toString().padStart(2, '0')}`;
    spinLabel.textContent = d.dataset.release.charAt(0).toUpperCase();
    if (now) now.textContent = `Now playing · ${d.dataset.release}`;
  };

  discs.forEach((d, i) => {
    d.addEventListener('dragstart', e => e.dataTransfer.setData('text/plain', String(i)));
    d.addEventListener('click', () => { markUsed('disc-hint'); play(d); });
  });
  wireDrop(slot, i => { const d = discs[+i]; if (d) { markUsed('disc-hint'); play(d); } });
  deck.addEventListener('drop', e => {   // dropping anywhere on the deck counts
    const d = discs[+e.dataTransfer.getData('text/plain')];
    if (d) { markUsed('disc-hint'); play(d); }
  });
  slot.addEventListener('click', () => {
    const active = document.querySelector('.vinyl.active');
    if (active) play(active);
  });
  document.querySelector('.vinyl-stack')?.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const active = document.querySelector('.vinyl.active') || discs[0];
    const i = discs.indexOf(active);
    const next = discs[(i + (e.key === 'Enter' ? 1 : discs.length - 1)) % discs.length];
    play(next);
    e.preventDefault();
  });
})();

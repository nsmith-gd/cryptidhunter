import { developerHtml } from './menu.js';

// Developer page (#221): the quick test of Level 1 and every test area (gym), off the title screen.
const root = document.getElementById('developer');
root.innerHTML = developerHtml();
root.querySelector('#play-level1')?.focus();

// #336 An entry whose page isn't built yet (data-pending) stays greyed and unclickable until the page answers. A dev
// server answers a missing page with the title page, so the page must also name itself (oro-medonte) to count.
for (const a of root.querySelectorAll('a[data-pending]')) {
  const off = (e) => e.preventDefault();
  a.addEventListener('click', off);
  a.querySelector('small')?.insertAdjacentText('beforeend', ' · coming soon');
  fetch(a.getAttribute('href'), { cache: 'no-store' }).then((r) => (r.ok ? r.text() : '')).then((t) => {
    if (!/oro-?medonte/i.test(t)) return;
    a.classList.remove('pending'); a.removeEventListener('click', off);
    const s = a.querySelector('small'); if (s) s.textContent = s.textContent.replace(' · coming soon', '');
  }).catch(() => {});
}

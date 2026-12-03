import { developerHtml } from './menu.js';

// Developer page (#221): the quick test of Level 1 and every test area (gym), off the title screen.
const root = document.getElementById('developer');
root.innerHTML = developerHtml();
root.querySelector('#play-level1')?.focus();

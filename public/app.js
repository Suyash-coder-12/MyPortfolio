const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const navigation = $('#main-nav');
const menuButton = $('.menu-button');
function closeMenu() {
  navigation.classList.remove('open');
  menuButton.setAttribute('aria-expanded', 'false');
  menuButton.setAttribute('aria-label', 'Open navigation');
}
menuButton.addEventListener('click', () => {
  const expanded = menuButton.getAttribute('aria-expanded') === 'true';
  if (expanded) return closeMenu();
  navigation.classList.add('open');
  menuButton.setAttribute('aria-expanded', 'true');
  menuButton.setAttribute('aria-label', 'Close navigation');
});
navigation.addEventListener('click', closeMenu);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && navigation.classList.contains('open')) {
    closeMenu();
    menuButton.focus();
  }
});
window.matchMedia('(min-width: 741px)').addEventListener('change', closeMenu);

const filters = $$('[data-filter]');
const cards = $$('.card');
filters.forEach(button => button.addEventListener('click', () => {
  const choice = button.dataset.filter;
  filters.forEach(filter => filter.setAttribute('aria-pressed', String(button === filter)));
  cards.forEach(card => { card.hidden = choice !== 'all' && card.dataset.category !== choice; });
  $('.work-archive').hidden = choice === 'game';
  const count = cards.filter(card => !card.hidden).length;
  $('#filter-status').textContent = count + ' featured ' + (count === 1 ? 'project' : 'projects') + ' shown.';
}));

const fineMotion = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
for (const tile of $$('.tilt-target')) {
  tile.addEventListener('pointermove', event => {
    if (!fineMotion.matches) return;
    const rect = tile.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    tile.style.setProperty('--tilt-x', (-y * 8).toFixed(2) + 'deg');
    tile.style.setProperty('--tilt-y', (x * 10).toFixed(2) + 'deg');
  });
  tile.addEventListener('pointerleave', () => {
    tile.style.removeProperty('--tilt-x');
    tile.style.removeProperty('--tilt-y');
  });
}

const projects = {
  neuronova: {
    title: 'NeuroNova AI Core', kind: 'AI assistant',
    description: 'NeuroNova listens for a custom wake word and connects voice commands to desktop actions. The project pairs Python voice processing with a Java interface for operating-system controls.',
    stack: ['Python', 'Voice recognition', 'Java'],
    url: 'https://anime-ai-gamma.vercel.app', button: 'Visit project'
  },
  hirehub: {
    title: 'HireHub', kind: 'Web application',
    description: 'HireHub brings recruitment into one single-page application. Its JavaScript interface keeps hiring records in sync through Firebase, with database access rules controlling how records are read and updated.',
    stack: ['JavaScript', 'Firebase', 'NoSQL'],
    url: 'https://github.com/Suyash-coder-12/HireHub', button: 'View repository'
  }
};

const dialog = $('#project-dialog');
const body = $('#dialog-body');
let game = null;
let launchVersion = 0;
let opener = null;
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
function showDetails(key, project) {
  const block = element('div', 'project-details');
  const image = element('img');
  image.src = 'assets/art/' + key + '.webp';
  image.alt = '';
  const stack = element('div', 'tech-tags');
  for (const skill of project.stack) stack.append(element('span', '', skill));
  const link = element('a', 'button dark', project.button);
  link.href = project.url;
  link.target = '_blank';
  link.rel = 'noopener';
  block.append(image, element('p', '', project.description), stack, link);
  body.append(block);
}
async function openProject(button) {
  opener = button;
  const request = ++launchVersion;
  const key = button.dataset.project;
  const isGame = key === 'signal-run';
  const project = projects[key];
  $('#dialog-title').textContent = isGame ? 'Signal Run' : project.title;
  $('#dialog-kind').textContent = isGame ? 'Playable portfolio demo' : project.kind;
  dialog.classList.toggle('game-dialog', isGame);
  body.replaceChildren();
  if (!isGame) showDetails(key, project);
  dialog.showModal();
  dialog.scrollTop = 0;
  document.body.classList.add('modal-open');
  if (isGame) {
    const host = element('div');
    host.id = 'game-host';
    host.setAttribute('aria-busy', 'true');
    body.append(host);
    try {
      const { mountGame } = await import('./assets/game/game.js');
      if (request !== launchVersion || !dialog.open) return;
      game = mountGame(host);
    } catch {
      host.textContent = 'The game could not load. Close this window and try again.';
    } finally {
      host.removeAttribute('aria-busy');
    }
  }
}
$$('[data-project]').forEach(button => button.addEventListener('click', () => openProject(button)));
$('#close-dialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
});
dialog.addEventListener('close', () => {
  launchVersion++;
  game?.destroy();
  game = null;
  body.replaceChildren();
  document.body.classList.remove('modal-open');
  opener?.focus({preventScroll:true});
});

const email = 'rathodsuyash52@gmail.com';
const copyButton = $('#copy-email');
let copyTimer;
copyButton.addEventListener('click', async () => {
  clearTimeout(copyTimer);
  const status = $('#copy-status');
  try {
    await navigator.clipboard.writeText(email);
    $('span', copyButton).textContent = 'Copied';
    status.textContent = 'Email address copied.';
  } catch {
    const range = document.createRange();
    range.selectNodeContents($('.email-link'));
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    $('span', copyButton).textContent = 'Email selected';
    status.textContent = 'Email address selected. Use your device’s copy command.';
  }
  copyTimer = setTimeout(() => {
    $('span', copyButton).textContent = 'Copy email';
    status.textContent = '';
  }, 2500);
});

import('./assets/portrait/motion.js').then(({ startPortrait }) => {
  startPortrait(document.querySelector('#portrait-viewer'));
}).catch(() => {
  document.querySelector('#portrait-model').removeAttribute('tabindex');
  document.querySelector('#portrait-viewer .viewer-label').textContent = 'Portrait';
});

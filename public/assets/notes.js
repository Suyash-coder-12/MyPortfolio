const archive = document.getElementById('notes');
const form = document.getElementById('notes-form');
const password = document.getElementById('notes-password');
const feedback = document.getElementById('notes-feedback');
const results = document.getElementById('notes-results');
const list = document.getElementById('notes-list');
const lock = document.getElementById('notes-lock');
const submitButton = form.querySelector('button');
const documentBase = 'https://raw.githubusercontent.com/Suyash-coder-12/MyPortfolio/main/assets/';

function openLinkedArchive() {
  if (location.hash === '#notes') archive.open = true;
}
openLinkedArchive();
window.addEventListener('hashchange', openLinkedArchive);

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submitButton.disabled) return;
  submitButton.disabled = true;
  feedback.textContent = 'Opening archive…';
  try {
    const response = await fetch('/api/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: password.value })
    });
    if (response.status === 401 || response.status === 400) {
      feedback.textContent = 'Incorrect archive password. Try again.';
      password.focus();
      password.select();
      return;
    }
    if (!response.ok) throw new Error('Archive unavailable');
    const notes = await response.json();
    const items = notes.map(([title, filename]) => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = documentBase + encodeURIComponent(filename);
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = title;
      item.append(link);
      return item;
    });
    list.replaceChildren(...items);
    password.value = '';
    form.hidden = true;
    results.hidden = false;
    feedback.textContent = notes.length + ' PDF resources';
    lock.focus({ preventScroll: true });
  } catch {
    feedback.textContent = 'The archive could not be loaded. Please try again.';
  } finally {
    submitButton.disabled = false;
  }
});

lock.addEventListener('click', () => {
  list.replaceChildren();
  results.hidden = true;
  form.hidden = false;
  feedback.textContent = '';
  password.focus();
});

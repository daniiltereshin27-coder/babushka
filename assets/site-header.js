'use strict';

// Browsers may require a user gesture before allowing background music.
const MUSIC_VOLUME = 0.45;
const music = document.querySelector('#background-music');
const soundButton = document.querySelector('.sound-toggle');
// Keep the original desktop position; mobile sound travels with the shared header.
const soundHome = document.createComment('sound-toggle desktop position');
soundButton.before(soundHome);
const telegramIcon = document.querySelector('.header-telegram');
const telegramHome = document.createComment('Telegram desktop position');
telegramIcon.before(telegramHome);
const mobileHeader = window.matchMedia('(max-width: 900px)');
function placeSoundButton() {
  if (mobileHeader.matches) {
    document.querySelector('.menu-toggle').before(soundButton, telegramIcon);
  } else {
    soundHome.after(soundButton);
    telegramHome.after(telegramIcon);
  }
}
placeSoundButton();
mobileHeader.addEventListener('change', placeSoundButton);
const muteKey = 'bx-site-muted';
function saveMusicPreference(enabled) {
  const value = enabled ? 'no' : 'yes';
  try {
    localStorage.setItem(muteKey, value);
  } catch {
    try { sessionStorage.setItem(muteKey, value); } catch { /* Keep the choice in memory. */ }
  }
}
function readMusicPreference(fallback) {
  try {
    const stored = localStorage.getItem(muteKey);
    if (stored !== null) return stored !== 'yes';
  } catch { /* Try the current tab's storage. */ }
  try {
    const previous = sessionStorage.getItem(muteKey);
    if (previous !== null) {
      saveMusicPreference(previous !== 'yes');
      return previous !== 'yes';
    }
  } catch { /* Storage may be disabled. */ }
  return fallback;
}
let wantsMusic = readMusicPreference(true);
let musicPending = false;
// Request audio after the first scene is ready; user gestures can start it earlier.
music.autoplay = false;
music.volume = MUSIC_VOLUME;
music.muted = !wantsMusic;
soundButton.hidden = false;

function updateSoundButton() {
  const playing = !music.paused && !music.muted;
  soundButton.dataset.sound = wantsMusic ? (playing ? 'playing' : 'waiting') : 'off';
  soundButton.setAttribute('aria-pressed', String(playing));
  soundButton.setAttribute('aria-label', music.error ? 'Музыка недоступна' : playing ? 'Выключить музыку' : 'Включить музыку');
  soundButton.disabled = Boolean(music.error);
}
function startMusic() {
  if (!wantsMusic || musicPending || document.hidden || music.error) return;
  musicPending = true;
  music.play().then(() => {
    if (!wantsMusic || document.hidden) music.pause();
  }).catch(() => {
    // Autoplay denial is expected; retry directly inside the next user gesture.
  }).finally(() => {
    musicPending = false;
    updateSoundButton();
  });
}
function applyMusicPreference(enabled) {
  wantsMusic = enabled;
  music.muted = !enabled;
  if (enabled) startMusic();
  else music.pause();
  updateSoundButton();
}
soundButton.addEventListener('click', () => {
  const enabled = !wantsMusic || music.paused;
  saveMusicPreference(enabled);
  applyMusicPreference(enabled);
});
window.addEventListener('storage', event => {
  if (event.key === muteKey || event.key === null) {
    applyMusicPreference(readMusicPreference(wantsMusic));
  }
});
window.addEventListener('pageshow', event => {
  if (event.persisted) applyMusicPreference(readMusicPreference(wantsMusic));
});
function unlockMusic(event) {
  if (event.target.closest?.('.sound-toggle') || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
  if (wantsMusic && music.paused) startMusic();
}
document.addEventListener('click', unlockMusic);
document.addEventListener('keydown', unlockMusic);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) music.pause();
  else startMusic();
});
['playing', 'pause', 'error'].forEach(event => music.addEventListener(event, updateSoundButton));
music.addEventListener('playing', () => {
  if (!wantsMusic || document.hidden) music.pause();
});
updateSoundButton();
const musicStartup = setTimeout(startMusic, 10000);
document.addEventListener('bx:scene-ready', () => {
  clearTimeout(musicStartup);
  startMusic();
}, {once:true});

const menuButton = document.querySelector('.menu-toggle');
const navigation = document.querySelector('#navigation');
function closeMenu() {
  navigation.classList.remove('is-open');
  menuButton.setAttribute('aria-expanded', 'false');
  menuButton.setAttribute('aria-label', 'Открыть меню');
}
menuButton.addEventListener('click', () => {
  const open = menuButton.getAttribute('aria-expanded') !== 'true';
  navigation.classList.toggle('is-open', open);
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
});
navigation.addEventListener('click', event => { if (event.target.closest('a')) closeMenu(); });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menuButton.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menuButton.focus();
  }
});
document.addEventListener('click', event => { if (!event.target.closest('.header')) closeMenu(); });
mobileHeader.addEventListener('change', closeMenu);
document.documentElement.classList.add('js');

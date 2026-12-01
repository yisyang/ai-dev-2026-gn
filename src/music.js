// Looping background music and its mute button. Browsers block sound until the player
// interacts with the page, so playback starts on the first click or key press.
(function () {
  const STORAGE_KEY = 'animal-atlas-muted';
  const VOLUME = 0.5;
  const button = document.getElementById('mute');
  const music = new Audio('public/assets/music.mp3');
  music.loop = true;
  music.volume = VOLUME;

  // Storage can be unavailable (private mode, blocked site data); muting still works.
  try { music.muted = localStorage.getItem(STORAGE_KEY) === 'true'; } catch { /* not remembered */ }

  function render() {
    const [icon, words] = music.muted ? ['🔇', 'Unmute music'] : ['🔊', 'Mute music'];
    // A narrow screen shows only the icon, so the name is also set on the button.
    const label = Object.assign(document.createElement('span'), { className: 'label', textContent: ` ${words}` });
    button.replaceChildren(icon, label);
    button.setAttribute('aria-label', words);
  }

  // A rejected play() leaves the music paused, so the next interaction tries again.
  function start() {
    if (music.paused) music.play().catch(() => {});
  }

  // Capture phase, so game handlers that stop an event cannot keep the music from starting.
  for (const type of ['click', 'keydown']) document.addEventListener(type, start, true);

  // A mouse click must not leave focus here, or Space and Enter would toggle sound
  // when the player means to start the clock.
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', () => {
    music.muted = !music.muted;
    try { localStorage.setItem(STORAGE_KEY, String(music.muted)); } catch { /* not remembered */ }
    render();
  });

  render();
})();

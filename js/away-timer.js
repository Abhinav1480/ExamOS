// The Windows launcher pairs only the local page it opened. The stream also
// tells the launcher when that tab has gone away, even if the browser exits.
function connectDesktopClock() {
  const pair = /^#desk-clock=(\d{1,5})\.([a-f0-9]{48})$/.exec(location.hash);
  if (location.protocol !== 'file:' || !pair || Number(pair[1]) > 65535) return null;
  const endpoint = 'http://127.0.0.1:' + pair[1] + '/' + pair[2] + '/' + crypto.randomUUID();
  let stream;
  let last = '';
  let sequence = 0;
  const bridge = {
    connected: false,
    onChange: null,
    send(state, closing = false) {
      const value = JSON.stringify(state);
      if (!bridge.connected || (!closing && value === last)) return;
      last = value;
      const body = JSON.stringify({ ...state, sequence: ++sequence });
      fetch(endpoint + '/state', { method: 'POST', body, keepalive: closing, credentials: 'omit', referrerPolicy: 'no-referrer' })
        .catch(() => { if (value === last) last = ''; });
    },
  };
  function connect() {
    stream = new EventSource(endpoint + '/events');
    stream.onopen = () => {
      bridge.connected = true;
      last = '';
      bridge.onChange?.();
    };
    stream.onerror = () => {
      bridge.connected = false;
      bridge.onChange?.();
    };
  }
  connect();
  window.addEventListener('pagehide', () => {
    bridge.send({ show: false }, true);
    stream.close();
    bridge.connected = false;
  });
  window.addEventListener('pageshow', event => { if (event.persisted) connect(); });
  return bridge;
}

const desktopClock = connectDesktopClock();

function createAwayTimer({ snapshot, syncClock, pause, startTimer }) {
  const title = document.title;
  const button = document.getElementById('float-clock');
  const hint = document.getElementById('away-timer-status');
  const pip = window.documentPictureInPicture;
  const localWindows = location.protocol === 'file:' && navigator.platform.startsWith('Win');
  const launcherHint = 'For automatic display, open ExamOS Clock.pyw from the project folder.';
  let panel = null;
  let request = 0;
  let opening = false;
  let away = false;
  let dismissed = false;
  let blurDelay;

  function clockText(seconds) {
    return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
  }

  function closePanel() {
    request++;
    const previous = panel;
    panel = null;
    if (previous && !previous.closed) previous.close();
  }

  function render() {
    const { running, deadline, label, duration } = snapshot();
    const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    const display = clockText(seconds);
    document.title = running && away ? display + ' · ' + label + ' | ExamOS' : title;
    desktopClock?.send(running && away ? { show: true, deadline, duration, label } : { show: false });
    if (!panel || panel.closed || !running) return;
    panel.document.querySelector('output').textContent = display;
    panel.document.querySelector('.clock-mode').textContent = label;
    panel.document.body.style.setProperty('--sweep', Math.min(1, seconds / duration) * 360 + 'deg');
    panel.document.body.style.setProperty('--hand', (seconds % 60) * 6 + 'deg');
  }

  function updateControls() {
    button.hidden = !!desktopClock?.connected || !pip;
    hint.textContent = desktopClock?.connected ? 'Your desk clock appears automatically when you leave ExamOS.' :
      localWindows ? launcherHint : pip ? '' : 'The desktop version of Chrome or Edge supports the floating clock.';
  }

  async function openPanel(manual = false) {
    if (!pip || desktopClock?.connected || panel || opening || !snapshot().running || (!manual && dismissed)) return;
    const ticket = ++request;
    opening = true;
    try {
      const win = await pip.requestWindow({ width: 260, height: 102 });
      if (request !== ticket || !snapshot().running || (!manual && !away)) { win.close(); return; }
      const doc = win.document;
      doc.title = 'ExamOS · Desk clock';
      const style = doc.createElement('link');
      style.rel = 'stylesheet';
      style.href = new URL('css/floating-clock.css', document.baseURI).href;
      doc.head.append(style);
      doc.body.innerHTML = '<div class="clock-dial" aria-hidden="true"><i></i></div>' +
        '<div class="clock-reading"><small>ExamOS <span>/</span> <b class="clock-mode"></b></small><output role="timer" aria-live="off"></output></div>' +
        '<button type="button" aria-label="Pause timer" title="Pause timer">Ⅱ</button>';
      doc.querySelector('button').addEventListener('click', pause);
      panel = win;
      dismissed = false;
      hint.textContent = '';
      win.addEventListener('pagehide', () => {
        if (panel === win) { panel = null; dismissed = true; }
      }, { once: true });
      win.setInterval(syncClock, 1000);
      render();
    } catch {
      if (manual) hint.textContent = 'The browser could not open the clock. Try desktop Chrome or Edge.';
      else if (request === ticket) hint.textContent = 'Use Float clock before switching away.' + (localWindows ? ' ' + launcherHint : '');
    } finally {
      opening = false;
    }
  }

  function attention() {
    const outside = document.hidden || !document.hasFocus();
    if (outside !== away) {
      away = outside;
      dismissed = false;
      if (!away) closePanel();
      else if (snapshot().running && !desktopClock?.connected) openPanel();
    }
    syncClock();
    render();
  }

  function onBlur() {
    clearTimeout(blurDelay);
    blurDelay = setTimeout(attention, 100);
  }

  function start() {
    dismissed = false;
    if (pip && navigator.mediaSession && !desktopClock?.connected) {
      try {
        navigator.mediaSession.setActionHandler('enterpictureinpicture', () => {
          if (!snapshot().running || (!document.hidden && document.hasFocus())) return;
          away = true;
          openPanel();
        });
      } catch { /* Optional browser-initiated PiP. */ }
    }
    attention();
  }

  function stop() {
    closePanel();
    desktopClock?.send({ show: false });
    document.title = title;
    if (pip && navigator.mediaSession) {
      try { navigator.mediaSession.setActionHandler('enterpictureinpicture', null); } catch {}
    }
    updateControls();
  }

  button.addEventListener('click', () => {
    if (!snapshot().running) startTimer();
    openPanel(true);
  });
  button.title = 'Open a movable, always-on-top countdown';
  if (desktopClock) desktopClock.onChange = () => {
    if (desktopClock.connected) closePanel();
    updateControls();
    attention();
  };
  document.addEventListener('visibilitychange', attention);
  window.addEventListener('blur', onBlur);
  window.addEventListener('focus', attention);
  window.addEventListener('pageshow', attention);
  window.addEventListener('pagehide', () => { clearTimeout(blurDelay); closePanel(); });
  updateControls();
  return { start, stop, render };
}

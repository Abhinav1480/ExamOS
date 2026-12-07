/* Physical study objects. Each model is drawn in local x/y coordinates with
   its thickness along z, then viewed through one shared CSS camera. */
(() => {
  const exhibits = ['Field notebooks', 'Focus timer', 'Revision cards'];
  const contours = Array.from({ length: 12 }, (_, n) =>
    '<i style="--n:' + n + '"></i>').join('');

  function book(kind, cover, spine) {
    return '<div class="volume ' + kind + '">' +
      '<div class="volume-bottom"></div><div class="volume-pages long-edge"></div>' +
      '<div class="volume-pages short-edge"></div><div class="volume-pages back-edge"></div>' +
      '<div class="volume-spine">' + spine + '</div><div class="volume-cover">' + cover + '</div></div>';
  }

  function notebooks() {
    const front = '<div class="cover-imprint">EXAM OS &nbsp; / &nbsp; PAPER SERIES</div>' +
      '<strong class="cover-title">Field<br>Notes.</strong>' +
      '<div class="cover-contours">' + contours + '</div>' +
      '<div class="cover-foot"><b>RULED EDITION</b><span>NO. 01</span></div>';
    return book('reference-book', '<span class="under-title">Reference</span>', 'REFERENCE &nbsp; / &nbsp; III') +
      book('practice-book', '<span class="under-title">Practice</span>', 'PRACTICE &nbsp; / &nbsp; II') +
      book('field-book', front, 'FIELD NOTES &nbsp; / &nbsp; I') +
      '<div class="desk-pencil"><i></i></div>';
  }

  function timer() {
    const sides = Array.from({ length: 48 }, (_, n) =>
      '<i class="timer-side" style="--angle:' + n * 7.5 + 'deg"></i>').join('');
    const marks = Array.from({ length: 60 }, (_, n) =>
      '<i class="dial-tick' + (n % 5 === 0 ? ' major' : '') + '" style="--angle:' + n * 6 + 'deg"></i>').join('');
    return '<div class="physical-timer">' + sides + '<div class="timer-base"></div><div class="clock-face">' +
      marks + '<small>EXAM OS</small><strong>Focus</strong><span>25 MINUTES</span>' +
      '<div class="clock-hand"></div><i class="clock-pin"></i></div></div>';
  }

  function revisionCards() {
    return book('index-card card-back', '', '') + book('index-card card-mid', '', '') +
      book('index-card card-front', '<div class="card-rule">EXAM OS &nbsp; / &nbsp; REVISION</div>' +
      '<strong>Active<br><em>recall.</em></strong><div class="card-lines"></div><small>QUESTION CARD &nbsp; / &nbsp; 01</small>', '');
  }

  // A solid starts at its lower northwest corner. Artwork lives on its
  // horizontal lid or its south-facing edge, so it rotates with the material.
  function block(material, x, y, z, w, h, depth, lid = '', face = '') {
    const bounds = `--x:${x}px;--y:${y}px;--z:${z}px;--w:${w}px;--h:${h}px;--d:${depth}px`;
    return `<div class="solid ${material}" style="${bounds}"><i class="s-lid">${lid}</i><i class="s-front">${face}</i><i class="s-right"></i><i class="s-left"></i><i class="s-back"></i><i class="s-base"></i></div>`;
  }

  function armillary() {
    const meridians = Array.from({ length: 5 }, (_, n) =>
      `<i class="meridian" style="--turn:${n * 36}deg"></i>`).join('');
    return block('walnut', -61, -44, 0, 122, 88, 12, '', '<b class="brass-plate"></b>') +
      block('brass', -43, -29, 12, 86, 58, 5) + block('brass', -7, -7, 17, 14, 14, 34) +
      '<div class="orrery"><i class="fixed-orbit"></i><div class="orbit-carriage"><i class="gold-orbit"></i>' +
      '<i class="copper-orbit"></i><div class="globe-cage">' + meridians +
      '<i class="equator"></i></div><i class="orbit-satellite"></i></div></div>';
  }

  function catalog() {
    const folder = (position, color, offset) =>
      `<div class="catalog-file" style="--slot:${position}px;--stock:${color};--tab:${offset}px"><i></i></div>`;
    return block('walnut', -76, -53, 0, 152, 101, 14) +
      block('walnut', -76, -53, 14, 152, 9, 75) +
      block('walnut', -76, -49, 14, 8, 92, 69) + block('walnut', 68, -49, 14, 8, 92, 69) +
      '<div class="catalog-drawer">' + block('linen', -68, -40, 16, 136, 92, 7) +
      folder(-25, '#9baf79', 8) + folder(-2, '#efc07b', 52) + folder(21, '#c5d995', 92) +
      block('walnut', -72, 46, 13, 144, 9, 56, '', '<b class="drawer-label">A — Z</b><b class="drawer-pull"></b>') + '</div>';
  }

  function workstation() {
    return block('metal', -89, -50, 0, 178, 112, 9, '<div class="laptop-keys"></div><i class="trackpad"></i>') +
      '<div class="laptop-hinge">' + block('evergreen', -89, -111, 0, 178, 111, 7,
        '<div class="laptop-display"><i></i><b></b></div><i class="camera-dot"></i>') + '</div>';
  }

  function pen() {
    return block('linen', -83, -70, 0, 166, 144, 4, '<div class="writing-sheet"><i class="ink-stroke"></i></div>') +
      '<div class="writing-motion"><div class="fountain-pen"><i class="pen-nib"></i><i class="pen-grip"></i>' +
      '<i class="pen-barrel"></i><i class="pen-clip"></i></div></div>';
  }

  function metronome() {
    return block('walnut', -49, -39, 0, 98, 78, 12) +
      '<div class="tempo-case"><i class="tempo-side left"></i><i class="tempo-side right"></i><i class="tempo-back"></i><i class="tempo-lid"></i>' +
      '<div class="tempo-face"><i class="tempo-scale"></i><div class="tempo-arm"><b></b></div><i class="tempo-pivot"></i></div></div>';
  }

  function calendarPage(day) {
    const month = day.toLocaleDateString(undefined, { month: 'short' });
    const weekday = day.toLocaleDateString(undefined, { weekday: 'short' });
    return `<b>${month}</b><strong>${day.getDate()}</strong><small>${weekday}</small>`;
  }

  function calendar() {
    const page = calendarPage(new Date());
    return block('evergreen', -67, -41, 0, 134, 82, 7) +
      '<div class="calendar-tent"><i class="tent-back"></i><div class="date-leaves"><div class="date-page">' + page +
      '</div><div class="date-page loose-page">' + page + '</div><i class="bind-ring r1"></i><i class="bind-ring r2"></i></div></div>';
  }

  function ascent() {
    return Array.from({ length: 5 }, (_, n) =>
      block(n % 2 ? 'sage' : 'celadon', -87 + n * 34, -30, 0, 34, 66, (n + 1) * 18)).join('') +
      '<div class="summit-flag"><i></i></div><i class="climbing-ball"></i>';
  }

  function airmail() {
    const envelope = '<i class="envelope-flap"></i><b class="postage"></b>';
    return block('sage', -88, 0, 0, 69, 49, 4, envelope) +
      block('linen', 28, -31, 0, 69, 49, 4, envelope) +
      '<div class="mail-flight"><div class="paper-plane"><i class="wing port"></i><i class="wing starboard"></i>' +
      '<i class="keel"></i></div></div>';
  }

  function mixer() {
    const tracks = Array.from({ length: 3 }, (_, n) =>
      `<div class="mix-track lane-${n}"><i></i><b></b></div>`).join('');
    return block('walnut', -76, -54, 0, 152, 108, 23, '', '<b class="brass-plate"></b>') +
      block('evergreen', -73, -53, 23, 146, 105, 4, '<div class="mix-face">' + tracks + '</div>');
  }

  const previews = [notebooks, timer, revisionCards];
  const instruments = { armillary, catalog, workstation, pen, metronome, calendar, ascent, airmail, console: mixer };
  const previewKeys = ['notebooks', 'timer', 'cards'];
  const actions = {
    notebooks: 'Spread or stack the notebooks', timer: 'Turn the sample timer dial', cards: 'Fan or gather the revision cards',
    armillary: 'Turn the armillary rings', catalog: 'Pull or push the library drawer', workstation: 'Fold or open the laptop',
    pen: 'Write a line with the fountain pen', metronome: 'Nudge the metronome', calendar: 'Preview the next calendar day',
    ascent: 'Move the marker to the next step', airmail: 'Launch the paper plane', console: 'Slide the mixing desk faders',
  };
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  // Sample the displayed pose before taking over from an idle loop or a previous
  // tap. Holding the final pose in CSS also works when animation is disabled.
  function movePart(part, property, frames, duration = 560, hold = true) {
    const start = getComputedStyle(part)[property];
    for (const effect of part.getAnimations()) {
      if (effect.id === 'desk-touch') effect.cancel();
    }
    if (hold) {
      part.style.animation = 'none';
      part.style[property] = frames[frames.length - 1];
    }
    if (!reducedMotion.matches) {
      return part.animate({ [property]: [start, ...frames] }, {
        id: 'desk-touch', duration, easing: 'cubic-bezier(.24,.7,.26,1)',
      });
    }
  }

  function interact(model, kind, count, target) {
    const open = count % 2 === 1;
    const part = selector => model.querySelector(selector);
    const pose = (selector, ...frames) => movePart(part(selector), 'transform', frames);
    switch (kind) {
      case 'notebooks':
        pose('.field-book', open ? 'translate3d(-36px,-17px,66px) rotateZ(-17deg)' : 'translate3d(-6px,-6px,54px) rotateZ(-2deg)');
        pose('.practice-book', open ? 'translate3d(24px,4px,32px) rotateZ(19deg)' : 'translate3d(1px,1px,31px) rotateZ(8deg)');
        break;
      case 'timer': {
        const minutes = [25, 50, 15][count % 3];
        part('.clock-face span').textContent = minutes + ' MINUTES';
        pose('.clock-hand', 'rotate(' + (minutes * 6 - 90) + 'deg)');
        break;
      }
      case 'cards':
        pose('.card-front', open ? 'translate3d(27px,-7px,29px) rotateZ(33deg)' : 'translateZ(20px) rotateZ(2deg)');
        pose('.card-back', open ? 'translateX(-20px) rotateZ(-26deg)' : 'rotateZ(-3deg)');
        break;
      case 'armillary':
        pose('.globe-cage', 'rotateY(22deg) rotateX(' + (count * 65) + 'deg)');
        pose('.gold-orbit', 'rotateX(' + (23 + count * 55) + 'deg)');
        break;
      case 'catalog':
        pose('.catalog-drawer', 'translateY(' + (open ? 47 : 0) + 'px)');
        break;
      case 'workstation':
        pose('.laptop-hinge', 'translateZ(9px) rotateX(' + (open ? -173 : -76) + 'deg)');
        break;
      case 'pen': {
        const row = (count - 1) % 3;
        const y = -12 + row * 18;
        const ink = part('.ink-stroke');
        ink.style.top = (35 + row * 18) + 'px';
        ink.style.animation = 'none';
        ink.style.scale = '0 1';
        movePart(ink, 'scale', ['1 1'], 640);
        movePart(part('.writing-motion'), 'transform', [
          `translate3d(-51px,${y}px,5px)`, `translate3d(-14px,${y - 5}px,5px)`,
          `translate3d(29px,${y - 6}px,5px)`, `translate3d(29px,${y - 6}px,16px)`,
        ], 760);
        break;
      }
      case 'metronome':
        movePart(part('.tempo-arm'), 'transform', ['rotate(32deg)', 'rotate(-24deg)', 'rotate(14deg)', 'rotate(-18deg)'], 900, false);
        pose('.tempo-arm b', 'translateY(' + (open ? 18 : 0) + 'px)');
        break;
      case 'calendar': {
        const day = new Date();
        day.setDate(day.getDate() + count);
        const stack = part('.date-page');
        const leaf = part('.loose-page');
        leaf.innerHTML = stack.innerHTML;
        stack.innerHTML = calendarPage(day);
        leaf.hidden = false;
        leaf.style.animation = 'none';
        leaf.style.transform = 'translateZ(1px)';
        const flip = movePart(leaf, 'transform', ['translateZ(1px) rotateX(155deg)']);
        if (flip) flip.onfinish = () => { leaf.hidden = true; };
        else leaf.hidden = true;
        break;
      }
      case 'ascent': {
        const step = count % 5;
        const x = -79 + step * 34, z = 26 + step * 18;
        pose('.climbing-ball', `translate3d(${x - 12}px,4px,${z + 22}px) rotateX(-52deg)`,
          `translate3d(${x}px,4px,${z}px) rotateX(-52deg)`);
        break;
      }
      case 'airmail': {
        const direction = open ? 0 : 180;
        pose('.mail-flight', `translate3d(0,-9px,89px) rotateZ(${direction - 20}deg) rotateX(20deg)`,
          `translate3d(${open ? 54 : -56}px,${open ? -15 : 21}px,19px) rotateZ(${direction}deg)`);
        break;
      }
      case 'console': {
        const fader = target.closest('.mix-track')?.querySelector('b') || part('.lane-' + ((count - 1) % 3) + ' b');
        const transform = getComputedStyle(fader).transform;
        const currentY = fader.offsetTop + (transform === 'none' ? 0 : new DOMMatrixReadOnly(transform).m42);
        fader.style.top = '0px';
        movePart(fader, 'transform', ['translateY(' + (currentY < 31 ? 59 : 3) + 'px)']);
        break;
      }
    }
  }
  const stages = document.querySelectorAll('[data-desk-stage]');
  const visibility = new IntersectionObserver(entries => {
    entries.forEach(entry => entry.target.classList.toggle('scene-offscreen', !entry.isIntersecting));
  });
  stages.forEach(stage => {
    const exhibit = stage.closest('.desk-exhibit') !== null;
    visibility.observe(stage);
    stage.innerHTML = '<div class="scene-scale"><div class="scene-camera"><div class="scene-floor"></div>' +
      '<div class="scene-objects"></div></div></div>';
    const model = stage.querySelector('.scene-objects');
    const instrument = instruments[stage.dataset.deskStage];
    let index = 0;
    let angle = parseFloat(getComputedStyle(stage).getPropertyValue('--yaw')) || -28;
    let activePointer = null;
    let origin = 0, originY = 0;
    let startAngle = 0;
    let pitch = 52, startPitch = 52;
    let count = 0;
    let dragged = false;
    let pressedPart = null;
    const setAngle = value => {
      angle = value;
      stage.style.setProperty('--yaw', angle + 'deg');
    };
    const show = () => {
      model.innerHTML = instrument ? '<div class="instrument">' + instrument() + '</div>' : previews[index]();
      count = 0;
      const action = actions[stage.dataset.deskStage || previewKeys[index]];
      stage.setAttribute('aria-label', action + '. Use arrow keys to rotate or tilt.');
      stage.title = action + ' · Drag to rotate';
      if (!exhibit) return;
      document.getElementById('figure-counter').textContent = '0' + (index + 1) + ' / 03';
      document.getElementById('figure-name').textContent = exhibits[index];
    };
    show();
    stage.removeAttribute('aria-hidden');
    stage.tabIndex = 0;
    stage.setAttribute('role', 'button');
    const setPitch = value => {
      pitch = Math.max(25, Math.min(72, value));
      stage.style.setProperty('--pitch', pitch + 'deg');
    };
    const activate = target => interact(model, stage.dataset.deskStage || previewKeys[index], ++count, target);
    // Keep the illustration in the section once a note or document is open,
    // but give the working surface back to the editor.
    const emptyPane = stage.closest('#notes-editor-empty, #ws-empty-state');
    if (emptyPane) {
      const toolbar = document.querySelector(emptyPane.id === 'ws-empty-state' ? '#ws-tab-bar' : '.notes-sidebar-top');
      function placeModel() {
        const editing = emptyPane.classList.contains('hidden');
        const destination = editing ? toolbar : emptyPane;
        if (stage.parentElement !== destination) destination.prepend(stage);
        stage.classList.toggle('toolbar-model', editing);
      }
      new MutationObserver(placeModel).observe(emptyPane, { attributes: true, attributeFilter: ['class'] });
      placeModel();
    }
    stage.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      activePointer = event.pointerId;
      pressedPart = event.target;
      origin = event.clientX;
      originY = event.clientY;
      startAngle = angle;
      startPitch = pitch;
      dragged = false;
      stage.setPointerCapture(activePointer);
      stage.classList.add('rotating');
    });
    stage.addEventListener('pointermove', event => {
      if (event.pointerId !== activePointer) return;
      const distance = event.clientX - origin;
      const dy = event.clientY - originY;
      if (!dragged && event.pointerType === 'touch' && Math.abs(dy) > Math.abs(distance)) return;
      if (!dragged && Math.hypot(distance, dy) >= 6) dragged = true;
      if (dragged) {
        setAngle(startAngle + distance * .55);
        setPitch(startPitch - dy * .27);
      }
    });
    stage.addEventListener('lostpointercapture', () => {
      activePointer = null;
      stage.classList.remove('rotating');
    });
    stage.addEventListener('keydown', event => {
      if (['Enter', ' '].includes(event.key)) {
        event.preventDefault();
        if (!event.repeat) activate(stage);
        return;
      }
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') setPitch(pitch + (event.key === 'ArrowUp' ? 8 : -8));
      else setAngle(angle + (event.key === 'ArrowLeft' ? -15 : 15));
    });
    stage.addEventListener('click', event => {
      if (!dragged || event.detail === 0) activate(event.detail && pressedPart ? pressedPart : event.target);
      pressedPart = null;
    });
    if (!exhibit) return;
    const hint = document.createElement('span');
    hint.className = 'rotation-hint';
    hint.textContent = 'Tap to interact · Drag to rotate';
    stage.append(hint);
    function advance(step) {
      index = (index + step + exhibits.length) % exhibits.length;
      setAngle(index === 1 ? -12 : -28);
      setPitch(52);
      show();
      if (!reducedMotion.matches) {
        model.animate([{ transform: 'translateZ(16px)' }, { transform: 'translateZ(0)' }], { duration: 450, easing: 'ease-out' });
      }
    }
    document.getElementById('figure-prev').addEventListener('click', () => advance(-1));
    document.getElementById('figure-next').addEventListener('click', () => advance(1));
  });
  const date = new Date();
  const dateLabel = document.getElementById('desk-date');
  dateLabel.textContent = date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: '2-digit' });
  dateLabel.dateTime = [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');

  document.getElementById('password-visibility').addEventListener('click', event => {
    const input = document.getElementById('login-password');
    const reveal = input.type === 'password';
    input.type = reveal ? 'text' : 'password';
    event.currentTarget.setAttribute('aria-pressed', String(reveal));
    event.currentTarget.setAttribute('aria-label', reveal ? 'Hide password' : 'Show password');
  });
})();

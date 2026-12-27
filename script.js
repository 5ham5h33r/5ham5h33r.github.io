'use strict';

/* Nothing on this page moves by itself. Drawings answer to scrolling, dragging or
   a button. With motion turned off here or in the system settings, or without this
   script, the page shows its finished state. */

const clamp = (n, low = 0, high = 1) => Math.min(high, Math.max(low, n));
const QUIET = 0.125892535; // Chrome's measured channel level, about -18 dB

/* 1. Chrome fix: drag the handle to compare, press to hear it. */
const compare = {
  box: document.getElementById('compare'),
  input: document.getElementById('cut'),
  cut: 50,
  draw() {
    this.cut = Number(this.input.value);
    this.box.style.setProperty('--cut', this.cut.toFixed(2));
    this.box.querySelector('.low').style.opacity = this.cut < 16 ? 0 : 1;
    this.box.querySelector('.full').style.opacity = this.cut > 88 ? 0 : 1;
  },
};
compare.input.addEventListener('input', () => {
  const v = compare.input.value;
  compare.input.setAttribute('aria-valuetext', `First ${v}% of the sound at 12.6% volume, the rest at 100%`);
  compare.draw();
});

{
  const LENGTH = 5.4, LOUD = 0.5;
  const NOTES = [[0,196,1],[.32,293.66,.8],[.52,392,.9],[.86,246.94,.75],[1.04,329.63,1],[1.4,440,.8],[1.6,392,.95],[1.94,293.66,.75],[2.12,196,.9],[2.6,220,1],[2.92,329.63,.8],[3.12,440,1],[3.46,261.63,.75],[3.64,349.23,.95],[3.98,523.25,.85],[4.18,440,1],[4.52,329.63,.8],[4.7,220,1]];
  const button = document.getElementById('play');
  const head = document.querySelector('.playhead');
  let context, source, buffer, frame;

  // The drawing in index.html was made from these same notes.
  const render = (rate) => {
    const samples = new Float32Array(Math.round(rate * LENGTH));
    for (const [start, pitch, level] of NOTES) {
      const first = Math.round(start * rate);
      for (let i = first; i < samples.length; i++) {
        const t = (i - first) / rate, w = 2 * Math.PI * pitch * t;
        samples[i] += level * Math.min(1, t / .012) * Math.exp(-t * 3.5) * (Math.sin(w) + .42 * Math.sin(2 * w + .6) * Math.exp(-t * 3) + .2 * Math.sin(3 * w));
      }
    }
    const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
    const fade = Math.round(.06 * rate);
    return samples.map((v, i) => v / peak * Math.min(1, (samples.length - i) / fade));
  };

  const stop = () => {
    cancelAnimationFrame(frame);
    head.style.opacity = 0;
    button.textContent = 'Hear the difference';
    if (source) { source.onended = null; try { source.stop(); } catch {} source = null; }
  };

  button.addEventListener('click', async () => {
    if (source) return stop();
    try {
      context ??= new AudioContext();
      await context.resume();
    } catch { button.textContent = 'Sound isn’t available in this browser'; return; }
    if (!buffer) {
      buffer = context.createBuffer(1, Math.round(context.sampleRate * LENGTH), context.sampleRate);
      buffer.copyToChannel(render(context.sampleRate), 0);
    }
    const gain = context.createGain();
    const level = (done) => (done * 100 < compare.cut ? QUIET : 1) * LOUD;
    gain.gain.value = level(0);
    source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(gain).connect(context.destination);
    source.onended = stop;
    const began = context.currentTime;
    source.start();
    button.textContent = 'Stop';
    head.style.opacity = 1;
    const move = () => {
      const done = clamp((context.currentTime - began) / LENGTH);
      gain.gain.setTargetAtTime(level(done), context.currentTime, .008); // follows the handle, even mid-drag
      head.style.transform = `translateX(${done * compare.box.clientWidth}px)`;
      frame = requestAnimationFrame(move);
    };
    move();
  });
}

/* 2. Drawings that follow the scroll position. Scrolling back undoes each one. */
{
  const root = document.documentElement;
  const system = matchMedia('(prefers-reduced-motion: reduce)');
  let saved = null;
  try { saved = localStorage.getItem('motion'); } catch {}
  const calm = { get matches() { return saved ? saved === 'off' : system.matches; } };
  const switches = [...document.querySelectorAll('.motion')];
  const name = () => switches.forEach((b) => { b.textContent = calm.matches ? 'Turn motion on' : 'Turn motion off'; });
  switches.forEach((b) => b.addEventListener('click', () => {
    const before = b.getBoundingClientRect().top;
    saved = calm.matches ? 'on' : 'off';
    try { localStorage.setItem('motion', saved); } catch {}
    name(); draw();
    if (b.closest('.contact')) scrollBy({ top: b.getBoundingClientRect().top - before, behavior: 'instant' });
  }));
  const deep = [...document.querySelectorAll('.phones, .window')];
  const hero = document.getElementById('top'), pin = hero.querySelector('.pin');
  const after = document.getElementById('after');
  const blanks = [...document.querySelectorAll('#contract .blank')];
  const track = document.getElementById('track'), stage = document.getElementById('stage'), steps = [...stage.querySelectorAll('.steps > div')], sheet = stage.querySelector('.sheet');
  const lines = [...document.querySelectorAll('#call dl > div')];
  const finale = document.getElementById('finale'), ending = document.getElementById('ending'), contact = document.getElementById('contact');
  const bar = document.querySelector('.top'), links = [...bar.querySelectorAll('nav a')];
  const sections = links.map((a) => document.querySelector(a.hash));
  const phone = matchMedia('(max-width:700px)');
  let waiting = false, size = '', beside = true, shown = blanks;

  const ease = (n) => n * n * (3 - 2 * n);

  /* Drawings glide to where the scroll puts them instead of moving in steps with the
     mouse wheel. The page itself scrolls normally. A drawing starts in the same frame
     as the scroll and settles about half a second after it stops. */
  const GLIDE = .12; // seconds to cover about two thirds of the distance. Higher is slower
  const gliding = new Map();
  let ticking = 0, last = 0, lastY = scrollY;
  const glide = (key, to, near, show) => {
    const g = gliding.get(key);
    if (g) { g.to = to; g.show = show; return; }
    gliding.set(key, { at: to, to, near, show });
    show(to);
  };
  const tick = (time) => {
    const part = 1 - Math.exp(-Math.min(Math.max(time - last, 0), 64) / 1000 / GLIDE);
    last = time;
    let busy = false;
    gliding.forEach((g) => {
      if (g.at === g.to) return;
      g.at += (g.to - g.at) * part;
      if (Math.abs(g.to - g.at) < g.near) g.at = g.to; else busy = true;
      g.show(g.at);
    });
    ticking = busy ? requestAnimationFrame(tick) : 0;
  };

  const measure = () => {
    const now = `${innerWidth}x${innerWidth < 700 ? '' : innerHeight}${calm.matches}`;
    if (now === size) return;
    gliding.clear(); // a new size or motion setting shows the right position at once
    size = now;
    beside = getComputedStyle(stage).gridTemplateColumns.split(' ').length > 1;
    root.classList.toggle('moving', !calm.matches);
    // The research drawing and its captions hold still only where they fit on one screen together.
    const fixed = getComputedStyle(bar).position === 'fixed';
    const free = innerHeight - (fixed ? (phone.matches ? 48 : bar.offsetHeight) : 0);
    shown = blanks.filter((el) => el.offsetParent);
    stage.classList.add('held');
    const spare = free - stage.offsetHeight;
    stage.classList.toggle('held', !calm.matches && !phone.matches && spare > 32);
    stage.style.setProperty('--top', `${innerHeight - free + spare / 2}px`);
    ending.classList.toggle('holds', !calm.matches && contact.offsetHeight <= free + 1);
    hero.classList.remove('holds');
    hero.style.setProperty('--pin', `${pin.offsetHeight}px`);
    hero.classList.toggle('holds', !calm.matches && innerWidth > 700 && pin.offsetHeight <= innerHeight + 1);
  };

  const draw = () => {
    waiting = false;
    measure();
    const view = innerHeight;
    if (Math.abs(scrollY - lastY) > view) gliding.clear(); // so does a jump, such as a reload partway down
    lastY = scrollY;

    // On phones the name scrolls away and the four links stay at the top.
    bar.style.setProperty('--lift', `${-Math.min(Math.max(scrollY, 0), 46)}px`);
    bar.classList.toggle('past', scrollY > hero.offsetHeight - (phone.matches ? 48 : 80));
    let current = -1;
    sections.forEach((s, i) => { if (s.getBoundingClientRect().top < view * .4) current = i; });
    if (scrollY + view > root.scrollHeight - 4) current = links.length - 1;
    links.forEach((a, i) => (i === current ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));

    if (calm.matches) {
      after.style.removeProperty('--m');
      blanks.forEach((el) => el.style.removeProperty('--f'));
      stage.dataset.step = 3; finale.style.removeProperty('--loud');
      lines.forEach((l) => l.classList.remove('wait'));
      return;
    }

    // The contract fills itself in. Two blanks are done at the start, so it makes sense before anyone scrolls.
    const done = 2 + (shown.length - 2) * clamp(hero.classList.contains('holds') ? scrollY / (view * .34) : (scrollY - view * .03) / (view * .35));
    glide('contract', done, .002, (v) => shown.forEach((el, i) => el.style.setProperty('--f', clamp(v - i).toFixed(3))));

    // The job shrinks from 3 hours to 15 minutes.
    const dial = after.getBoundingClientRect();
    const minutes = 180 - 165 * ease(clamp((view * .92 - dial.top - dial.height * .35) / (view * .34)));
    glide('job', minutes, .05, (v) => after.style.setProperty('--m', v.toFixed(2)));

    // Small depth: nearer things pass slightly faster than things behind them.
    deep.forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.bottom < -100 || r.top > view + 100) { gliding.delete(el); return; }
      glide(el, clamp((view / 2 - r.top - r.height / 2) / (view / 2 + r.height / 2), -1, 1), .001, (v) => el.style.setProperty('--d', v.toFixed(4)));
    });

    // One caption at a time. Words and drawing always agree.
    let step = 1;
    if (phone.matches) step = 3; // on phones the finished drawing sits above its three captions
    else if (stage.classList.contains('held')) {
      const t = track.getBoundingClientRect(), room = t.height - stage.offsetHeight;
      const past = (parseFloat(stage.style.getPropertyValue('--top')) - t.top) / room;
      step = past < .3 ? 1 : past < .65 ? 2 : 3;
    } else {
      const top = beside ? 0 : sheet.getBoundingClientRect().bottom;
      const line = top + (view - top) * .8;
      steps.forEach((el, i) => { if (el.firstElementChild.getBoundingClientRect().bottom < line) step = i + 1; });
    }
    stage.dataset.step = step;

    lines.forEach((l) => l.classList.toggle('wait', !phone.matches && l.getBoundingClientRect().top > view * .78));

    // The page ends at full volume. The wave starts to rise once all of it is on screen.
    const left = root.scrollHeight - view - scrollY;
    const loud = QUIET + (1 - QUIET) * ease(clamp(1 - left / (ending.classList.contains('holds') ? view * .42 : finale.offsetHeight + 40)));
    glide('ending', loud, .0005, (v) => {
      finale.style.setProperty('--loud', v.toFixed(4));
      contact.style.setProperty('--weight', Math.round(250 + 550 * v));
    });

    if (!ticking) { last = performance.now() - 16; tick(last + 16); }
  };
  const ask = () => { if (!waiting) { waiting = true; requestAnimationFrame(draw); } };
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask);
  system.addEventListener('change', () => { name(); ask(); });
  name();
  document.fonts?.ready.then(() => { size = ''; ask(); });
  draw();
}

/* On phones, results and extra detail fold under their headings. Everything stays open elsewhere, and without this script. */
{
  const phone = matchMedia('(max-width:700px)');
  const folds = [];
  const make = (parts, button, open) => {
    const id = parts[0].id ||= `fold-${folds.length + 1}`;
    button.type = 'button';
    button.setAttribute('aria-controls', id);
    const set = (on) => {
      button.setAttribute('aria-expanded', on);
      parts.forEach((el) => el.classList.toggle('folded', !on));
    };
    button.addEventListener('click', () => { set(button.getAttribute('aria-expanded') !== 'true'); dispatchEvent(new Event('resize')); });
    folds.push({ parts, button, set, open });
  };
  document.querySelectorAll('.results > div:not(.etl)').forEach((row, i) => {
    const title = row.querySelector('h4'), button = document.createElement('button');
    button.className = 'opener';
    make([row.querySelector('p')], button, i === 0);
    folds.at(-1).title = title;
  });
  document.querySelectorAll('[data-fold]').forEach((el) => {
    const button = document.createElement('button');
    button.className = 'opener more-of';
    button.textContent = el.dataset.fold;
    const parts = el.matches('.controls') ? [...el.querySelectorAll('label, button'), ...el.parentElement.querySelectorAll('.bytes, .notes')] : [el];
    make(parts, button, false);
    folds.at(-1).place = () => (el.matches('.controls') ? el.firstElementChild.after(button) : el.before(button));
  });
  const arrange = () => folds.forEach((f) => {
    if (phone.matches) {
      if (f.title) { f.button.append(...f.title.childNodes); f.title.append(f.button); } else f.place();
      f.set(f.open);
    } else {
      if (f.title && f.button.isConnected) f.title.replaceChildren(...f.button.childNodes);
      f.button.remove();
      f.set(true);
    }
  });
  arrange();
  phone.addEventListener('change', arrange);
  document.querySelector('.top').classList.add('stick');
  dispatchEvent(new Event('resize'));
}

/* Opening or closing a row moves everything below it. Printing opens them all. */
{
  const rows = [...document.querySelectorAll('details')];
  let closed = [];
  rows.forEach((row) => row.addEventListener('toggle', () => dispatchEvent(new Event('resize'))));
  addEventListener('beforeprint', () => { closed = rows.filter((row) => !row.open); closed.forEach((row) => { row.open = true; }); });
  addEventListener('afterprint', () => closed.forEach((row) => { row.open = false; }));
}

/* 3. Soundbar remote. frame() follows public/protocol.js in tcl-soundbar-control. */
{
  const $ = (id) => document.getElementById(id);
  const hex = (n) => n.toString(16).padStart(2, '0');
  const COMMAND = { volume: 0x02, mute: 0x0e, source: 0x0f, mode: 0x11 };
  const leds = [...document.querySelectorAll('.leds i')];

  const frame = (command, value) => {
    const packet = [0x52, 0x43, 1, 1, 0, 0, 0, 6, 0, command, 0, value, 0, 0];
    packet[5] = packet.slice(6).reduce((sum, byte) => (sum + byte) & 255, 0);
    return packet;
  };
  const send = (name, value, shown, meaning) => {
    const packet = frame(COMMAND[name], value);
    $('bytes').innerHTML = packet.map((byte, i) => `<span${[5, 9, 11].includes(i) ? ' class="on"' : ''}>${hex(byte)}</span>`).join('');
    $('display').textContent = shown;
    $('explain').textContent = `${hex(COMMAND[name])} means ${name === 'mode' ? 'sound mode' : name === 'source' ? 'input' : name}, ${hex(value)} is ${meaning}, and ${hex(packet[5])} is the checksum.`;
    const muted = $('mute').getAttribute('aria-pressed') === 'true';
    const lit = muted ? 0 : Math.round(Number($('vol').value) / 2);
    leds.forEach((led, i) => led.classList.toggle('lit', i < lit));
    $('vol').parentElement.style.setProperty('--v', $('vol').value);
  };
  const picked = (select) => select.options[select.selectedIndex].text;

  const volume = () => { $('mute').setAttribute('aria-pressed', false); const v = Number($('vol').value); send('volume', v, `Volume ${v}`, `${v} out of 100`); };
  $('vol').addEventListener('input', volume);
  $('mute').addEventListener('click', () => {
    const on = $('mute').getAttribute('aria-pressed') !== 'true';
    $('mute').setAttribute('aria-pressed', on);
    send('mute', on ? 1 : 0, on ? 'Muted' : `Volume ${$('vol').value}`, on ? 'on' : 'off');
  });
  $('source').addEventListener('change', (e) => send('source', Number(e.target.value), picked(e.target), picked(e.target)));
  $('mode').addEventListener('change', (e) => send('mode', Number(e.target.value), picked(e.target), picked(e.target)));
  volume();
}

/* 4. SilhouetteAI. detection.js is copied unchanged from the extension. */
{
  const input = document.getElementById('prompt');
  const found = document.getElementById('found');
  const clean = document.getElementById('clean');

  const update = () => {
    const text = input.value;
    const findings = window.__SILH.detection.detect(text, { ignoreCodeBlocks: true });
    const counts = {}, seen = {};
    clean.textContent = '';
    let at = 0;
    for (const f of findings) {
      clean.append(text.slice(at, f.start));
      seen[f.text] ??= `[${f.type}_${counts[f.type] = (counts[f.type] || 0) + 1}]`;
      const token = document.createElement('mark');
      token.textContent = seen[f.text];
      clean.append(token);
      at = f.end;
    }
    clean.append(text.slice(at));
    const n = findings.length;
    found.textContent = n === 0 ? 'No private details found' : `${n} private detail${n === 1 ? '' : 's'} found`;
  };
  input.addEventListener('input', update);
  update();
}

/* 5. Copy email */
{
  const button = document.getElementById('copy');
  button.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText('shamsheerkhalid99@gmail.com'); button.textContent = 'Email copied'; }
    catch { button.textContent = 'Select the address above to copy it'; }
    setTimeout(() => { button.textContent = 'Copy email'; }, 2500);
  });
}

(function(){
  'use strict';

   // ---- globals used later (assigned inside boot/init) ----

let cfg;

// --- i18n helpers (module scope so ALL functions can use them) ---
let T = {};
const tr = (key, fallback) =>
  (T && T[key] != null && String(T[key]).trim() !== '') ? T[key] : fallback;

let SITE_TZ = 'UTC'; // fallback business timezone

let lastFocus = null;

// ---- shared state (assigned in init) ----

const TODAY = new Date(); TODAY.setHours(0,0,0,0);

let selectedDate = null;

let viewYear  = TODAY.getFullYear();

let viewMonth = TODAY.getMonth();

let activeDayBtn = null;

let ABC_SUPPRESS_GRID_FOCUS = false;

let MIN, START_YEAR, END_YEAR;
let slotMinutes, startH, startM, endH, endM;

let lockedMs = new Set();

let lockedLabelsByDate = Object.create(null);

let blackoutRecurring   = new Set();

let manualDisabledDates = new Set();

let manualDisabledTimes = new Set();



  const qs  = s => document.querySelector(s);

  const qsa = s => Array.from(document.querySelectorAll(s));


// iOS/iPadOS detection (includes iPadOS on Macs)

const ABC_IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||

                   (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);



  // nodes used across helpers (assigned in init)

  let modal, openBtn, alertBox, successBox, form, srLive, modalCloseTop;

  let dateHidden, timeHidden, dateDisplay, timeSelect;
  let calWrap, toolbar, calPrev, calNext, calYear, calTitle, calGrid;
let clearBtn, modalPrevParent = null, modalPrevNext = null;


  function boot(){

    // 1) Config must exist, otherwise nothing to do yet

    if (!window.ABC_BOOKING) return false;



    // 2) Assign shared config + site timezone once

cfg = window.ABC_BOOKING;
T = (cfg && cfg.texts) ? cfg.texts : {};
SITE_TZ = (cfg && cfg.tz) || 'UTC';



    // 3) Cache DOM refs that other functions depend on

// --- resilient DOM hooks (IDs preferred, then class/data fallbacks) ---
modal   = qs('#abc-booking-modal, dialog#abc-booking-modal, [data-abc-booking-modal]');
openBtn = qs('.abc-booking-open, [data-abc-booking-open], a[href*="#abc-booking"], button[name="abc-booking-open"]');

if (!modal || !openBtn) return false;

alertBox      = modal.querySelector('.abc-alert, [data-abc-alert]') || { textContent:'' };
successBox    = modal.querySelector('.abc-success, [data-abc-success]');
form          = modal.querySelector('form.abc-form, form[data-abc-form], form'); // <- important

dateHidden    = modal.querySelector('#abc-date, input[name="date"], input[data-abc-date]');
timeHidden    = modal.querySelector('#abc-time, input[name="time"], input[data-abc-time]');

srLive        = modal.querySelector('.abc-sr, [data-abc-sr], .abc-visually-hidden[aria-live]');
modalCloseTop = modal.querySelector('.abc-modal__close, [data-abc-close], button[aria-label="Close"]');

calWrap  = modal.querySelector('.abc-cal, [data-abc-cal]');
toolbar  = modal.querySelector('.abc-cal-toolbar, [data-abc-cal-toolbar]');
calPrev  = modal.querySelector('.abc-cal-prev, [data-abc-cal-prev]');
calNext  = modal.querySelector('.abc-cal-next, [data-abc-cal-next]');
calYear  = modal.querySelector('#abc-cal-year, select[name="abc-cal-year"], select[data-abc-cal-year]');
calTitle = modal.querySelector('#abc-cal-title, [data-abc-cal-title]');
calGrid  = modal.querySelector('.abc-cal-grid, [role="grid"], [data-abc-cal-grid]');

dateDisplay = modal.querySelector('#abc-date-display, input[name="date_display"], input[data-abc-date-display]');
timeSelect  = modal.querySelector('#abc-time-select, select[name="time_select"], select[data-abc-time-select]');


    // 4) Run the real setup (defined later in the file)

    init();



    // 5) Export the opener for any inline PHP binders

    return true;

  }



  // Run boot after DOM is ready; retry briefly in case ABC_BOOKING prints late

  if (document.readyState === 'loading') {

    document.addEventListener('DOMContentLoaded', () => {

      if (boot()) return;

      let tries = 0;

      const t = setInterval(() => {

        if (boot() || ++tries > 10) clearInterval(t);

      }, 50);

    });

  } else {

    if (!boot()){

      let tries = 0;

      const t = setInterval(() => {

        if (boot() || ++tries > 10) clearInterval(t);

      }, 50);

    }

  }



// ===== basic helpers (English-only) =====

const ymd = d => [

  d.getFullYear(),

  String(d.getMonth() + 1).padStart(2,'0'),

  String(d.getDate()).padStart(2,'0')

].join('-');



const EN_MONTHS   = ['January','February','March','April','May','June','July','August','September','October','November','December'];

const EN_WD_SHORT = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];

const EN_WD_LONG  = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];

const fmtNoWday = d => `${EN_MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;


// One formatter only (remove any earlier fmtLong you had)

const fmtLong = d => `${EN_WD_LONG[d.getDay() === 0 ? 6 : d.getDay()-1]}, ${EN_MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;



const addMin = (d, m) => new Date(d.getTime() + m * 60000);



// helpers

function setClearDateEnabled(on){

  const btn = modal.querySelector('.abc-clear-date');

  if (!btn) return;

  if (on){

    btn.removeAttribute('disabled');

    btn.tabIndex = 0;

  } else {

    btn.setAttribute('disabled','');

    btn.tabIndex = -1; // keep it out of the tab order

  }

}



function clearDate(){

  if (dateHidden)  dateHidden.value  = '';

  if (dateDisplay) { dateDisplay.value = ''; dateDisplay.placeholder = tr('noDateSelected','No date selected'); }

  if (timeSelect)  { timeSelect.disabled = true; timeSelect.innerHTML=''; }

  selectedDate = null;

setClearDateEnabled(false);

}



function wireIOSKeyboardFix(){

  if (!ABC_IS_IOS || modal._iosKBFix) return;



  const EDITABLE_SEL =

    'input:not([type="hidden"]):not([disabled]):not([readonly]), textarea, select';



  const arm = (el) => {

    // Run on down + up; keep it light and never preventDefault.

    const pokeEarly = (e) => {

      if (modal.hidden) return;

      try { el.focus(); } catch(_) {}

    };

    const pokeLate = (e) => {

      if (modal.hidden) return;

      try {

        if (el.setSelectionRange && el.type !== 'number') {

          const L = (el.value || '').length;

          el.setSelectionRange(L, L);

        }

      } catch(_) {}

      // If the gesture originated on a wrapper/label, ping the control

      if (e.target !== el) {

        setTimeout(() => { try { el.click(); } catch(_) {} }, 0);

      }

    };



    // Focus ASAP on the gesture path

    el.addEventListener('touchstart',  pokeEarly, true);

    el.addEventListener('pointerdown', pokeEarly, true);



    // Nudge at the end of the gesture

    el.addEventListener('touchend',  pokeLate, true);

    el.addEventListener('pointerup', pokeLate, true);



    // IMPORTANT: donвЂ™t add a capture 'click' listener here on iOS

    return { pokeEarly, pokeLate };

  }; 



  const unarm = (el, h) => {

    el.removeEventListener('touchstart',  h.pokeEarly, true);

    el.removeEventListener('pointerdown', h.pokeEarly, true);

    el.removeEventListener('touchend',    h.pokeLate,  true);

    el.removeEventListener('pointerup',   h.pokeLate,  true);

    // No 'click' removal needed if you didnвЂ™t add it

  };



  const handlers = new Map();

  const armAll = (root) => {

    root.querySelectorAll(EDITABLE_SEL).forEach(el => {

      if (!handlers.has(el)) handlers.set(el, arm(el));

    });

  };

  armAll(modal);



  const mo = new MutationObserver(muts => {

    muts.forEach(m => {

      m.addedNodes.forEach(n => {

        if (n.nodeType !== 1) return;

        if (n.matches && n.matches(EDITABLE_SEL) && !handlers.has(n)){

          handlers.set(n, arm(n));

        }

        n.querySelectorAll && n.querySelectorAll(EDITABLE_SEL).forEach(el => {

          if (!handlers.has(el)) handlers.set(el, arm(el));

        });

      });

      m.removedNodes.forEach(n => {

        if (n.nodeType !== 1) return;

        if (handlers.has(n)) { unarm(n, handlers.get(n)); handlers.delete(n); }

        n.querySelectorAll && n.querySelectorAll(EDITABLE_SEL).forEach(el => {

          if (handlers.has(el)) { unarm(el, handlers.get(el)); handlers.delete(el); }

        });

      });

    });

  });

  mo.observe(modal, { childList: true, subtree: true });



  modal._iosKBFix = { handlers, unarm, mo };

}



function unwireIOSKeyboardFix(){

  const fix = modal._iosKBFix;

  if (!fix) return;

  fix.handlers.forEach((h, el) => fix.unarm(el, h));

  fix.mo && fix.mo.disconnect();

  modal._iosKBFix = null;

}



function addIOSVOClickGuard(){

  if (modal._iOSGuard) return;



  const panel = modal.querySelector('.abc-modal__panel') || modal;

  const EDITABLE_OK =

    'input, textarea, select, [contenteditable], [contenteditable=""], [contenteditable="true"]';



  const resolvesToEditor = (t) => {

    if (!t) return false;

   if (t.matches && t.matches(EDITABLE_OK)) return true;

    if (t.closest && t.closest(EDITABLE_OK)) return true;



    const lbl = t.closest && t.closest('label');

    if (lbl) {

      if (lbl.control && lbl.control.matches && lbl.control.matches(EDITABLE_OK)) return true;

      const forId = lbl.getAttribute && lbl.getAttribute('for');

      if (forId) {

        const byFor = document.getElementById(forId);

        if (byFor && byFor.matches && byFor.matches(EDITABLE_OK)) return true;

      }

      if (lbl.querySelector && lbl.querySelector(EDITABLE_OK)) return true;

    }

    return false;

  };



  const stopBubbleIfInside = (e) => {

    if (modal.hidden) return;

    if (!(panel && panel.contains(e.target))) return;



    // Let genuine editor intent bubble (labels resolve to their control)

    if (resolvesToEditor(e.target)) return;



    // Keep everything else inside the modal

    e.stopPropagation();

  };



  // IMPORTANT: on iOS, do NOT listen to "click" at all.

  const types = ABC_IS_IOS ? ['pointerup','touchend'] : ['click','pointerup','touchend'];

  types.forEach(type => modal.addEventListener(type, stopBubbleIfInside, false));



  modal._iOSGuard = { stopBubbleIfInside, types };

}



function removeIOSVOClickGuard(){

  const g = modal._iOSGuard;

  if (!g) return;

  g.types.forEach(type => {

    modal.removeEventListener(type, g.stopBubbleIfInside, false);

  });

  modal._iOSGuard = null;

}



  // ===== timezone helpers (fixed to site tz) =====

function getTZOffsetMinutes(tz, atDate){

  // Handle offset-only TZ strings like "UTC+3", "UTC+03:00", "+02:30"

  const s = String(tz || '').trim();

  const m = s.match(/^(?:UTC)?([+-]\d{1,2})(?::?(\d{2}))?$/i);

  if (m){

    const sign = m[1][0] === '-' ? -1 : 1;

    const hh   = Math.abs(parseInt(m[1], 10)) || 0;

    const mm   = m[2] ? parseInt(m[2], 10) : 0;

    return sign * (hh*60 + mm);

  }



  // Try modern API (IANA zones like "Europe/Sofia")

  try {

    const out = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' }).format(atDate);

    const mm  = out.match(/GMT([+-]\d{1,2})(?::?(\d{2}))?/);

    if (mm){

      const sign = mm[1][0] === '-' ? -1 : 1;

      const hh   = Math.abs(parseInt(mm[1],10)) || 0;

      const m2   = mm[2] ? parseInt(mm[2],10) : 0;

      return sign * (hh*60 + m2);

    }

  } catch(_) {}



  // Fallback via formatToParts (IANA only)

  try {

    const f = new Intl.DateTimeFormat('en-US', {

      timeZone: tz, hour12:false,

      year:'numeric', month:'2-digit', day:'2-digit',

      hour:'2-digit', minute:'2-digit', second:'2-digit'

    });

    const p = f.formatToParts(atDate).reduce((a,x)=>(a[x.type]=x.value,a),{});

    const tzMs  = Date.UTC(+p.year,(+p.month)-1,+p.day,+p.hour,+p.minute,+p.second);

    const utcMs = atDate.getTime();

    return Math.round((tzMs - utcMs)/60000);

  } catch(_) { return 0; }

}



  function fmtOffset(minutes){

    const sign = minutes < 0 ? '-' : '+';

    const abs  = Math.abs(minutes);

    const h = String(Math.floor(abs/60)).padStart(2,'0');

    const m = String(abs%60).padStart(2,'0');

    return `UTC${sign}${h}:${m}`;

  }

  function epochFromSiteLocal(dateStr, hhmm){

    const [Y,M,D] = dateStr.split('-').map(n=>parseInt(n,10));

    const [h,m]   = hhmm.split(':').map(n=>parseInt(n,10));

    const probeUTC = Date.UTC(Y, (M-1), D, h, m, 0);

    const offMin = getTZOffsetMinutes(SITE_TZ, new Date(probeUTC));

    return Date.UTC(Y, (M-1), D, h, m, 0) - offMin*60000;

  }

function localHHMMFromUTC(utcMs){

  return new Date(utcMs).toLocaleTimeString(undefined, { hour:'2-digit', minute:'2-digit', hour12:false });

}



  // ===== nodes =====

const init = () => {

// now:

modal   = qs('#abc-booking-modal, dialog#abc-booking-modal, [data-abc-booking-modal]');
openBtn = qs('.abc-booking-open, [data-abc-booking-open], a[href*="#abc-booking"], button[name="abc-booking-open"]');
// ...

alertBox      = modal.querySelector('.abc-alert, [data-abc-alert]') || { textContent:'' };
successBox    = modal.querySelector('.abc-success, [data-abc-success]');
form          = modal.querySelector('form.abc-form, form[data-abc-form], form'); // <- important

dateHidden = modal.querySelector('#abc-date, input[name="date"], input[data-abc-date]');
timeHidden = modal.querySelector('#abc-time, input[name="time"], input[data-abc-time]');
srLive        = modal.querySelector('.abc-sr, [data-abc-sr], .abc-visually-hidden[aria-live]');
if (srLive) {
  srLive.classList.add('abc-visually-hidden'); // keep it SR-only
  srLive.setAttribute('role', 'status');       // polite live region
  srLive.setAttribute('aria-live', 'polite');
  srLive.setAttribute('aria-atomic', 'true');  // read the whole message
}

modalCloseTop = modal.querySelector('.abc-modal__close, [data-abc-close], button[aria-label="Close"]');


calWrap  = modal.querySelector('.abc-cal, [data-abc-cal]');
toolbar  = modal.querySelector('.abc-cal-toolbar, [data-abc-cal-toolbar]');
calPrev  = modal.querySelector('.abc-cal-prev, [data-abc-cal-prev]');

calNext  = modal.querySelector('.abc-cal-next, [data-abc-cal-next]');
calYear  = modal.querySelector('#abc-cal-year, select[name="abc-cal-year"], select[data-abc-cal-year]');
calTitle = modal.querySelector('#abc-cal-title, [data-abc-cal-title]');
if (calTitle) {

  calTitle.removeAttribute('aria-live');  

  calTitle.removeAttribute('role');        // e.g. role="status" -> off

  calTitle.setAttribute('aria-atomic','false');

}

calGrid  = modal.querySelector('.abc-cal-grid, [role="grid"], [data-abc-cal-grid]');
dateDisplay = modal.querySelector('#abc-date-display, input[name="date_display"], input[data-abc-date-display]');
timeSelect  = modal.querySelector('#abc-time-select, select[name="time_select"], select[data-abc-time-select]');
// ===== Mobile time picker (radio group) =====

let timeMobile = modal.querySelector('#abc-time-mobile');
if (!timeMobile) {
  timeMobile = document.createElement('div');
  timeMobile.id = 'abc-time-mobile';
  timeMobile.className = 'abc-time-mobile';
  if (timeSelect && timeSelect.parentNode) {
    timeSelect.insertAdjacentElement('afterend', timeMobile);
  } else {
    (modal || document.body).appendChild(timeMobile);
  }
}

// Create a toggle that contains a label span + a purely visual chevron (not voiced)

let timeToggle = modal.querySelector('#abc-time-toggle');

function ensureTimeToggle() {

  if (!timeToggle) {

    timeToggle = document.createElement('button');

    timeToggle.id = 'abc-time-toggle';

    timeToggle.type = 'button';

    timeToggle.className = 'abc-time-toggle';

    timeToggle.setAttribute('aria-expanded', 'false');

    timeToggle.setAttribute('aria-haspopup', 'listbox'); // hint: opens a list

    timeToggle.setAttribute('aria-controls', 'abc-time-wrap'); // will exist after render



    // Visible label

    const lbl = document.createElement('span');

    lbl.className = 'abc-time-toggle__label';

    lbl.textContent = tr('selectTime','Select a time'); // default visible text



    // Visual chevron, never announced (inline SVG to avoid currentColor issues)

    const chev = document.createElementNS('http://www.w3.org/2000/svg','svg');

    chev.setAttribute('class','abc-time-toggle__chev');

    chev.setAttribute('width','14');

    chev.setAttribute('height','14');

    chev.setAttribute('viewBox','0 0 24 24');

    chev.setAttribute('aria-hidden','true');

    chev.innerHTML = "<polyline points='6 9 12 15 18 9' fill='none' stroke='#27313E' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' />";



    timeToggle.appendChild(lbl);

    timeToggle.appendChild(chev);



    const anchor = timeMobile || timeSelect;

    if (anchor && anchor.parentNode) {

      anchor.insertAdjacentElement('beforebegin', timeToggle);

    } else {

      (modal || document.body).appendChild(timeToggle);

    }

  }

  if (!timeToggle._abcWired) {

    timeToggle.addEventListener('click', () => {

      const isOpen = timeToggle.getAttribute('aria-expanded') === 'true';

      setTimeListOpen(!isOpen, { moveFocus: !isOpen });

    });

    timeToggle._abcWired = true;

  }

  return timeToggle;

}



const mqlSmall = window.matchMedia('(max-width: 520px)');

const IS_ANDROID = /Android/i.test(navigator.userAgent || '');

const ABC_FORCE_MOBILE_TIME = () => (IS_ANDROID || mqlSmall.matches);



// Utility: robust focus step (helps iOS/VO timing)

function focusSoon(el) {

  if (!el) return;

  requestAnimationFrame(() => {

    requestAnimationFrame(() => {

      el.focus({ preventScroll: false });

    });

  });

}



// helper to open/close list in one place (now hides the whole wrap incl. legend)

function setTimeListOpen(open, opts = {}) {

  const wrap = timeMobile.querySelector('#abc-time-wrap');

  const list = timeMobile.querySelector('#abc-time-list');



  if (!wrap || !list) return;



  timeMobile.dataset.open = open ? '1' : '0';

  timeToggle.setAttribute('aria-expanded', open ? 'true' : 'false');



  if (open) {

    wrap.hidden = false;

    wrap.removeAttribute('aria-hidden');

    wrap.removeAttribute('inert');



    // Move SR/keyboard focus into the group: checked radio or first enabled

    const target =

      list.querySelector('input[type="radio"]:checked') ||

      list.querySelector('input[type="radio"]:not(:disabled)');

    if (opts.moveFocus) focusSoon(target);

  } else {

    // Hide entire wrap so SRs donвЂ™t encounter the legend while collapsed

    wrap.hidden = true;

    wrap.setAttribute('aria-hidden', 'true');

    wrap.setAttribute('inert', ''); // block focus for safety

  }

}



function renderMobileTimeRadios() {

  if (!timeSelect || !timeMobile) return;



  const enabled   = !timeSelect.disabled;

  const options   = Array.from(timeSelect.options).filter(o => o.value && !o.disabled);

  const useMobile = ABC_FORCE_MOBILE_TIME() && enabled && options.length > 0;



  if (!useMobile) {

    // show native select, hide radios

    timeMobile.hidden = true;

    timeMobile.setAttribute('aria-hidden', 'true');

    timeMobile.removeAttribute('data-open');



    if (timeToggle) {

      timeToggle.hidden = true;

      timeToggle.setAttribute('aria-expanded', 'false');

      const lbl = timeToggle.querySelector('.abc-time-toggle__label');

      if (lbl) lbl.textContent = tr('selectTime','Select a time');

      // ADD: make sure placeholder state is on when reset

      timeToggle.classList.add('is-placeholder'); // ADD

    }



    // Return the native select to the accessibility tree

    timeSelect.hidden = false;

    timeSelect.removeAttribute('aria-hidden');

    if (!timeSelect.disabled) timeSelect.tabIndex = 0;



    timeMobile.innerHTML = '';

    return;

  }



  // mobile mode

  ensureTimeToggle();

  timeToggle.hidden = false;



  // ADD: safety net вЂ” ensure label exists and has visible placeholder if empty

  (function enforceTimeToggleLabel(){                     // ADD

    const lbl = timeToggle?.querySelector('.abc-time-toggle__label');

    if (!lbl) return;

    if (!lbl.textContent || !lbl.textContent.trim()){

      lbl.textContent = tr('selectTime','Select a time');

      timeToggle.classList.add('is-placeholder');

    }

  })();                                                   // ADD



  // keep select out of the way but kept in sync

  timeSelect.hidden = true;

  timeSelect.setAttribute('aria-hidden', 'true');

  timeSelect.tabIndex = -1;



  const current = timeSelect.value || '';

  const currentLabel =

    (Array.from(timeSelect.options).find(o => o.value === current)?.textContent) || tr('selectTime','Select a time');



  // Update button label + placeholder state

  const btnLbl = timeToggle.querySelector('.abc-time-toggle__label');

  const hasValue = !!current;

if (btnLbl) btnLbl.textContent = hasValue
  ? (tr('timePrefix','Time: ') + currentLabel)
  : tr('selectTime','Select a time');

  timeToggle.classList.toggle('is-placeholder', !hasValue);



  // Build the wrap that contains legend + list (so both hide together)

  const wrap = document.createElement('div');

  wrap.className = 'abc-time-mobile__wrap';

  wrap.id = 'abc-time-wrap';



  const fs = document.createElement('fieldset');

  fs.className = 'abc-time-mobile__fieldset';

  wrap.appendChild(fs);



  // Proper legend: improves AT naming, but we keep it inside the hidden wrap

  const legend = document.createElement('legend');

  legend.className = 'abc-visually-hidden';

  legend.id = 'abc-time-legend';

  legend.textContent = tr('chooseTime', 'Choose a time');
  fs.appendChild(legend);



  const list = document.createElement('div');

  list.className = 'abc-time-mobile__list';

  list.id = 'abc-time-list';

  list.setAttribute('role', 'radiogroup');

  list.setAttribute('aria-labelledby', legend.id);



  options.forEach((o, i) => {

    const id  = `abc-tm-${o.value.replace(':', '-')}`;

    const row = document.createElement('label');

    row.className = 'abc-time-mobile__item';

    row.setAttribute('for', id);



    const r = document.createElement('input');

    r.type = 'radio';

    r.name = 'abc-time-mobile';

    r.id   = id;

    r.value = o.value;

    if (i === 0) r.required = true;

    if (o.value === current) r.checked = true;



    const txt = document.createElement('span');

    txt.className = 'abc-time-mobile__label';

    txt.textContent = o.textContent || o.value;



    r.addEventListener('change', () => {

      if (timeHidden) timeHidden.value = r.value;

      timeSelect.value = r.value;



      const l = timeToggle.querySelector('.abc-time-toggle__label');

      if (l) l.textContent = tr('timePrefix','Time: ') + txt.textContent;

      timeToggle.classList.remove('is-placeholder'); // keep selected state



      setTimeListOpen(false);               // collapse

      focusSoon(timeToggle);                // return focus to the trigger



      const holder = timeMobile.closest('.abc-time-native') || timeMobile.parentElement;

      holder?.querySelector('.abc-field-error')?.remove();



      if (srLive) srLive.textContent = tr('timeSelectedPrefix','Time selected: ') + txt.textContent;

    });



    row.appendChild(r);

    row.appendChild(txt);

    list.appendChild(row);

  });



  fs.appendChild(list);



  timeMobile.hidden = false;

  timeMobile.removeAttribute('aria-hidden');

  timeMobile.innerHTML = '';

  timeMobile.appendChild(wrap);



  // вњ… Always start COLLAPSED (legend + list hidden from SR and focus)

  setTimeListOpen(false);



  // ADD: final guard вЂ” if some CSS nuked the label text, restore placeholder

  (function enforceTimeToggleLabel(){                     // ADD

    const lbl = timeToggle?.querySelector('.abc-time-toggle__label');

    if (!lbl) return;

    if (!lbl.textContent || !lbl.textContent.trim()){

      lbl.textContent = tr('selectTime','Select a time');

      timeToggle.classList.add('is-placeholder');

    }

  })();                                                   // ADD

}



// Respond to viewport changes

if (mqlSmall.addEventListener) {

  mqlSmall.addEventListener('change', renderMobileTimeRadios);

} else if (mqlSmall.addListener) {

  mqlSmall.addListener(renderMobileTimeRadios); // older Safari

}



clearBtn = modal.querySelector('.abc-clear-date');

if (form) form.setAttribute('novalidate','');



// assign the shared state (do NOT re-declare):

selectedDate = null;
viewYear  = TODAY.getFullYear();
viewMonth = TODAY.getMonth();
activeDayBtn = null;
ABC_SUPPRESS_GRID_FOCUS = false;

  // availability / settings
MIN = new Date(TODAY);
START_YEAR = TODAY.getFullYear();
END_YEAR   = START_YEAR + 100;

slotMinutes = parseInt(cfg.slotMinutes || 30, 10) || 30;
[startH, startM = 0] = (cfg.dayStart || '09:30').split(':').map(Number);
[endH,   endM   = 0] = (cfg.dayEnd   || '18:00').split(':').map(Number);

blackoutRecurring   = new Set((cfg.blackoutRecurring   || []).map(s=>s.trim()));
manualDisabledDates = new Set((cfg.manualDisabled      || []).map(s=>s.trim()));
manualDisabledTimes = new Set((cfg.manualDisabledTimes || []).map(s=>s.trim()));

// ===== utils =====
// ---- Ephemeral live-region announcer (no focus stealing) ----

// avoid redeclare across reloads
window.ABC_ANNOUNCE = window.ABC_ANNOUNCE || { timers: Object.create(null) };
const ABC_ANNOUNCE = window.ABC_ANNOUNCE;

function abcGetLiveRegion(id = 'abc-announce', politeness = 'polite'){
  const host = modal || document.body;
  let el = host.querySelector('#' + id);

  const role = (politeness === 'assertive') ? 'alert' : 'status';



  if (!el){

    el = document.createElement('div');

    el.id = id;

    el.className = 'sr-only';

    el.setAttribute('role', role);

    el.setAttribute('aria-live', politeness);

    el.setAttribute('aria-atomic', 'true');

    el.setAttribute('aria-hidden', 'true');

    host.appendChild(el);

  } else {

    if (el.getAttribute('role') !== role)        el.setAttribute('role', role);

    if (el.getAttribute('aria-live') !== politeness) el.setAttribute('aria-live', politeness);

  }

  return el;

}



/**

 * announce(msg, { id, ttl, politeness })

 *  - id:    DOM id for the live region (default "abc-announce")

 *  - ttl:   ms to keep it readable before removing (default 5000)

 *  - politeness: "polite" | "assertive" (default "polite")

 */

function announce(msg, { id = 'abc-announce', ttl = 5000, politeness = 'polite' } = {}){

  const el = abcGetLiveRegion(id, politeness);



  // Cancel any pending hide for this live region

  if (ABC_ANNOUNCE.timers[id]) clearTimeout(ABC_ANNOUNCE.timers[id]);



  // Expose to a11y tree and (re)trigger announcement

  el.removeAttribute('aria-hidden');

  el.textContent = '';                      // VO/iOS retrigger trick

  setTimeout(() => { el.textContent = String(msg); }, 10);



  // Auto-hide after ttl, and drop from rotor by temporarily removing role/live

  ABC_ANNOUNCE.timers[id] = setTimeout(() => {

    el.textContent = '';

    el.setAttribute('aria-hidden', 'true');



    const savedRole = el.getAttribute('role');

    const savedLive = el.getAttribute('aria-live');

    el.removeAttribute('role');

    el.removeAttribute('aria-live');



    setTimeout(() => {                     // restore for next use

      if (savedRole) el.setAttribute('role', savedRole);

      if (savedLive) el.setAttribute('aria-live', savedLive);

    }, 50);

  }, Math.max(0, Number(ttl) || 0));

}



function clearLive(id = 'abc-announce'){

  const host = modal || document.body;

  const el = host.querySelector('#' + id);

  if (!el) return;

  if (ABC_ANNOUNCE.timers[id]) { clearTimeout(ABC_ANNOUNCE.timers[id]); ABC_ANNOUNCE.timers[id] = null; }

  el.textContent = '';

  el.setAttribute('aria-hidden','true');

  // drop role/live briefly so SR rotors forget it

  const savedRole = el.getAttribute('role');

  const savedLive = el.getAttribute('aria-live');

  el.removeAttribute('role');

  el.removeAttribute('aria-live');

  setTimeout(() => {

    if (savedRole) el.setAttribute('role', savedRole);

    if (savedLive) el.setAttribute('aria-live', savedLive);

  }, 50);

}



function hasLiveMonthHeading(){

  return !!(typeof calTitle !== 'undefined' &&

            calTitle &&

            /^(polite|assertive)$/i.test(calTitle.getAttribute('aria-live') || ''));

}



// short-lived, polite month update

function maybeAnnounceMonth(){

  if (!hasLiveMonthHeading()){

    const month = (typeof EN_MONTHS !== 'undefined' && EN_MONTHS && EN_MONTHS[viewMonth]) ? EN_MONTHS[viewMonth] : '';

    announce(`${month} ${viewYear}`, { id: 'abc-cal-month', ttl: 2000, politeness: 'polite' });

  }

}



function isWeekend(d){

  const g = d.getDay();

  return g === 0 || g === 6;

}



function isBlackout(d){

  // guard if data not present yet

  const key = String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');

  return !!(typeof blackoutRecurring !== 'undefined' &&

            blackoutRecurring &&

            typeof blackoutRecurring.has === 'function' &&

            blackoutRecurring.has(key));

}



function isManuallyDisabledDate(d){

  const k = (typeof ymd === 'function') ? ymd(d) : d.toISOString().slice(0,10);

  return !!(typeof manualDisabledDates !== 'undefined' &&

            manualDisabledDates &&

            typeof manualDisabledDates.has === 'function' &&

            manualDisabledDates.has(k));

}



/* Normalize "today" in booking/site timezone (falls back to device TZ) */

function isTodayInTz(d){

  try {

    const tz = (window.ABC_BOOKING && window.ABC_BOOKING.tz) || undefined;

    const now = new Date();

    const [Y,M,D] = new Intl.DateTimeFormat('en-CA', {

      timeZone: tz, year:'numeric', month:'2-digit', day:'2-digit'

    }).format(now).split('-').map(n => Number(n));

    return d.getFullYear() === Y && (d.getMonth()+1) === M && d.getDate() === D;

  } catch(_) {

    // graceful fallback if Intl/timeZone unsupported

    const today = new Date(); today.setHours(0,0,0,0);

    const dd = new Date(d);   dd.setHours(0,0,0,0);

    return dd.getTime() === today.getTime();

  }

}



function disabledReason(d){

  // guard MIN (some builds may not define it earlier)

  if (typeof MIN !== 'undefined' && MIN && d < MIN) return tr('reasonPastDate','past date');

  // same-day not bookable

if ((cfg && cfg.blockToday) && isTodayInTz(d)) {
  return (
    (window.ABC_BOOKING && window.ABC_BOOKING.texts && window.ABC_BOOKING.texts.todayUnavailable) ||
    tr('reasonTodayNotBookable','today (not bookable)')
  );
}



  if ((cfg && cfg.blockWeekends) && isWeekend(d))                return tr('reasonWeekend','weekend');

  if (isBlackout(d))               return tr('reasonUnavailableDate','unavailable date');

  if (isManuallyDisabledDate(d))   return tr('reasonBlockedDate','blocked date');

  return '';

}



function isAllowedDate(d){

  return disabledReason(d) === '';

}



  // ===== modal open/close + focus trap =====

const FOCUSABLE = 'a[href], area[href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), iframe, object, embed, [contenteditable], [tabindex]:not([tabindex="-1"])';

const supportsInert = 'inert' in HTMLElement.prototype;

let prevTabindex = new Map();

let inertObserver = null;

const inertedRoots = new Set();



function setDocumentInert(enable){

  const siblings = Array.from(document.body.children);



  const tabblock = (root) => {

    if (root === modal) return;

    if (supportsInert && !root.hasAttribute('inert')) {

      root.setAttribute('inert','');

      inertedRoots.add(root);

    }

    root.querySelectorAll(FOCUSABLE).forEach(node=>{

      if (!prevTabindex.has(node)) {

        prevTabindex.set(node, node.getAttribute('tabindex')); // may be null

        node.setAttribute('tabindex','-1');

        node.setAttribute('data-abc-tabblocked','1'); // в¬…пёЏ remember we touched it

      }

    });

  };



  if (enable){

    prevTabindex.clear();

    inertedRoots.clear();

    siblings.forEach(tabblock);

if (!inertObserver){

  inertObserver = new MutationObserver((muts) => {

    for (const m of muts){

      // Only care about added elements outside the modal

      m.addedNodes.forEach(n => {

        if (n.nodeType !== 1) return;           // elements only

        const el = /** @type {HTMLElement} */ (n);

        if (modal.contains(el)) return;         // ignore inside modal

        tabblock(el);                           // inert + tabindex -1 this subtree

      });

    }

  });

  inertObserver.observe(document.body, { childList:true, subtree:true });

}

  } else {

    if (inertObserver){ inertObserver.disconnect(); inertObserver = null; }

    inertedRoots.forEach(el => el.removeAttribute('inert'));

    inertedRoots.clear();



    prevTabindex.forEach((prev, node) => {

      if (prev == null) node.removeAttribute('tabindex');

      else node.setAttribute('tabindex', prev);

    });

    prevTabindex.clear();



    document.querySelectorAll('[data-abc-tabblocked]').forEach(node => {

      node.removeAttribute('data-abc-tabblocked');

      if (node.getAttribute('tabindex') === '-1') node.removeAttribute('tabindex');

    });

  }

}



function getFocusable(){
  const all = Array.from(modal.querySelectorAll(FOCUSABLE));
  return all
    .filter(el => !el.hasAttribute('data-abc-guard'))
    .filter(el => !el.closest('[inert]'))
    .filter(el => !el.hasAttribute('disabled'))
    // Accept 0-rect elements if they are still focusable and not display:none
    .filter(el => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none') return false;
      if (cs.visibility === 'hidden') return false;
      return true;
    });
}

function focusFirst(){

  const f = getFocusable();

  (f[0] || modal).focus();

}



function onKeydown(e){

  if (modal.hidden) return;



  // Esc closes

  if (e.key === 'Escape'){

    e.preventDefault();

    e.stopPropagation();

    closeModal();

    return;

  }



  if (e.key !== 'Tab') return;



  const f = getFocusable();

  if (!f.length){ e.preventDefault(); return; }



  const first = f[0], last = f[f.length - 1];

  if (e.shiftKey && document.activeElement === first){

    e.preventDefault(); last.focus();

  } else if (!e.shiftKey && document.activeElement === last){

    e.preventDefault(); first.focus();

  }

}



let ABC_SUPPRESS_FOCUS_RECOVERY_UNTIL = 0;



function keepFocus(e){

  if (modal.hidden) return;



  // While the OS picker opens, do not yank focus.

  if (Date.now() < ABC_SUPPRESS_FOCUS_RECOVERY_UNTIL) return;



  const t = e && e.target; if (!t) return;

  if (!modal.contains(t)){

    setTimeout(focusFirst, 0);

  }

}



// Focus guards to harden the focus trap (esp. when `inert` is unsupported)

function addFocusGuards(){

  // Guards bracket EVERYTHING inside #abc-booking-modal (incl. the X button)

  let start = modal.querySelector('[data-abc-guard="start"]');

  if (!start){

    start = document.createElement('div');

    start.tabIndex = 0;

    start.setAttribute('data-abc-guard','start');

    start.setAttribute('aria-hidden','true');

    // Invisible but still in normal flow; Edge wonвЂ™t skip it

    start.style.cssText = 'opacity:0; height:1px; width:1px; overflow:hidden;';

    modal.insertBefore(start, modal.firstChild);

    start.addEventListener('focus', () => {

      const f = getFocusable();

      (f[f.length - 1] || modal).focus(); // Shift+Tab onto start -> last real control

    });

  }



  let end = modal.querySelector('[data-abc-guard="end"]');

  if (!end){

    end = document.createElement('div');

    end.tabIndex = 0;

    end.setAttribute('data-abc-guard','end');

    end.setAttribute('aria-hidden','true');

    end.style.cssText = 'opacity:0; height:1px; width:1px; overflow:hidden;';

    modal.appendChild(end);

    end.addEventListener('focus', () => {

      const f = getFocusable();

      (f[0] || modal).focus();           // Tab onto end -> first real control

    });

  }

}



function removeFocusGuards(){

  modal.querySelectorAll('[data-abc-guard]').forEach(n => n.remove());

}



function ensureToolbarOrder(){

  if (!toolbar) return;

  const yearWrap = toolbar.querySelector('.abc-yearwrap');

  if (yearWrap) toolbar.prepend(yearWrap); // year first in DOM/tab order

  // make sure buttons are tabbable

  if (calPrev) calPrev.tabIndex = 0;

  if (calNext) calNext.tabIndex = 0;

}



function ensureHelpUI(){

  if (!calWrap || !calGrid) return;

  // Make sure the grid is NOT described by the help live-region
  const desc = (calGrid.getAttribute('aria-describedby') || '')
                 .trim().split(/\s+/).filter(Boolean);
  const keep = desc.filter(id => id !== 'abc-cal-help' && id !== 'abc-cal-help-live');
  if (keep.length) calGrid.setAttribute('aria-describedby', keep.join(' '));
  else calGrid.removeAttribute('aria-describedby');


  // Do not touch aria-labelledby here; let renderMonth() manage it.
}

function ensureCloseAtEnd(){
  if (!modalCloseTop) return;
  const panel = modal.querySelector('.abc-modal__panel') || modal;

  if (panel.lastElementChild !== modalCloseTop){

    panel.appendChild(modalCloseTop); // visually stays top-right, focus-wise it's last

  }

}



// ---------- Module-scope flags ----------
let ABC_IN_GRID = false;
let ABC_HELP_WIRED = false;
// put near other module-scope helpers
let _aifScrollLockTop = 0;
function lockBodyScroll(){
  _aifScrollLockTop = window.scrollY || window.pageYOffset || 0;
  document.body.style.position = 'fixed';
  document.body.style.top = `-${_aifScrollLockTop}px`;
  document.body.style.width = '100%';
  document.body.style.overflow = 'hidden';
}

function unlockBodyScroll(){
  document.body.style.position = '';
  document.body.style.top = '';
  document.body.style.width = '';
  document.body.style.overflow = '';
  window.scrollTo(0, _aifScrollLockTop || 0);
}

function wireCalendarHelpOnce(){

  if (ABC_HELP_WIRED || !modal || !calWrap) return;

  ABC_HELP_WIRED = true;



  // Announce ONLY once, the first time focus ENTERS the grid
  calWrap.addEventListener('focusin', (e) => {
    if (!calGrid) return;

    const nowInside = calGrid.contains(e.target);
    const entering  = nowInside && !ABC_IN_GRID;

    if (entering && modal.dataset.calHelpShown !== '1') {
      // kill any lingering live messages that could preempt the hint
      clearLive('abc-cal-month');
      clearLive('abc-announce');

      // give SRs a beat to finish the structural вЂњCalendarвЂќ intro
      setTimeout(() => {
announce(
  (window.ABC_BOOKING?.texts?.calHelp) ||
  tr('calHelp','Switch to focus mode and use Left/Right to move by day. Use Up/Down to move by week. Press Enter to select.'),
  { id: 'abc-cal-help-live', ttl: 5000, politeness: 'assertive' }
);

      }, 350);

      modal.dataset.calHelpShown = '1';
    }

    ABC_IN_GRID = nowInside;
  });

  // Keep the inside/outside flag accurate as focus leaves the grid
  calWrap.addEventListener('focusout', () => {
    setTimeout(() => {
      const a = document.activeElement;
      ABC_IN_GRID = !!(calGrid && calGrid.contains(a));
    }, 0);
  });
}

  // TZ note (no toggle)
  let tzNote = modal.querySelector('#abc-tz-note');
  const timeWrap = modal.querySelector('.abc-time-native') || modal;
  if (!tzNote){

    tzNote = document.createElement('p');

    tzNote.id = 'abc-tz-note';

    tzNote.className = 'abc-tz-note';

    tzNote.setAttribute('role','note');

    tzNote.style.margin = '.5rem 0';

    timeWrap.insertAdjacentElement('afterend', tzNote);

  }



  startDeviceClock();



// Device-time toggle show/hide helpers (used by resetSuccessUI / showSuccessUI)

let tzToggleWrap = null;

function getTZToggleWrap(){

  if (tzToggleWrap && document.contains(tzToggleWrap)) return tzToggleWrap;

  const toggle = modal.querySelector('#abc-show-local');

  tzToggleWrap = toggle ? (toggle.closest('label') || toggle.parentElement) : null;

					  return tzToggleWrap;

}

function setTZToggleVisible(visible){

  const wrap = getTZToggleWrap();

  if (!wrap) return;

  if (visible){

    wrap.hidden = false;

    wrap.setAttribute('aria-hidden','false');

    wrap.style.display = '';

  } else {

    wrap.hidden = true;

    wrap.setAttribute('aria-hidden','true');

    wrap.style.display = 'none';

  }

}


function resetSuccessUI() {
  // Elements that showSuccessUI() hid
  const heading     = modal.querySelector('#abc-cal-heading');
  const reqNote     = modal.querySelector('#abc-cal-reqnote');
  const timeSection = modal.querySelector('.abc-time-native');
  const tzNoteEl    = modal.querySelector('#abc-tz-note');

  // Bring the builder UI back
  [heading, reqNote, calWrap, timeSection, form, tzNoteEl].forEach(el => {
    if (!el) return;
    el.hidden = false;
    el.removeAttribute('aria-hidden');
    el.classList.remove('abc-visually-removed');
    if (el.style && el.style.display === 'none') {
      el.style.display = '';
    }
  });

  // Hide and clear the success box
  if (successBox) {
    successBox.hidden = true;
    successBox.removeAttribute('role');
    successBox.removeAttribute('aria-live');
    successBox.innerHTML = '';
  }

  // Remove the success Close button (we’ll use the top-right X again)
  const close = modal.querySelector('.abc-success-close');
  if (close) close.remove();

  // Restore the device-time checkbox for the next booking
  setTZToggleVisible(true);

  // Restore the modal description if we changed it
  if (modal.dataset.prevDesc) {
    modal.setAttribute('aria-describedby', modal.dataset.prevDesc);
    delete modal.dataset.prevDesc;
  }

  // Re-enable the form for the next booking
  if (form) {
    form.removeAttribute('aria-busy');
    const submit = form.querySelector('[type="submit"]');
    if (submit) submit.disabled = false;
  }

  // Bring back the top-right close button
  if (modalCloseTop) modalCloseTop.hidden = false;
}



function showSuccessUI(){

  const siteTz    = (window.ABC_BOOKING && ABC_BOOKING.tz) || (typeof SITE_TZ !== 'undefined' ? SITE_TZ : 'UTC');

  const dateStr   = (dateHidden && dateHidden.value) ? String(dateHidden.value) : '';

  const timeLabel = (timeHidden && timeHidden.value) ? String(timeHidden.value) : '';



  // --- hide builder UI so it isn't read by SR ---

// --- hide builder UI so it isn't read or seen ---

const heading     = modal.querySelector('#abc-cal-heading');

const reqNote     = modal.querySelector('#abc-cal-reqnote');

const timeSection = modal.querySelector('.abc-time-native');

const tzNoteEl    = modal.querySelector('#abc-tz-note');

const panel       = modal.querySelector('.abc-modal__panel') || modal;



[heading, reqNote, calWrap, timeSection, form, tzNoteEl].forEach(el=>{

  if (!el) return;

  el.hidden = true;

  el.setAttribute('aria-hidden','true');

  el.classList.add('abc-visually-removed');   // <- defensive display:none

});



// lock scroll and make sure weвЂ™re at the top

if (panel) {

  panel.classList.add('abc-success-open');

  try { panel.scrollTo({ top: 0, behavior: 'auto' }); } catch(_) { panel.scrollTop = 0; }

}



// Silence any lingering alerts/live text

modal.querySelectorAll('.abc-alert, [role="alert"]').forEach(el=>{

  el.textContent = '';

  el.hidden = true;

  el.setAttribute('aria-hidden','true');

  el.classList.add('abc-visually-removed');

  el.setAttribute('aria-live','off');

  el.removeAttribute('role');

  if (el.style) el.style.display = 'none';

});

if (srLive){ srLive.textContent=''; srLive.setAttribute('aria-live','off'); }

if (modalCloseTop) modalCloseTop.hidden = true;



  // Point modal description at the success panel

  const prevDesc = modal.getAttribute('aria-describedby') || '';

  modal.dataset.prevDesc = prevDesc;

  if (successBox && !successBox.id) successBox.id = 'abc-success';

  if (successBox) modal.setAttribute('aria-describedby', successBox.id);

  else            modal.removeAttribute('aria-describedby');



  // Build the recap text

  let longDate = dateStr;

  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)){

    const [Y,M,D] = dateStr.split('-').map(Number);

    longDate = new Date(Y, M-1, D).toLocaleDateString(undefined, {

      weekday:'long', month:'long', day:'numeric', year:'numeric'

    });

  }



  // Compact UTC offset helper

  const fmtOffsetCompact = (minutes) => {

    const sign = minutes < 0 ? '-' : '+';

    const abs  = Math.abs(minutes);

    const h = Math.floor(abs/60);

    const m = abs % 60;

    return m ? `UTC${sign}${h}:${String(m).padStart(2,'0')}` : `UTC${sign}${h}`;

  };



// Optional: device time

let yourTimeHTML = '';

if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr) && /^\d{2}:\d{2}$/.test(timeLabel)){

  try {

    const utcMs     = epochFromSiteLocal(dateStr, timeLabel);

    const devOffMin = -(new Date(utcMs).getTimezoneOffset());



    // e.g. "UTC+3" or "UTC+03:30"

    const devOffLbl = fmtOffsetCompact(devOffMin);



    // show plain local time + offset (no extra "your time" or parentheses)

    yourTimeHTML    = `<span class="abc-success-tz">${localHHMMFromUTC(utcMs)} ${devOffLbl}</span>`;

  } catch(_){}

}



  // Site offset label

  let siteOffLbl = '';

  try {

    const base       = (/^\d{4}-\d{2}-\d{2}$/.test(dateStr) && /^\d{2}:\d{2}$/.test(timeLabel))

      ? new Date(epochFromSiteLocal(dateStr, timeLabel))

      : new Date();

    const siteOffMin = getTZOffsetMinutes(siteTz, base);

    siteOffLbl       = fmtOffsetCompact(siteOffMin);

  } catch(_) {}

  if (!siteOffLbl) {

    const m = String(siteTz || '').match(/([+-])(\d{1,2})(?::?(\d{2}))?/);

    if (m) {

      const sign = m[1] === '-' ? -1 : 1;

      const hh = parseInt(m[2],10) || 0;

      const mm = m[3] ? parseInt(m[3],10) : 0;

      siteOffLbl = fmtOffsetCompact(sign*(hh*60+mm));

    }

  }



  // Render success view

  if (successBox){

    successBox.hidden = false;

    successBox.removeAttribute('aria-hidden');

    successBox.setAttribute('role','status');

    successBox.setAttribute('aria-live','polite');

const headingText = tr('successHeading', 'Thanks! Your booking request was sent.');

const atGlue   = tr('atGlue', ' at ');
const siteTime = `${longDate}${atGlue}${timeLabel}`;

const siteTimeLabel = tr('successSiteTimeLabel', 'site time');
const siteTZ   = `(${siteTimeLabel}, ${siteOffLbl})`;

let localPart = '';
if (yourTimeHTML) {
  localPart = `${tr('successLocalTimeLabel','Your local time:')} ${yourTimeHTML}`;
}

const whenLabel  = tr('successWhen','When:');
const nextText   = tr('successNext','You will receive a confirmation email with the meeting details and a calendar invite.');
const closeLabel = tr('close','Close');

successBox.innerHTML = `
  <h3 class="abc-success-title" aria-label="${headingText}">${headingText}</h3>

  <p class="abc-success-recap">
    <strong>${whenLabel}</strong> ${siteTime} ${siteTZ}
    ${localPart ? `<br><span class="abc-success-local">${localPart}</span>` : ''}
  </p>

  <p class="abc-success-next">
    ${nextText}
  </p>

  <button type="button" class="abc-success-close">${closeLabel}</button>
`;

  }



// Wire the success Close button for click + Enter/Space and focus it

const successClose = successBox.querySelector('.abc-success-close');

if (successClose && !successClose._abcWired) {

  // Click closes modal

  successClose.addEventListener('click', closeModal);



  // Enter/Space also close

  successClose.addEventListener('keydown', (e) => {

    if (e.key === 'Enter' || e.key === ' ') {

      e.preventDefault();

      closeModal();

    }

  });



  successClose._abcWired = true;

}

if (successClose && typeof successClose.focus === 'function') {

  try { successClose.focus({ preventScroll:true }); } catch(_) { successClose.focus(); }

}


// Screen reader live announcement for successful booking
if (srLive) {
  // Make this announcement high priority
  srLive.setAttribute('aria-live', 'assertive');

  // Clear any previous message
  srLive.textContent = '';

  // Ensure change is detected
  requestAnimationFrame(() => {
    srLive.textContent = tr('bookingSentAnnounce','Booking request sent.');

    // After 5 seconds, clear and return to polite
    setTimeout(() => {
      srLive.textContent = '';
      srLive.setAttribute('aria-live', 'polite');
    }, 5000);
  });
}
}



const openModal = (openerEl) => {

  // remember the exact opener if provided; fall back to activeElement

  lastFocus = openerEl || document.activeElement;



  // ensure modal lives under <body> for proper stacking/inert

  if (modal.parentNode !== document.body) {

    modalPrevParent = modal.parentNode;

    modalPrevNext   = modal.nextSibling;

    document.body.appendChild(modal);

  }



  // show modal + trap page

  modal.hidden = false;

modal.removeAttribute('aria-hidden');

modal.setAttribute('aria-modal', 'true');

  if (!ABC_IS_IOS) {

    document.body.style.overflow = 'hidden';

  }

lockBodyScroll();

  setDocumentInert(true);



  // listeners and focus guards

  document.addEventListener('keydown', onKeydown, true);

  document.addEventListener('focusin', keepFocus, true);

  addFocusGuards();

const ABC_IS_TOUCH = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);



// Desktop only (no touch): keep the click guard.

// Touch UIs (iOS + Android): do NOT install it вЂ” it can swallow the first tap.

if (!ABC_IS_TOUCH) addIOSVOClickGuard();

wireIOSKeyboardFix();



  // reset one-shot calendar help for this open

  delete modal.dataset.calHelpShown;
  ABC_IN_GRID = false;

  // choose visible month (selected date if any, else today)

  const today = new Date(); today.setHours(0,0,0,0);
  viewYear  = selectedDate ? selectedDate.getFullYear() : today.getFullYear();
  viewMonth = selectedDate ? selectedDate.getMonth()    : today.getMonth();

  // clear selection BEFORE first render
  selectedDate = null;
  if (dateHidden)  dateHidden.value  = '';
  if (dateDisplay) dateDisplay.value = '';
  setClearDateEnabled(false);

  // 1) First render builds the grid and live regions
  renderMonth();

  // 2) Refresh refs NOW that the grid exists
  calGrid  = modal.querySelector('.abc-cal-grid');
  calTitle = modal.querySelector('#abc-cal-title');

  // 3) Build Year select (needs calGrid.id for aria-controls), then order toolbar
  buildYearOptions();                   // creates #abc-cal-year if missing
  calYear  = modal.querySelector('#abc-cal-year');
  ensureToolbarOrder();

  // 4) Wire the announce once on Tab/Shift+Tab entry AFTER grid exists
  wireCalendarHelpOnce();

  // (optional) reset success UI
  if (typeof resetSuccessUI === 'function') resetSuccessUI();

  // Clean up any 3rd-party select wrappers
  modal.querySelectorAll('.select2-container, .choices, .nice-select').forEach(el => el.remove());

  // Shift+Tab from top close and submit (your existing fix)
  if (modalCloseTop && !modalCloseTop._aifShiftFix){
    modalCloseTop.addEventListener('keydown', (e) => {
      if (e.key === 'Tab' && e.shiftKey){
        const submit = form && form.querySelector('[type="submit"]');
        if (submit){
          e.preventDefault();
          try { submit.focus({ preventScroll: true }); } catch(_) { submit.focus(); }
        }
      }
    });

    modalCloseTop._aifShiftFix = true;
  }

// Choose a sensible initial focus target *inside* the modal
const firstField =
  form && (
    // Prefer “Name” in your new layout
    form.querySelector('.abc-field--name input, .abc-field--name textarea, .abc-field--name select') ||
    // Back-compat
    form.querySelector('#abc-name, input[name="name"], input[data-abc-name]') ||
    // Fallback: first real control
    form.querySelector('input:not([type="hidden"]):not([disabled]):not([readonly]), select:not([disabled]), textarea:not([disabled])')
  );

const focusTarget = firstField || modalCloseTop || modal;

// Always move focus into the modal (iOS + Android included)
focusSoon(focusTarget); 


  // Populate the right panel and tz note

  updateDateDisplay(selectedDate);

  if (selectedDate) { showTimesFor(selectedDate); } else { disableTime(); }

  if (typeof updateTZNote === 'function') updateTZNote();



  // initialize mobile/desktop presentation
  if (window.ABC_APPLY_PICKER_MODE){
    ABC_SUPPRESS_GRID_FOCUS = true;
    window.ABC_APPLY_PICKER_MODE(selectedDate);
    ABC_SUPPRESS_GRID_FOCUS = false;
  }
};

window.ABCBookingOpen = openModal;



const closeModal = () => {

  removeIOSVOClickGuard();

unwireIOSKeyboardFix();



  // Remove ALL trap listeners

  document.removeEventListener('keydown', onKeydown, true);

  document.removeEventListener('focusin', keepFocus, true);



// рџ”‘ Unblock the page before hiding/moving anything

  setDocumentInert(false);

  // Failsafe: strip any stray inert left by other code or edge cases

  document.querySelectorAll('[inert]').forEach(el => el.removeAttribute('inert'));



  unlockBodyScroll();

  document.body.style.overflow = '';



modal.setAttribute('aria-hidden', 'true');

modal.removeAttribute('aria-modal');

modal.hidden = true;



  // Put modal back where it was

  if (modalPrevParent){

    if (modalPrevNext && modalPrevNext.parentNode === modalPrevParent){

      modalPrevParent.insertBefore(modal, modalPrevNext);

    } else {

      modalPrevParent.appendChild(modal);

    }

    modalPrevParent = modalPrevNext = null;

  }



  if (modal._clock){ clearInterval(modal._clock); modal._clock = null; }

  removeFocusGuards();

  alertBox.textContent = '';



if (lastFocus && document.contains(lastFocus)) {

  try { lastFocus.focus({ preventScroll: true }); } catch(_) { lastFocus.focus(); }

} else if (openBtn) {

  try { openBtn.focus({ preventScroll: true }); } catch(_) { openBtn.focus(); }

}

};



const backdrop = modal.querySelector('.abc-modal__backdrop');

if (backdrop && !backdrop._abcWired) {

  // On iOS/iPadOS, rely on the close button only (prevents VO double-tap surprises)

  if (!ABC_IS_IOS) {

    let downOnBackdrop = false;



    const markDown = () => {

      downOnBackdrop = true;

      setTimeout(() => { downOnBackdrop = false; }, 400);

    };



    backdrop.addEventListener('pointerdown', markDown);

    backdrop.addEventListener('mousedown',   markDown);

    backdrop.addEventListener('touchstart',  markDown, { passive: true });



    backdrop.addEventListener('click', (e) => {

      if (!downOnBackdrop) return; // ignore synthetic/retargeted clicks

      e.preventDefault();

      closeModal();

    });

  }



  backdrop._abcWired = true;

}



const closeBtn = modal.querySelector('.abc-modal__close');

if (closeBtn && !closeBtn._abcWired) {

  closeBtn.addEventListener('click', (e) => {

    e.preventDefault();

    closeModal();

  });

  closeBtn._abcWired = true;

}



  openBtn.addEventListener('click', openModal);

// remove aria-invalid as soon as a field becomes valid again



  // ===== calendar (roving tabindex with full SR coverage) =====

function buildYearOptions(){

  // ensure/select the <select id="abc-cal-year">, create if missing

  let wrap = toolbar && toolbar.querySelector('.abc-yearwrap');

  if (!wrap) {

    wrap = document.createElement('div');

    wrap.className = 'abc-yearwrap';

    // put the year wrapper FIRST in the toolbar for correct tab order
    if (toolbar) toolbar.prepend(wrap);
    else (calWrap || modal).insertAdjacentElement('afterbegin', wrap);
  }

  wrap.innerHTML = '';
  const lbl = document.createElement('label');
  lbl.id = 'abc-cal-year-label';
  lbl.className = 'abc-visually-hidden';
  lbl.setAttribute('for', 'abc-cal-year');
  lbl.textContent = tr('selectYear','Select year');
  const sel = document.createElement('select');
  sel.id = 'abc-cal-year';
  sel.setAttribute('aria-labelledby', 'abc-cal-year-label');
  sel.autocomplete = 'off';
  sel.tabIndex = 0;

  wrap.appendChild(lbl);
  wrap.appendChild(sel);
  // expose it globally so renderMonth() and others can use it
  calYear = sel;

  // make sure grid has an id for aria-controls
  if (calGrid && !calGrid.id) calGrid.id = 'abc-cal-grid';
  calYear.setAttribute('aria-controls', calGrid ? calGrid.id : '');
  // populate
  calYear.innerHTML = '';
  for (let y = START_YEAR; y <= END_YEAR; y++) {
    calYear.add(new Option(String(y), String(y), false, y === viewYear));
  }

  // Year change: keep focus on the year, don't move it into the grid
  calYear.onchange = null;
  calYear.addEventListener('change', () => {
    const y = parseInt(calYear.value, 10);
    if (Number.isNaN(y)) return;

    viewYear = Math.max(Math.min(y, END_YEAR), START_YEAR);

    ABC_SUPPRESS_GRID_FOCUS = true;   // prevent the grid from stealing focus
    renderMonth();
    ABC_SUPPRESS_GRID_FOCUS = false;

    // Do NOT call calYear.focus() again; it already has focus.
    setTimeout(maybeAnnounceMonth, 120);
  });
}

function monthName(y, m){
  return `${EN_MONTHS[m]} ${y}`;
}

/* ---------- helper: rebuild a button's aria-label from its data ---------- */
function updateDayAriaLabel(btn){
  if (!btn) return;
  const y = parseInt(btn.dataset.y,10);
  const m = parseInt(btn.dataset.m,10);
  const d = parseInt(btn.dataset.d,10);

  const wd = btn.dataset.wd || EN_WD_LONG[new Date(y, m, d).getDay()];
  const reason = btn.dataset.unavail || '';
  const isSel = btn.getAttribute('aria-selected') === 'true';

let label = `${wd}, ${EN_MONTHS[m]} ${d}, ${y}`;
if (reason) label += ` - unavailable: ${reason}`;
if (isSel)  label += ` - selected`;

  btn.setAttribute('aria-label', label);
}
let gridPrimed = false; // one-time redirect when grid receives focus from outside

function renderMonth(){
  // always refresh refs from the current modal
  calGrid  = modal.querySelector('.abc-cal-grid')  || calGrid;
  calTitle = modal.querySelector('#abc-cal-title') || calTitle;

  if (!calGrid) return; // grid is essential
  gridPrimed = false; // in case grid got rebuilt, re-arm focus redirect
// Ensure grid ARIA (let buttons speak; no grid name)
calGrid.setAttribute('role', 'grid');
calGrid.setAttribute('aria-roledescription', tr('calendarLabel','Calendar'));
calGrid.removeAttribute('aria-labelledby');      // в†ђ no month name on entry
calGrid.removeAttribute('aria-label');

// Title + year select
  if (calTitle) {
    const titleText = monthName(viewYear, viewMonth);
    calTitle.textContent = titleText;
    // Do not announce here; callers (prev/next, year change, month jump) will call maybeAnnounceMonth()
  }

  if (calYear) calYear.value = String(viewYear);

  // Reset grid
  calGrid.innerHTML = '';
  const TODAY = new Date(); TODAY.setHours(0,0,0,0);

// Weekday header row (visual only; keep out of a11y tree)
const head = document.createElement('div');
head.className = 'abc-cal-head';
head.setAttribute('aria-hidden', 'true');   // <-- add this
// no role="row" here

EN_WD_SHORT.forEach((shortName) => {
  const h = document.createElement('div');
  h.className = 'abc-cal-dow';             // no role="columnheader"
  h.textContent = shortName;
  head.appendChild(h);
});

calGrid.appendChild(head);

  // ===== Date cells
  const first = new Date(viewYear, viewMonth, 1); first.setHours(0,0,0,0);
  const startCol   = (first.getDay() + 6) % 7; // Mon=0..Sun=6
  const totalDays  = new Date(viewYear, viewMonth + 1, 0).getDate();
  let day = 1;

  for (let r = 0; r < 6; r++){
    const row = document.createElement('div');
    row.setAttribute('role','row');

    for (let c = 0; c < 7; c++){
      const cell = document.createElement('div');
      // Make wrapper presentational so NVDA doesn't announce cell + button
      cell.setAttribute('role','presentation');
      cell.className = 'abc-cal-cell';

      // Outside current month
      if ((r === 0 && c < startCol) || day > totalDays){
        cell.classList.add('is-out');
        row.appendChild(cell);
        continue;
      }

      const d = new Date(viewYear, viewMonth, day); d.setHours(0,0,0,0);
      const reason = disabledReason(d);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'abc-cal-day';
      btn.textContent = String(day);

      // States
      const isToday    = ymd(d) === ymd(TODAY);
      const isSelected = !!(selectedDate && ymd(selectedDate) === ymd(d));
      if (isToday) btn.classList.add('is-today');

      // Stash data used to rebuild labels w/o recomputing weekday/reason
      const wdLong = EN_WD_LONG[c];              // Mon-first column в†’ weekday
      btn.dataset.wd = wdLong;
      if (reason) btn.dataset.unavail = reason;  else delete btn.dataset.unavail;

      // dataset for later lookups
      btn.dataset.y = String(viewYear);
      btn.dataset.m = String(viewMonth);
      btn.dataset.d = String(day);

      // ARIA states (kept for semantics; SRs might not announce on <button>)
      btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      if (isToday && !isSelected) btn.setAttribute('aria-current','date');
      else                        btn.removeAttribute('aria-current');
      // Build initial label (adds вЂњ вЂ” selectedвЂќ if aria-selected=true)
      updateDayAriaLabel(btn);

      // Disabled state for SR + styling
      if (reason){
        btn.setAttribute('aria-disabled','true');
        btn.classList.add('is-unavailable');
      } else {
        btn.removeAttribute('aria-disabled');
        btn.classList.remove('is-unavailable');
      }

      // Roving tabindex: all -1 here; one becomes 0 later
      btn.setAttribute('tabindex','-1');

      // Arrow-key navigation
      btn.addEventListener('keydown', (e) => {
        const key = e.key;

        if (key === 'Enter' || key === ' '){
          e.preventDefault();
          if (btn.getAttribute('aria-disabled') !== 'true'){
            btn.click();
          }
          return;
        }

        const cur = new Date(
          parseInt(btn.dataset.y,10),
          parseInt(btn.dataset.m,10),
          parseInt(btn.dataset.d,10)
        );
        let next = new Date(cur);

        if (key === 'ArrowRight'){ e.preventDefault(); next.setDate(next.getDate() + 1); }
        else if (key === 'ArrowLeft'){ e.preventDefault(); next.setDate(next.getDate() - 1); }
        else if (key === 'ArrowDown'){ e.preventDefault(); next.setDate(next.getDate() + 7); }
        else if (key === 'ArrowUp'){ e.preventDefault(); next.setDate(next.getDate() - 7); }
        else { return; }

        moveFocusToDate(next);
      });

      btn.addEventListener('click', (e) => {
        if (btn.getAttribute('aria-disabled') === 'true') return;

        // capture previously selected (if any) before we change it
        const prevSel = selectedDate ? {
          y: selectedDate.getFullYear(),
          m: selectedDate.getMonth(),
          d: selectedDate.getDate()
        } : null;

        const d2 = new Date(
          parseInt(btn.dataset.y,10),
          parseInt(btn.dataset.m,10),
          parseInt(btn.dataset.d,10)
        );

        // Update app state
        selectDate(d2);

        // Reflect selection in ARIA and labels without a full re-render
        if (prevSel) {
          const prevBtn = calGrid.querySelector(
            `.abc-cal-day[data-y="${prevSel.y}"][data-m="${prevSel.m}"][data-d="${prevSel.d}"]`
          );
          if (prevBtn) {
            prevBtn.setAttribute('aria-selected','false');
            updateDayAriaLabel(prevBtn);
          }
        }

        // mark the newly selected
        btn.setAttribute('aria-selected','true');
        updateDayAriaLabel(btn);

        // Keyboard activation в†’ move focus forward so Tab flows Date в†’ Clear в†’ Time.
        if (e && e.detail === 0 && dateDisplay && typeof dateDisplay.focus === 'function') {
          setTimeout(() => {
            try { dateDisplay.focus({ preventScroll:true }); }
            catch(_) { dateDisplay.focus(); }
          }, 0);
        }
      });

      cell.appendChild(btn);
      row.appendChild(cell);
      day++;
    }

    calGrid.appendChild(row);
  }

  ensureHelpUI();
  setInitialActiveDay();
  primeGridForFirstFocus(); // gentle redirect if SR lands on the grid container itself
}

function primeGridForFirstFocus(){
  if (!calGrid || gridPrimed) return;
  gridPrimed = true;
  calGrid.setAttribute('tabindex','-1'); // programmatic focus target only
  calGrid.addEventListener('focusin', (ev) => {
    // if focus came to the grid container itself, redirect to the active day button
    if (ev.target === calGrid && activeDayBtn) {
      try { activeDayBtn.focus({ preventScroll: true }); }
      catch(_) { activeDayBtn.focus(); }
    }
  });
}

function setInitialActiveDay(){

  if (!calGrid) return;



  const btns = calGrid.querySelectorAll('.abc-cal-day');

  if (!btns.length) return;



  // remove all from tab order

  btns.forEach(b => b.setAttribute('tabindex','-1'));



  let target = null;



  // Prefer selected date if itвЂ™s in the current view

  if (selectedDate &&

      selectedDate.getFullYear() === viewYear &&

      selectedDate.getMonth()     === viewMonth) {

    target = Array.from(btns).find(b => parseInt(b.dataset.d,10) === selectedDate.getDate()) || null;

  }



  // Otherwise first enabled, else first button

  if (!target) {

    target = Array.from(btns).find(b => b.getAttribute('aria-disabled') !== 'true') || btns[0];

  }



  if (target) {

    target.setAttribute('tabindex','0');

    activeDayBtn = target; // no focus() here вЂ” lets Tab naturally land on it

  }

}



function moveFocusToDate(dateObj){

  const y = dateObj.getFullYear();

  const m = dateObj.getMonth();

  const d = dateObj.getDate();



  // If changing month, rebuild without stealing focus during render

  if (y !== viewYear || m !== viewMonth){

    ABC_SUPPRESS_GRID_FOCUS = true;

    viewYear  = y;

    viewMonth = m;

    renderMonth();

    ABC_SUPPRESS_GRID_FOCUS = false;



    // Ephemeral вЂњOctober 2025вЂќ announcement (auto-hides in 5s)

    if (typeof maybeAnnounceMonth === 'function') {

      maybeAnnounceMonth();

    }

  }



  if (!calGrid) return;



  const target = calGrid.querySelector(

    `.abc-cal-day[data-y="${y}"][data-m="${m}"][data-d="${d}"]`

  );



  if (target){

    if (activeDayBtn !== target){

      if (activeDayBtn) activeDayBtn.setAttribute('tabindex','-1');

      target.setAttribute('tabindex','0');

      activeDayBtn = target;

    }



    if (!ABC_SUPPRESS_GRID_FOCUS) {

      try { target.focus({ preventScroll: true }); }

      catch (_) { target.focus(); }

    }

  } else {

    // Fallback: ensure at least one focusable day exists

    setInitialActiveDay();

    if (!ABC_SUPPRESS_GRID_FOCUS && activeDayBtn) {

      try { activeDayBtn.focus({ preventScroll: true }); }

      catch (_) { activeDayBtn.focus(); }

    }

  }

}



// === Compact picker (mobile) bridge вЂ” keeps the GRID visible on all viewports ===

(function(){

  const qs = s => document.querySelector(s);

  const modal = qs('#abc-booking-modal');

  if (!modal) return;



  // Safe fallbacks for globals your main script might already define

  const MONTHS = (window.EN_MONTHS && Array.isArray(window.EN_MONTHS))

    ? window.EN_MONTHS

    : Array.from({length:12}, (_,m)=> new Date(2000,m,1).toLocaleString(undefined,{month:'long'}));



  const fmtNoWdayLocal = d => d.toLocaleDateString(undefined,{month:'long', day:'numeric', year:'numeric'});

  const fmtNoWday = (typeof window.fmtNoWday === 'function') ? window.fmtNoWday : fmtNoWdayLocal;
  const fmtLong    = (typeof window.fmtLong    === 'function') ? window.fmtLong    : (d => d.toLocaleDateString(undefined,{weekday:'long', month:'long', day:'numeric', year:'numeric'}));

  const ymd        = (typeof window.ymd        === 'function') ? window.ymd        : (d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-'));



  const srLive     = modal.querySelector('.abc-sr, .abc-visually-hidden[aria-live]');

  const grid       = modal.querySelector('.abc-cal-grid');



  const yearWrapEl = () => modal.querySelector('.abc-yearwrap'); // desktop year UI (if present)

  const yearSel    = () => modal.querySelector('#abc-cal-year');  // shared/select year

  const monthSel   = modal.querySelector('#abc-cal-month');       // compact

  const daySel     = modal.querySelector('#abc-cal-day');         // compact

  const compactRow = modal.querySelector('.abc-datepick-compact');



  const dateHidden  = modal.querySelector('#abc-date');

  const dateDisplay = modal.querySelector('#abc-date-display');

  const timeSelect  = modal.querySelector('#abc-time-select');



  // Availability parity with grid

  function isDateEnabled(d){

    if (typeof window.isAllowedDate === 'function') return window.isAllowedDate(d);

    const today = new Date(); today.setHours(0,0,0,0);

    return d >= today;

  }



  function buildMonthOptions(){

    if (!monthSel) return;

    monthSel.innerHTML = '';

    for (let m = 0; m < 12; m++){

      const opt = document.createElement('option');

      opt.value = String(m);

      opt.textContent = MONTHS[m];

      monthSel.appendChild(opt);

    }

  }



  function buildDayOptions(year, month){

    if (!daySel) return;

    daySel.innerHTML = '';

    const last = new Date(year, month + 1, 0).getDate();

    for (let day = 1; day <= last; day++){

      const d = new Date(year, month, day);

      const opt = document.createElement('option');

      opt.value = String(day);

      opt.textContent = String(day);

      if (!isDateEnabled(d)) opt.disabled = true;

      daySel.appendChild(opt);

    }

  }



  function syncToCompact(selectedDate){

    if (!compactRow) return;



    // base = selected date (if provided) else from hidden field else today

    let base = new Date();

    if (selectedDate instanceof Date) base = selectedDate;

    else if (dateHidden && /^\d{4}-\d{2}-\d{2}$/.test(dateHidden.value)){

      const [Y,M,D] = dateHidden.value.split('-').map(Number);

      base = new Date(Y, M-1, D);

    }



    if (monthSel) monthSel.value = String(base.getMonth());

    if (yearSel()) yearSel().value = String(base.getFullYear());



    buildDayOptions(base.getFullYear(), base.getMonth());



    const wanted = base.getDate();

    const same = Array.from(daySel.options).find(o => Number(o.value) === wanted && !o.disabled);

    const first = Array.from(daySel.options).find(o => !o.disabled);

    daySel.value = (same ? same.value : (first ? first.value : ''));

  }



  function maybeJumpViewTo(m, y){

    // If your main calendar exposes a jump method, call it.

    if (typeof window.ABC_VIEW_JUMP === 'function'){

      window.ABC_VIEW_JUMP(Number(m), Number(y));

    } else if (typeof window.jumpToMonthYear === 'function'){

      // alternate adapter if you named it this way

      window.jumpToMonthYear(Number(m), Number(y));

    } else {

      // No-op: grid stays visible; nav arrows still work.

    }

  }



  function commitCompactSelection(announce = true){

    const ys = yearSel();

    if (!ys || !monthSel || !daySel) return;



    const y  = Number(ys.value);

    const m  = Number(monthSel.value);

    const dd = Number(daySel.value);

    if (!y || isNaN(m) || !dd) return;



    const d = new Date(y, m, dd);

    if (!isDateEnabled(d)) return;



    const iso = ymd(d);

    if (dateHidden)  dateHidden.value  = iso;

    if (dateDisplay) dateDisplay.value = fmtNoWday(d);



    // Ensure the visible grid shows the same month/year (if supported)

    maybeJumpViewTo(m, y);



    // Refresh time slots for the chosen date

    if (timeSelect){ timeSelect.disabled = true; timeSelect.innerHTML = ''; }

    if (typeof window.refreshLocks === 'function' && typeof window.populateTimes === 'function'){

      window.refreshLocks().then(() => window.populateTimes(d));

    } else if (typeof window.populateTimes === 'function'){

      window.populateTimes(d);

    }



    if (srLive && announce){

      srLive.textContent = tr('selectedDatePrefix','Selected date: ') + fmtLong(d);

    }

  }



  // вЂ”вЂ”вЂ”вЂ”вЂ” Mode switch: SHOW grid always; toggle compact controls only

  const mql = window.matchMedia('(max-width: 520px)');

  function applyPickerMode(selectedDate){

    const small = mql.matches;



    // 1) Grid is ALWAYS visible (remove any accidental hiding)

    if (grid){

      grid.removeAttribute('hidden');

      grid.removeAttribute('aria-hidden');

      grid.style.display = ''; // let CSS handle layout

    }



    // 2) Desktop year UI can be redundant on small вЂ” hide it there

    const yw = yearWrapEl();

    if (yw) yw.style.display = small ? 'none' : '';



    // 3) Compact selects: show on small, hide on larger

    if (compactRow) compactRow.hidden = !small;



    // 4) When showing compact, build/sync its options

    if (small){

      buildMonthOptions();

      syncToCompact(selectedDate);

      if (dateHidden && dateHidden.value) { commitCompactSelection(false); }

    }

  }



  // events

  monthSel && monthSel.addEventListener('change', () => {

    const ys = yearSel(); if (!ys) return;

    const y = Number(ys.value), m = Number(monthSel.value);

    buildDayOptions(y, m);

    // Update visible grid month too (if API exists)

    maybeJumpViewTo(m, y);

    commitCompactSelection();

  });



  daySel && daySel.addEventListener('change', () => commitCompactSelection());



  // keep day list fresh when year changes

  modal.addEventListener('change', (e) => {

    if (!(e.target && e.target.id === 'abc-cal-year')) return;

    const y = Number(e.target.value), m = Number(monthSel ? monthSel.value : 0);

    buildDayOptions(y, m);

    // DonвЂ™t auto-commit on year-only change; user will pick day/month next.

    // But do sync the grid view month/year if you expose a jump API:

    maybeJumpViewTo(m, y);

  });



  // respond to viewport changes

  if (mql.addEventListener) {

    mql.addEventListener('change', function(){ applyPickerMode(); });

  } else if (mql.addListener) { // older Safari

    mql.addListener(function(){ applyPickerMode(); });

  }



  // listen for GRID selection and mirror into compact UI

  modal.addEventListener('abc:dateSelected', (ev) => {

    if (ev.detail && ev.detail.date){

      const d = ev.detail.date;

      if (dateHidden)  dateHidden.value  = ymd(d);

      if (dateDisplay) dateDisplay.value = fmtNoWday(d);

      applyPickerMode(d);

    }

  });



  // Expose so your opener can run it after rendering the modal

  window.ABC_APPLY_PICKER_MODE = applyPickerMode;

})();


function selectDate(d){
  selectedDate = d;
  dateHidden.value = ymd(d);
  updateDateDisplay(d);

  clearFieldError(dateDisplay);   // 👈 add this
  dateDisplay.removeAttribute('aria-invalid');


  modal.dispatchEvent(new CustomEvent('abc:dateSelected', { detail: { date: d } }));

  alertBox.textContent = '';


  renderMonth();                 // re-render first

  moveFocusToDate(d);            // restore focus to the same date

  updateTZNote();



  // Announce without weekday (e.g., "September 23, 2025")

  const noWeekday = `${EN_MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;

  announce(tr('dateSelectedPrefix','Date selected: ') + noWeekday);



  showTimesFor(d);

  setClearDateEnabled(true);

}



  // toolbar

// Month navigation (keeps focus on the buttons and announces the new month)

if (calPrev && !calPrev._abcWired){

  calPrev.onclick = null;

  calPrev.addEventListener('click', () => {

    // update view month/year

    viewMonth--;

    if (viewMonth < 0){ viewMonth = 11; viewYear--; }

    if (viewYear < START_YEAR){

      viewYear = START_YEAR;

      if (MIN && MIN.getFullYear() === START_YEAR && viewMonth < MIN.getMonth()){

        viewMonth = MIN.getMonth();

      }

    }



    // render, then move focus into the grid

    renderMonth();

    // focus day 1 of the newly rendered month (or keep your own logic)

    moveFocusToDate(new Date(viewYear, viewMonth, 1));



maybeAnnounceMonth();  });

  calPrev._abcWired = true;

}



if (calNext && !calNext._abcWired){

  calNext.onclick = null;

  calNext.addEventListener('click', () => {

    // update view month/year

    viewMonth++;

    if (viewMonth > 11){ viewMonth = 0; viewYear++; }

    if (viewYear > END_YEAR){ viewYear = END_YEAR; }



    // render, then move focus into the grid

    renderMonth();

    moveFocusToDate(new Date(viewYear, viewMonth, 1));



maybeAnnounceMonth();  });

  calNext._abcWired = true;

}



function updateDateDisplay(d){
  if (!dateDisplay) return;
  if (d instanceof Date){
    dateDisplay.value = fmtNoWday(d);     // no weekday
    dateDisplay.placeholder = '';
  } else {
    dateDisplay.value = '';
  dateDisplay.placeholder = tr('noDateSelected', 'No date selected');
  }
}

function setTimeSelectEnabled(enabled) {
  if (!timeSelect) return;

  if (enabled) {
    timeSelect.disabled = false;
    timeSelect.removeAttribute('disabled');
    timeSelect.removeAttribute('aria-disabled');
    timeSelect.hidden = false;
    timeSelect.removeAttribute('aria-hidden');

    // Make sure it’s actually interactive
    timeSelect.style.pointerEvents = '';
    timeSelect.style.visibility    = '';
    timeSelect.style.display       = '';
    timeSelect.tabIndex = 0;
  } else {
    timeSelect.disabled = true;
    timeSelect.setAttribute('disabled','disabled');
    timeSelect.setAttribute('aria-disabled','true');

    // Visually still there, but non-interactive
    timeSelect.style.pointerEvents = 'none';
    // we *don’t* hide it fully so the “required” relationship stays visible
  }
}

function disableTime(){
  timeHidden.value = '';
  if (timeSelect){
    timeSelect.innerHTML = '';
    setTimeSelectEnabled(false);
    renderMobileTimeRadios();
  }
}

// Normalized map: { "YYYY-MM-DD": Set(["HH:MM", ...]) }

let _lockedByDate = Object.create(null);



function normalizeLockedLabels(src){

  const out = Object.create(null);

  if (!src || typeof src !== 'object') return out;



  Object.keys(src).forEach(dateStr => {

    const labels = Array.isArray(src[dateStr]) ? src[dateStr] : [];

    const set = new Set();

    labels.forEach(s => {
      // keep exact HH:MM only

      const hhmm = String(s).trim().slice(0,5);

      if (/^\d{2}:\d{2}$/.test(hhmm)) set.add(hhmm);

    });

    if (set.size) out[dateStr] = set;

  });



  return out;

}



async function refreshLocks(){

  try {

    const r = await fetch(

      cfg.ajax + `?action=abc_get_availability&nonce=${encodeURIComponent(cfg.nonce)}`

    );

    const j = await r.json();

    if (j && j.success){

      // Expecting PHP to return:

      // j.data.lockedLabels = { "YYYY-MM-DD": ["09:30","12:30", ...] }

      lockedLabelsByDate = j.data.lockedLabels || Object.create(null);

      _lockedByDate      = normalizeLockedLabels(lockedLabelsByDate);

    }

  } catch (e){

    // keep previous _lockedByDate on error

  }

}



function isLockedLabel(dateStr, hhmm){

  const set = _lockedByDate[dateStr];

  return !!(set && set.has(hhmm));

}



function updateTZNote(){

  const now = new Date();



  const siteOff = getTZOffsetMinutes(SITE_TZ, now);

  const devOff  = - now.getTimezoneOffset();

  const siteLabel = fmtOffset(siteOff); // "UTC+03:00"

  const devLabel  = fmtOffset(devOff);



let siteNow = '', devNow = '';
try {
  siteNow = new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: SITE_TZ
  }).format(now);

  devNow  = new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(now);
} catch(_) {}


  // If SITE_TZ is just an offset ("+03:00" or "UTC+03:00"), don't repeat it.

  const isOffsetOnly =

    /^[+-]\d{1,2}(?::\d{2})?$/.test(String(SITE_TZ)) ||

    /^UTC[+-]\d{1,2}(?::\d{2})?$/.test(String(SITE_TZ));



  const siteTzLabel = isOffsetOnly ? siteLabel : SITE_TZ;



  const tzNote = modal.querySelector('#abc-tz-note');

  if (tzNote){
const tpl = tr(
  'tzNoteTemplate',
  'All times are shown in {siteTz}. Business time: {siteNow}. Your device time: {devNow} ({devTz}).'
);

tzNote.textContent = tpl
  .replace('{siteTz}', siteTzLabel)
  .replace('{siteNow}', siteNow)
  .replace('{devNow}', devNow)
  .replace('{devTz}', devLabel);

  }

}



function startDeviceClock(){

  updateTZNote();

  if (modal._clock) clearInterval(modal._clock);

  modal._clock = setInterval(updateTZNote, 30000); // refresh every 30s

}



function populateTimes(d){
  if (!timeSelect) return;
  const dateStr = ymd(d);
  timeSelect.innerHTML = '';

  const ph = document.createElement('option');
  ph.value = '';
  ph.textContent = tr('selectTime', 'Select a time');
  ph.disabled = true;
  ph.selected = true;
  timeSelect.appendChild(ph);

  let enabledCount = 0;
  let h = startH, m = startM;

  while (true){
    const label = String(h).padStart(2,'0') + ':' + String(m).padStart(2,'0');
    if ((h*60 + m) >= (endH*60 + endM)) break;

    const disabledByLock   = isLockedLabel(dateStr, label);
    const disabledByManual = manualDisabledTimes.has(`${dateStr} ${label}`);
    const allowedDate      = isAllowedDate(d);
    const isDisabled       = (disabledByLock || disabledByManual || !allowedDate);

    if (!isDisabled){
      const opt = document.createElement('option');
      opt.value = label;

      // Default text is plain HH:MM
      let text = label;

      try {
        // Fancy bit: show a “your time” hint only if device time differs
        const utc      = epochFromSiteLocal(dateStr, label);
        const siteOff  = getTZOffsetMinutes(SITE_TZ, new Date(utc));
        const devOff   = - new Date(utc).getTimezoneOffset();
const suffix = (siteOff === devOff)
  ? ''
  : (tr('yourTimeSuffixPrefix',' — your time ') + localHHMMFromUTC(utc));

text = label + suffix;

      } catch (e) {
        // If Firefox or Intl do anything weird, we silently fall back to plain label
        text = label;
      }

      opt.textContent = text;
      timeSelect.appendChild(opt);
      enabledCount++;
    }

    m += slotMinutes;
    h += Math.floor(m / 60);
    m = m % 60;
  }

if (enabledCount > 0) {
  setTimeSelectEnabled(true);
} else {
  setTimeSelectEnabled(false);
}

// Always keep the mobile radios in sync with the select
renderMobileTimeRadios();
}

async function showTimesFor(d){
  selectedDate = d;
  const dateStr = ymd(d);
  if (dateHidden)  dateHidden.value  = dateStr;
  if (timeHidden)  timeHidden.value  = '';

  // 1) Enable & fill immediately using whatever locks we have (maybe empty)
  populateTimes(d);
renderMobileTimeRadios();

  // 2) Fetch latest locks in the background and reconcile when done
  const token = Date.now();
  showTimesFor._token = token;
  try {
    await refreshLocks();
    // If another selection started, bail
    if (showTimesFor._token !== token) return;

    // Preserve any choice if still valid
    const prevVal = timeSelect ? timeSelect.value : '';
    populateTimes(d);

renderMobileTimeRadios();
    if (prevVal && timeSelect &&
        Array.from(timeSelect.options).some(o => o.value === prevVal)) {
      timeSelect.value = prevVal;
      if (timeHidden) timeHidden.value = prevVal;
    }

  } catch(_) { /* ignore fetch errors; we already populated */ }
}



timeSelect && timeSelect.addEventListener('change', () => {
  const v = timeSelect.value;
  if (v){
    timeHidden.value = v;
  } else {
    timeHidden.value = '';
  }
});

clearBtn && clearBtn.addEventListener('click', (e) => {

  e.preventDefault();



  // reset selection + UI

  selectedDate = null;

  if (dateHidden) dateHidden.value = '';

  if (timeHidden) timeHidden.value = '';

  updateDateDisplay(null);

  disableTime();

  alertBox.textContent = '';

announce(tr('selectionCleared','Selection cleared.'), { ttl: 2500 });

  renderMonth();        // re-create calendar toolbar/year select

  updateTZNote();

  setClearDateEnabled(false);



  // Move focus to the Year dropdown for a logical restart of selection

  requestAnimationFrame(() => {

    const yearSel =

      calYear || modal.querySelector('#abc-cal-year'); // calYear may be re-assigned in renderMonth

    if (yearSel && typeof yearSel.focus === 'function') {

      try { yearSel.focus({ preventScroll: true }); } catch (_) { yearSel.focus(); }

    } else {

      // Fallback if year select is missing for any reason

      const fallback =

        modal.querySelector('.abc-cal-prev') ||

        modal.querySelector('.abc-cal-grid .abc-cal-day[tabindex="0"]') ||

        modal;

      if (fallback && typeof fallback.focus === 'function') fallback.focus();

    }

  });

});

// ===== Clear form button =====
const clearFormBtn = modal.querySelector('.abc-clear-form');

function clearWholeForm(){
  if (!form) return;

  // If success UI is showing, return to the normal form view first
  if (typeof resetSuccessUI === 'function') {
    try { resetSuccessUI(); } catch(_) {}
  }

  // Clear native fields (name/email/website/textarea/checkbox, etc.)
  form.reset();

  // Clear your custom date/time UI + state
  selectedDate = null;

  if (dateHidden)  dateHidden.value = '';
  if (timeHidden)  timeHidden.value = '';

  updateDateDisplay(null);
  disableTime();                 // also syncs mobile time UI in your code path
  setClearDateEnabled(false);

  // Remove banner + inline errors
  if (alertBox){
    alertBox.textContent = '';
    alertBox.classList.remove('is-visible');
  }

  // Remove any inline errors that were injected by your custom validation
  Array.from(form.elements).forEach((el) => {
    try { clearFieldError(el); } catch(_) {}
  });

  // Re-render calendar to a clean state (and keep TZ note fresh)
  renderMonth();
  updateTZNote();

  // Optional: a polite confirmation for screen readers
  if (srLive){
    srLive.setAttribute('aria-live','polite');
    srLive.textContent = tr('formCleared','Form cleared.');
  }

  // Put focus somewhere sensible (first field is best) and scroll to show it
  const first = form.querySelector('#abc-name') || form.querySelector('input, select, textarea, button');
  if (first && typeof first.focus === 'function'){
    try {
      // Focus the field (allow natural scroll on focus)
      first.focus();
      
      // Ensure the field is visible with smooth scrolling
      // Small delay ensures focus completes before scrolling
      setTimeout(() => {
        try {
          first.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
            inline: 'nearest'
          });
        } catch(_) {
          // Fallback for older browsers
          first.scrollIntoView(true);
        }
      }, 100);
    } catch(_) {
      // Fallback if focus fails
      first.focus();
    }
  }
}

if (clearFormBtn && !clearFormBtn._abcWired){
  clearFormBtn.addEventListener('click', (e) => {
    e.preventDefault();
    clearWholeForm();
  });
  clearFormBtn._abcWired = true;
}


// ===== Field-specific messages + SR-friendly error linking =====
const MSG = {
  required: {
    name:    tr('errNameRequired','Name is required.'),
    email:   tr('errEmailRequired','Email is required.'),
    notes:   tr('errNotesRequired','Please add a short note about what you want to discuss.'),
    consent: tr('errConsentRequired','Please confirm you agree to the Consultation Terms and Privacy Policy.'),
    date:    tr('errDateRequired','Select a date.'),
    time:    tr('errTimeRequired','Choose a time.'),
    generic: tr('errGenericRequired','This field is required.')
  },
  typeMismatch: {
    email: tr('errEmailInvalid','Enter a valid email address.')
  }
};

const isBlank = (el) => {

  if (!el) return true;

  // Treat whitespace-only as empty for text-like fields

  if (typeof el.value === 'string') return el.value.replace(/\s+/g, ' ').trim().length === 0;

  return true;

};



const getLabelText = (el) => {

  if (!el) return 'This field';

  const byFor = el.form && el.id ? el.form.querySelector(`label[for="${el.id}"]`) : null;

  const wrap  = el.closest('label');

  const txt   = (byFor?.textContent || wrap?.textContent || el.name || 'This field').trim();

  return txt.replace(/\s*\(.*?\)\s*$/, ''); // drop "(optional)" etc.

};



const linkErrorToControl = (el, errEl) => {

  if (!el || !errEl) return;

  if (!errEl.id) errEl.id = (el.id || el.name || 'field') + '-error';

  const prev = (el.getAttribute('aria-describedby') || '').trim();

  const ids  = new Set(prev ? prev.split(/\s+/) : []);

  ids.add(errEl.id);

  el.setAttribute('aria-describedby', [...ids].join(' '));

};



const clearFieldError = (el) => {

  if (!el) return;

  el.removeAttribute('aria-invalid');

  el.setCustomValidity?.('');

  const holder = el.closest('.abc-field, p, label') || el.parentElement;

  holder?.querySelector('.abc-field-error')?.remove();

  // prune aria-describedby to existing nodes only

  const keep = (el.getAttribute('aria-describedby') || '')

    .split(/\s+/).filter(Boolean)

    .filter(id => document.getElementById(id));

  el.setAttribute('aria-describedby', keep.join(' '));

};



const showFieldError = (el, msg) => {
  if (!el) return;

  // Mark control invalid (works for readonly text input too)
  el.setAttribute('aria-invalid', 'true');

  const holder = el.closest('.abc-field') || el.closest('p') || el.closest('label') || el.parentElement;
  if (!holder) return;

  // Add invalid class hooks (match other fields)
  holder.classList.add('has-error');
  const group = holder.closest('.abc-date-group') || holder.closest('.abc-field-group');
  if (group) group.classList.add('has-error');

  // Reuse existing error node instead of appending duplicates
  let err = holder.querySelector(':scope > .abc-field-error');
  if (!err) {
    err = document.createElement('div');
    err.className = 'abc-field-error';
    holder.appendChild(err);
  }

  err.innerHTML = `<span class="abc-err-icon" aria-hidden="true">\u26A0</span><span>${msg}</span>`;

  linkErrorToControl(el, err);
};


const applyCustomMessages = (el) => {

  if (!el || typeof el.checkValidity !== 'function') return;

  el.setCustomValidity(''); // reset first



  const idName = ((el.name || '') + ' ' + (el.id || ''));

  const key =

    (/^name$/i.test(el.name)  || /^name$/i.test(el.id))   ? 'name'    :

    (/^email$/i.test(el.name) || /^email$/i.test(el.id))  ? 'email'   :

    (/notes|message|subject|topic/i.test(idName) || el.tagName === 'TEXTAREA') ? 'notes' :

    (el.type === 'checkbox' && /consent|terms|policy/i.test(idName)) ? 'consent' :

    (el === dateDisplay || /(^|[^a-z])date([^a-z]|$)/i.test(idName)) ? 'date' :

    (el === timeSelect  || /(^|[^a-z])time([^a-z]|$)/i.test(idName)) ? 'time' :

    'generic';



  // Required handling

  if (el.required) {

    if (el.type === 'checkbox') {

      if (!el.checked) { el.setCustomValidity(MSG.required[key] || MSG.required.generic); return; }

    } else if (el.tagName === 'TEXTAREA' || /^(text|search|tel|url|email|number|password)$/i.test(el.type)) {

      if (isBlank(el)) { el.setCustomValidity(MSG.required[key] || MSG.required.generic); return; }

    } else if ((el.tagName === 'SELECT') && (!el.value || isBlank(el))) {

      el.setCustomValidity(MSG.required[key] || MSG.required.generic); return;

    }

  }



  // Type mismatch (email)

  if (el.type === 'email' && el.value && el.validity.typeMismatch) {

    el.setCustomValidity(MSG.typeMismatch.email);

    return;

  }

};



// Live clearance as user types/toggles (single set of listeners)

form.addEventListener('input', (e) => {

  const t = e.target;

  if (!t || !('checkValidity' in t)) return;

  applyCustomMessages(t);

  if (t.checkValidity()) clearFieldError(t);

});

form.addEventListener('change', (e) => {

  const t = e.target;

  if (!t || !('checkValidity' in t)) return;

  applyCustomMessages(t);

  if (t.checkValidity()) clearFieldError(t);

});



form.addEventListener('submit', (e) => {

  e.preventDefault();



  // mirror time select -> hidden before validate / submit

  if (timeSelect && timeHidden) timeHidden.value = timeSelect.value || '';



  // reset banner + inline errors

  alertBox.textContent = '';

  alertBox.classList.remove('is-visible');

  Array.from(form.elements).forEach(clearFieldError);



  // apply custom messages before validity check

  Array.from(form.elements).forEach(applyCustomMessages);

// --- Custom required check: DATE (works even if dateDisplay is outside the <form>) ---
const dateMissing = (!dateHidden || !dateHidden.value);

// Clear previous state
if (dateDisplay && typeof dateDisplay.setCustomValidity === 'function') {
  dateDisplay.setCustomValidity('');
}
if (dateDisplay) dateDisplay.removeAttribute('aria-invalid');

// IMPORTANT: include dateMissing in the invalid decision
if (!form.checkValidity() || dateMissing) {

  // banner
  alertBox.textContent = tr('missing', 'Please complete the required fields.');
  alertBox.classList.add('is-visible');

  // native invalids inside the form
  const invalids = Array.from(form.querySelectorAll(':invalid'));

  // date error (even if the form itself is otherwise valid)
  if (dateMissing && dateDisplay) {
    showFieldError(dateDisplay, MSG.required.date);
    dateDisplay.setAttribute('aria-invalid', 'true');
  }

  // show native per-field messages
  invalids.forEach((el) => {
    const msg = el.validationMessage || `${getLabelText(el)} is required.`;
    showFieldError(el, msg);
  });

  // Focus logic: first invalid in the FORM, unless only date is missing
  const firstInvalid = invalids[0] || (dateMissing ? dateDisplay : null);

  if (firstInvalid) {
    // If date is missing, route focus to Year dropdown
    if (dateMissing && (firstInvalid === dateDisplay || firstInvalid.id === 'abc-date-display')) {
      const yearSel = calYear || modal.querySelector('#abc-cal-year');
      if (yearSel) {
        yearSel.focus({ preventScroll: true });
        try { yearSel.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (_) {}
        return; // stop submit
      }
    }

    // Normal first-invalid focus
    firstInvalid.focus({ preventScroll: true });
    try { firstInvalid.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (_) {}
  }

  return; // stop submit
}

  // Mirror visible date/time into hidden fields if needed (safety)

  if (dateDisplay && dateHidden && !dateHidden.value && dateDisplay.value){

    // dateHidden expects YYYY-MM-DD; we already maintain it when selecting,

    // so this is just a defensive fallback.

    // No-op if your selection logic already set dateHidden.

  }

  if (timeSelect && timeHidden && !timeHidden.value && timeSelect.value){

    timeHidden.value = timeSelect.value;

  }



// Submit AJAX request

const fd = new FormData(form);

fd.append('action', 'abc_book_slot');

fd.append('nonce', cfg.nonce);



// Keep focus stable during submit

const submitBtn = form.querySelector('[type="submit"]');

if (document.activeElement === timeSelect) timeSelect.blur();

if (submitBtn) submitBtn.focus({ preventScroll: true });



// Live region off during network work; reset alert

if (srLive) { srLive.textContent = ''; srLive.setAttribute('aria-live', 'off'); }

alertBox.textContent = '';

alertBox.classList.remove('is-visible');



// Optional: lock UI a bit

form.setAttribute('aria-busy', 'true');

if (submitBtn) submitBtn.disabled = true;



fetch(cfg.ajax, { method: 'POST', body: fd })
  .then(r => r.json())
  .then(j => {
    const data = j && j.data ? j.data : {};

    if (j && j.success) {
      // If PHP flagged this as spam, DO NOT show success UI or pretend it worked
      if (data.spam) {
        alertBox.textContent =
          (cfg.texts && cfg.texts.spam) ||
          'Your booking could not be recorded because it looked like spam. Please try again.';
        alertBox.classList.add('is-visible');

        // Re-enable form
        form.removeAttribute('aria-busy');
        if (submitBtn) submitBtn.disabled = false;
        return;
      }

      // Real success — record stored + emails sent
      showSuccessUI();

      // Clean up busy state
      form.removeAttribute('aria-busy');
      if (submitBtn) submitBtn.disabled = false;
      return;
    }

    // JSON error from server (validation / locked slot / etc.)
    const msg =
      (data && data.msg) ||
      (cfg.texts && cfg.texts.error) ||
      'Something went wrong. Please try again.';
    alertBox.textContent = msg;
    alertBox.classList.add('is-visible');

    form.removeAttribute('aria-busy');
    if (submitBtn) submitBtn.disabled = false;

    if (selectedDate) {
      refreshLocks().then(() => populateTimes(selectedDate));
    }
  })
  .catch(() => {
    alertBox.textContent = (cfg.texts && cfg.texts.error)
      ? cfg.texts.error
      : 'Something went wrong. Please try again.';
    alertBox.classList.add('is-visible');

    form.removeAttribute('aria-busy');
    if (submitBtn) submitBtn.disabled = false;
  });

}); // <-- end submit handler

};   // <-- close init()

})(); // <-- close the IIFE
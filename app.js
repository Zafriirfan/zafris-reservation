/* Zafri's Reservation — Interactive Dinner Reservation Engine */
(function () {
  'use strict';

  var DATA = window.ZAFRI_DATA;
  var STORAGE_KEY = 'zafris_reservation_v1';

  var state = {
    reservations: [],
    useServerApi: false,
    date: DATA.toIsoDate(new Date()),
    partySize: 2,
    timePreference: 'all',
    areaFilter: 'all',
    activeMenuTab: DATA.MENU_CATEGORIES[0].id,
    resSearch: '',
    resStatusFilter: 'all',
    modalContext: null, // { mode: 'create' | 'waitlist' | 'modify', slot, reservationId }
    cancelTargetId: null,
    lastFocusedEl: null
  };

  /* Ensure initial date is not a closed Monday */
  (function adjustInitialDate() {
    var d = parseIsoDate(state.date);
    if (d.getDay() === 1) {
      d.setDate(d.getDate() + 1);
      state.date = DATA.toIsoDate(d);
    }
  })();

  /* DOM helpers */
  function $(id) { return document.getElementById(id); }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'className') node.className = attrs[k];
        else if (k === 'textContent') node.textContent = attrs[k];
        else if (attrs[k] === true) node.setAttribute(k, '');
        else if (attrs[k] !== false && attrs[k] != null) node.setAttribute(k, String(attrs[k]));
      });
    }
    if (children) {
      (Array.isArray(children) ? children : [children]).forEach(function (c) {
        if (c == null) return;
        node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      });
    }
    return node;
  }

  function parseIsoDate(iso) {
    var parts = String(iso || '').split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }

  function formatDisplayDate(iso) {
    var d = parseIsoDate(iso);
    return d.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }

  function formatShortDate(iso) {
    var d = parseIsoDate(iso);
    return d.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric'
    });
  }

  function formatTime(hhmm) {
    var parts = hhmm.split(':');
    var h = Number(parts[0]);
    var m = parts[1];
    var suffix = h >= 12 ? 'PM' : 'AM';
    var h12 = h % 12 === 0 ? 12 : h % 12;
    return h12 + ':' + m + ' ' + suffix;
  }

  function getAreaById(id) {
    return DATA.SEATING_AREAS.find(function (a) { return a.id === id; }) || DATA.SEATING_AREAS[0];
  }

  function getExperienceById(id) {
    return DATA.EXPERIENCES.find(function (e) { return e.id === id; }) || DATA.EXPERIENCES[0];
  }

  function generateCode() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var num = Math.floor(100 + Math.random() * 899);
    var letter = chars.charAt(Math.floor(Math.random() * chars.length));
    return 'ZR-' + num + letter;
  }

  function announce(msg) {
    var region = $('live-announcer');
    if (region) {
      region.textContent = '';
      setTimeout(function () { region.textContent = msg; }, 30);
    }
  }

  function showToast(msg) {
    var container = $('toast-container');
    var toast = el('div', { className: 'toast', role: 'status', textContent: msg });
    container.appendChild(toast);
    announce(msg);
    setTimeout(function () {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    }, 3400);
  }

  /* Persistence (Server API with seamless localStorage fallback) */
  function loadLocalReservations() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return DATA.buildSeedReservations();
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : DATA.buildSeedReservations();
    } catch (e) {
      return DATA.buildSeedReservations();
    }
  }

  function saveLocalReservations() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.reservations));
    } catch (e) {
      /* ignore quota errors */
    }
  }

  function persistReservations() {
    saveLocalReservations();
    if (!state.useServerApi) return;
    fetch('/api/reservations', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reservations: state.reservations })
    }).catch(function () {
      /* graceful offline fallback */
    });
  }

  function initPersistence() {
    state.reservations = loadLocalReservations();
    updatePersistenceBadge(false);

    if (window.location.protocol === 'file:' || typeof window.fetch !== 'function') {
      return Promise.resolve();
    }

    return fetch('/api/health', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (health) {
        if (!health || !health.ok) return;
        state.useServerApi = true;
        updatePersistenceBadge(true);
        return fetch('/api/reservations', { cache: 'no-store' })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (data) {
            if (data && Array.isArray(data.reservations) && data.reservations.length > 0) {
              state.reservations = data.reservations;
              saveLocalReservations();
            } else {
              persistReservations();
            }
          });
      })
      .catch(function () {
        state.useServerApi = false;
        updatePersistenceBadge(false);
      });
  }

  function updatePersistenceBadge(usingServer) {
    var label = $('persistence-label');
    if (label) {
      label.textContent = usingServer ? 'Live server storage' : 'Saved in browser';
    }
  }

  /* Capacity & availability calculations */
  function getSeatsBookedByUsers(dateIso, time, areaId, excludeResId) {
    return state.reservations.reduce(function (sum, r) {
      if (r.id === excludeResId) return sum;
      if (r.status !== 'confirmed') return sum;
      if (r.date === dateIso && r.time === time && r.areaId === areaId) {
        return sum + Number(r.partySize || 0);
      }
      return sum;
    }, 0);
  }

  function getRemainingSeats(dateIso, time, areaId, excludeResId) {
    var area = getAreaById(areaId);
    var base = DATA.getBaseBookedSeats(dateIso, time, areaId);
    var userBooked = getSeatsBookedByUsers(dateIso, time, areaId, excludeResId);
    return Math.max(0, area.capacityPerSlot - base - userBooked);
  }

  function getFilteredTimes() {
    if (state.timePreference === 'early') {
      return ['17:00', '17:30', '18:00', '18:30'];
    }
    if (state.timePreference === 'prime') {
      return ['19:00', '19:30', '20:00'];
    }
    if (state.timePreference === 'late') {
      return ['20:30', '21:00', '21:30'];
    }
    return DATA.TIME_SLOTS.slice();
  }

  function computeSlotOption(dateIso, time, partySize, areaFilter) {
    var candidateAreas = areaFilter === 'all'
      ? DATA.SEATING_AREAS
      : DATA.SEATING_AREAS.filter(function (a) { return a.id === areaFilter; });

    var validCapacityAreas = candidateAreas.filter(function (a) {
      return partySize >= a.minParty && partySize <= a.maxParty;
    });

    if (validCapacityAreas.length === 0) {
      return {
        time: time,
        status: 'waitlist',
        areaId: candidateAreas[0] ? candidateAreas[0].id : 'main',
        areaName: candidateAreas[0] ? candidateAreas[0].shortName : 'Main Room',
        remaining: 0,
        reason: 'party-limit'
      };
    }

    var bestOpen = null;
    validCapacityAreas.forEach(function (a) {
      var rem = getRemainingSeats(dateIso, time, a.id);
      if (rem >= partySize) {
        if (!bestOpen || rem > bestOpen.remaining) {
          bestOpen = { area: a, remaining: rem };
        }
      }
    });

    if (bestOpen) {
      return {
        time: time,
        status: bestOpen.remaining <= Math.max(partySize + 2, 4) ? 'few' : 'open',
        areaId: bestOpen.area.id,
        areaName: bestOpen.area.shortName,
        remaining: bestOpen.remaining,
        allOpenAreas: validCapacityAreas.filter(function (a) {
          return getRemainingSeats(dateIso, time, a.id) >= partySize;
        })
      };
    }

    return {
      time: time,
      status: 'waitlist',
      areaId: validCapacityAreas[0].id,
      areaName: validCapacityAreas[0].shortName,
      remaining: 0
    };
  }

  /* Rendering: Quick Dates */
  function renderQuickDates() {
    var container = $('quick-dates');
    container.innerHTML = '';
    container.appendChild(el('span', { className: 'quick-dates-label', textContent: 'Quick select:' }));

    var today = new Date();
    var added = 0;
    var offset = 0;
    while (added < 5 && offset < 10) {
      var d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
      offset += 1;
      if (d.getDay() === 1) continue; // skip closed Mondays
      var iso = DATA.toIsoDate(d);
      var label;
      if (offset === 1) label = 'Tonight';
      else if (offset === 2) label = 'Tomorrow';
      else label = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

      var btn = el('button', {
        type: 'button',
        className: 'chip',
        'aria-pressed': String(state.date === iso),
        textContent: label
      });
      (function (targetIso) {
        btn.addEventListener('click', function () {
          state.date = targetIso;
          $('reservation-date').value = targetIso;
          renderQuickDates();
          renderSlots();
        });
      })(iso);
      container.appendChild(btn);
      added += 1;
    }
  }

  /* Rendering: Seating Area Filter Chips */
  function renderAreaFilters() {
    var container = $('area-filters');
    container.innerHTML = '';

    var items = [{ id: 'all', name: 'Any Space' }].concat(DATA.SEATING_AREAS);
    items.forEach(function (item) {
      var btn = el('button', {
        type: 'button',
        className: 'chip',
        'aria-pressed': String(state.areaFilter === item.id),
        textContent: item.name
      });
      btn.addEventListener('click', function () {
        state.areaFilter = item.id;
        renderAreaFilters();
        renderSlots();
      });
      container.appendChild(btn);
    });
  }

  /* Rendering: Time Slots Grid */
  function renderSlots() {
    var grid = $('slots-grid');
    var summary = $('slots-summary');
    var mondayNote = $('monday-note');
    var largeNote = $('large-party-note');

    var d = parseIsoDate(state.date);
    var isMonday = d.getDay() === 1;
    mondayNote.hidden = !isMonday;
    largeNote.hidden = state.partySize < 9;

    grid.innerHTML = '';

    if (isMonday) {
      summary.textContent = formatDisplayDate(state.date) + ' · Restaurant closed on Mondays.';
      return;
    }

    var times = getFilteredTimes();
    var openCount = 0;

    times.forEach(function (t) {
      var info = computeSlotOption(state.date, t, state.partySize, state.areaFilter);
      if (info.status !== 'waitlist') openCount += 1;

      var statusText;
      if (info.status === 'open') {
        statusText = info.remaining + ' seats left';
      } else if (info.status === 'few') {
        statusText = 'Only ' + info.remaining + ' seats left';
      } else if (info.reason === 'party-limit') {
        statusText = 'Request waitlist';
      } else {
        statusText = 'Join waitlist';
      }

      var areaLabel = info.areaName;
      var btn = el('button', {
        type: 'button',
        className: 'slot-btn slot-btn--' + info.status,
        'aria-label': formatTime(t) + ' on ' + formatShortDate(state.date) + ' for ' + state.partySize + ' guests in ' + getAreaById(info.areaId).name + ', ' + statusText
      }, [
        el('span', { className: 'slot-time', textContent: formatTime(t) }),
        el('span', { className: 'slot-meta', textContent: statusText }),
        el('span', { className: 'slot-area', textContent: areaLabel })
      ]);

      btn.addEventListener('click', function () {
        openBookingModal({
          mode: info.status === 'waitlist' ? 'waitlist' : 'create',
          date: state.date,
          time: t,
          partySize: state.partySize,
          areaId: info.areaId
        }, btn);
      });

      var wrapper = el('div', { role: 'listitem' }, btn);
      grid.appendChild(wrapper);
    });

    var areaLabelText = state.areaFilter === 'all' ? 'all spaces' : getAreaById(state.areaFilter).name;
    summary.textContent = formatDisplayDate(state.date) + ' · ' + state.partySize + (state.partySize === 1 ? ' guest' : ' guests') + ' · ' + openCount + ' of ' + times.length + ' times open in ' + areaLabelText;
  }

  /* Rendering: Dining Spaces */
  function renderSpaces() {
    var grid = $('spaces-grid');
    grid.innerHTML = '';

    DATA.SEATING_AREAS.forEach(function (area) {
      var reserveBtn = el('button', {
        type: 'button',
        className: 'btn btn-secondary btn-sm',
        textContent: 'Filter ' + area.shortName
      });
      reserveBtn.addEventListener('click', function () {
        state.areaFilter = area.id;
        renderAreaFilters();
        renderSlots();
        $('reserve').scrollIntoView({ behavior: 'smooth' });
        announce('Showing availability for ' + area.name);
      });

      var card = el('article', { className: 'space-card' }, [
        el('div', { className: 'space-card-top' }, [
          el('span', { className: 'space-cap', textContent: area.minParty + '–' + area.maxParty + ' guests' }),
          el('span', { className: 'space-noise', textContent: area.noise })
        ]),
        el('h3', { textContent: area.name }),
        el('p', { className: 'space-ambiance', textContent: area.ambiance }),
        el('p', { className: 'space-desc', textContent: area.description }),
        reserveBtn
      ]);
      grid.appendChild(card);
    });
  }

  /* Rendering: Menu Tabs with Keyboard Arrow Navigation */
  function renderMenuTabs() {
    var tablist = $('menu-tablist');
    tablist.innerHTML = '';

    DATA.MENU_CATEGORIES.forEach(function (cat, idx) {
      var isSelected = cat.id === state.activeMenuTab;
      var btn = el('button', {
        type: 'button',
        role: 'tab',
        id: 'tab-' + cat.id,
        className: 'tab-btn',
        'aria-selected': String(isSelected),
        'aria-controls': 'menu-tabpanel',
        tabindex: isSelected ? '0' : '-1',
        textContent: cat.label
      });

      btn.addEventListener('click', function () {
        state.activeMenuTab = cat.id;
        renderMenuTabs();
        renderMenuPanel();
      });

      btn.addEventListener('keydown', function (ev) {
        var nextIdx = -1;
        if (ev.key === 'ArrowRight') nextIdx = (idx + 1) % DATA.MENU_CATEGORIES.length;
        else if (ev.key === 'ArrowLeft') nextIdx = (idx - 1 + DATA.MENU_CATEGORIES.length) % DATA.MENU_CATEGORIES.length;
        else if (ev.key === 'Home') nextIdx = 0;
        else if (ev.key === 'End') nextIdx = DATA.MENU_CATEGORIES.length - 1;

        if (nextIdx !== -1) {
          ev.preventDefault();
          var targetCat = DATA.MENU_CATEGORIES[nextIdx];
          state.activeMenuTab = targetCat.id;
          renderMenuTabs();
          renderMenuPanel();
          var focusBtn = $('tab-' + targetCat.id);
          if (focusBtn) focusBtn.focus();
        }
      });

      tablist.appendChild(btn);
    });
  }

  function renderMenuPanel() {
    var panel = $('menu-tabpanel');
    var cat = DATA.MENU_CATEGORIES.find(function (c) { return c.id === state.activeMenuTab; }) || DATA.MENU_CATEGORIES[0];
    panel.setAttribute('aria-labelledby', 'tab-' + cat.id);
    panel.innerHTML = '';

    var list = el('ul', { className: 'menu-list' });
    cat.items.forEach(function (item) {
      var tagsWrap = null;
      if (item.tags && item.tags.length > 0) {
        tagsWrap = el('div', { className: 'menu-tags' }, item.tags.map(function (t) {
          return el('span', { className: 'tag', textContent: t });
        }));
      }
      var li = el('li', { className: 'menu-item' }, [
        el('div', { className: 'menu-item-head' }, [
          el('h3', { className: 'menu-item-name', textContent: item.name }),
          el('span', { className: 'menu-item-price', textContent: item.price })
        ]),
        el('p', { className: 'menu-item-desc', textContent: item.description }),
        tagsWrap
      ]);
      list.appendChild(li);
    });
    panel.appendChild(list);
  }

  /* Rendering: My Reservations */
  function renderStatusFilters() {
    var wrap = $('res-status-filters');
    wrap.innerHTML = '';
    var options = [
      { id: 'all', label: 'All' },
      { id: 'confirmed', label: 'Confirmed' },
      { id: 'waitlist', label: 'Waitlist' },
      { id: 'cancelled', label: 'Cancelled' }
    ];
    options.forEach(function (opt) {
      var btn = el('button', {
        type: 'button',
        className: 'chip',
        'aria-pressed': String(state.resStatusFilter === opt.id),
        textContent: opt.label
      });
      btn.addEventListener('click', function () {
        state.resStatusFilter = opt.id;
        renderStatusFilters();
        renderReservationsList();
      });
      wrap.appendChild(btn);
    });
  }

  function updateNavCount() {
    var active = state.reservations.filter(function (r) {
      return r.status === 'confirmed' || r.status === 'waitlist';
    }).length;
    var badge = $('nav-res-count');
    badge.textContent = String(active);
    badge.setAttribute('aria-label', active + ' active reservations');
  }

  function renderReservationsList() {
    updateNavCount();
    var container = $('reservations-list');
    container.innerHTML = '';

    var q = state.resSearch.trim().toLowerCase();
    var filtered = state.reservations
      .filter(function (r) {
        if (state.resStatusFilter !== 'all' && r.status !== state.resStatusFilter) return false;
        if (!q) return true;
        return (
          r.code.toLowerCase().indexOf(q) !== -1 ||
          r.guestName.toLowerCase().indexOf(q) !== -1 ||
          r.email.toLowerCase().indexOf(q) !== -1
        );
      })
      .sort(function (a, b) {
        var order = { confirmed: 0, waitlist: 1, cancelled: 2 };
        if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
        return (a.date + a.time).localeCompare(b.date + b.time);
      });

    if (filtered.length === 0) {
      container.appendChild(el('div', { className: 'empty-state' }, [
        el('p', { style: 'margin:0 0 12px;font-weight:600;', textContent: 'No reservations match your filter.' }),
        el('a', { className: 'btn btn-primary btn-sm', href: '#reserve', textContent: 'Book a Dinner Table' })
      ]));
      return;
    }

    filtered.forEach(function (res) {
      var area = getAreaById(res.areaId);
      var exp = getExperienceById(res.experienceId);
      var badgeClass = 'status-badge status-badge--' + res.status;

      var noteParts = [];
      if (res.occasion && res.occasion !== 'None') noteParts.push('Occasion: ' + res.occasion);
      if (res.dietary && res.dietary.length > 0) noteParts.push('Dietary: ' + res.dietary.join(', '));
      if (res.requests) noteParts.push('“' + res.requests + '”');

      var actions = el('div', { className: 'res-actions' });

      if (res.status === 'confirmed') {
        var icsBtn = el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          textContent: 'Add to Calendar'
        });
        icsBtn.addEventListener('click', function () { downloadIcs(res); });
        actions.appendChild(icsBtn);
      }

      if (res.status !== 'cancelled') {
        var modBtn = el('button', {
          type: 'button',
          className: 'btn btn-secondary btn-sm',
          textContent: 'Modify'
        });
        modBtn.addEventListener('click', function () {
          openBookingModal({
            mode: 'modify',
            reservationId: res.id,
            date: res.date,
            time: res.time,
            partySize: res.partySize,
            areaId: res.areaId
          }, modBtn);
        });
        actions.appendChild(modBtn);

        var cancelBtn = el('button', {
          type: 'button',
          className: 'btn btn-ghost btn-sm',
          style: 'color:var(--danger);',
          textContent: 'Cancel'
        });
        cancelBtn.addEventListener('click', function () {
          openCancelModal(res, cancelBtn);
        });
        actions.appendChild(cancelBtn);
      }

      var headChildren = [
        el('span', { className: 'res-code', textContent: res.code }),
        el('span', { className: badgeClass, textContent: res.status })
      ];
      if (res.isSample) {
        headChildren.push(el('span', { className: 'tag', textContent: 'Sample' }));
      }

      var card = el('article', {
        className: 'res-card' + (res.status === 'cancelled' ? ' res-card--cancelled' : '')
      }, [
        el('div', null, [
          el('div', { className: 'res-card-head' }, headChildren),
          el('h3', {
            className: 'res-title',
            textContent: formatShortDate(res.date) + ' at ' + formatTime(res.time) + ' · ' + res.partySize + (res.partySize === 1 ? ' guest' : ' guests')
          }),
          el('p', {
            className: 'res-meta',
            textContent: res.guestName + ' · ' + area.name + ' · ' + exp.name
          }),
          noteParts.length > 0 ? el('p', { className: 'res-notes', textContent: noteParts.join(' · ') }) : null
        ]),
        actions
      ]);

      container.appendChild(card);
    });
  }

  /* Populate form static options */
  function initBookingFormOptions() {
    var occSel = $('guest-occasion');
    DATA.OCCASIONS.forEach(function (occ) {
      occSel.appendChild(el('option', { value: occ, textContent: occ }));
    });

    var expWrap = $('experience-options');
    DATA.EXPERIENCES.forEach(function (exp, i) {
      var label = el('label', { className: 'experience-option' }, [
        el('input', {
          type: 'radio',
          name: 'experienceId',
          value: exp.id,
          checked: i === 0
        }),
        el('span', null, [
          el('span', { className: 'exp-title', textContent: exp.name }),
          el('span', { className: 'exp-price', textContent: exp.priceLabel }),
          el('span', { className: 'exp-desc', textContent: exp.description })
        ])
      ]);
      expWrap.appendChild(label);
    });

    var dietWrap = $('dietary-options');
    DATA.DIETARY_OPTIONS.forEach(function (opt) {
      var id = 'diet-' + opt.toLowerCase().replace(/[^a-z0-9]/g, '-');
      var label = el('label', { className: 'check-pill', for: id }, [
        el('input', { type: 'checkbox', id: id, name: 'dietary', value: opt }),
        el('span', { textContent: opt })
      ]);
      dietWrap.appendChild(label);
    });

    var modTime = $('mod-time');
    DATA.TIME_SLOTS.forEach(function (t) {
      modTime.appendChild(el('option', { value: t, textContent: formatTime(t) }));
    });

    var modParty = $('mod-party');
    for (var n = 1; n <= 10; n++) {
      modParty.appendChild(el('option', { value: String(n), textContent: n + (n === 1 ? ' guest' : ' guests') }));
    }

    var modArea = $('mod-area');
    DATA.SEATING_AREAS.forEach(function (a) {
      modArea.appendChild(el('option', { value: a.id, textContent: a.name + ' (up to ' + a.maxParty + ')' }));
    });
  }

  /* Accessible Focus Trap for Modals */
  function getFocusable(container) {
    return Array.prototype.slice.call(
      container.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
    ).filter(function (node) {
      return node.offsetParent !== null;
    });
  }

  function handleModalKeydown(ev, backdrop, onClose) {
    if (backdrop.hidden) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      onClose();
      return;
    }
    if (ev.key !== 'Tab') return;
    var items = getFocusable(backdrop);
    if (items.length === 0) return;
    var first = items[0];
    var last = items[items.length - 1];
    if (ev.shiftKey && document.activeElement === first) {
      ev.preventDefault();
      last.focus();
    } else if (!ev.shiftKey && document.activeElement === last) {
      ev.preventDefault();
      first.focus();
    }
  }

  /* Clear inline errors */
  function clearFormErrors() {
    ['guest-name', 'guest-phone', 'guest-email'].forEach(function (id) {
      var input = $(id);
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
      var err = $('err-' + id);
      if (err) {
        err.hidden = true;
        err.textContent = '';
      }
    });
    var globalErr = $('form-global-error');
    globalErr.hidden = true;
    globalErr.textContent = '';
  }

  function setFieldError(inputId, msg) {
    var input = $(inputId);
    var err = $('err-' + inputId);
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', 'err-' + inputId);
    err.textContent = msg;
    err.hidden = false;
  }

  /* Open Booking / Waitlist / Modify Modal */
  function openBookingModal(ctx, triggerEl) {
    state.modalContext = ctx;
    state.lastFocusedEl = triggerEl || document.activeElement;
    clearFormErrors();

    $('booking-form-view').hidden = false;
    $('booking-confirm-view').hidden = true;

    var isModify = ctx.mode === 'modify';
    var isWaitlist = ctx.mode === 'waitlist';

    $('booking-modal-title').textContent = isModify
      ? 'Modify Reservation'
      : (isWaitlist ? 'Join Waitlist' : 'Complete Reservation');

    $('booking-modal-subtitle').textContent = isModify
      ? 'Update your seating details or contact notes. Availability re-checks live.'
      : (isWaitlist
        ? 'We will text and email you immediately if a table opens up.'
        : 'Held for 15 minutes past your reserved time. No deposit required.');

    $('booking-summary-box').hidden = isModify;
    $('modify-slot-fields').hidden = !isModify;

    $('booking-submit-btn').textContent = isModify
      ? 'Save Changes'
      : (isWaitlist ? 'Join Waitlist' : 'Confirm Reservation');

    if (!isModify) {
      var area = getAreaById(ctx.areaId);
      var stats = $('booking-summary-stats');
      stats.innerHTML = '';
      stats.appendChild(el('span', { textContent: formatShortDate(ctx.date) }));
      stats.appendChild(el('span', { textContent: '· ' + formatTime(ctx.time) }));
      stats.appendChild(el('span', { textContent: '· ' + ctx.partySize + (ctx.partySize === 1 ? ' guest' : ' guests') }));
      stats.appendChild(el('span', { textContent: '· ' + area.name }));
    }

    var form = $('booking-form');
    form.reset();

    if (isModify) {
      var existing = state.reservations.find(function (r) { return r.id === ctx.reservationId; });
      if (existing) {
        $('mod-date').value = existing.date;
        $('mod-date').min = DATA.toIsoDate(new Date());
        $('mod-time').value = existing.time;
        $('mod-party').value = String(existing.partySize);
        $('mod-area').value = existing.areaId;
        $('guest-name').value = existing.guestName;
        $('guest-phone').value = existing.phone;
        $('guest-email').value = existing.email;
        $('guest-occasion').value = existing.occasion || 'None';
        $('guest-requests').value = existing.requests || '';
        var radio = form.querySelector('input[name="experienceId"][value="' + existing.experienceId + '"]');
        if (radio) radio.checked = true;
        (existing.dietary || []).forEach(function (d) {
          var cb = form.querySelector('input[name="dietary"][value="' + d + '"]');
          if (cb) cb.checked = true;
        });
      }
    } else {
      var firstExp = form.querySelector('input[name="experienceId"][value="alacarte"]');
      if (firstExp) firstExp.checked = true;
    }

    $('booking-modal').hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(function () {
      $('guest-name').focus();
    }, 20);
  }

  function closeBookingModal(options) {
    var shouldRestore = !options || options.restoreFocus !== false;
    $('booking-modal').hidden = true;
    document.body.style.overflow = '';
    if (shouldRestore && state.lastFocusedEl && typeof state.lastFocusedEl.focus === 'function') {
      state.lastFocusedEl.focus();
    }
  }

  function handleBookingSubmit(ev) {
    ev.preventDefault();
    clearFormErrors();

    var ctx = state.modalContext;
    if (!ctx) return;

    var guestName = $('guest-name').value.trim();
    var phone = $('guest-phone').value.trim();
    var email = $('guest-email').value.trim();
    var occasion = $('guest-occasion').value;
    var requests = $('guest-requests').value.trim();

    var form = $('booking-form');
    var expEl = form.querySelector('input[name="experienceId"]:checked');
    var experienceId = expEl ? expEl.value : 'alacarte';
    var dietary = Array.prototype.slice.call(form.querySelectorAll('input[name="dietary"]:checked')).map(function (cb) {
      return cb.value;
    });

    var firstInvalid = null;
    if (guestName.length < 2) {
      setFieldError('guest-name', 'Please enter your full name.');
      if (!firstInvalid) firstInvalid = $('guest-name');
    }
    var phoneDigits = phone.replace(/\D/g, '');
    if (phoneDigits.length < 7) {
      setFieldError('guest-phone', 'Please enter a valid phone number.');
      if (!firstInvalid) firstInvalid = $('guest-phone');
    }
    var emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    if (!emailOk) {
      setFieldError('guest-email', 'Please enter a valid email address.');
      if (!firstInvalid) firstInvalid = $('guest-email');
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    if (ctx.mode === 'modify') {
      var target = state.reservations.find(function (r) { return r.id === ctx.reservationId; });
      if (!target) return;

      var newDate = $('mod-date').value;
      var newTime = $('mod-time').value;
      var newParty = Number($('mod-party').value);
      var newAreaId = $('mod-area').value;
      var modDt = parseIsoDate(newDate);
      var globalErr = $('form-global-error');

      if (!newDate || modDt.getDay() === 1) {
        globalErr.textContent = 'We are closed on Mondays. Please select Tuesday through Sunday.';
        globalErr.hidden = false;
        $('mod-date').focus();
        return;
      }

      var targetArea = getAreaById(newAreaId);
      if (newParty < targetArea.minParty || newParty > targetArea.maxParty) {
        globalErr.textContent = targetArea.name + ' accommodates ' + targetArea.minParty + '–' + targetArea.maxParty + ' guests. Choose another space or adjust party size.';
        globalErr.hidden = false;
        $('mod-area').focus();
        return;
      }

      var remSeats = getRemainingSeats(newDate, newTime, newAreaId, target.id);
      if (target.status === 'confirmed' && remSeats < newParty) {
        globalErr.textContent = 'Not enough seats remain in ' + targetArea.name + ' at ' + formatTime(newTime) + ' (' + remSeats + ' left). Try another time or seating space.';
        globalErr.hidden = false;
        $('mod-time').focus();
        return;
      }

      target.date = newDate;
      target.time = newTime;
      target.partySize = newParty;
      target.areaId = newAreaId;
      target.experienceId = experienceId;
      target.guestName = guestName;
      target.phone = phone;
      target.email = email;
      target.occasion = occasion;
      target.dietary = dietary;
      target.requests = requests;
      target.updatedAt = new Date().toISOString();

      persistReservations();
      renderSlots();
      renderReservationsList();
      renderConfirmationView(target, true);
      showToast('Reservation ' + target.code + ' updated.');
      return;
    }

    /* New booking or waitlist */
    var status = ctx.mode === 'waitlist' ? 'waitlist' : 'confirmed';
    if (status === 'confirmed') {
      var remainingNow = getRemainingSeats(ctx.date, ctx.time, ctx.areaId);
      if (remainingNow < ctx.partySize) {
        var gErr = $('form-global-error');
        gErr.textContent = 'Those seats were just taken. Please pick another time or join the waitlist.';
        gErr.hidden = false;
        return;
      }
    }

    var record = {
      id: 'res-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      code: generateCode(),
      status: status,
      date: ctx.date,
      time: ctx.time,
      partySize: ctx.partySize,
      areaId: ctx.areaId,
      experienceId: experienceId,
      guestName: guestName,
      email: email,
      phone: phone,
      occasion: occasion,
      dietary: dietary,
      requests: requests,
      createdAt: new Date().toISOString(),
      isSample: false
    };

    state.reservations.unshift(record);
    persistReservations();
    renderSlots();
    renderReservationsList();
    renderConfirmationView(record, false);
    showToast(status === 'waitlist'
      ? 'Added to waitlist (' + record.code + ').'
      : 'Table confirmed (' + record.code + ').');
  }

  function renderConfirmationView(record, wasModified) {
    $('booking-form-view').hidden = true;
    var view = $('booking-confirm-view');
    view.hidden = false;
    view.innerHTML = '';

    var isWaitlist = record.status === 'waitlist';
    $('booking-modal-title').textContent = wasModified
      ? 'Changes Saved'
      : (isWaitlist ? "You're on the Waitlist" : 'Table Reserved');
    $('booking-modal-subtitle').textContent = '';

    var area = getAreaById(record.areaId);
    var exp = getExperienceById(record.experienceId);

    var copyBtn = el('button', {
      type: 'button',
      className: 'btn btn-ghost btn-sm',
      textContent: 'Copy'
    });
    copyBtn.addEventListener('click', function () {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(record.code).then(function () {
          showToast('Confirmation code ' + record.code + ' copied.');
        }).catch(function () {
          showToast('Code: ' + record.code);
        });
      } else {
        showToast('Code: ' + record.code);
      }
    });

    var hero = el('div', { className: 'confirm-hero' }, [
      el('div', {
        className: 'confirm-icon' + (isWaitlist ? ' confirm-icon--waitlist' : ''),
        'aria-hidden': 'true',
        textContent: isWaitlist ? '◷' : '✓'
      }),
      el('p', {
        style: 'margin:0;color:var(--ink-secondary);',
        textContent: isWaitlist
          ? 'We will reach out to ' + record.phone + ' as soon as a table opens.'
          : 'A confirmation summary has been prepared for ' + record.email + '.'
      }),
      el('div', { className: 'confirm-code-box' }, [
        el('span', { className: 'confirm-code-text', textContent: record.code }),
        copyBtn
      ])
    ]);

    var list = el('dl', { className: 'detail-list' }, [
      el('dt', { textContent: 'Date & Time' }),
      el('dd', { textContent: formatDisplayDate(record.date) + ' at ' + formatTime(record.time) }),
      el('dt', { textContent: 'Party & Space' }),
      el('dd', { textContent: record.partySize + (record.partySize === 1 ? ' guest' : ' guests') + ' · ' + area.name }),
      el('dt', { textContent: 'Experience' }),
      el('dd', { textContent: exp.name + ' (' + exp.priceLabel + ')' }),
      el('dt', { textContent: 'Guest' }),
      el('dd', { textContent: record.guestName + ' · ' + record.phone })
    ]);

    if (record.occasion && record.occasion !== 'None') {
      list.appendChild(el('dt', { textContent: 'Occasion' }));
      list.appendChild(el('dd', { textContent: record.occasion }));
    }
    if (record.dietary && record.dietary.length > 0) {
      list.appendChild(el('dt', { textContent: 'Dietary Notes' }));
      list.appendChild(el('dd', { textContent: record.dietary.join(', ') }));
    }
    if (record.requests) {
      list.appendChild(el('dt', { textContent: 'Special Requests' }));
      list.appendChild(el('dd', { textContent: record.requests }));
    }

    var actions = el('div', { className: 'confirm-actions' });
    if (!isWaitlist) {
      var icsBtn = el('button', {
        type: 'button',
        className: 'btn btn-secondary',
        textContent: 'Download Calendar (.ics)'
      });
      icsBtn.addEventListener('click', function () { downloadIcs(record); });
      actions.appendChild(icsBtn);
    }

    var viewResBtn = el('button', {
      type: 'button',
      className: 'btn btn-primary',
      textContent: 'View My Reservations'
    });
    viewResBtn.addEventListener('click', function () {
      closeBookingModal({ restoreFocus: false });
      var section = $('my-reservations');
      var heading = $('my-res-heading');
      if (section) section.scrollIntoView({ behavior: 'smooth' });
      if (heading) setTimeout(function () { heading.focus({ preventScroll: true }); }, 150);
    });
    actions.appendChild(viewResBtn);

    view.appendChild(hero);
    view.appendChild(list);
    view.appendChild(actions);

    setTimeout(function () { viewResBtn.focus(); }, 20);
  }

  /* Cancel Reservation Modal */
  function openCancelModal(res, triggerEl) {
    state.cancelTargetId = res.id;
    state.lastFocusedEl = triggerEl || document.activeElement;
    $('cancel-modal-desc').textContent = res.code + ' · ' + formatShortDate(res.date) + ' at ' + formatTime(res.time) + ' (' + res.partySize + (res.partySize === 1 ? ' guest)' : ' guests)');
    $('cancel-modal').hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(function () { $('keep-res-btn').focus(); }, 20);
  }

  function closeCancelModal() {
    $('cancel-modal').hidden = true;
    document.body.style.overflow = '';
    state.cancelTargetId = null;
    if (state.lastFocusedEl && typeof state.lastFocusedEl.focus === 'function') {
      state.lastFocusedEl.focus();
    }
  }

  function confirmCancelReservation() {
    var target = state.reservations.find(function (r) { return r.id === state.cancelTargetId; });
    if (!target) {
      closeCancelModal();
      return;
    }
    target.status = 'cancelled';
    target.cancelledAt = new Date().toISOString();
    persistReservations();
    renderSlots();
    renderReservationsList();
    closeCancelModal();
    showToast('Reservation ' + target.code + ' cancelled. Seats released.');
  }

  /* RFC 5545 .ics Calendar Export */
  function pad2(n) { return String(n).padStart(2, '0'); }

  function formatIcsDate(dateObj) {
    return dateObj.getFullYear()
      + pad2(dateObj.getMonth() + 1)
      + pad2(dateObj.getDate())
      + 'T'
      + pad2(dateObj.getHours())
      + pad2(dateObj.getMinutes())
      + '00';
  }

  function escapeIcs(text) {
    return String(text || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  }

  function downloadIcs(res) {
    var dParts = res.date.split('-');
    var tParts = res.time.split(':');
    var start = new Date(Number(dParts[0]), Number(dParts[1]) - 1, Number(dParts[2]), Number(tParts[0]), Number(tParts[1]));
    var end = new Date(start.getTime() + 120 * 60 * 1000); // 2-hour dinner seating
    var area = getAreaById(res.areaId);

    var lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Zafri Reservation//Dinner Reservations//EN',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      'UID:' + res.code + '@zafrisreservation.example',
      'DTSTART:' + formatIcsDate(start),
      'DTEND:' + formatIcsDate(end),
      'SUMMARY:' + escapeIcs("Dinner at Zafri's Reservation (" + res.partySize + ' guests)'),
      'LOCATION:' + escapeIcs(DATA.RESTAURANT.address),
      'DESCRIPTION:' + escapeIcs('Confirmation: ' + res.code + '\nSeating: ' + area.name + '\nPhone: ' + DATA.RESTAURANT.phone),
      'END:VEVENT',
      'END:VCALENDAR'
    ];

    var blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'zafris-reservation-' + res.code.toLowerCase() + '.ics';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast('Calendar invite downloaded (' + res.code + ').');
  }

  /* Wire event listeners */
  function bindEvents() {
    var dateInput = $('reservation-date');
    dateInput.min = DATA.toIsoDate(new Date());
    dateInput.value = state.date;
    dateInput.addEventListener('change', function () {
      if (!dateInput.value) return;
      state.date = dateInput.value;
      renderQuickDates();
      renderSlots();
    });

    $('party-size').addEventListener('change', function (ev) {
      state.partySize = Number(ev.target.value);
      renderSlots();
    });

    $('time-preference').addEventListener('change', function (ev) {
      state.timePreference = ev.target.value;
      renderSlots();
    });

    $('res-search').addEventListener('input', function (ev) {
      state.resSearch = ev.target.value;
      renderReservationsList();
    });

    $('booking-form').addEventListener('submit', handleBookingSubmit);
    $('booking-modal-close').addEventListener('click', closeBookingModal);
    $('booking-cancel-btn').addEventListener('click', closeBookingModal);
    $('change-slot-btn').addEventListener('click', closeBookingModal);

    $('booking-modal').addEventListener('click', function (ev) {
      if (ev.target === $('booking-modal')) closeBookingModal();
    });
    $('booking-modal').addEventListener('keydown', function (ev) {
      handleModalKeydown(ev, $('booking-modal'), closeBookingModal);
    });

    $('cancel-modal-close').addEventListener('click', closeCancelModal);
    $('keep-res-btn').addEventListener('click', closeCancelModal);
    $('confirm-cancel-res-btn').addEventListener('click', confirmCancelReservation);
    $('cancel-modal').addEventListener('click', function (ev) {
      if (ev.target === $('cancel-modal')) closeCancelModal();
    });
    $('cancel-modal').addEventListener('keydown', function (ev) {
      handleModalKeydown(ev, $('cancel-modal'), closeCancelModal);
    });
  }

  /* Boot */
  function init() {
    initBookingFormOptions();
    renderQuickDates();
    renderAreaFilters();
    renderSpaces();
    renderMenuTabs();
    renderMenuPanel();
    renderStatusFilters();
    bindEvents();

    initPersistence().then(function () {
      renderSlots();
      renderReservationsList();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

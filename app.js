    import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.1/firebase-app.js";
    import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/10.13.1/firebase-auth.js";
    import { getDatabase, ref, set, get, onValue, remove, update } from "https://www.gstatic.com/firebasejs/10.13.1/firebase-database.js";
    import {
      escapeHtml,
      isPlaceholderPeerName,
      isPeerAccepted,
      getAcceptedPeers,
      getPendingInvites,
      collectSharedEventsForDate,
      collectUpcomingSharedEvents,
      hasSharedEventOnDate,
      buildShareCandidates,
      filterShareCandidates,
      parseDateInputValue,
      formatDateInputValue,
      computeSwipeDragOffset,
      resolveSwipeNavigation
    } from "./share-logic.js";

    const firebaseConfig = {
      apiKey: "AIzaSyB4vNrGWr92uy1rcC_1Epicio2n1o5X5vA",
      databaseURL: "https://calendar-3a899-default-rtdb.asia-southeast1.firebasedatabase.app"
    };
    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);
    const db = getDatabase(app);

    const TIMEZONE = 7.0; const INT = (d) => Math.floor(d);
    const CAN = ["Giáp", "Ất", "Bính", "Đinh", "Mậu", "Kỷ", "Canh", "Tân", "Nhâm", "Quý"];
    const CHI = ["Tý", "Sửu", "Dần", "Mão", "Thìn", "Tỵ", "Ngọ", "Mùi", "Thân", "Dậu", "Tuất", "Hợi"];
    function jdFromDate(dd, mm, yy) { const a = INT((14 - mm) / 12), y = yy + 4800 - a, m = mm + 12 * a - 3; let jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - INT(y / 100) + INT(y / 400) - 32045; if (jd < 2299161) jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - 32083; return jd; }
    function getNewMoonDay(k, tz = TIMEZONE) { const T = k / 1236.85, T2 = T * T, T3 = T2 * T, dr = Math.PI / 180; let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2; Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr); const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2; const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2; const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2; let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M); C1 -= 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr); C1 += 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr)) - 0.0074 * Math.sin(dr * (M - Mpr)); return INT(Jd1 + C1 - (-0.000278 + 0.000265 * T + 0.000262 * T2) + 0.5 + tz / 24); }
    function getSunLongitudeDeg(jdn, tz = TIMEZONE) { const T = (jdn - 2451545.5 - tz / 24) / 36525, T2 = T * T, dr = Math.PI / 180; const M = 357.52910 + 35999.05030 * T; const L0 = 280.46645 + 36000.76983 * T; let DL = (1.914600 - 0.004817 * T) * Math.sin(dr * M) + 0.019993 * Math.sin(dr * 2 * M); let L = (L0 + DL) * dr; L -= Math.PI * 2 * INT(L / (Math.PI * 2)); return (L * 180) / Math.PI; }
    function getSunLongitude(jdn, tz = TIMEZONE) { return INT(getSunLongitudeDeg(jdn, tz) / 30); }
    function getLunarMonth11(yy, tz = TIMEZONE) { const k = INT((jdFromDate(31, 12, yy) - 2415021) / 29.530588853); let nm = getNewMoonDay(k, tz); if (getSunLongitude(nm, tz) >= 9) nm = getNewMoonDay(k - 1, tz); return nm; }
    function solarToLunar(dd, mm, yy, tz = TIMEZONE) { const jdn = jdFromDate(dd, mm, yy); const k = INT((jdn - 2415021.076998695) / 29.530588853); let ms = getNewMoonDay(k + 1, tz); if (ms > jdn) ms = getNewMoonDay(k, tz); let a11 = getLunarMonth11(yy, tz), ly; if (a11 >= ms) { ly = yy; a11 = getLunarMonth11(yy - 1, tz); } else { ly = yy + 1; } const ld = jdn - ms + 1; const diff = INT((ms - a11) / 29); let lm = diff + 11; if (lm > 12) lm -= 12; const yc = CAN[(ly + 6) % 10], ych = CHI[(ly + 8) % 12]; return { day: ld, month: lm, year: ly, canchiYear: `${yc} ${ych}`, jd: jdn }; }

    const NEN_LIST = ["Giao dịch", "Khai trương", "Cầu tài", "Xuất hành", "Đính hôn", "Cưới hỏi", "Động thổ", "Chữa bệnh"];
    const KIENG_LIST = ["Kiện tụng", "Tranh chấp", "Đi thuyền", "Sửa bếp", "An táng", "Vay mượn", "Chuyển nhà"];
    function getGoodBadThings(jd) { const n1 = (jd * 13) % NEN_LIST.length; const n2 = (jd * 17 + 3) % NEN_LIST.length; const k1 = (jd * 19) % KIENG_LIST.length; const k2 = (jd * 23 + 5) % KIENG_LIST.length; return { nen: [...new Set([NEN_LIST[n1], NEN_LIST[n2]])].join(", "), kieng: [...new Set([KIENG_LIST[k1], KIENG_LIST[k2]])].join(", ") }; }
    const HOLIDAYS = { "1/1": "Tết Dương Lịch", "14/2": "Lễ Tình Nhân", "8/3": "Quốc tế Phụ nữ", "30/4": "Giải phóng miền Nam", "1/5": "Quốc tế Lao động", "2/9": "Quốc khánh", "lunar_1/1": "Mùng 1 Tết", "lunar_2/1": "Mùng 2 Tết", "lunar_3/1": "Mùng 3 Tết", "lunar_15/1": "Tết Nguyên Tiêu", "lunar_10/3": "Giỗ Tổ Hùng Vương", "lunar_15/8": "Tết Trung Thu" };

    const state = {
      today: new Date(), viewMonth: new Date().getMonth() + 1, viewYear: new Date().getFullYear(),
      selected: { day: new Date().getDate(), month: new Date().getMonth() + 1, year: new Date().getFullYear() },
      events: JSON.parse(localStorage.getItem('lvn_events_v5')) || {},
      user: JSON.parse(localStorage.getItem('lvn_user_v5')) || null,
      sharedEvents: {}, invitesIn: {}, invitesOut: {}, peerNames: {}
    };

    function showToast(msg) { const t = document.getElementById('toast-msg'); t.textContent = msg; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 3000); }
    let currentConfirmCb = null;
    function showConfirm(title, msg, cb) {
      document.getElementById('confirm-title').textContent = title;
      document.getElementById('confirm-msg').textContent = msg;
      currentConfirmCb = cb;
      document.getElementById('modal-confirm').classList.add('show');
    }
    const TAB_ORDER = ['tab-day', 'tab-calendar', 'tab-events', 'tab-account'];
    const TAB_ANIM_CLASSES = [
      'tab-anim-forward',
      'tab-anim-backward',
      'tab-anim-swipe-forward',
      'tab-anim-swipe-backward',
      'is-dragging',
      'is-snapping-back'
    ];

    function resetTabMotion(el) {
      if (!el) return;
      el.classList.remove(...TAB_ANIM_CLASSES);
      el.style.transform = '';
      el.style.opacity = '';
    }

    function switchTab(tabId, directionHint = null, viaSwipe = false) {
      const nextTab = document.getElementById(tabId);
      if (!nextTab || !TAB_ORDER.includes(tabId)) return;
      const currentTab = document.querySelector('.tab-content:not(.hidden)');
      const currentId = currentTab?.id || 'tab-day';
      if (currentId === tabId) {
        resetTabMotion(currentTab);
        document.querySelectorAll('.nav-item').forEach(btn => {
          const active = btn.dataset.tab === tabId;
          btn.classList.toggle('active', active);
          if (active) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
        });
        return;
      }
      const currentIndex = TAB_ORDER.indexOf(currentId);
      const nextIndex = TAB_ORDER.indexOf(tabId);
      const direction = directionHint || (nextIndex > currentIndex ? 'forward' : 'backward');

      document.querySelectorAll('.nav-item').forEach(btn => {
        const active = btn.dataset.tab === tabId;
        btn.classList.toggle('active', active);
        if (active) btn.setAttribute('aria-current', 'page'); else btn.removeAttribute('aria-current');
      });
      if (currentTab) {
        resetTabMotion(currentTab);
        currentTab.classList.add('hidden');
      }
      resetTabMotion(nextTab);
      nextTab.classList.remove('hidden');
      void nextTab.offsetWidth;
      const animClass = viaSwipe
        ? (direction === 'backward' ? 'tab-anim-swipe-backward' : 'tab-anim-swipe-forward')
        : (direction === 'backward' ? 'tab-anim-backward' : 'tab-anim-forward');
      nextTab.classList.add(animClass);
      nextTab.addEventListener('animationend', () => {
        nextTab.classList.remove(animClass);
      }, { once: true });
    }

    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.dataset.tab === 'tab-day') {
          state.selected = { day: state.today.getDate(), month: state.today.getMonth() + 1, year: state.today.getFullYear() };
          renderDayTab();
        }
        switchTab(btn.dataset.tab);
      });
    });

    // Vuốt ngang bám theo tay (finger-following) trên toàn bộ vùng màn hình, kể cả khoảng trống dưới nội dung.
    (() => {
      let gesture = null;
      let rafId = null;

      function snapBack(tabEl) {
        if (!tabEl) return;
        tabEl.classList.remove('is-dragging');
        tabEl.classList.add('is-snapping-back');
        tabEl.style.transform = 'translate3d(0, 0, 0)';
        tabEl.style.opacity = '1';
        const clearSnap = () => {
          tabEl.classList.remove('is-snapping-back');
          tabEl.style.transform = '';
          tabEl.style.opacity = '';
        };
        tabEl.addEventListener('transitionend', clearSnap, { once: true });
        setTimeout(clearSnap, 280);
      }

      document.addEventListener('touchstart', event => {
        const targetEl = event.target instanceof Element ? event.target : null;
        if (
          event.touches.length !== 1 ||
          document.querySelector('.modal-backdrop.show') ||
          targetEl?.closest('.app-topbar, .bottom-nav-container, .modal-backdrop, input, textarea, select, [contenteditable="true"]')
        ) {
          gesture = null;
          return;
        }
        const activeTab = document.querySelector('.tab-content:not(.hidden)');
        if (!activeTab) { gesture = null; return; }
        const currentIndex = TAB_ORDER.indexOf(activeTab.id);
        if (currentIndex < 0) { gesture = null; return; }

        const touch = event.touches[0];
        gesture = {
          startX: touch.clientX,
          startY: touch.clientY,
          lastX: touch.clientX,
          lastY: touch.clientY,
          startTime: Date.now(),
          axis: null,
          activeTab,
          currentIndex
        };
      }, { passive: true });

      document.addEventListener('touchmove', event => {
        if (!gesture || event.touches.length !== 1) return;
        const touch = event.touches[0];
        gesture.lastX = touch.clientX;
        gesture.lastY = touch.clientY;
        const dx = touch.clientX - gesture.startX;
        const dy = touch.clientY - gesture.startY;

        if (!gesture.axis) {
          if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
          gesture.axis = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'x' : 'y';
          if (gesture.axis === 'x') {
            resetTabMotion(gesture.activeTab);
            gesture.activeTab.classList.add('is-dragging');
          }
        }

        if (gesture.axis !== 'x') return;

        const offset = computeSwipeDragOffset(dx, gesture.currentIndex, TAB_ORDER.length, window.innerWidth);
        const progress = Math.min(1, Math.abs(offset) / Math.max(window.innerWidth * 0.45, 160));
        const targetTab = gesture.activeTab;

        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          rafId = null;
          if (!gesture || gesture.activeTab !== targetTab) return;
          targetTab.style.transform = `translate3d(${offset.toFixed(1)}px, 0, 0)`;
          targetTab.style.opacity = String((1 - progress * 0.26).toFixed(3));
        });
      }, { passive: true });

      function finishSwipe(cancelled = false) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        if (!gesture) return;
        const g = gesture;
        gesture = null;

        if (g.axis !== 'x') return;

        if (cancelled) {
          snapBack(g.activeTab);
          return;
        }

        const dx = g.lastX - g.startX;
        const dy = g.lastY - g.startY;
        const elapsedMs = Date.now() - g.startTime;
        const result = resolveSwipeNavigation({
          dx,
          dy,
          elapsedMs,
          currentIndex: g.currentIndex,
          tabCount: TAB_ORDER.length
        });

        if (result.shouldSwitch) {
          switchTab(TAB_ORDER[result.nextIndex], result.direction, true);
        } else {
          snapBack(g.activeTab);
        }
      }

      document.addEventListener('touchend', () => finishSwipe(false), { passive: true });
      document.addEventListener('touchcancel', () => finishSwipe(true), { passive: true });
    })();

    function openEventForm() {
      const d = state.selected;
      document.getElementById('ev-date').value = `${d.year}-${String(d.month).padStart(2,'0')}-${String(d.day).padStart(2,'0')}`;
      document.getElementById('modal-event-form').classList.add('show');
    }
    const themeToggle = document.getElementById('btn-home-settings');
    function applyTheme(isDark, persist = true) {
      document.documentElement.classList.toggle('dark-mode', isDark);
      themeToggle?.setAttribute('aria-pressed', String(isDark));
      themeToggle?.setAttribute('aria-label', isDark ? 'Chuyển sang giao diện sáng' : 'Bật chế độ tối');
      themeToggle?.setAttribute('title', isDark ? 'Chuyển sang giao diện sáng' : 'Bật chế độ tối');
      const themeColor = document.querySelector('meta[name="theme-color"]');
      if (themeColor) themeColor.setAttribute('content', isDark ? '#131312' : '#f6f5f1');
      if (persist) {
        try { localStorage.setItem('lich_nha_theme_v1', isDark ? 'dark' : 'light'); } catch (_) {}
      }
    }
    let savedTheme = 'light';
    try { savedTheme = localStorage.getItem('lich_nha_theme_v1') || 'light'; } catch (_) {}
    applyTheme(savedTheme === 'dark', false);
    themeToggle?.addEventListener('click', () => {
      applyTheme(!document.documentElement.classList.contains('dark-mode'));
    });
    document.getElementById('btn-add-event-inline')?.addEventListener('click', openEventForm);
    document.getElementById('btn-add-event-from-list')?.addEventListener('click', openEventForm);
    
    const closeModal = (id) => {
      const el = document.getElementById(id);
      if (el) el.classList.remove('show');
    };
    document.querySelectorAll('.close-modal').forEach(b => {
      b.addEventListener('click', (e) => {
        const modal = e.target.closest('.modal-backdrop');
        if (modal) modal.classList.remove('show');
      });
    });
    document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.classList.remove('show');
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop.show').forEach(modal => modal.classList.remove('show'));
      }
    });

    // Câu trích dẫn dịu nhẹ được khai báo ở cuối phần script.

    function renderDayTab() {
      const { day, month, year } = state.selected;
      const lunar = solarToLunar(day, month, year);
      const wd = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"][new Date(year, month - 1, day).getDay()];
      const isToday = day === state.today.getDate() && month === state.today.getMonth() + 1 && year === state.today.getFullYear();
      const dateHero = document.getElementById('date-hero');
      dateHero.classList.toggle('is-today', isToday);
      document.getElementById('day-status-badge').textContent = isToday ? 'Hôm nay' : 'Ngày đang xem';
      document.getElementById('detail-weekday').textContent = wd; document.getElementById('detail-solar-date').textContent = day; document.getElementById('detail-month-year').textContent = `Tháng ${month}, ${year}`;
      const longDate = document.getElementById('display-long-date');
      if (longDate) longDate.textContent = `${wd}, ${day} tháng ${month}, ${year}`;
      document.getElementById('detail-lunar-date').textContent = `${lunar.day}/${lunar.month}`; document.getElementById('detail-canchi-year').textContent = lunar.canchiYear;
      const gb = getGoodBadThings(lunar.jd);
      const goodLabel = document.getElementById('lbl-nen');
      const avoidLabel = document.getElementById('lbl-kieng');
      if (goodLabel) goodLabel.textContent = gb.nen;
      if (avoidLabel) avoidLabel.textContent = gb.kieng;

      const list = document.getElementById('day-events-list'); list.innerHTML = '';
      const dateKey = `${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
      let hasEvents = false;

      if (HOLIDAYS[`${day}/${month}`]) {
        list.innerHTML += `<div class="event-row"><div class="event-row-body"><span class="event-tag holiday">Lễ Dương lịch</span><h4>${escapeHtml(HOLIDAYS[`${day}/${month}`])}</h4></div></div>`;
        hasEvents = true;
      }
      if (HOLIDAYS[`lunar_${lunar.day}/${lunar.month}`]) {
        list.innerHTML += `<div class="event-row"><div class="event-row-body"><span class="event-tag holiday">Lễ Âm lịch</span><h4>${escapeHtml(HOLIDAYS[`lunar_${lunar.day}/${lunar.month}`])}</h4></div></div>`;
        hasEvents = true;
      }

      Object.values(state.events).filter(e => e.date === dateKey).forEach(e => {
        const isOwner = (state.user && state.user.authUid === e.ownerId);
        list.innerHTML += `<div class="event-row"><div class="event-row-body"><span class="event-tag personal">Cá nhân</span><h4>${escapeHtml(e.title)}</h4>${e.desc ? `<p class="event-desc">${escapeHtml(e.desc)}</p>` : ''}</div>${isOwner ? `<button type="button" class="icon-btn small btn-delete-ev" data-id="${escapeHtml(e.id)}" data-owner="${escapeHtml(e.ownerId)}" aria-label="Xóa sự kiện ${escapeHtml(e.title)}">✕</button>` : ''}</div>`;
        hasEvents = true;
      });

      collectSharedEventsForDate(state.sharedEvents, state.invitesIn, state.invitesOut, dateKey, state.peerNames).forEach(e => {
        list.innerHTML += `<div class="event-row"><div class="event-row-body"><span class="event-tag shared">Chia sẻ · ${escapeHtml(e._senderName)}</span><h4>${escapeHtml(e.title)}</h4>${e.desc ? `<p class="event-desc">${escapeHtml(e.desc)}</p>` : ''}</div></div>`;
        hasEvents = true;
      });

      if (!hasEvents) {
        list.innerHTML = '<div class="empty-state"><strong>Không có sự kiện trong ngày này</strong><p>Bạn có thể thêm lịch hẹn cá nhân hoặc xem lịch chia sẻ cùng người thân.</p></div>';
      }

      const upList = document.getElementById('upcoming-events-list'); upList.innerHTML = '';
      const todayKey = `${state.today.getFullYear()}-${String(state.today.getMonth()+1).padStart(2,'0')}-${String(state.today.getDate()).padStart(2,'0')}`;

      const combinedFuture = [];
      Object.values(state.events).filter(e => e.date > todayKey).forEach(e => {
        combinedFuture.push({ ...e, _type: 'personal' });
      });
      collectUpcomingSharedEvents(state.sharedEvents, state.invitesIn, state.invitesOut, todayKey, state.peerNames).forEach(e => {
        combinedFuture.push(e);
      });

      const future = combinedFuture.sort((a,b) => a.date.localeCompare(b.date)).slice(0, 5);
      if (future.length === 0) {
        upList.innerHTML = '<div class="empty-state"><strong>Chưa có sự kiện sắp tới</strong><p>Những cuộc hẹn trong thời gian tới sẽ xuất hiện tại đây.</p></div>';
      } else {
        future.forEach(e => {
          const [y,m,d] = e.date.split('-');
          const dayStr = String(parseInt(d, 10)).padStart(2, '0');
          const monthStr = String(parseInt(m, 10)).padStart(2, '0');
          const shared = e._type === 'shared';
          const sourceLabel = shared ? `Từ ${escapeHtml(e._senderName || 'người thân')}` : 'Sự kiện của bạn';
          upList.innerHTML += `<article class="upcoming-row">
            <div class="upcoming-date-col"><strong>${dayStr}</strong><span>Thg ${monthStr}, ${y}</span></div>
            <div class="upcoming-info">
              <h3>${escapeHtml(e.title)}</h3>
              <div class="upcoming-meta"><span class="upcoming-source ${shared ? 'shared' : 'personal'}">${sourceLabel}</span></div>
              ${e.desc ? `<p class="event-desc">${escapeHtml(e.desc)}</p>` : ''}
            </div>
          </article>`;
        });
      }
    }

    function syncCalendarJumpInput() {
      const jumpInput = document.getElementById('calendar-jump-date');
      if (jumpInput) {
        jumpInput.value = formatDateInputValue(state.selected);
      }
      const todayBtn = document.getElementById('btn-jump-today');
      if (todayBtn) {
        const isOnToday =
          state.viewMonth === state.today.getMonth() + 1 &&
          state.viewYear === state.today.getFullYear() &&
          state.selected.day === state.today.getDate() &&
          state.selected.month === state.today.getMonth() + 1 &&
          state.selected.year === state.today.getFullYear();
        todayBtn.classList.toggle('is-away', !isOnToday);
      }
    }

    function renderCalendar() {
      document.getElementById('calendar-title').textContent = `Tháng ${state.viewMonth}, ${state.viewYear}`;
      syncCalendarJumpInput();
      const grid = document.getElementById('calendar-days-grid'); grid.innerHTML = '';
      const fd = new Date(state.viewYear, state.viewMonth - 1, 1), so = (fd.getDay() + 6) % 7, dim = new Date(state.viewYear, state.viewMonth, 0).getDate(), pd = new Date(state.viewYear, state.viewMonth - 1, 0).getDate();
      for (let i = 0; i < 42; i++) {
        let d, m = state.viewMonth, y = state.viewYear, isO = false;
        if (i < so) { d = pd - so + i + 1; m--; if(m<1){m=12;y--;} isO = true; } else if (i >= so + dim) { d = i - so - dim + 1; m++; if(m>12){m=1;y++;} isO = true; } else d = i - so + 1;
        if (isO && i >= so + dim && (i%7===0)) break;
        const lunar = solarToLunar(d, m, y), dk = `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`, hasH = HOLIDAYS[`${d}/${m}`] || HOLIDAYS[`lunar_${lunar.day}/${lunar.month}`];
        const hasP = Object.values(state.events).some(e => e.date === dk);
        const hasS = hasSharedEventOnDate(state.sharedEvents, state.invitesIn, state.invitesOut, dk);
        const isTodayCell = d === state.today.getDate() && m === state.today.getMonth()+1 && y === state.today.getFullYear();
        const isSelectedCell = d === state.selected.day && m === state.selected.month && y === state.selected.year;
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.dataset.date = dk;
        cell.className = `day-cell ${isO ? 'other-month' : ''} ${isTodayCell ? 'is-today' : ''} ${isSelectedCell ? 'is-selected' : ''} ${i%7>4?'weekend':''}`;
        cell.setAttribute('aria-label', `Ngày ${d} tháng ${m} năm ${y}, âm lịch ${lunar.day}/${lunar.month}`);
        cell.innerHTML = `<span class="solar-num">${d}</span><span class="lunar-num ${hasH ? 'lunar-highlight' : ''}">${lunar.day === 1 || d === 1 ? lunar.day+'/'+lunar.month : lunar.day}</span><div class="cell-markers">${hasH ? '<div class="dot dot-holiday"></div>' : ''}${hasP ? '<div class="dot dot-personal"></div>' : ''}${hasS ? '<div class="dot dot-shared"></div>' : ''}</div>`;
        cell.onclick = () => { state.selected = { day: d, month: m, year: y }; state.viewMonth = m; state.viewYear = y; renderDayTab(); renderCalendar(); switchTab('tab-day'); };
        grid.appendChild(cell);
      }
    }

    // -- NÚT ĐIỀU HƯỚNG LỊCH (Bao gồm chuyển năm & chọn nhanh đến ngày) --
    document.getElementById('btn-prev-month').onclick = () => { state.viewMonth--; if(state.viewMonth<1){state.viewMonth=12;state.viewYear--;} renderCalendar(); };
    document.getElementById('btn-next-month').onclick = () => { state.viewMonth++; if(state.viewMonth>12){state.viewMonth=1;state.viewYear++;} renderCalendar(); };
    document.getElementById('btn-prev-year').onclick = () => { state.viewYear--; renderCalendar(); };
    document.getElementById('btn-next-year').onclick = () => { state.viewYear++; renderCalendar(); };

    document.getElementById('calendar-jump-date')?.addEventListener('change', (e) => {
      const parsed = parseDateInputValue(e.target.value || '');
      if (!parsed) return;
      state.selected = parsed;
      state.viewMonth = parsed.month;
      state.viewYear = parsed.year;
      renderDayTab();
      renderCalendar();
      const lunar = solarToLunar(parsed.day, parsed.month, parsed.year);
      showToast(`Đã đến ${String(parsed.day).padStart(2, '0')}/${String(parsed.month).padStart(2, '0')}/${parsed.year} (${lunar.day}/${lunar.month} ÂL)`);
    });

    document.getElementById('btn-jump-today')?.addEventListener('click', () => {
      state.today = new Date();
      state.selected = {
        day: state.today.getDate(),
        month: state.today.getMonth() + 1,
        year: state.today.getFullYear()
      };
      state.viewMonth = state.selected.month;
      state.viewYear = state.selected.year;
      renderDayTab();
      renderCalendar();
      showToast('Đã quay về hôm nay!');
    });

    // -- LOGIC HIỂN THỊ TÀI KHOẢN & CHE TÊN USER --
    function activateUserUI() {
      document.getElementById('identity-setup').classList.add('hidden');
      document.getElementById('identity-active').classList.remove('hidden');
      
      const nameEl = document.getElementById('user-display-name');
      nameEl.dataset.name = state.user.name;
      nameEl.textContent = '***'; // Che tên lại
      
      document.getElementById('user-uid-code').textContent = state.user.shareId; // Hiện ID
      
      document.getElementById('icon-eye').classList.remove('hidden');
      document.getElementById('icon-eye-off').classList.add('hidden');
    }

    document.getElementById('btn-toggle-eye').onclick = () => {
      const nameEl = document.getElementById('user-display-name');
      const eye = document.getElementById('icon-eye');
      const eyeOff = document.getElementById('icon-eye-off');
      
      if (nameEl.textContent === '***') {
        nameEl.textContent = nameEl.dataset.name; // Hiện tên
        eye.classList.add('hidden');
        eyeOff.classList.remove('hidden');
      } else {
        nameEl.textContent = '***'; // Che tên
        eye.classList.remove('hidden');
        eyeOff.classList.add('hidden');
      }
    };

    // -- KHỞI TẠO FIREBASE AUTH --
    async function initFirebaseAuth() {
      try {
        await signInAnonymously(auth);
        if (state.user && state.user.authUid && state.user.name) {
          activateUserUI();
          syncData();
        } else {
          state.user = null;
        }
      } catch(e) { 
        showToast("Lỗi kết nối Firebase Auth");
      }
    }

    // Hàm hỗ trợ tìm user theo tên trên Firebase (không phân biệt hoa thường ở hai đầu khoảng trắng)
    async function findExistingUserByName(name) {
      const snap = await get(ref(db, 'users'));
      if (!snap.exists()) return null;
      const users = snap.val();
      const target = name.trim().toLowerCase();
      for (const [uid, uData] of Object.entries(users)) {
        if (uData && uData.name && uData.name.trim().toLowerCase() === target) {
          return { ...uData, authUid: uid };
        }
      }
      return null;
    }

    // -- TẠO TÀI KHOẢN MỚI HOẶC ĐĂNG NHẬP NẾU TÊN ĐÃ TỒN TẠI --
    document.getElementById('btn-save-name').onclick = async () => {
      const n = document.getElementById('input-display-name').value.trim();
      if(!n) return showToast("Vui lòng nhập tên người dùng!");
      
      try {
        // Kiểm tra xem user đã tồn tại trên Firebase chưa
        const existingUser = await findExistingUserByName(n);
        if (existingUser) {
          // Nếu đã có, lấy đúng dữ liệu của user đó (không ghi đè, không dùng chung ID trình duyệt)
          clearAllSyncListeners();
          state.events = {};
          state.sharedEvents = {};
          state.user = existingUser;
          localStorage.setItem('lvn_user_v5', JSON.stringify(state.user));
          localStorage.removeItem('lvn_events_v5');
          document.getElementById('input-display-name').value = '';
          activateUserUI();
          syncData();
          showToast(`Đã tải dữ liệu của ${state.user.name}!`);
          return;
        }

        // Nếu chưa tồn tại, tạo một UID hoàn toàn độc lập (không gắn vào auth.currentUser.uid của trình duyệt)
        clearAllSyncListeners();
        state.events = {};
        state.sharedEvents = {};
        const newUserId = 'usr_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);
        let shareId = Math.floor(1000 + Math.random() * 9000).toString();
        
        // Đảm bảo shareId 4 số không trùng
        const mapSnap = await get(ref(db, `shareMappings/${shareId}`));
        if (mapSnap.exists()) {
          shareId = Math.floor(1000 + Math.random() * 9000).toString();
        }

        state.user = {
          authUid: newUserId,
          name: n,
          shareId: shareId
        };
        
        localStorage.setItem('lvn_user_v5', JSON.stringify(state.user));
        localStorage.setItem('lvn_events_v5', JSON.stringify({}));
        document.getElementById('input-display-name').value = '';
        activateUserUI();
        
        await set(ref(db, `users/${newUserId}`), state.user); 
        await set(ref(db, `shareMappings/${shareId}`), newUserId);
        syncData(); 
        renderDayTab(); renderCalendar();
        showToast("Đã tạo tài khoản mới!");
      } catch(e) {
        console.error(e);
        showToast("Không thể kết nối Cloud. Vui lòng thử lại!");
      }
    };

    // -- ĐĂNG NHẬP LẤY LẠI DỮ LIỆU CŨ BẰNG TÊN USER --
    document.getElementById('btn-login-id').onclick = async () => {
      const loginName = document.getElementById('input-login-id').value.trim();
      if(!loginName) return showToast("Vui lòng nhập tên người dùng!");
      
      try {
        const foundUser = await findExistingUserByName(loginName);
        if (foundUser) {
          clearAllSyncListeners();
          state.events = {};
          state.sharedEvents = {};
          state.user = foundUser;
          localStorage.setItem('lvn_user_v5', JSON.stringify(state.user));
          localStorage.removeItem('lvn_events_v5');
          document.getElementById('input-login-id').value = '';
          activateUserUI();
          syncData(); // Tải sự kiện của user đó xuống lịch
          showToast(`Chào mừng trở lại, ${state.user.name}!`);
        } else {
          showToast("Không tìm thấy tên người dùng này!");
        }
      } catch(e) {
        console.error(e);
        showToast("Lỗi truy xuất dữ liệu Firebase!");
      }
    };

    // -- ĐĂNG XUẤT --
    document.getElementById('btn-logout').onclick = () => {
      showConfirm("Đăng xuất?", "Bạn sẽ cần Tên người dùng để đăng nhập lại lấy dữ liệu. Tiếp tục đăng xuất?", () => {
        clearAllSyncListeners();
        localStorage.removeItem('lvn_user_v5');
        localStorage.removeItem('lvn_events_v5');
        state.user = null;
        state.events = {};
        state.sharedEvents = {};
        state.invitesIn = {};
        state.invitesOut = {};
        document.getElementById('identity-setup').classList.remove('hidden');
        document.getElementById('identity-active').classList.add('hidden');
        renderDayTab(); renderCalendar();
        showToast("Đã đăng xuất.");
      });
    };

    // -- XÓA USER VĨNH VIỄN --
    document.getElementById('btn-delete-user').onclick = () => {
      if (!state.user || !state.user.authUid) return;
      showConfirm("Xóa User vĩnh viễn?", "Toàn bộ tài khoản, mã ID, lời mời chia sẻ và tất cả sự kiện của User này sẽ bị xóa sạch khỏi hệ thống. Bạn có chắc chắn không?", async () => {
        try {
          const uid = state.user.authUid;
          const sId = state.user.shareId;
          clearAllSyncListeners();

          // Xóa các kết nối chia sẻ liên quan đến user này
          const invInSnap = await get(ref(db, `invites/${uid}`));
          if (invInSnap.exists()) {
            for (const senderId of Object.keys(invInSnap.val())) {
              await remove(ref(db, `invitesOut/${senderId}/${uid}`)).catch(() => {});
            }
          }
          const invOutSnap = await get(ref(db, `invitesOut/${uid}`));
          if (invOutSnap.exists()) {
            for (const targetId of Object.keys(invOutSnap.val())) {
              await remove(ref(db, `invites/${targetId}/${uid}`)).catch(() => {});
            }
          }

          // Xóa dữ liệu chính trên Firebase
          if (sId) await remove(ref(db, `shareMappings/${sId}`)).catch(() => {});
          await remove(ref(db, `events/${uid}`)).catch(() => {});
          await remove(ref(db, `invites/${uid}`)).catch(() => {});
          await remove(ref(db, `invitesOut/${uid}`)).catch(() => {});
          await remove(ref(db, `users/${uid}`)).catch(() => {});

          // Xóa dữ liệu local và reset UI
          localStorage.removeItem('lvn_user_v5');
          localStorage.removeItem('lvn_events_v5');
          state.user = null;
          state.events = {};
          state.sharedEvents = {};
          state.invitesIn = {};
          state.invitesOut = {};
          document.getElementById('identity-setup').classList.remove('hidden');
          document.getElementById('identity-active').classList.add('hidden');
          renderDayTab(); renderCalendar();
          showToast("Đã xóa tài khoản vĩnh viễn!");
        } catch (err) {
          console.error(err);
          showToast("Lỗi khi xóa tài khoản trên Cloud!");
        }
      });
    };

    const sharedUnsubs = {};
    let myEventsUnsub = null;
    let invitesInUnsub = null;
    let invitesOutUnsub = null;

    function clearAllSyncListeners() {
      if (myEventsUnsub) { myEventsUnsub(); myEventsUnsub = null; }
      if (invitesInUnsub) { invitesInUnsub(); invitesInUnsub = null; }
      if (invitesOutUnsub) { invitesOutUnsub(); invitesOutUnsub = null; }
      Object.keys(sharedUnsubs).forEach(id => {
        sharedUnsubs[id]();
        delete sharedUnsubs[id];
      });
      state.sharedEvents = {};
      state.invitesIn = {};
      state.invitesOut = {};
      state.peerNames = {};
    }

    function syncSharedListeners() {
      const acceptedPeers = getAcceptedPeers(state.invitesIn, state.invitesOut, state.peerNames);

      // Dọn dẹp tất cả listener & sự kiện của người không còn ở trạng thái 'accepted'
      const allTrackedIds = new Set([...Object.keys(sharedUnsubs), ...Object.keys(state.sharedEvents)]);
      allTrackedIds.forEach(peerId => {
        if (!acceptedPeers[peerId]) {
          if (sharedUnsubs[peerId]) {
            sharedUnsubs[peerId]();
            delete sharedUnsubs[peerId];
          }
          delete state.sharedEvents[peerId];
        }
      });

      // Lắng nghe sự kiện realtime cho toàn bộ kết nối 2 chiều (cả chiều nhận lẫn chiều gửi đã được chấp nhận)
      Object.entries(acceptedPeers).forEach(([peerAuthId, peerInfo]) => {
        if (!state.peerNames[peerAuthId] && isPlaceholderPeerName(peerInfo.name)) {
          get(ref(db, `users/${peerAuthId}/name`)).then(nameSnap => {
            if (nameSnap.exists() && nameSnap.val()) {
              state.peerNames[peerAuthId] = nameSnap.val();
              if (state.sharedEvents[peerAuthId]) {
                state.sharedEvents[peerAuthId].name = nameSnap.val();
              }
              renderInvitesList();
              renderDayTab();
            }
          }).catch(() => {});
        }

        if (state.sharedEvents[peerAuthId]) {
          state.sharedEvents[peerAuthId].name = peerInfo.name;
        }

        if (!sharedUnsubs[peerAuthId]) {
          sharedUnsubs[peerAuthId] = onValue(ref(db, `events/${peerAuthId}`), sSnap => {
            const latestPeers = getAcceptedPeers(state.invitesIn, state.invitesOut, state.peerNames);
            if (!latestPeers[peerAuthId]) {
              delete state.sharedEvents[peerAuthId];
              renderDayTab();
              renderCalendar();
              return;
            }
            state.sharedEvents[peerAuthId] = {
              name: latestPeers[peerAuthId].name,
              events: sSnap.val() || {}
            };
            renderDayTab();
            renderCalendar();
          });
        }
      });

      renderInvitesList();
      renderDayTab();
      renderCalendar();
    }

    function syncData() {
      if(!state.user || !state.user.authUid) return;
      clearAllSyncListeners();

      myEventsUnsub = onValue(ref(db, `events/${state.user.authUid}`), snap => {
        state.events = snap.val() || {};
        localStorage.setItem('lvn_events_v5', JSON.stringify(state.events));
        renderDayTab(); renderCalendar();
      });

      // Sync Lời mời NHẬN (từ người khác gửi cho mình)
      invitesInUnsub = onValue(ref(db, `invites/${state.user.authUid}`), snap => {
        state.invitesIn = snap.val() || {};
        syncSharedListeners();
      });

      // Sync Lời mời GỬI (mình gửi cho người khác — khi họ chấp nhận, mình cũng tự động thấy sự kiện của họ)
      invitesOutUnsub = onValue(ref(db, `invitesOut/${state.user.authUid}`), snap => {
        state.invitesOut = snap.val() || {};
        syncSharedListeners();
      });
    }

    function renderInvitesList() {
      const list = document.getElementById('share-invites-list');
      list.innerHTML = '';
      let has = false;

      const { incoming, outgoing } = getPendingInvites(state.invitesIn, state.invitesOut, state.peerNames);
      const acceptedPeers = Object.values(getAcceptedPeers(state.invitesIn, state.invitesOut, state.peerNames));

      incoming.forEach(inv => {
        has = true;
        list.innerHTML += `<div class="event-row">
          <div class="event-row-body">
            <span class="event-tag pending">Lời mời mới · Chờ nhận</span>
            <h4>${escapeHtml(inv.name)}</h4>
          </div>
          <div class="invite-actions">
            <button type="button" class="invite-accept-btn" onclick="acceptShare('${inv.peerId}')">Nhận</button>
            <button type="button" class="ghost-btn danger" onclick="rejectShare('${inv.peerId}')">Xóa</button>
          </div>
        </div>`;
      });

      acceptedPeers.forEach(peer => {
        has = true;
        list.innerHTML += `<div class="event-row">
          <div class="event-row-body">
            <span class="event-tag shared">Đang chia sẻ 2 chiều</span>
            <h4>${escapeHtml(peer.name)}</h4>
          </div>
          <div class="invite-actions">
            <button type="button" class="ghost-btn danger" onclick="disconnectShare('${peer.peerId}')">Hủy chia sẻ</button>
          </div>
        </div>`;
      });

      outgoing.forEach(inv => {
        has = true;
        const idSuffix = inv.targetShareId ? ` <span class="invite-id-suffix">· ID ${escapeHtml(inv.targetShareId)}</span>` : '';
        list.innerHTML += `<div class="event-row">
          <div class="event-row-body">
            <span class="event-tag personal">Đã gửi · Chờ xác nhận</span>
            <h4>${escapeHtml(inv.name)}${idSuffix}</h4>
          </div>
          <div class="invite-actions">
            <button type="button" class="ghost-btn danger" onclick="cancelSentShare('${inv.peerId}')">Hủy lời mời</button>
          </div>
        </div>`;
      });

      if (!has) {
        list.innerHTML = '<div class="empty-state"><p>Chưa có lời mời hay kết nối nào.</p></div>';
      }
    }

    const sharePickerModal = document.getElementById('modal-share-picker');
    const sharePickerSearch = document.getElementById('share-picker-search');
    const sharePickerList = document.getElementById('share-picker-list');
    const shareSelectedCount = document.getElementById('share-selected-count');
    const btnConfirmShare = document.getElementById('btn-confirm-share');
    let sharePickerCandidates = [];
    const selectedShareUids = new Set();
    let isSubmittingShare = false;

    function updateSharePickerFooter() {
      const count = selectedShareUids.size;
      if (shareSelectedCount) {
        shareSelectedCount.textContent = count === 0
          ? 'Chưa chọn tài khoản nào'
          : `Đã chọn ${count} tài khoản`;
      }
      if (btnConfirmShare) {
        btnConfirmShare.disabled = count === 0 || isSubmittingShare;
        btnConfirmShare.textContent = isSubmittingShare
          ? 'Đang chia sẻ...'
          : (count > 0 ? `Chia sẻ (${count})` : 'Chia sẻ');
      }
    }

    function renderSharePickerList() {
      if (!sharePickerList) return;
      const query = sharePickerSearch?.value || '';
      const visible = filterShareCandidates(sharePickerCandidates, query);

      if (visible.length === 0) {
        const msg = sharePickerCandidates.length === 0
          ? 'Hiện chưa có tài khoản nào khác để chia sẻ.'
          : 'Không tìm thấy tài khoản phù hợp với mã ID vừa nhập.';
        sharePickerList.innerHTML = `<div class="share-picker-empty">${msg}</div>`;
        return;
      }

      const statusTextMap = {
        accepted: { text: 'Đang chia sẻ', cls: 'is-accepted' },
        outgoing_pending: { text: 'Đã gửi lời mời', cls: 'is-outgoing' },
        incoming_pending: { text: 'Đã gửi cho bạn', cls: 'is-incoming' }
      };

      sharePickerList.innerHTML = visible.map(item => {
        const isChecked = item.selectable && selectedShareUids.has(item.uid);
        const statusInfo = statusTextMap[item.status] || null;
        return `<label class="share-picker-item${item.selectable ? '' : ' is-disabled'}${isChecked ? ' is-selected' : ''}">
          <input type="checkbox" class="share-picker-checkbox" data-uid="${escapeHtml(item.uid)}" ${isChecked ? 'checked' : ''} ${item.selectable ? '' : 'disabled'} />
          <span class="share-picker-info">
            <span class="share-picker-name">${escapeHtml(item.maskedName)}</span>
            <span class="share-picker-id">ID ${escapeHtml(item.shareId)}</span>
          </span>
          ${statusInfo ? `<span class="share-picker-status ${statusInfo.cls}">${statusInfo.text}</span>` : ''}
        </label>`;
      }).join('');
    }

    async function openSharePickerModal() {
      if (!state.user || !state.user.authUid) {
        showToast('Bạn cần tạo tài khoản trước khi chia sẻ lịch.');
        switchTab('tab-account');
        return;
      }

      selectedShareUids.clear();
      sharePickerCandidates = [];
      isSubmittingShare = false;
      if (sharePickerSearch) sharePickerSearch.value = '';
      if (sharePickerList) {
        sharePickerList.innerHTML = '<div class="share-picker-empty">Đang tải danh sách tài khoản...</div>';
      }
      updateSharePickerFooter();
      sharePickerModal?.classList.add('show');

      try {
        const snap = await get(ref(db, 'users'));
        const allUsers = snap.exists() ? snap.val() : {};
        sharePickerCandidates = buildShareCandidates(allUsers, state.user.authUid, state.invitesIn, state.invitesOut);
        renderSharePickerList();
        updateSharePickerFooter();
      } catch (err) {
        console.error(err);
        if (sharePickerList) {
          sharePickerList.innerHTML = '<div class="share-picker-empty">Không thể tải danh sách tài khoản. Vui lòng thử lại.</div>';
        }
        showToast('Lỗi tải danh sách tài khoản!');
      }
    }

    document.getElementById('btn-open-share-modal')?.addEventListener('click', openSharePickerModal);

    sharePickerSearch?.addEventListener('input', () => {
      renderSharePickerList();
    });

    sharePickerList?.addEventListener('change', (e) => {
      const checkbox = e.target.closest('.share-picker-checkbox');
      if (!checkbox || checkbox.disabled) return;
      const uid = checkbox.dataset.uid;
      if (!uid) return;
      if (checkbox.checked) {
        selectedShareUids.add(uid);
      } else {
        selectedShareUids.delete(uid);
      }
      checkbox.closest('.share-picker-item')?.classList.toggle('is-selected', checkbox.checked);
      updateSharePickerFooter();
    });

    btnConfirmShare?.addEventListener('click', async () => {
      if (!state.user || !state.user.authUid || selectedShareUids.size === 0 || isSubmittingShare) return;

      isSubmittingShare = true;
      updateSharePickerFooter();

      const candidateMap = new Map(sharePickerCandidates.map(item => [item.uid, item]));
      const chosenUids = [...selectedShareUids];
      let sentCount = 0;
      let acceptedCount = 0;

      try {
        for (const targetUid of chosenUids) {
          const candidate = candidateMap.get(targetUid);
          if (!candidate || !candidate.selectable) continue;
          if (targetUid === state.user.authUid) continue;
          if (isPeerAccepted(targetUid, state.invitesIn, state.invitesOut)) continue;

          if (state.invitesIn[targetUid]?.status === 'pending') {
            await update(ref(db, `invites/${state.user.authUid}/${targetUid}`), { status: 'accepted' });
            await update(ref(db, `invitesOut/${targetUid}/${state.user.authUid}`), {
              status: 'accepted',
              targetName: state.user.name
            }).catch(() => {});
            acceptedCount++;
          } else {
            await update(ref(db, `invites/${targetUid}/${state.user.authUid}`), {
              senderName: state.user.name,
              status: 'pending'
            });
            await update(ref(db, `invitesOut/${state.user.authUid}/${targetUid}`), {
              targetName: candidate.maskedName,
              targetShareId: candidate.shareId,
              status: 'pending'
            });
            sentCount++;
          }
        }

        selectedShareUids.clear();
        closeModal('modal-share-picker');

        if (sentCount > 0 && acceptedCount > 0) {
          showToast(`Đã gửi ${sentCount} lời mời và kết nối ${acceptedCount} tài khoản!`);
        } else if (acceptedCount > 0) {
          showToast(`Đã kết nối chia sẻ 2 chiều với ${acceptedCount} tài khoản!`);
        } else if (sentCount > 0) {
          showToast(`Đã gửi lời mời chia sẻ tới ${sentCount} tài khoản!`);
        } else {
          showToast('Không có lời mời mới nào được gửi.');
        }
      } catch (err) {
        console.error(err);
        showToast('Lỗi khi gửi lời mời chia sẻ.');
      } finally {
        isSubmittingShare = false;
        updateSharePickerFooter();
      }
    });

    window.acceptShare = async (senderAuthId) => { 
      await update(ref(db, `invites/${state.user.authUid}/${senderAuthId}`), { status: 'accepted' }); 
      await update(ref(db, `invitesOut/${senderAuthId}/${state.user.authUid}`), { status: 'accepted', targetName: state.user.name }).catch(() => {});
      showToast("Đã kết nối chia sẻ lịch 2 chiều!");
    };

    window.rejectShare = async (senderAuthId) => {
      showConfirm("Xóa lời mời?", "Bạn có chắc chắn muốn từ chối và xóa lời mời chia sẻ này không?", async () => {
        await remove(ref(db, `invites/${state.user.authUid}/${senderAuthId}`));
        await remove(ref(db, `invitesOut/${senderAuthId}/${state.user.authUid}`)).catch(() => {});
        if (sharedUnsubs[senderAuthId]) {
          sharedUnsubs[senderAuthId]();
          delete sharedUnsubs[senderAuthId];
        }
        delete state.sharedEvents[senderAuthId];
        renderDayTab(); renderCalendar();
        showToast("Đã xóa lời mời!");
      });
    };

    window.cancelSentShare = async (targetAuthId) => {
      showConfirm("Hủy lời mời?", "Bạn có chắc chắn muốn thu hồi lời mời chia sẻ này?", async () => {
        await remove(ref(db, `invites/${targetAuthId}/${state.user.authUid}`));
        await remove(ref(db, `invitesOut/${state.user.authUid}/${targetAuthId}`));
        showToast("Đã hủy lời mời chia sẻ!");
      });
    };

    window.disconnectShare = async (peerAuthId) => {
      showConfirm("Hủy chia sẻ 2 chiều?", "Bạn và người này sẽ không còn thấy sự kiện của nhau nữa. Đồng ý hủy?", async () => {
        const myUid = state.user.authUid;
        await Promise.all([
          remove(ref(db, `invites/${myUid}/${peerAuthId}`)).catch(() => {}),
          remove(ref(db, `invitesOut/${peerAuthId}/${myUid}`)).catch(() => {}),
          remove(ref(db, `invites/${peerAuthId}/${myUid}`)).catch(() => {}),
          remove(ref(db, `invitesOut/${myUid}/${peerAuthId}`)).catch(() => {})
        ]);
        if (sharedUnsubs[peerAuthId]) {
          sharedUnsubs[peerAuthId]();
          delete sharedUnsubs[peerAuthId];
        }
        delete state.sharedEvents[peerAuthId];
        renderDayTab(); renderCalendar();
        showToast("Đã hủy chia sẻ 2 chiều!");
      });
    };
    window.stopShare = window.disconnectShare;


    // -- LƯU SỰ KIỆN: Thêm `await set` để đảm bảo Firebase ghi thành công --
    document.getElementById('form-add-event').onsubmit = async (e) => {
      e.preventDefault(); 
      try {
        if (!state.user || !state.user.name) { showToast("Vui lòng thiết lập Tên ở mục Tài khoản!"); closeModal('modal-event-form'); return; }
        
        const id = 'ev_' + Date.now();
        const payload = { id, title: document.getElementById('ev-title').value, date: document.getElementById('ev-date').value, desc: document.getElementById('ev-desc').value, ownerId: state.user.authUid };
        
        // Lưu local để UI phản hồi ngay
        state.events[id] = payload;
        localStorage.setItem('lvn_events_v5', JSON.stringify(state.events));
        
        closeModal('modal-event-form');
        const [y,m,d] = payload.date.split('-'); state.selected = { day: parseInt(d), month: parseInt(m), year: parseInt(y) }; state.viewMonth = parseInt(m); state.viewYear = parseInt(y);
        
        document.getElementById('form-add-event').reset();
        renderDayTab(); renderCalendar(); 
        
        // Buộc hệ thống đợi đồng bộ mây thành công
        await set(ref(db, `events/${state.user.authUid}/${id}`), payload);
        showToast("Đã lưu sự kiện đồng bộ!");
      } catch(err) {
        console.error("Lỗi khi lưu sự kiện:", err);
        showToast("Lưu thiết bị thành công nhưng lỗi Cloud!");
      }
    };

    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.btn-delete-ev');
      if (btn) {
        const evId = btn.dataset.id;
        const ownerId = btn.dataset.owner;
        if (!state.user || state.user.authUid !== ownerId) { showToast("Không có quyền xóa!"); return; }
        
        showConfirm("Xóa sự kiện?", "Bạn có chắc chắn muốn xóa sự kiện này không? Hành động này không thể hoàn tác.", () => {
          delete state.events[evId];
          localStorage.setItem('lvn_events_v5', JSON.stringify(state.events));
          renderDayTab(); renderCalendar(); showToast("Xóa thành công!");
          remove(ref(db, `events/${state.user.authUid}/${evId}`)).catch(err => console.error(err));
        });
      }
    });

    document.getElementById('btn-confirm-ok').onclick = () => {
      if (currentConfirmCb) currentConfirmCb();
      closeModal('modal-confirm');
    };

    // Mỗi ngày chọn ngẫu nhiên một câu; mở lại ứng dụng trong cùng ngày vẫn giữ nguyên câu đó.
    const gentleQuotes = [
      "Không cần vội vàng. Mỗi ngày đều có nhịp điệu và vẻ đẹp riêng của nó.",
      "Một khởi đầu nhỏ cũng đủ mở ra một ngày thật khác.",
      "Bình yên đôi khi chỉ là được sống chậm lại một chút.",
      "Hãy dịu dàng với chính mình, bạn cũng đang trên hành trình trưởng thành.",
      "Có những điều đẹp đẽ cần thời gian để nở hoa.",
      "Ngày hôm nay không cần hoàn hảo, chỉ cần là một ngày có ý nghĩa.",
      "Chậm một chút cũng không sao, miễn là bạn vẫn đang bước tiếp.",
      "Giữ lại trong lòng một khoảng trời trong trẻo cho những điều tốt lành.",
      "Niềm vui thường trú ngụ trong những điều rất đỗi bình thường.",
      "Mỗi buổi sáng là một cơ hội để bắt đầu bằng sự tử tế.",
      "Đừng quên dành cho mình một khoảng nghỉ giữa những bộn bề.",
      "Ánh sáng dịu dàng vẫn tìm được đường qua những ngày nhiều mây.",
      "Bạn không cần đi nhanh hơn ai cả; hãy đi theo nhịp của mình.",
      "Một lời cảm ơn nhỏ có thể làm ngày dài trở nên ấm áp.",
      "Hôm nay, hãy để tâm trí được nhẹ nhàng như một làn gió.",
      "Những điều giản dị đôi khi lại là điều đáng nhớ nhất.",
      "Cứ chăm chút cho hiện tại, tương lai sẽ dần thành hình.",
      "Không phải ngày nào cũng rực rỡ, nhưng ngày nào cũng có điều đáng quý.",
      "Hãy để sự bình tĩnh dẫn lối, từng việc một thôi.",
      "Một tách trà, một hơi thở sâu, và thêm một lần bắt đầu.",
      "Mong bạn gặp được những điều lành trong những khoảnh khắc rất nhỏ.",
      "Đôi khi, đủ đầy là biết trân trọng những gì đang ở bên mình.",
      "Ngày mới không hứa mọi thứ dễ dàng, nhưng luôn mang theo hy vọng.",
      "Bạn có thể bắt đầu lại, nhẹ nhàng và không cần lời giải thích.",
      "Một ngôi nhà ấm áp được tạo nên từ những điều nhỏ bé mỗi ngày.",
      "Hãy để những điều tử tế tìm thấy bạn, và cũng hãy trao đi điều tử tế.",
      "Không sao nếu hôm nay bạn chỉ làm được một chút. Một chút vẫn là tiến lên.",
      "Khi lòng đủ yên, những điều bình thường cũng trở nên thật đẹp.",
      "Mong bạn luôn có một nơi để trở về và một lý do để mỉm cười.",
      "Bước chậm không có nghĩa là đứng yên. Bạn vẫn đang đi đúng nhịp của mình."
    ];
    function getLocalDateKey() {
      const now = new Date();
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    }
    function getDailyQuoteIndex() {
      const todayKey = getLocalDateKey();
      const storageKey = 'lich_nha_daily_quote_v1';
      try {
        const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
        if (saved && saved.date === todayKey && Number.isInteger(saved.index) && saved.index >= 0 && saved.index < gentleQuotes.length) return saved.index;
        let nextIndex = Math.floor(Math.random() * gentleQuotes.length);
        if (saved && Number.isInteger(saved.index) && gentleQuotes.length > 1 && nextIndex === saved.index) nextIndex = (nextIndex + 1 + Math.floor(Math.random() * (gentleQuotes.length - 1))) % gentleQuotes.length;
        localStorage.setItem(storageKey, JSON.stringify({ date: todayKey, index: nextIndex }));
        return nextIndex;
      } catch (error) {
        return Math.floor(Math.random() * gentleQuotes.length);
      }
    }
    let quoteDayShown = '';
    function showDailyQuoteForCurrentDay() {
      const todayKey = getLocalDateKey();
      if (todayKey === quoteDayShown) return;
      const quoteText = document.getElementById('daily-quote-text');
      if (quoteText) quoteText.textContent = gentleQuotes[getDailyQuoteIndex()];
      quoteDayShown = todayKey;
    }
    showDailyQuoteForCurrentDay();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) showDailyQuoteForCurrentDay();
    });

    initFirebaseAuth();
    renderDayTab(); renderCalendar();
  
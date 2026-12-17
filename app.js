/* ==========================================================================
   OPENGRIP — STREAMER-FIRST SCROLLYTELLING & LIVE COMMUNITY ENGINE
   ========================================================================== */
(() => {
  'use strict';

  const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let STATE = null;
  let activeVgStep = 0;
  let activeDxrIdx = 0;
  let activeArenaKey = 'gp';
  let activeMarbleSkin = 'classic';
  let activeTierFilter = 'all';
  let activeSortKey = 'mmr';
  let ladderQuery = '';
  let showAllLadder = false;

  let activeF100Tab = 'roster';
  let founderQuery = '';

  let activeArchiveTab = 'notes';
  let dnTopic = 'all';
  let dnQuery = '';
  let showAllNotes = false;
  const expandedNoteIds = new Set();

  const ARENAS = {
    gp: {
      title:'Grand Prix', tag:'ONE CONTINUOUS COURSE', img:'/assets/arenas/grand_prix.jpg',
      alt:'The final descent through the Eclipse Void',
      desc:'Dive into the whirlpool, take the loop and dodge the swinging traps. Watch the cell camera near the finish. One prisoner gets a portal back into the pack.',
      cmds:['!play','!boost','!zap'],rule:'One boost per race',
    },
    lava: {
      title:'Collapse Royale', tag:'LAST MARBLE STANDING', img:'/assets/arenas/lava_royale.jpg',
      alt:'A crater surrounded by molten lava',
      desc:'The arena falls away under the field. Tornadoes launch marbles, ice steals traction and the reactor leaves radioactive ground. Stay on the last safe piece to win.',
      cmds:['!play','!landslide','!gust','!ice','!plume'],rule:'One hazard per viewer. Commands depend on the map.',
    },
    abyss: {
      title:'Abyssal Rift', tag:'DEEP-SEA SURVIVAL', img:'/assets/arenas/abyssal_rift.jpg',
      alt:'The submerged ruins of the Abyssal Rift',
      desc:'Hunters stalk small rivals. Foragers chain orbs, Surfers ride manta wakes and Junglers dive through the rim to ambush prey. Grow big enough to swallow the competition.',
      cmds:['!play','!manta','!mine','!feast'],rule:'One move per viewer per match',
    },
    tide: {
      title:'Midnight Tide', tag:'THE GETAWAY', img:'/assets/arenas/midnight_tide.jpg',
      alt:'The neon waterfront at twilight',
      desc:'Grab cash in the bank and lose the police in the city. The survivors split between the bridge and speedboats. Only the last marble free reaches the safe house.',
      cmds:['!play','!rush','!smoke'],rule:'One move in the first 15 seconds of each wanted level',
    },
  };

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function initials(name) {
    const s = String(name || '?').replace(/[^A-Za-z0-9]/g, '');
    return (s.slice(0, 2) || '?').toUpperCase();
  }

  function fmtShortDate(iso) {
    const p = String(iso || '').split('-');
    if (p.length !== 3) return iso || '';
    const m = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const idx = Math.max(0, Math.min(11, parseInt(p[1], 10) - 1));
    return `${m[idx]} ${p[2]}, ${p[0]}`;
  }

  function avatarHtml(player, sizeClass = '') {
    if (player && player.has_avatar && player.avatar_url) {
      return `<span class="avatar-circle ${sizeClass}"><img src="${esc(player.avatar_url)}" alt="${esc(player.name || player.username)} avatar" loading="lazy"></span>`;
    }
    const nm = (player && (player.name || player.username)) || '?';
    return `<span class="avatar-circle ${sizeClass}">${esc(initials(nm))}</span>`;
  }

  /* ========================================================================
     1. SCROLL CHOREOGRAPHY, PARALLAX, REVEALS & POINTER SHEEN
     ======================================================================== */
  function initMotionChoreography() {
    const progBar = document.getElementById('scroll-progress-bar');
    const parallaxEls = Array.from(document.querySelectorAll('[data-parallax]'));
    const railItems = Array.from(document.querySelectorAll('[data-rail-target]'));
    const sections = railItems
      .map((item) => ({ item, el: document.getElementById(item.getAttribute('data-rail-target')) }))
      .filter((x) => x.el);

    let rafQueued = false;
    function onScrollFrame() {
      rafQueued = false;
      const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const y = window.scrollY || window.pageYOffset || 0;
      const pct = Math.max(0, Math.min(100, (y / docH) * 100));
      if (progBar) progBar.style.width = `${pct.toFixed(2)}%`;

      // Active chapter rail sync
      const probeY = y + window.innerHeight * 0.34;
      let current = sections[0];
      for (const s of sections) {
        if (s.el.getBoundingClientRect().top + y <= probeY) current = s;
      }
      if (current) {
        if (!current.item.classList.contains('active') || !document.querySelector('.nav-link[aria-current]')) {
          railItems.forEach((it) => it.classList.toggle('active', it === current.item));
          document.querySelectorAll('.nav-link').forEach(link => {
            if (link.hash === current.item.hash) link.setAttribute('aria-current', 'location');
            else link.removeAttribute('aria-current');
          });
        }
      }

      // Subtle GPU parallax (disabled under prefers-reduced-motion)
      if (!REDUCED_MOTION) {
        const vh = window.innerHeight || 900;
        for (const el of parallaxEls) {
          const speed = parseFloat(el.getAttribute('data-parallax') || '0');
          const rect = el.getBoundingClientRect();
          if (rect.bottom < -120 || rect.top > vh + 120) continue;
          const centerDelta = (rect.top + rect.height * 0.5 - vh * 0.5) / vh;
          const shift = Math.max(-46, Math.min(46, centerDelta * speed * 140));
          el.style.transform = `translate3d(0, ${shift.toFixed(1)}px, 0)`;
        }
      }
    }

    window.addEventListener('scroll', () => {
      if (!rafQueued) {
        rafQueued = true;
        requestAnimationFrame(onScrollFrame);
      }
    }, { passive: true });
    onScrollFrame();

    // Editorial Reveal Observer (always failsafe-visible)
    const reveals = Array.from(document.querySelectorAll('.reveal-item'));
    if (REDUCED_MOTION || !('IntersectionObserver' in window)) {
      reveals.forEach((el) => el.classList.add('is-visible'));
    } else {
      const revObs = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revObs.unobserve(entry.target);
          }
        });
      }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });

      reveals.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.top < window.innerHeight * 0.96) {
          el.classList.add('is-visible');
        } else {
          revObs.observe(el);
        }
      });
    }

    // Sticky Scrollytelling 3-Act Observer for Vice Grip
    const vgSteps = Array.from(document.querySelectorAll('.story-step[data-vg-step]'));
    if (vgSteps.length && 'IntersectionObserver' in window) {
      const vgObs = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute('data-vg-step') || 0);
            setViceGripStep(idx);
          }
        });
      }, { rootMargin: '-34% 0px -48% 0px', threshold: 0.05 });
      vgSteps.forEach((step) => vgObs.observe(step));
    }

    // Pointer-tracked specular sheen on stage cards
    if (!REDUCED_MOTION) {
      document.querySelectorAll('.sheen-card').forEach((card) => {
        card.addEventListener('pointermove', (e) => {
          const rect = card.getBoundingClientRect();
          const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
          const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
          card.style.setProperty('--mx', `${x.toFixed(1)}%`);
          card.style.setProperty('--my', `${y.toFixed(1)}%`);
        });
      });
    }
  }

  function animateCounter(el, targetVal) {
    if (!el) return;
    const end = Number(targetVal || 0);
    if (REDUCED_MOTION || el.dataset.animatedTo === String(end)) {
      el.textContent = end.toLocaleString();
      el.dataset.animatedTo = String(end);
      return;
    }
    el.dataset.animatedTo = String(end);
    const start = Math.max(0, Math.round(end * 0.65));
    const t0 = performance.now();
    const dur = 680;
    function tick(now) {
      const p = Math.min(1, (now - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(start + (end - start) * eased).toLocaleString();
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  /* ========================================================================
     2. VICE GRIP — STICKY STAGE, ROADMAP, DXR 1.1 & FPS CHART
     ======================================================================== */
  function setViceGripStep(idx) {
    activeVgStep = Math.max(0, Math.min(2, Number(idx || 0)));
    document.querySelectorAll('.story-step[data-vg-step]').forEach((el) => {
      el.classList.toggle('active', Number(el.getAttribute('data-vg-step')) === activeVgStep);
    });
    document.querySelectorAll('[data-vg-tab]').forEach((btn) => {
      const on = Number(btn.getAttribute('data-vg-tab')) === activeVgStep;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    document.querySelectorAll('[data-vg-panel]').forEach((panel) => {
      const on = Number(panel.getAttribute('data-vg-panel')) === activeVgStep;
      panel.hidden = !on;
      panel.classList.toggle('active', on);
    });
  }

  function renderRoadmapStage(rm) {
    const list = document.getElementById('vg-roadmap-list');
    const pill = document.getElementById('vg-rm-pill');
    const chip = document.getElementById('vg-checks-chip');
    if (!list || !rm) return;

    const secs = Array.isArray(rm.sections) ? rm.sections : [];
    const verified = secs.filter(section => section.completed).length;
    const done = secs.reduce((sum, section) => sum + Number(section.done ?? 0), 0);
    const total = secs.reduce((sum, section) => sum + Number(section.total ?? 0), 0);
    if (pill) pill.textContent = total ? `${done} / ${total} checks` : 'Awaiting data';
    if (chip) chip.textContent = secs.length
      ? `${verified} of ${secs.length} native PC milestones verified`
      : 'Native PC milestones unavailable';

    // Show active milestones open first, then completed milestones cleanly collapsed
    const ordered = [
      ...secs.filter((s) => !s.completed),
      ...secs.filter((s) => s.completed),
    ];

    list.innerHTML = ordered.map((s, idx) => `
      <details class="rm-item" ${(!s.completed && idx === 0) ? 'open' : ''}>
        <summary>
          <span>${s.num}. ${esc(s.title)}</span>
          <span class="rm-badge ${s.completed ? 'done' : 'active'}">${s.completed ? `DONE ${s.done}/${s.total}` : `${s.done}/${s.total}`}</span>
        </summary>
        <ul class="rm-checks">
          ${(s.items || []).map((it) => `
            <li class="${it.done ? 'is-done' : ''}">
              <span class="rm-mark">${it.done ? '✓' : '·'}</span>
              <span>${esc(it.text)}</span>
            </li>
          `).join('')}
        </ul>
      </details>
    `).join('');
  }

  function renderDxrExplorer(groups) {
    const tabsEl = document.getElementById('dxr-tabs');
    const gridEl = document.getElementById('dxr-shader-grid');
    const sumEl = document.getElementById('dxr-group-summary');
    if (!tabsEl || !gridEl || !Array.isArray(groups) || !groups.length) return;

    tabsEl.innerHTML = groups.map((g, idx) => `
      <button type="button" role="tab" aria-selected="${idx === activeDxrIdx}" class="pill-btn ${idx === activeDxrIdx ? 'active' : ''}" data-dxr-idx="${idx}">
        ${esc(g.group)} (${g.shaders.length})
      </button>
    `).join('');

    const cur = groups[activeDxrIdx] || groups[0];
    if (sumEl) sumEl.textContent = `${cur.tag} · ${cur.summary}`;
    gridEl.innerHTML = cur.shaders.map((s) => `
      <div class="shader-tile">
        <div class="shader-name">${esc(s.name)}</div>
        <div class="shader-desc">${esc(s.desc)}</div>
      </div>
    `).join('');

    tabsEl.querySelectorAll('[data-dxr-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeDxrIdx = Number(btn.getAttribute('data-dxr-idx') || 0);
        renderDxrExplorer(groups);
      });
    });
  }

  function renderFpsChart(points) {
    const wrap = document.getElementById('fps-chart-wrap');
    const readEl = document.getElementById('fps-chart-readout');
    const sumEl = document.getElementById('fps-chart-summary');
    if (!wrap || !Array.isArray(points) || !points.length) return;

    const W = 560;
    const H = 225;
    const padL = 36;
    const padR = 16;
    const padT = 16;
    const padB = 28;
    const pw = W - padL - padR;
    const ph = H - padT - padB;

    const maxFps = Math.max(50, Math.ceil(Math.max(...points.map((p) => Math.max(p.peak || 0, p.avg || 0))) / 10) * 10);
    const xAt = (i) => padL + (points.length === 1 ? pw / 2 : (i / (points.length - 1)) * pw);
    const yAt = (v) => padT + ph - (Math.max(0, v) / maxFps) * ph;

    const pathFor = (key) => points.map((p, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yAt(p[key] || 0).toFixed(1)}`).join(' ');

    const grid = [0, 15, 30, 45].filter((v) => v <= maxFps).map((v) => `
      <line x1="${padL}" y1="${yAt(v).toFixed(1)}" x2="${W - padR}" y2="${yAt(v).toFixed(1)}" stroke="rgba(148,163,184,0.14)" stroke-width="1" />
      <text x="${padL - 8}" y="${(yAt(v) + 4).toFixed(1)}" text-anchor="end" fill="rgba(148,163,184,0.7)" font-family="JetBrains Mono, monospace" font-size="9.5">${v}</text>
    `).join('');

    const ptsHtml = points.map((p, i) => {
      const cx = xAt(i).toFixed(1);
      const showLbl = i === 0 || i === points.length - 1 || i % 3 === 0;
      return `
        <g data-pt-idx="${i}" style="cursor:pointer">
          <rect x="${(xAt(i) - pw / Math.max(2, points.length * 2)).toFixed(1)}" y="${padT}" width="${(pw / Math.max(1, points.length)).toFixed(1)}" height="${ph}" fill="transparent" />
          <circle cx="${cx}" cy="${yAt(p.peak).toFixed(1)}" r="3" fill="#38bdf8" />
          <circle cx="${cx}" cy="${yAt(p.avg).toFixed(1)}" r="4" fill="#e879f9" stroke="#0b0d17" stroke-width="1.5" />
          <circle cx="${cx}" cy="${yAt(p.low1).toFixed(1)}" r="3" fill="#f5c451" />
          ${showLbl ? `<text x="${cx}" y="${H - 8}" text-anchor="middle" fill="rgba(148,163,184,0.72)" font-family="JetBrains Mono, monospace" font-size="9">${esc(p.label)}</text>` : ''}
        </g>
      `;
    }).join('');

    wrap.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" width="100%" height="225" role="img" aria-label="Post-Step-6 native FPS progression">
        ${grid}
        <path d="${pathFor('peak')}" fill="none" stroke="#38bdf8" stroke-width="1.8" stroke-dasharray="5 4" />
        <path d="${pathFor('avg')}" fill="none" stroke="#e879f9" stroke-width="2.8" />
        <path d="${pathFor('low1')}" fill="none" stroke="#f5c451" stroke-width="1.8" />
        ${ptsHtml}
      </svg>
    `;

    const last = points[points.length - 1];
    if (sumEl) sumEl.textContent = `${last.label}: ${last.avg} AVG · ${last.peak} PEAK · ${last.low1} 1% LOW`;

    wrap.querySelectorAll('[data-pt-idx]').forEach((g) => {
      const show = () => {
        const pt = points[Number(g.getAttribute('data-pt-idx'))];
        if (pt && readEl) {
          readEl.innerHTML = `
            <span><strong>${esc(pt.label)}</strong> · 100% HW DXR 1.1</span>
            <span class="tabular" style="color:var(--cyan)">${pt.avg} AVG · ${pt.peak} PEAK · ${pt.low1} 1% LOW</span>
          `;
        }
      };
      g.addEventListener('mouseenter', show);
      g.addEventListener('click', show);
    });
  }

  /* ========================================================================
     3. MARBLES 60FPS 3D FORGE CANVAS, 4 ARENAS & UNIFIED SR LADDER
     ======================================================================== */
  let forgeTrigger = { boost: 0, zap: 0 };

  function initMarbleForgeCanvas() {
    const canvas = document.getElementById('marble-forge-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let W = 600;
    let H = 360;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const emblemImg = new Image();
    emblemImg.src = '/assets/emblem.png';

    const sparks = [];
    const trail = [];
    let angle = 0;

    function resize() {
      const rect = canvas.parentElement.getBoundingClientRect();
      W = Math.max(260, Math.round(rect.width));
      H = Math.max(260, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function spawnBurst(cx, cy, count, palette) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 1.6 + Math.random() * 5.2;
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: 1,
          r: 1.5 + Math.random() * 2.8,
          col: palette[i % palette.length],
        });
      }
    }

    canvas.addEventListener('click', () => {
      forgeTrigger.boost = 1;
    });

    resize();
    window.addEventListener('resize', resize);

    const lab=canvas.closest('details');
    let scheduled=false;
    lab.resume=()=>{if(!scheduled)drawFrame()};
    function drawFrame() {
      scheduled=false;
      if(!lab.open)return;
      ctx.clearRect(0, 0, W, H);

      const speedMul = 1 + forgeTrigger.boost * 2.6;
      angle += (REDUCED_MOTION ? 0.004 : 0.022) * speedMul;
      forgeTrigger.boost = Math.max(0, forgeTrigger.boost - 0.024);
      forgeTrigger.zap = Math.max(0, forgeTrigger.zap - 0.035);

      const cx = W * 0.5 + Math.cos(angle * 0.85) * (W * 0.24);
      const cy = H * 0.52 + Math.sin(angle * 1.7) * (H * 0.16);
      const R = Math.min(W, H) * 0.135;

      // Subtle architectural arena track rings
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.10)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(W * 0.5, H * 0.52, W * 0.34, H * 0.28, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(W * 0.5, H * 0.52, W * 0.22, H * 0.17, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Update motion trail
      trail.push({ x: cx, y: cy });
      const maxTrail = activeMarbleSkin === 'gold-trail' || forgeTrigger.boost > 0.1 ? 34 : 20;
      while (trail.length > maxTrail) trail.shift();

      for (let i = 1; i < trail.length; i++) {
        const t = i / trail.length;
        ctx.beginPath();
        ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
        ctx.lineTo(trail[i].x, trail[i].y);
        if (activeMarbleSkin === 'gold-trail') {
          ctx.strokeStyle = `rgba(249, 168, 37, ${(t * 0.82).toFixed(3)})`;
          ctx.lineWidth = R * 0.72 * t;
        } else if (forgeTrigger.boost > 0.05) {
          ctx.strokeStyle = `rgba(232, 121, 249, ${(t * 0.8).toFixed(3)})`;
          ctx.lineWidth = R * 0.64 * t;
        } else {
          ctx.strokeStyle = `rgba(56, 189, 248, ${(t * 0.5).toFixed(3)})`;
          ctx.lineWidth = R * 0.45 * t;
        }
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      // Emit ambient embers on Gold Trail or Boost
      if (!REDUCED_MOTION && (activeMarbleSkin === 'gold-trail' || forgeTrigger.boost > 0.25)) {
        if (Math.random() < 0.65) {
          spawnBurst(cx, cy, 2, activeMarbleSkin === 'gold-trail' ? ['#f5c451', '#f97316', '#fde047'] : ['#e879f9', '#38bdf8']);
        }
      }

      // Lightning zap arcs when !zap fires
      if (forgeTrigger.zap > 0.05) {
        ctx.save();
        ctx.strokeStyle = `rgba(56, 189, 248, ${forgeTrigger.zap.toFixed(2)})`;
        ctx.lineWidth = 2.2;
        for (let b = 0; b < 4; b++) {
          ctx.beginPath();
          let lx = cx;
          let ly = cy;
          ctx.moveTo(lx, ly);
          for (let seg = 0; seg < 5; seg++) {
            const a = (b * Math.PI * 0.5) + angle + (Math.random() - 0.5) * 0.7;
            lx += Math.cos(a) * (R * 0.85);
            ly += Math.sin(a) * (R * 0.85);
            ctx.lineTo(lx, ly);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      // Render Sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.96;
        s.vy *= 0.96;
        s.life -= 0.032;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = s.life;
        ctx.fillStyle = s.col;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * s.life, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Ground soft shadow
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + R * 1.05, R * 0.9, R * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 3D Glass Marble Sphere
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.clip();

      const baseGrad = ctx.createRadialGradient(cx - R * 0.32, cy - R * 0.34, R * 0.1, cx, cy, R);
      if (activeMarbleSkin === 'gold-trail') {
        baseGrad.addColorStop(0, '#fef08a');
        baseGrad.addColorStop(0.45, '#f59e0b');
        baseGrad.addColorStop(1, '#451a03');
      } else if (activeMarbleSkin === 'sub-pfp') {
        baseGrad.addColorStop(0, '#f0abfc');
        baseGrad.addColorStop(0.5, '#7e22ce');
        baseGrad.addColorStop(1, '#1e1b4b');
      } else {
        baseGrad.addColorStop(0, '#bae6fd');
        baseGrad.addColorStop(0.48, '#0284c7');
        baseGrad.addColorStop(1, '#0f172a');
      }
      ctx.fillStyle = baseGrad;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);

      // Wrapped Emblem PFP texture on 175-Sub PFP mode
      if (activeMarbleSkin === 'sub-pfp' && emblemImg.complete && emblemImg.naturalWidth > 0) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle * 0.5);
        ctx.globalAlpha = 0.88;
        ctx.drawImage(emblemImg, -R * 0.78, -R * 0.78, R * 1.56, R * 1.56);
        ctx.restore();
      }

      // Glossy glass specular crescent
      const spec = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.38, R * 0.04, cx - R * 0.25, cy - R * 0.28, R * 0.55);
      spec.addColorStop(0, 'rgba(255,255,255,0.88)');
      spec.addColorStop(0.55, 'rgba(255,255,255,0.14)');
      spec.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = spec;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
      ctx.restore();

      // Crisp rim light ring
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.strokeStyle = activeMarbleSkin === 'gold-trail'
        ? 'rgba(253, 224, 71, 0.72)'
        : 'rgba(186, 230, 253, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      if (!REDUCED_MOTION) {scheduled=true;requestAnimationFrame(drawFrame);}
    }

    drawFrame();
  }

  const reelCuts = {
    gp:[[0,'Tunnel run'],[6,'The whirlpool'],[13,'Vertical loop'],[19,'Prison break'],[26,'Final gate']],
    lava:[[0,'Tornadoes'],[4,'The fan'],[8,'Frost'],[12,'Eruption'],[16,'Reactor'],[20,'Deep water']],
    abyss:[[0,'Orb chain'],[4,'Void dive'],[7,'Manta wake'],[15,'The hunt'],[18,'Closing circle']],
    tide:[[0,'Bank heist'],[4,'City pursuit'],[9,'The split'],[15,'Offshore'],[20,'Safe house']]
  };
  let arenaReel;
  function initReels(){
    const video=document.querySelector('#game-film'), rail=document.querySelector('#game-cuts');
    let current='', cuts=[], visible=false, paused=REDUCED_MOTION, switching=false;
    const stamp=t=>'0:'+String(t).padStart(2,'0');
    let pendingTime=null,request=null,objectURL=null;
    function start(){
      if(!video.hasAttribute('src')){
        if(request)return;
        const url='/assets/reels/'+current+'.mp4';
        // A static server can ignore byte ranges. A local media blob keeps
        // chapter seeks available regardless of the host's range support.
        const task=request=new AbortController();
        fetch(url,{signal:task.signal}).then(res=>{
          if(!res.ok)throw Error('Missing clip');
          return res.blob();
        }).then(blob=>{
          if(request!==task)return;
          request=null;
          objectURL=URL.createObjectURL(blob);
          video.src=objectURL;
          start();
        }).catch(()=>{
          if(request!==task)return;
          request=null;video.src=url;start();
        });
        return;
      }
      if(visible&&!document.hidden&&!paused)video.play().catch(()=>{});
    }
    function mark(){
      let i=0;
      while(i+1<cuts.length&&video.currentTime>=cuts[i+1][0])i++;
      for(const [j,b] of Array.from(rail.children).entries()){
        if(i===j)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current');
      }
    }
    video.addEventListener('timeupdate',mark);
    video.addEventListener('play',()=>{paused=false});
    video.addEventListener('pause',()=>{if(!switching&&visible&&!document.hidden&&!video.ended)paused=true});
    video.addEventListener('loadedmetadata',()=>{switching=false;if(pendingTime!==null){video.currentTime=pendingTime;pendingTime=null}mark()});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)video.pause();else if(visible) start()});
    new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting&&entry.intersectionRatio>=.22;
      if(visible) start();else video.pause();
    },{threshold:[0,.22]}).observe(video);
    rail.addEventListener('click',ev=>{
      const b=ev.target.closest('button');if(!b)return;
      paused=false;
      const t=Number(b.dataset.sec);
      if(video.readyState>=1)video.currentTime=t;else pendingTime=t;
      start();mark();
    });
    const tabs=Array.from(document.querySelectorAll('[data-arena]'));
    tabs.forEach((b,i)=>b.addEventListener('keydown',ev=>{
      const dir={ArrowLeft:-1,ArrowRight:1,Home:-i,End:tabs.length-1-i}[ev.key];
      if(dir===undefined)return;ev.preventDefault();
      const next=tabs[(i+tabs.length+dir)%tabs.length];next.focus();next.click();
    }));
    arenaReel=key=>{
      if(current===key)return;
      switching=true;pendingTime=null;
      request?.abort();request=null;
      if(objectURL){URL.revokeObjectURL(objectURL);objectURL=null;}
      current=key;cuts=reelCuts[key];
      const stage=document.querySelector('.reel-stage');
      stage.dataset.game=key;
      video.pause();video.removeAttribute('src');
      video.poster='/assets/reels/'+key+'.jpg';
      video.setAttribute('aria-label',ARENAS[key].title+' gameplay highlights');
      video.load();
      rail.innerHTML=cuts.map(([sec,label])=>`<button type="button" data-sec="${sec}"><small>${stamp(sec)}</small>${label}</button>`).join('');
      mark();
      if(visible)start();
    };
  }


  function renderArenaView(key) {
    activeArenaKey = ARENAS[key] ? key : 'gp';
    const a = ARENAS[activeArenaKey];
    document.querySelectorAll('[data-arena]').forEach((btn) => {
      const on = btn.getAttribute('data-arena') === activeArenaKey;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    arenaReel(activeArenaKey);
    const tag = document.getElementById('arena-tag');
    const title = document.getElementById('arena-title');
    const desc = document.getElementById('arena-desc');
    const cmds = document.getElementById('arena-cmds');

    if (tag) tag.textContent = a.tag;
    if (title) title.textContent = a.title;
    document.getElementById('arena-rule').textContent = a.rule;
    const card = document.querySelector('.arena-preview-card');
    if (card && !REDUCED_MOTION) card.animate?.([{opacity:.56,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:240});
    if (desc) desc.textContent = a.desc;
    if (cmds) {
      cmds.innerHTML = a.cmds.map((c) => `<span class="cmd-pill">${esc(c)}</span>`).join('');
    }
  }

  function renderPodiumAndLadder(ladder) {
    if (!ladder || !Array.isArray(ladder.players)) return;
    const players = ladder.players;

    // Top 3 Podium
    const podEl = document.getElementById('podium-grid');
    if (podEl) {
      const top3 = players.filter(p=>p.qualified&&p.rank<=3);
      const rules=document.getElementById('tier-guide');
      if(rules)rules.innerHTML=(ladder.tiers||[]).map(t=>'<span><b>'+esc(t.name)+'</b>'+Number(t.sr).toLocaleString()+' SR · '+Number(t.coins)+' coins</span>').join('');
      podEl.innerHTML = top3.map((p, idx) => `
        <button type="button" class="podium-card rank-${p.rank}" data-open-player="${esc(p.name)}">
          ${avatarHtml(p)}
          <div>
            <div class="podium-rank">RANK #${p.rank} · ${esc(p.division)}</div>
            <div class="podium-name">${esc(p.name)}</div>
            <div class="podium-meta">${p.wins}W · ${p.podiums} Podiums · ${p.win_pct}% Win</div>
          </div>
          <div class="podium-sr tabular">${p.mmr}<span>SR</span></div>
        </button>
      `).join('');
    }

    // Filter + Sort Table
    const q = ladderQuery.trim().toLowerCase();
    const filtered = players.filter((p) => {
      if (activeTierFilter === 'top10' && !p.top10_badge) return false;
      if (activeTierFilter === 'founders' && !(p.founder_rank > 0)) return false;
      if (['BRZ','SILV','GOLD','PLAT','DIA','MAST','GM','CHAMP','UNR'].includes(activeTierFilter) && p.tier !== activeTierFilter) return false;
      if (q && !p.name.toLowerCase().includes(q) && !String(p.division).toLowerCase().includes(q)) return false;
      return true;
    });

    const sorted = filtered.slice().sort((a, b) => {
      if (activeSortKey === 'mmr') return (a.rank??Infinity) - (b.rank??Infinity);
      return (b[activeSortKey] || 0) - (a[activeSortKey] || 0) || (a.rank??Infinity) - (b.rank??Infinity);
    });

    const isFiltered = q.length > 0 || activeTierFilter !== 'all';
    const visible = (showAllLadder || isFiltered) ? sorted : sorted.slice(0, 15);

    const tbody = document.getElementById('ladder-tbody');
    if (tbody) {
      if (!visible.length) {
        tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;color:var(--ink-muted);padding:28px">No players matched that filter.</td></tr>`;
      } else {
        tbody.innerHTML = visible.map((p) => `
          <tr class="ladder-row" data-open-player="${esc(p.name)}">
            <td class="tabular" style="color:var(--ink-muted);font-weight:700">${p.qualified?'#'+p.rank:'—'}</td>
            <td>
              <div class="player-cell">
                ${avatarHtml(p)}
                <div>
                  <span class="player-name">${esc(p.name)}</span>
                  <span class="player-tags">
                    ${p.founder_rank > 0 ? `<span class="mini-tag founder">F#${p.founder_rank}</span>` : ''}
                    ${p.top10_badge ? `<span class="mini-tag top10">TOP 10</span>` : ''}
                  </span>
                </div>
              </div>
            </td>
            <td><span class="div-pill ${esc(p.tier)}">${esc(p.division)}</span></td>
            <td class="num" style="font-weight:800;color:var(--ink)">${p.mmr}</td>
            <td class="num">${p.races}</td>
            <td class="num">${p.wins}</td>
            <td class="num">${p.podiums}</td>
            <td class="num">${p.kos}</td>
            <td class="num" style="color:var(--gold)">${Number(p.coins || 0).toLocaleString()}</td>
          </tr>
        `).join('');
      }
    }

    const cntEl = document.getElementById('ladder-count-txt');
    const toggleBtn = document.getElementById('toggle-all-ladder-btn');
    if (cntEl) cntEl.textContent = `Showing ${visible.length} of ${sorted.length} competitors`;
    if (toggleBtn) {
      if (isFiltered || sorted.length <= 15) {
        toggleBtn.style.display = 'none';
      } else {
        toggleBtn.style.display = 'inline-flex';
        toggleBtn.textContent = showAllLadder ? 'Show Top 15' : `Show Full Roster (${sorted.length})`;
      }
    }
  }

  function openPlayerDrawer(playerName) {
    if (!STATE || !STATE.ladder) return;
    const p = (STATE.ladder.players || []).find((x) => x.name === playerName);
    if (!p) return;

    const drawer = document.getElementById('player-drawer');
    const av = document.getElementById('drawer-avatar');
    const nm = document.getElementById('drawer-name');
    const bdg = document.getElementById('drawer-badges');
    const body = document.getElementById('drawer-body');
    if (!drawer || !body) return;

    if (av) {
      av.innerHTML = (p.has_avatar && p.avatar_url)
        ? `<img src="${esc(p.avatar_url)}" alt="${esc(p.name)} avatar">`
        : esc(initials(p.name));
    }
    if (nm) nm.textContent = p.name;
    if (bdg) {
      bdg.innerHTML = `
        <span class="div-pill ${esc(p.tier)}">${p.qualified?'Rank #'+p.rank+' · ':''}${esc(p.division)}</span>
        ${p.founder_rank > 0 ? `<span class="mini-tag founder">FOUNDER #${p.founder_rank}</span>` : ''}
        ${p.top10_badge ? `<span class="mini-tag top10">TOP 10</span>` : ''}
      `;
    }

    const starts = Math.max(0,Number(p.races)||0);
    const xp = starts*20, next = 5-starts%5;
    const achievements = [
      [p.wins>=1,'First win'],[p.wins>=10,'Ten wins'],[p.podiums>=3,'Podium regular'],
      [p.kos>=10,'Knockout artist'],[p.kos>=50,'Heavy hitter'],[starts>=50,'Fifty starts'],
      [starts>=100,'Century club'],[p.royale_games>0&&p.abyssal_games>0&&p.gp_games>0&&p.tide_games>0,'All four arenas']
    ].filter(row=>row[0]).map(row=>row[1]);
    const gameNames={neon_grand_prix:'Grand Prix',eclipse_crucible:'Collapse Royale',abyssal_maw:'Abyssal Rift',midnight_tide:'Midnight Tide'};
    const log=(p.recent_matches||[]).slice(-6).reverse();
    const recap=log.length ? '<div class="meta-k">RECENT RESULTS</div><div class="career-log">'+log.map(row=>
      '<div><strong>#'+Number(row.rank)+'</strong><span>'+esc(gameNames[row.track]||'Arcade')+' · '+Number(row.field)+' players</span><b>'+ (row.delta>0?'+':'')+Number(row.delta)+' SR</b></div>').join('')+'</div>':'';
    const milestones=achievements.length?achievements.map(t=>'<span>'+esc(t)+'</span>').join(''):'<small>First milestone · Win a round or make three podiums</small>';
    body.innerHTML = `
      <section class="player-career">
        <div class="career-title"><b>Level ${1+Math.floor(xp/100)}</b><span>${xp.toLocaleString()} XP</span></div>
        <div class="career-meter"><i style="width:${xp%100}%"></i></div>
        <small>${next} more ${next===1?'match':'matches'} to level up · 20 XP per completed round</small>
        <div class="career-awards">${milestones}</div>
      </section>
      <div class="drawer-stat-grid">
        <div class="drawer-stat-box"><div class="meta-k">SEASONAL SR</div><div class="drawer-stat-val tabular">${p.mmr}</div></div>
        <div class="drawer-stat-box"><div class="meta-k">PEAK SR</div><div class="drawer-stat-val tabular">${p.peak_sr??'—'}</div></div>
        <div class="drawer-stat-box"><div class="meta-k">BEST RANK</div><div class="drawer-stat-val tabular">${p.best_rank?'#'+p.best_rank:'—'}</div></div>
        <div class="drawer-stat-box"><div class="meta-k">TIER COINS THIS MONTH</div><div class="drawer-stat-val tabular">${p.monthly_bonus??'—'}</div></div>
        <div class="drawer-stat-box"><div class="meta-k">GRIP COINS</div><div class="drawer-stat-val tabular" style="color:var(--gold)">${Number(p.coins || 0).toLocaleString()}</div></div>
        <div class="drawer-stat-box"><div class="meta-k">WINS / RATE</div><div class="drawer-stat-val tabular">${p.wins} (${p.win_pct}%)</div></div>
        <div class="drawer-stat-box"><div class="meta-k">PODIUMS / RATE</div><div class="drawer-stat-val tabular">${p.podiums} (${p.podium_pct}%)</div></div>
        <div class="drawer-stat-box"><div class="meta-k">TOTAL MATCHES</div><div class="drawer-stat-val tabular">${p.races}</div></div>
        <div class="drawer-stat-box"><div class="meta-k">ARENA KOS</div><div class="drawer-stat-val tabular">${p.kos}</div></div>
      </div>

      <div class="meta-k" style="margin-bottom:10px">MATCHES BY ARENA</div>
      <div class="drawer-stat-grid">
        <div class="drawer-stat-box"><div class="meta-k">${p.tide_games == null ? 'GP + TIDE' : 'GRAND PRIX'}</div><div class="drawer-stat-val tabular">${p.gp_games}</div></div>
        <div class="drawer-stat-box"><div class="meta-k">COLLAPSE ROYALE</div><div class="drawer-stat-val tabular">${p.royale_games}</div></div>
        <div class="drawer-stat-box"><div class="meta-k">ABYSSAL RIFT</div><div class="drawer-stat-val tabular">${p.abyssal_games}</div></div>
        ${p.tide_games != null ? `<div class="drawer-stat-box"><div class="meta-k">MIDNIGHT TIDE</div><div class="drawer-stat-val tabular">${Number(p.tide_games)}</div></div>` : ''}
        <div class="drawer-stat-box"><div class="meta-k">LAST SR DELTA</div><div class="drawer-stat-val tabular" style="color:${p.last_delta >= 0 ? 'var(--emerald)' : 'var(--flame)'}">${p.last_delta >= 0 ? '+' : ''}${p.last_delta}</div></div>
      </div>
      ${recap}
    `;

    drawer.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  /* ========================================================================
     4. FOUNDING 100 MONUMENT, WAITLIST & TOP SUPPORTERS
     ======================================================================== */
  function renderFounding100(sc, goals) {
    if (!sc) return;

    const claimedEl = document.getElementById('f100-claimed');
    const waitEl = document.getElementById('f100-waitlist');
    const pfpEl = document.getElementById('f100-pfp-goal');
    if (claimedEl) claimedEl.textContent = `${sc.founding_count || 100} / 100`;
    if (waitEl) waitEl.textContent = String(sc.waitlist_count ?? 0);
    if (pfpEl && goals) pfpEl.textContent = `${goals.subscribers} / ${goals.sub_goal}`;

    const q = founderQuery.trim().toLowerCase();
    const fGrid = document.getElementById('founders-grid');
    if (fGrid) {
      const list = (sc.founders || []).filter((f) => !q || String(f.username || '').toLowerCase().includes(q) || String(f.rank).includes(q));
      if (!list.length) {
        fGrid.innerHTML = `<div style="grid-column:1/-1;color:var(--ink-muted);padding:18px">No Founding member matched "${esc(founderQuery)}".</div>`;
      } else {
        fGrid.innerHTML = list.map((f) => `
          <div class="founder-tile ${f.rank <= 10 ? 'elite' : ''}">
            <span class="founder-rank">#${String(f.rank).padStart(3, '0')}</span>
            ${avatarHtml(f)}
            <span class="founder-name">${esc(f.username)}</span>
          </div>
        `).join('');
      }
    }

    const wGrid = document.getElementById('waitlist-grid');
    if (wGrid) {
      const wList = sc.waitlist_preview || [];
      if (!wList.length) {
        wGrid.innerHTML = `<div style="grid-column:1/-1;color:var(--ink-muted)">Waitlist queue is open for new subscribers.</div>`;
      } else {
        wGrid.innerHTML = wList.map((w) => `
          <div class="founder-tile ${w.returning_founder ? 'elite' : ''}">
            <span class="founder-rank">#${w.spot}</span>
            <span class="founder-name">${esc(w.username)}</span>
            ${w.returning_founder ? `<span class="mini-tag founder">PRIORITY</span>` : ''}
          </div>
        `).join('');
      }
    }

    const gList = document.getElementById('top-gifters-list');
    if (gList) {
      gList.innerHTML = (sc.top_gifters || []).map((g, i) => `
        <li>
          <span><strong class="tabular" style="color:var(--gold);margin-right:10px">#${i + 1}</strong>${esc(g.username)}</span>
          <span class="tabular" style="color:var(--ink-soft)">${g.gifts} Gifted</span>
        </li>
      `).join('');
    }

    const rList = document.getElementById('top-ranters-list');
    if (rList) {
      rList.innerHTML = (sc.top_ranters || []).map((r, i) => `
        <li>
          <span><strong class="tabular" style="color:var(--gold);margin-right:10px">#${i + 1}</strong>${esc(r.username)}</span>
          <span class="tabular" style="color:var(--emerald)">Supporter</span>
        </li>
      `).join('');
    }
  }

  /* ========================================================================
     5. FULL SELF-HOSTED ENGINEERING ARCHIVE DRAWER (66 DEV NOTES, ZERO RENTRY)
     ======================================================================== */
  const libraryRoutes = {notes:'dev-notes',eras:'history',arch:'architecture',credits:'credits',reference:'reference'};
  function showProjectRoute() {
    const key = Object.keys(libraryRoutes).find(k => '#' + libraryRoutes[k] === location.hash);
    if (!key) return;
    setArchiveTab(key);
    document.getElementById('dev-notes').scrollIntoView({block:'start'});
  }
  function openProjectLibrary(key = 'notes') {
    if (location.hash === '#' + libraryRoutes[key]) showProjectRoute();
    else location.hash = libraryRoutes[key];
  }
  window.addEventListener('hashchange', showProjectRoute);

  function closeAllDrawers() {
    const p = document.getElementById('player-drawer');

    if (p) p.hidden = true;

    document.body.style.overflow = '';
  }

  function setArchiveTab(tabKey) {
    activeArchiveTab = tabKey;
    document.querySelectorAll('[data-hub-tab]').forEach((btn) => {
      const on = btn.getAttribute('data-hub-tab') === tabKey;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    Object.keys(libraryRoutes).forEach((k) => {
      const pane = document.getElementById(`hub-pane-${k}`);
      if (pane) pane.hidden = k !== tabKey;
    });
  }

  function renderEngineeringArchive(eng) {
    if (!eng) return;
    const totalN = Number(eng.notes_count || (eng.notes || []).length || 0);
    const cntBtn = document.getElementById('archive-total-count');
    if (cntBtn) cntBtn.textContent = String(totalN);
    const tabBtn = document.getElementById('hub-tab-notes-btn');
    if (tabBtn && totalN > 0) tabBtn.textContent = `Dev notes (${totalN})`;

    // 3 Latest Notes Preview Strip on the main page (zero bloat!)
    const prevEl = document.getElementById('latest-notes-preview');
    if (prevEl && Array.isArray(eng.notes)) {
      prevEl.innerHTML = eng.notes.slice(0, 3).map((n) => `
        <button type="button" class="mini-note-card" data-open-archive-note="${esc(n.id)}">
          <div class="mini-note-meta">
            <span>${esc(fmtShortDate(n.date))}</span>
            <span>${esc(n.topic_label)}</span>
          </div>
          <div class="mini-note-title">${esc(edition(n).title)}</div>
          ${(n.chips && n.chips[0]) ? `<span class="mini-note-chip">${esc(n.chips[0])}</span>` : ''}
        </button>
      `).join('');
    }

    renderDevNotesList(eng.notes || []);

    const subGrid = document.getElementById('subsys-grid');
    if (subGrid && Array.isArray(eng.subsystems)) {
      subGrid.innerHTML = eng.subsystems.map((s) => `
        <div class="subsys-card">
          <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;margin-bottom:8px">
            <strong>${esc(s.layer)} · ${esc(s.name)}</strong>
            <span class="rm-badge ${s.state_key === 'done' ? 'done' : 'active'}">${esc(s.status)}</span>
          </div>
          <div class="metric-chip" style="display:inline-block;margin-bottom:10px">${esc(s.gain)}</div>
          <p style="margin:0 0 8px;font-size:0.86rem;color:var(--ink-soft)"><strong style="color:var(--ink)">Verified:</strong> ${esc(s.done)}</p>
          <p style="margin:0;font-size:0.82rem;color:var(--ink-muted)"><strong style="color:var(--ink-soft)">Next:</strong> ${esc(s.left)}</p>
        </div>
      `).join('');
    }

    const erasEl = document.getElementById('eras-list');
    if (erasEl && Array.isArray(eng.eras)) {
      erasEl.innerHTML = eng.eras.slice().reverse().map((e) => `
        <div class="era-row">
          <div>
            <div class="note-date" style="color:var(--cyan)">${esc(e.era)}</div>
            <div class="meta-k" style="margin-top:2px">${esc(e.dates)}</div>
          </div>
          <div>
            <strong style="display:block;margin-bottom:4px;font-family:var(--font-display)">${esc(e.title)}</strong>
            <span style="font-size:0.86rem;color:var(--ink-soft)">${esc(e.detail)}</span>
          </div>
          <span class="metric-chip">${esc(e.metric)}</span>
        </div>
      `).join('');
    }

    const diffTb = document.getElementById('d3d12-diff-tbody');
    if (diffTb && Array.isArray(eng.d3d12_diff)) {
      diffTb.innerHTML = eng.d3d12_diff.map((r) => `
        <tr>
          <td><strong>${esc(r.area)}</strong></td>
          <td style="color:var(--ink)">${esc(r.pc)}</td>
          <td style="color:var(--ink-soft)">${esc(r.console)}</td>
        </tr>
      `).join('');
    }

    const umaTb = document.getElementById('uma-map-tbody');
    if (umaTb && Array.isArray(eng.uma_classes)) {
      umaTb.innerHTML = eng.uma_classes.map((r) => `
        <tr>
          <td><strong>${esc(r.region)}</strong></td>
          <td class="tabular" style="font-size:0.8rem;color:var(--gold)">${esc(r.flags)}</td>
          <td style="color:var(--ink)">${esc(r.pc_target)}</td>
        </tr>
      `).join('');
    }

  }

  // The team roster is editorial content and independent of the live feed.
  async function renderTeam() {
    const cGrid = document.getElementById('contrib-grid');
    if (!cGrid) return;
    let contributors;
    try {
      const res = await fetch('/data/team.json', {cache:'no-store'});
      if (!res.ok) throw new Error('Team unavailable');
      contributors = await res.json();
    } catch {
      cGrid.textContent = 'Team list unavailable. Please refresh to try again.';
      return;
    }
    if (cGrid && Array.isArray(contributors)) {
      cGrid.innerHTML = contributors.map((c) => `
        <div class="contrib-card">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px">
            <strong style="font-family:var(--font-display);color:var(--cyan)">${esc(c.handle)}</strong>
            <span class="mini-tag top10">${esc(c.role)}</span>
          </div>
          <p style="margin:0;font-size:0.86rem;color:var(--ink-soft)">${esc(c.work)}</p>
        </div>
      `).join('');
    }
  }

  const noteCopy = new Map([
 [
  "Milestones 4 & 5 Verified Complete (26/40 Checks), Command-List Wrapper Removed, Dirty Slice 2 Batching & Boat/Water Transition Restored",
  [
   "milestones",
   "Why the boat finally floated",
   "The waves looked right, but the boat sat too low. Once the physics system got the water height again, the boat stayed afloat through the scene change.",
   "The GPU generates the ocean surface. Restoring the readback gave CPU buoyancy calculations access to that result. The same build also recorded rendering commands directly through DirectX 12 and batched changes to a separate memory region called Slice 2."
  ]
 ],
 [
  "Milestones 1-3 Verified Complete (13/13 Checks): Unified 100 MiB Slice 4 GPU Resource, Zero Legacy Mirror Copies & Prepare-Once Texture Streaming",
  [
   "memory",
   "One home for 100 MiB of graphics data",
   "The game kept extra copies of the same data and spent time checking which one was current. We put that region in one place on the graphics card.",
   "Slice 4 now uses a single GPU resource. CPU writers report the ranges they changed, leaving GPU-written data intact. The team also moved texture preparation out of the repeated upload path."
  ]
 ],
 [
  "Direct PC Draw Bypass Live (0 Crashes), Command-List Cut 10,500 -> 21 Calls & Sub-10ms CPU Prep",
  [
   "milestones",
   "A shorter route from the game to the GPU",
   "Hundreds of drawing instructions per frame could finally go straight to Windows. The processor spent less time preparing the scene.",
   "The direct draw path records into ID3D12GraphicsCommandList7. The tracked command-list calls fell from 10,500 to 21, and CPU preparation fell below 10 ms in this test. Those counts refer to calls in the old path, not the number of objects drawn."
  ]
 ],
 [
  "Full-Res RT Reflections + DLSS-RR Preset F, 32-Shard PipelineLibrary, Static BLAS Compaction & Native Fence Hook",
  [
   "rt",
   "Reflections at full resolution",
   "We raised the resolution of reflections and changed how the game prepares lighting effects for reuse.",
   "The build paired full-resolution reflections with DLSS Ray Reconstruction preset F. It also split the pipeline library into 32 parts and compacted static ray-tracing geometry to reduce its memory footprint."
  ]
 ],
 [
  "Shader Translator v24/v25 (LDG.E.128/LDS.128, Glass/SSR Exact Fdiv, Mesh Flicker & Wave32 Shadow Fold)",
  [
   "shaders",
   "Why a math shortcut showed up in glass",
   "A tiny difference in how a graphics chip divides numbers can change where a reflection lands. We used more precise math for glass and screen-space reflections.",
   "Shader translator versions 24 and 25 restored exact floating-point division on sensitive paths. Other changes widened memory transfers to 128 bits and adjusted how shadow calculations divide work across 32 lanes."
  ]
 ],
 [
  "Layer 2 Memory & Texture Sync Major Progress, New All-Time PB (42.3 FPS / 25.3 1% Low / 63.4 Peak), Layer 3 Step 1 Shipped",
  [
   "perf",
   "A memory cleanup removed a long pause",
   "The renderer sometimes tried to track memory it had already given back. Stopping that wasted work removed a pause that could cost an entire frame.",
   "Retired CPU-visible GPU addresses could trigger fresh tracking allocations. Blocking those allocations removed a reported 45 ms stall. This build averaged 42.3 FPS and recorded a 25.3 FPS 1% low."
  ]
 ],
 [
  "Native ReBAR pool_idx=1/2 Routing (-56% WATCH_TOP), WB Readback Fix, Lock-Free Textures & SYNC_SPLIT Barriers",
  [
   "memory",
   "Fewer checks on memory the CPU can reach directly",
   "The CPU can write some data straight into graphics memory. We changed where those writes land and how the CPU reads results back.",
   "Two allocation pools moved to the direct ReBAR path. The WATCH_TOP measurement dropped 56%. Readback used cacheable memory, and split barriers separated the start and completion of GPU synchronization."
  ]
 ],
 [
  "New All-Time PB: 39.9 FPS Avg / 56.3 Peak / 23.0 1% Low (0 Crashes), Retired Legacy hw_rt (-9,687 Lines) & 5-Slice Native Memory",
  [
   "perf",
   "How smooth was a 40 FPS run?",
   "The average reached 39.9 FPS, but the slowest frames still felt different. The 1% low was 23 FPS, a better indication of the dips viewers could see.",
   "The 1440p Ultra run used hardware ray tracing without frame generation. Median performance was 40.7 FPS and the fastest five-second window reached 56.3 FPS. The team also retired the older ray-tracing implementation."
  ]
 ],
 [
  "Batches 04-06 Verified: 256 MB Upload Pool, 17.3 FPS 1% Low, 98.6% HQ Tex @ 5 ms & 9.9 GB VRAM",
  [
   "memory",
   "Giving incoming textures room to land",
   "Textures need temporary space while they move to the graphics card. A reusable pool gave those transfers a predictable place to go.",
   "This batch used a 256 MB upload pool. The test recorded 98.6% high-quality textures and 9.9 GB of video memory in use. The 1% low was 17.3 FPS."
  ]
 ],
 [
  "Batches 01-03 P0 Hardening: Layer 2 ReBAR Safety, Enhanced Barriers, IoRing & RT Bindless Fixes",
  [
   "memory",
   "Keeping graphics memory valid until work finishes",
   "A memory block could be handed back while the graphics card still needed it. We tightened the rules for when it was safe to reuse.",
   "The first three stability batches addressed ReBAR resource lifetime, enhanced barriers, Windows I/O and ray-tracing resource bindings. These changes targeted incorrect reuse and ordering across the CPU and GPU."
  ]
 ],
 [
  "Direct Parallel Command Recording (native runtime config), Enhanced Buffer Barriers, 16T SMT & AVX2 vmovntdqa",
  [
   "milestones",
   "Preparing a frame on several CPU threads",
   "Different parts of the scene can be prepared at the same time. We enabled that path by default so more CPU threads could share the work.",
   "Render workers recorded directly to DirectX 12 command lists. The configuration enabled 16 logical threads and used enhanced buffer barriers to order dependent operations."
  ]
 ],
 [
  "Layer 2 Zero-Copy GPU_UPLOAD ReBAR: DIRECT_BAR (512 MB), DIRECT_SLABS, Slice34 & STREAMED_CHUNKS",
  [
   "memory",
   "Sending frequently changing data straight to the card",
   "Some small updates took a detour through system memory. We started writing eligible updates directly into memory on the graphics card.",
   "The GPU_UPLOAD path exposes a 512 MB allocation through Resizable BAR. Buffer allocation and release now track which ranges can use that path and which still need staging."
  ]
 ],
 [
  "Layer 1 Descriptor Tables 100% Complete, Async CS_Detile & 2 GB ReBAR VRAM Trim",
  [
   "milestones",
   "Fitting the game’s resource directory onto the GPU",
   "The renderer needs a directory that tells it where to find textures and buffers. We resized that directory to fit the graphics card’s limits.",
   "The graphics heap layout went from 216 segments to 92. That put the descriptor tables inside the supported range. A separate compute pass started rearranging incoming texture data asynchronously."
  ]
 ],
 [
  "Integrated FrostIce 64/64 Strict Native DXR 1.1 RT (Hybrid Path B), Bindless VB/IB & +35% 1% Low Boost",
  [
   "rt",
   "Ray tracing reads geometry directly",
   "Light rays need to know which surfaces they hit. We gave the ray tracer direct access to the same triangles used to draw the scene.",
   "The DXR 1.1 path fetched vertex and index buffers through bindless descriptors. All 64 checks in that test passed. Its reported 1% low improved by 35% against the comparison build."
  ]
 ],
 [
  "Major Translation Layer Cutover: Steps 1-4 Landed",
  [
   "milestones",
   "Letting Windows use more of the CPU",
   "The original scheduling rules restricted which cores could work on a frame. We lifted that restriction and moved more rendering tasks onto Windows.",
   "The first four changes included removing a seven-core affinity mask and shifting DirectX 12 and ray-tracing work onto PC execution paths. Memory synchronization and shader work were still ongoing at this point."
  ]
 ],
 [
  "Hooked CoreEngine v9 FreeStreamingTextureMem (-1.26 GB title_tex), Static BLAS Slabs & Shader Root-Sig Compaction",
  [
   "memory",
   "Releasing textures the game no longer needs",
   "Old textures were taking up space that new scenes could use. Connecting the game’s release signal freed about 1.26 GB from the tracked texture allocation.",
   "The renderer now responds to FreeStreamingTextureMem. This pass also compacted shader bindings and grouped static ray-tracing allocations into larger blocks."
  ]
 ],
 [
  "Deleted Entire native module (native runtime config, -1,983 Net Lines) & Bindless RT Root Constant Cut",
  [
   "milestones",
   "Less code between a draw and the graphics card",
   "We removed a redundant stage from the renderer. That made the path easier to follow when a scene drew incorrectly.",
   "The change retired a layer of roughly 1,983 net lines and moved ray-tracing parameters into root constants. The line count describes code removed, not time saved per frame."
  ]
 ],
 [
  "Fixed 0x887A0006 GPU MMU Page Fault, AB-BA Water Deadlock, Wave64 Flicker & Deleted runtime module (-480L)",
  [
   "perf",
   "Two systems were waiting on each other at the water",
   "Water updates could freeze when two parts of the renderer each held a lock the other needed. We changed how they coordinate.",
   "The deadlock involved the texture readback ticket table and the physical memory map. Separate fixes addressed a GPU page fault and flicker in calculations spanning 64 shader lanes."
  ]
 ],
 [
  "Deleted native module (-889L), native module + runtime module (-700L), native module (-401L) & 9800X3D 4/4/4 Workers",
  [
   "memory",
   "Reusing scratch space instead of throwing it away",
   "The texture converter kept shrinking its workspace and then asking for it back. We stopped that repeated allocation cycle.",
   "The change targeted the scratch allocator used for GPU texture detiling. A 7,629-frame test recorded a steady average of 33.6 FPS and no errors."
  ]
 ],
 [
  "100% Deleted XboxBvhBuilder.dll via Native REHYDRATE_LEAVES_HLSL + Shipped Native ID3D12Fence",
  [
   "rt",
   "Building the ray-tracing scene on PC",
   "We removed a console-specific dependency that prepared scene geometry for ray tracing. The PC renderer could now take over that work.",
   "A compute shader rebuilt the leaf records used by the geometry hierarchy. This change also introduced native DirectX 12 fences to signal when submitted work had finished."
  ]
 ],
 [
  "58% Native PC Milestone: 25 Live Native CoreEngine v9 Hooks (#3-#6), Offloaded Sweep & -482 MB RT VRAM Trim",
  [
   "milestones",
   "Connecting the engine to Windows in more places",
   "The game could hand more of its work directly to the PC renderer. One memory cleanup task also moved off the busiest thread.",
   "This checkpoint recorded 25 active engine integration points. The memory sweep moved off the critical path, and the build reported a 482 MB reduction in RAM use."
  ]
 ],
 [
  "Restored 8 Normal-Priority DirectStorage Workers & 6 Ahead Workers for Full NVMe Streaming",
  [
   "perf",
   "Keeping the SSD busy during scene changes",
   "Fast storage only helps when the game asks for data early enough. We restored the workers that read and prepare textures ahead of the camera.",
   "Eight DirectStorage workers handled file reads at normal priority. Six additional workers prepared textures in advance, separating disk access from the work needed before upload."
  ]
 ],
 [
  "Eliminated shadow.runtime module Write-Lock Convoys, Bake Drains & Thread Oversubscription",
  [
   "perf",
   "Why adding more workers made the wait worse",
   "Several CPU threads kept lining up to change the same records. We reduced the number of times they had to wait for exclusive access.",
   "The lookup path now checks lock state before attempting a write. The team also removed unnecessary queue drains and reduced competition between worker threads."
  ]
 ],
 [
  "Eliminated 60 ms Workspace/Meta Alloc Churn, Cold-Start Streaming Pacing & warm --pack",
  [
   "perf",
   "A 60 ms pause before the scene could draw",
   "Repeated requests for temporary memory could stall more than three frames at 60 FPS. Reusing that space removed a large source of startup work.",
   "The trace attributed about 60 ms to ray-tracing workspace and metadata allocation. This pass also adjusted cold-start streaming and prepared cached data before drawing."
  ]
 ],
 [
  "Clean Phase 4 Shader Cache, Permanent Window-Close Exit & Accurate HUD Shared Label",
  [
   "perf",
   "A cleaner shutdown and a clearer memory meter",
   "Closing the game could leave it running in the background. We fixed the exit path and clarified what the shared-memory number meant.",
   "The process now exits when its window closes. The HUD distinguishes shared GPU memory from dedicated VRAM. Shared usage by itself cannot establish that the card ran out of memory."
  ]
 ],
 [
  "Blackwell BVH Slab Write Serialization, Guarded blas_table Patches & Shared-RAM Loose-Pin Cut",
  [
   "rt",
   "Keeping ray-tracing updates from colliding",
   "Two updates could try to write to the same chunk of graphics memory. We put those writes in order and protected the table that points to the geometry.",
   "The Blackwell path serialized writes to shared BVH allocations and guarded changes to the live BLAS table. The build also reduced how much shared memory stayed pinned."
  ]
 ],
 [
  "Exact In-Flight TLAS Fence BLAS Retirement & Completed Workspace Reuse",
  [
   "rt",
   "Keeping an object alive until its last reflection",
   "An object can leave the camera’s view while the GPU is still tracing rays against it. We delayed recycling its memory until that work finished.",
   "A top-level acceleration structure references geometry in lower-level structures. The renderer now holds those BLAS allocations until the GPU fence for the referencing TLAS work completes."
  ]
 ],
 [
  "51% Native PC: Exact HostList D3D12 GPU Fences, BLAS Compaction/Workspace Burst Caps & Gameplay-Only AVG FPS",
  [
   "memory",
   "Replacing a timing guess with a completion signal",
   "The renderer used to estimate when the GPU was done with a block of memory. Now it waits for a signal from the work that used it.",
   "Per-command-list DirectX 12 fences replaced the submission watermark. The change covers ray-tracing workspaces and geometry that changes as a character moves."
  ]
 ],
 [
  "50% Native PC Milestone: DXR BLAS/TLAS GPU Fault Fix, Pillar 3B Streaming & Built-In NVIDIA Aftermath",
  [
   "perf",
   "Getting evidence from a GPU crash",
   "A frozen display gave us little to work with. We added a way to capture what the graphics card was doing when it stopped.",
   "NVIDIA Aftermath now records GPU crash dumps and shader debug information. This build also addressed faults in the ray-tracing structures that organize individual objects and the wider scene."
  ]
 ],
 [
  "Stage 15 + Pillars 2A/3A: Win11 IoRing v3 QD=72, 5.6x Faster Sparse Copies & -85% Upload Allocs",
  [
   "memory",
   "Moving small updates without copying the gaps",
   "When only scattered pieces of a buffer changed, copying the whole range wasted time. The new path moved those pieces more efficiently.",
   "Sparse copies ran 5.6 times faster in this comparison, and upload allocations fell 85%. Separately, Windows I/O Ring handled asynchronous reads at a queue depth of 72."
  ]
 ],
 [
  "Gripped.exe Stages 1-14: Native CoreEngine v9 Hooks, GPU Compute Detiler, 0/3,782 Faulted Shaders",
  [
   "shaders",
   "The GPU takes over texture rearrangement",
   "The game stores pixels in an order designed for console hardware. The graphics card began rearranging them into a form the PC renderer could use.",
   "A compute pass handled detiling. The team also connected the engine’s descriptor-table updates and recorded zero shader faults in the 3,782 shaders checked."
  ]
 ],
 [
  "Wave 84 Clean (37.8 Peak, 65.3% TEX): Next Up Nsight MCP Profiling, DLSS-RR, & GPU Compute Detile",
  [
   "perf",
   "Ten clean runs made room for deeper profiling",
   "After ten runs without a crash, the next question was where the time went on each frame.",
   "The series peaked around 38 FPS. The next investigation covered Nsight profiling, ray reconstruction and GPU texture conversion. Those items were planned work at this checkpoint."
  ]
 ],
 [
  "2-Phase Concurrent Batched TLAS Builder, Lock-Free Heap Tracking, & Nsight Graphics 2026 MCP Live",
  [
   "rt",
   "Building the ray-tracing scene in batches",
   "Instead of assembling the scene one piece at a time, workers could prepare groups of objects together.",
   "The two-phase TLAS builder prepared batches concurrently. Three full runs averaged 20.7–22.2 FPS, with no graphics driver resets recorded."
  ]
 ],
 [
  "22.6 Full Loop Avg / 37.9 Peak FPS (Beating Full Loop Wave 44), Async ListSummary & Merged Refresh Spans",
  [
   "perf",
   "Measuring the whole trip through the scene",
   "A fast opening can hide a slow finish. We started comparing the full sequence alongside the fastest moments.",
   "The full run averaged 22.6 FPS and peaked at 37.9. The build moved command-list summaries off the main path and combined repeated refresh work."
  ]
 ],
 [
  "NVIDIA 1M Descriptor Dynamic-Zone Hang Fix (USER_TITLE_VIEWS), Ahead Pressure Trim & +13.4% Boat Gain",
  [
   "perf",
   "A limit on resource entries could freeze the game",
   "The game requested more texture and buffer references than the graphics card’s table could hold. We limited the space reserved for those references.",
   "The shader-visible descriptor heap was constrained to NVIDIA’s one-million-entry limit. The boat segment also ran 13.4% faster in the recorded comparison."
  ]
 ],
 [
  "CPU Translation Overhead Stripped: 100% GPU Bound (0.0 ms Idle), 22.4 FPS Interiors, 14.6 FPS Boat",
  [
   "perf",
   "Why the boat ran slower than indoor scenes",
   "Once the CPU kept the GPU supplied with work, the outdoor view still took longer to draw. That gave us a reason to look at the graphics workload.",
   "The trace reported 0.0 ms of GPU idle time in the measured interval. Interiors reached 22.4 FPS and the boat scene reached 14.6 FPS. The idle figure describes that capture only."
  ]
 ],
 [
  "+65% to +80% Open-World Boat FPS + 1.8 GB VRAM Saved & Free RAM Doubled",
  [
   "perf",
   "The coastline climbed out of single-digit FPS",
   "The late boat scene rose from 7.7 FPS to between 12.6 and 13.8 FPS. It was still slow, but the improvement held in the demanding part of the run.",
   "Frame time fell from about 130 ms to 72–79 ms. The comparison also reported 1.8 GB less VRAM use. The capture tool was taking two screenshots per second."
  ]
 ],
 [
  "19 More Ocean/FFT Shaders Folded (62 -> 81), Mangrove Foliage Fixed, & Heavy Diagnostics F3 Banner",
  [
   "shaders",
   "More ocean effects and a fix for mangrove leaves",
   "We updated another group of water effects and corrected how foliage appeared along the shore.",
   "The count of converted ocean and wave-simulation shaders rose from 62 to 81. A new F3 indicator also identified runs where expensive diagnostics could affect performance."
  ]
 ],
 [
  "7,594-Frame Flight Recorder Audit: 7 Broken Hookups, 5 Barrierless Water Shaders & 28.55 ms Compute Spike",
  [
   "shaders",
   "Following a water glitch across 7,594 frames",
   "Water effects rely on earlier calculations finishing in the right order. A frame-by-frame trace found several places where that order was uncertain.",
   "The capture flagged seven integration issues, including five water shaders without the expected synchronization barriers. These were findings to investigate, not seven confirmed visual fixes."
  ]
 ],
 [
  "Character Intro Hair Fixed (#4567) + Hard Telemetry Proof on RT_DIR_SHADOWS=3 & RT_GI=2",
  [
   "shaders",
   "What made black hair float in the intro",
   "A shortcut in the shader compiler changed how the opening shot drew hair. Undoing that shortcut removed the floating black artifact in the test.",
   "The team reverted an optimization that simplified integer shifts and masks. That isolated the intro artifact. Hair motion during later camera cuts is a separate test case."
  ]
 ],
 [
  "Beach Sand Fixed (#996 + #1183), Bake Settle (#1912), & Neutral Stand-Ins (#3780) Across 5,004+ Frames",
  [
   "shaders",
   "Getting the sand back on the beach",
   "Parts of the shoreline rendered solid black. We changed when small textures became available to the terrain renderer.",
   "The fix applied immediate host copies to eligible textures up to 1 MiB that were written through unordered access views. The team updated both batched and individual uploads."
  ]
 ],
 [
  "Present Pacing (#4635), Wave64 Folding (native module), Offline 4,215-PSO Warming, & Bitwise NaN Scrub",
  [
   "perf",
   "Making the first few seconds smoother",
   "Some early frames arrived unevenly while the game prepared graphics effects. We adjusted the timing and built more effects before the scene started.",
   "The offline warmup covered 4,215 pipeline states. This build also changed presentation pacing and the conversion of 64-lane shader work for the PC GPU."
  ]
 ],
 [
  "Async Submit (-10x send), -24% HW RT CPU, Indoor Eyes Fixed (CS_RayMiss), & Water Tile Slots",
  [
   "rt",
   "Bringing back eyes in indoor lighting",
   "A missing lighting result made eyes look wrong indoors. We fixed that path and reduced the CPU work needed for ray tracing.",
   "The visual fix involved CS_RayMiss. A separate cache for geometry preparation cut the measured CPU cost from 10.62 ms to 8.12 ms. That saving applies to this stage alone."
  ]
 ],
 [
  "Ported #583 BufferStates UAV->Read Transitions + Fixed 3 P0 native module DXR Hazards",
  [
   "rt",
   "Making writes finish before the next effect reads them",
   "A lighting effect could start reading a buffer before the previous effect finished changing it. We corrected the handoff between those two operations.",
   "The renderer now transitions affected buffers from unordered writes to shader reads. The review also found three high-priority synchronization issues in the DirectX ray-tracing path."
  ]
 ],
 [
  "Broke 30 FPS Barrier: 33.1 FPS Avg / 38.5 Median / 44.3 Peak / 10.8 GB VRAM (0 Crashes, No FG)",
  [
   "perf",
   "A test run averaged more than 30 FPS",
   "One run averaged 33.1 FPS without generating extra frames. The median was higher, which tells us slower stretches pulled the average down.",
   "The run recorded a 38.5 FPS median, 44.3 FPS peak and 10.8 GB of VRAM use. The graphics settings included ray-traced reflections and shadows. These numbers describe one build and scene sequence."
  ]
 ],
 [
  "Lean 1080p WGC OBS (+2.7 FPS), DX12 Game Capture D3D11on12 Diagnosis, & 5x Lighter F3 Graph HUD",
  [
   "perf",
   "How much did streaming cost the game?",
   "The way OBS captured the picture affected the game itself. Switching capture methods recovered 2.7 FPS in this comparison.",
   "The original capture path introduced D3D11-on-12 work into the renderer. The test used 1080p Windows Graphics Capture and reduced the cost of drawing the F3 performance graph."
  ]
 ],
 [
  "Killed WDDM VRAM Cliff + 174 MB Chunk Skip + Clean Foliage Baseline",
  [
   "memory",
   "Keeping enough space free on the graphics card",
   "Once video memory filled up, Windows could move data into slower system memory. We left more headroom to avoid that sudden slowdown.",
   "The tested configuration kept usage below 85% of the video memory budget, around 10.8–12 GB. The team also skipped a redundant 174 MB transfer."
  ]
 ],
 [
  "8x Faster card_before (27.7 -> 2.3 ms), 32.0 FPS Light Scenes, and Isolated Both Remaining Stalls",
  [
   "perf",
   "One preparation step fell from 27.7 to 2.3 ms",
   "We found a part of frame preparation that repeatedly checked the same data. Remembering which ranges were already handled cut most of that work.",
   "The measured card_before stage fell to 2.3 ms. A separate range cache skipped 60–450 MB of repeated reads per frame. Other stages still contributed to total frame time."
  ]
 ],
 [
  "Legacy Wave 7 0x887A0006 GPU Hang Permanently Killed via native module Heap Retirement Fix",
  [
   "memory",
   "A GPU hang traced to memory released too early",
   "Windows sometimes stopped the graphics task because the card was still using memory the renderer had retired.",
   "The fix changed when the renderer releases a DirectX 12 heap. The failure appeared as DXGI_ERROR_DEVICE_HUNG, code 0x887A0006. A clean run covers this failure path only."
  ]
 ],
 [
  "Fixed Shared 32 MiB RTAS Slab Pool Bug, TLAS Slab Leak, and Measured Refit Decay",
  [
   "rt",
   "Two objects could overwrite the same geometry",
   "The allocator accidentally offered a block of memory that another object was still using. A new allocation could overwrite the first object’s triangles.",
   "The pool now checks a resource’s actual width against its expected capacity before reuse. A separate change stopped temporary scene-building data from keeping retired 32 MiB blocks alive."
  ]
 ],
 [
  "High RTGI=2, BVH Radius Tuning, Native Reflex Frame Pacing & Coherent Flag Readback Cut",
  [
   "rt",
   "How far should rays look for objects?",
   "We planned a test of how much distant geometry the renderer needs to keep for indirect lighting and how quickly a frame responds to input.",
   "The proposed comparison paired high ray-traced global illumination with a scene radius of 450 and NVIDIA Reflex timing markers. This entry records a test plan."
  ]
 ],
 [
  "Killed 0x887A0006 GPU Hang + New Ultra RT Records: 21.6 City / 19.6 Dense City (+14% vs Stock) / 37.2 Peak",
  [
   "rt",
   "A missing resource reference could stop the GPU",
   "A cleanup task removed a reference to geometry that the graphics card still needed. Fixing the timing let us test dense city scenes again.",
   "The cleanup pass had cleared a live resource descriptor. Following the fix, the Ultra ray-tracing test recorded 21.6 FPS in the city and 19.6 FPS in the denser section."
  ]
 ],
 [
  "Non-Coherent GPU Memory Flag Discovery (6.27 GB Copy-Back Elimination)",
  [
   "memory",
   "Which data actually needs to come back from the GPU?",
   "We found a large pool of graphics data that the CPU rarely needs to read. Copying everything back was wasting bandwidth.",
   "The allocation review distinguished CPU-coherent memory, write-combined uploads and GPU read/write storage. The last group accounted for 6,276 MB and became the target for selective readback."
  ]
 ],
 [
  "New All-Time PB: 25.8 FPS Opening / 29.9 Light / 20.5 City (+61%) / 36.3 Peak / 85% GPU Busy",
  [
   "perf",
   "The opening and the city tell different stories",
   "The same build reached 25.8 FPS in the opening and 20.5 FPS in the city. Recording both made the cost of the busier scene visible.",
   "The Ultra ray-tracing run used no frame generation. Changes included skipping unnecessary readbacks, trimming 370 MB of workspace and checking for unused video memory once per second."
  ]
 ],
 [
  "BVH=3 Stability, 100% HW RT (21 Dispatches/Frame), and Engineering Guides Published",
  [
   "rt",
   "Checking that rays really ran on the graphics card",
   "We counted how often the game sent ray-tracing work to hardware and checked whether it fell back to software.",
   "The capture averaged 21 hardware ray-tracing dispatches and 3.38 ms of CPU preparation per frame. The software geometry traversal counter stayed at zero."
  ]
 ],
 [
  "Unified Memory Part 5 of 5: 4 KiB Sub-Page Tracking on 174 MB Shared Heap",
  [
   "memory",
   "Copying a smaller piece when only a few bytes change",
   "One small edit could trigger a much larger transfer. The next test narrowed the area the renderer checks for changes.",
   "The proposal divided 64 KiB blocks into 4 KiB pages in a 174 MB shared heap. The finer tracking was intended to reduce unnecessary comparisons and readbacks."
  ]
 ],
 [
  "Parts 3 & 4 Live: 2.2 GB Direct ReBAR Arena + Whole-Page Read Trap v2 + 1.00x Speed Proof",
  [
   "memory",
   "Writing directly into a 2.2 GB graphics buffer",
   "We moved a large upload area onto the graphics card and tested where direct writes saved work. The first timing comparison came out about even.",
   "The CPU mapped 2,199 MB of video memory through Resizable BAR. The second read-tracking test was limited to page-aligned buffers at least 64 KiB in size."
  ]
 ],
 [
  "Cold Freeze v2 Cuts watch_ask -42.6% + Read Trap v1 Page Sharing Diagnosis",
  [
   "memory",
   "Skipping memory that stayed unchanged",
   "Thousands of memory blocks stayed the same between frames. Checking them again was taking time away from drawing the scene.",
   "The renderer skipped 2,655 unchanged blocks. Time in the Windows GetWriteWatch query fell from 6.1 to 3.5 ms per frame, a 42.6% reduction for that query."
  ]
 ],
 [
  "R16_TYPELESS Decoder Rescued 414.9 Million Live Dynamic RT Triangles",
  [
   "rt",
   "Recovering missing geometry in reflections",
   "The ray tracer misread one way the game stores triangles. Decoding those records correctly brought hundreds of millions of triangle references back into the test.",
   "The affected path used compressed 16-bit index data. The capture reported 414.9 million dynamic triangle references across the run. That figure counts work over time, not unique triangles in one frame."
  ]
 ],
 [
  "Wave 4D Hits 23.6 FPS Avg (+505% / 6.1x Since Day 1) Across 130 Verified Logs",
  [
   "perf",
   "Tracking the climb from 3.9 to 23.6 FPS",
   "We put the performance history on stream so viewers could follow progress beyond a single good run.",
   "The chart drew from 130 logs without frame generation. The earliest software-based geometry test averaged 3.9 FPS. Wave 4D averaged 23.6 FPS after several changes to the renderer."
  ]
 ],
 [
  "Direct 256B Linear GPU RT Slabs + 16-Slot Workspace Ring",
  [
   "rt",
   "Giving many meshes one shared workspace",
   "Creating a separate graphics allocation for each mesh cost several milliseconds a frame. We grouped the work into larger blocks and reused the temporary space.",
   "The earlier path spent 6.7–10.4 ms per frame creating heaps and updating residency priorities. The new layout used 256-byte alignment and a ring of 16 workspaces."
  ]
 ],
 [
  "ReBAR GDDR7 CBV Scratch Cuts GPU Wait -28.2% & Worst Spike -76.8%",
  [
   "memory",
   "Moving frequently read settings closer to the GPU",
   "The card repeatedly reads small blocks of scene settings. Storing them in video memory reduced how long it waited for those values.",
   "Constant-buffer scratch data moved from system RAM to CPU-visible GDDR7 on an RTX 5080. The measured GPU wait fell 28% and the worst spike fell 76%."
  ]
 ],
 [
  "300 Mesh Shaders Validated + Standalone NVIDIA RT Guide Published",
  [
   "shaders",
   "Checking 300 ways to draw a mesh",
   "We ran the geometry programs through two different renderers to catch problems before they reached the game.",
   "All 300 mesh shader validation cases passed on the RTX 5080 and the Windows software reference renderer, WARP. These tests checked shader validity. They did not check every scene for visual defects."
  ]
 ],
 [
  "Reference Native PC DX12 Breakdown & Lessons for Gripped.exe",
  [
   "milestones",
   "What an established PC renderer taught us",
   "We compared how another PC engine loads assets, schedules graphics work and manages frame timing. That gave us a reference for our own design.",
   "The review covered the DirectX 12 Agility SDK, Streamline, DLSS, Reflex and DirectStorage. These were features of the reference implementation, not a list of completed OpenGrip features."
  ]
 ],
 [
  "All 26 HW RT Shaders Verified Compiled (0 Misses, 0% SW BVH)",
  [
   "rt",
   "All 26 ray-tracing programs compiled",
   "Every ray-tracing program we had identified at this stage could run through the PC shader compiler. That gave us a starting point for checking the actual lighting.",
   "All 26 programs compiled into DirectX 12 shader binaries. Compilation establishes that the GPU can accept the code. Correct lighting still depends on the inputs, geometry and execution order."
  ]
 ],
 [
  "Wave64 vs. Wave32 Lane Width & 32 KiB LDS Spill",
  [
   "shaders",
   "Why a group of 64 threads had to work in pairs",
   "Some graphics programs expect 64 workers to exchange values at once. On the test GPU, groups of 32 had to coordinate to produce the same result.",
   "The affected Wave64 shaders used cross-lane operations and shared memory. Converting them to Wave32 required preserving those exchanges and staying within the shared-memory limit for each thread group."
  ]
 ]
]);
  const topics = {milestones:'DirectX 12', memory:'Memory', perf:'Performance', rt:'Ray tracing', shaders:'Shaders'};
  let developerView = false;
  let lastNotesKey = '';
  const originalOpen = new Set();
  const closedNotes = new Set();
  function edition(n) {
    const copy = noteCopy.get(n.title);
    if (!copy) return {topic:n.topic, title:n.title, intro:n.bullets?.[0] || '', tech:n.bullets?.slice(1).join(' ') || ''};
    const [topic,title,intro,tech] = copy;
    return {topic,title,intro,tech};
  }

  function renderDevNotesList(allNotes) {
    const wrap = document.getElementById('devnotes-timeline');
    const count = document.getElementById('devnotes-count-txt');
    const toggle = document.getElementById('toggle-all-notes-btn');
    if (!wrap) return;
    const q = dnQuery.trim().toLowerCase();
    const filtered = allNotes.filter(n => {
      const e = edition(n);
      if (dnTopic !== 'all' && dnTopic !== e.topic) return false;
      const hay = [n.date,fmtShortDate(n.date),n.title,n.category,topics[e.topic],e.title,e.intro,e.tech,...(n.bullets || [])].join(' ').toLowerCase();
      return !q || q.split(/\s+/).every(word => hay.includes(word));
    });
    const limit = dnTopic === 'all' && !q && !showAllNotes;
    const vis = limit ? filtered.slice(0,4) : filtered;
    const key = JSON.stringify([vis,developerView,dnTopic,q,showAllNotes,allNotes.length]);
    if (key === lastNotesKey) return;
    lastNotesKey = key;
    count.textContent = vis.length + ' of ' + filtered.length + (filtered.length === 1 ? ' note' : ' notes');
    toggle.style.display = !q && dnTopic === 'all' && filtered.length > 4 ? 'inline-flex' : 'none';
    toggle.textContent = showAllNotes ? 'Show latest four' : 'All ' + filtered.length + ' notes';
    wrap.innerHTML = vis.map(n => {
      const {topic,title,intro,tech} = edition(n);
      const open = developerView ? !closedNotes.has(n.id) : expandedNoteIds.has(n.id);
      const id = esc(n.id);
      const words = q.split(/\s+/).filter(Boolean);
      const visible = [title,intro,topics[topic],n.date,fmtShortDate(n.date)].join(' ').toLowerCase();
      const deep = words.some(w => !visible.includes(w));
      const logHit = deep && words.some(w => !(visible+' '+tech.toLowerCase()).includes(w));
      return `<article class="journal" data-topic="${esc(topic)}" data-entry="${id}">
        <div class="journal-meta"><time datetime="${esc(n.date)}">${esc(fmtShortDate(n.date))}</time>
          <span>${esc(topics[topic] || n.topic_label)}</span></div>
        <div class="journal-body">
          <h4>${esc(title)}</h4>
          <p>${esc(intro)}</p>
          <details class="journal-tech" ${open||deep?'open':''}>
            <summary><span aria-hidden="true">&lt;/&gt;</span> Technical breakdown</summary>
            <div class="journal-inset">
              <p>${esc(tech)}</p>
              <details class="journal-source" ${originalOpen.has(n.id)||logHit?'open':''}>
                <summary>Original dev log</summary>
                <strong>${esc(n.title)}</strong>
                <ul>${(n.bullets||[]).map(b=>'<li>'+esc(b)+'</li>').join('')}</ul>
              </details>
            </div>
          </details>
        </div>
      </article>`;
    }).join('') || '<div class="journal-empty">No matching notes. <button type="button" data-reset-notes>Clear filters</button></div>';
  }

  function resetNotes() {
    dnTopic='all'; dnQuery='';
    document.getElementById('devnotes-search').value='';
    document.querySelectorAll('[data-dn-topic]').forEach(b=>{
      const on=b.dataset.dnTopic==='all';
      b.classList.toggle('active',on);
      b.setAttribute('aria-pressed',String(on));
    });
    lastNotesKey='';
  }


  /* ========================================================================
     6. HYDRATE LIVE DATA PAYLOAD
     ======================================================================== */
  let lastArchive;
  function hydrate(data, offline = false) {
    
    if (!data) return;
    STATE = data;

    const st = data.stream || {};
    const goals = data.goals || {};
    const tel = data.telemetry || {};
    const ladder = data.ladder || {};
    const sc = data.sub_club || {};

    // Nav & Hero Live Broadcast Status
    const viewers = offline ? 0 : Number(st.watching_now || 0);
    document.querySelector('.air-label').hidden = viewers <= 0;
    document.querySelector('.signal-strip').hidden = offline;
    const navLive = document.getElementById('nav-live-text');
    if (navLive) navLive.textContent = viewers > 0 ? `${viewers} LIVE` : 'LIVE 24/7';
    const heroEye = document.getElementById('hero-live-eyebrow');
    if (heroEye) {
      heroEye.textContent = viewers > 0
        ? `${viewers.toLocaleString()} WATCHING ON RUMBLE`
        : '24/7 ON RUMBLE';
    }

    const badge = document.getElementById('studio-badge');
    if (badge) badge.textContent = st.badge || 'ON AIR';
    const task = document.getElementById('studio-task');
    if (task && st.task) task.textContent = st.task;
    const detail = document.getElementById('studio-detail');
    if (detail && st.detail) detail.textContent = st.detail;
    const track = document.getElementById('studio-track');
    if (track) track.textContent = st.music_track ? `${st.music_track}` : '24/7 Studio Playlist';

    // Goals inside Unified Hero Studio Card
    const subs = Number(goals.subscribers ?? 147);
    const subGoal = Math.max(1, Number(goals.sub_goal || 175));
    const subPct = Math.min(100, Math.round((subs / subGoal) * 100));
    const subVal = document.getElementById('hero-sub-val');
    const subBar = document.getElementById('hero-sub-bar');
    const subNote = document.getElementById('hero-sub-note');
    if (subVal) subVal.textContent = `${subs} / ${subGoal}`;
    if (subBar) subBar.style.width = `${subPct}%`;
    if (subNote) {
      const rem = Math.max(0, subGoal - subs);
      subNote.textContent = rem > 0
        ? `${rem} more subs unlock profile picture marbles for everyone subscribed.`
        : 'Rumble PFP Marble Skins active for all subscribers!';
    }

    // Monumental Proof Counters
    animateCounter(document.getElementById('stat-subs'), subs);
    animateCounter(document.getElementById('stat-players'), ladder.total_players || 155);
    animateCounter(document.getElementById('stat-runs'), tel.total_runs || 1962);

    // Emotes Showcase
    const emGrid = document.getElementById('emote-grid');
    if (emGrid && Array.isArray(sc.emotes) && !emGrid.children.length) {
      emGrid.innerHTML = sc.emotes.map((e) => `
        <div class="emote-tile">
          <img src="${esc(e.file)}" alt="${esc(e.label)} animated Rumble emote" width="48" height="48" loading="lazy">
          <span class="emote-code">${esc(e.code)}</span>
        </div>
      `).join('');
    }

    // Vice Grip Header Specs & Scrollytelling Panels
    // The project banner shows test metrics only. Checklist counts stay in the native PC section.
    for (const [id, value, suffix] of [
      ['vg-runs-val', tel.total_runs, ''],
      ['vg-dxr-val', tel.dxr_shaders_active, ''],
      ['vg-peak-val', tel.post_step6_peak_fps, ' FPS'],
      ['vg-tex-val', tel.hq_tex_pct, '%'],
    ]) {
      const el = document.getElementById(id);
      if (el) el.textContent = Number.isFinite(value) ? value.toLocaleString('en-US') + suffix : '—';
    }
    const vgAvg = document.getElementById('vg-avg-chip');
    if (vgAvg) vgAvg.textContent = `${tel.latest_avg_fps || 29.5} FPS Latest Avg`;
    const vgVram = document.getElementById('vg-vram-chip');
    if (vgVram) vgVram.textContent = `${tel.vram_gb || 10.4} GB Active VRAM`;

    renderRoadmapStage(data.roadmap);
    renderDxrExplorer(tel.dxr_groups || []);
    renderFpsChart(tel.fps_post_step6 || []);
    const revision = JSON.stringify(data.engineering);
    if (revision !== lastArchive) {
      renderEngineeringArchive(data.engineering);
      lastArchive = revision;
    }

    // Unified Marbles Ladder
    renderPodiumAndLadder(ladder);

    // Founding 100 Monument
    renderFounding100(sc, goals);

    // Footer UTC Timestamp
    const ft = document.getElementById('footer-sync-ts');
    if (ft && data.generated_at_utc) {
      ft.textContent = `${offline ? "Snapshot" : "Live sync"} · ${data.generated_at_utc.replace('T', ' ').replace('Z', ' UTC')}`;
    }
  }

  async function fetchLiveState() {
    const res = await fetch('/data/snapshot.json');
    if (res.ok) hydrate(await res.json(),true);
  }
  /* ========================================================================
     7. EVENT DELEGATION & BOOTSTRAP
     ======================================================================== */
  function bindEvents() {
    // Vice Grip scrollytelling step clicks & stage tabs
    document.querySelectorAll('.story-step[data-vg-step]').forEach((el) => {
      el.addEventListener('click', () => setViceGripStep(el.getAttribute('data-vg-step')));
    });
    document.querySelectorAll('[data-vg-tab]').forEach((btn) => {
      btn.addEventListener('click', () => setViceGripStep(btn.getAttribute('data-vg-tab')));
    });

    // Marble Forge skin & action triggers
    document.querySelectorAll('[data-skin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeMarbleSkin = btn.getAttribute('data-skin') || 'classic';
        document.querySelectorAll('[data-skin]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });
    const boostBtn = document.getElementById('btn-fire-boost');
    if (boostBtn) boostBtn.addEventListener('click', () => { forgeTrigger.boost = 1; });
    const zapBtn = document.getElementById('btn-fire-zap');
    if (zapBtn) zapBtn.addEventListener('click', () => { forgeTrigger.zap = 1; });

    // Arena tabs
    document.querySelectorAll('[data-arena]').forEach((btn) => {
      btn.addEventListener('click', () => renderArenaView(btn.getAttribute('data-arena')));
    });

    // Ladder search, filter, sort & row click -> Career Drawer
    const lSearch = document.getElementById('ladder-search');
    if (lSearch) {
      lSearch.addEventListener('input', () => {
        ladderQuery = lSearch.value;
        if (STATE) renderPodiumAndLadder(STATE.ladder);
      });
    }
    document.querySelectorAll('[data-tier-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTierFilter = btn.getAttribute('data-tier-filter') || 'all';
        document.querySelectorAll('[data-tier-filter]').forEach((b) => b.classList.toggle('active', b === btn));
        if (STATE) renderPodiumAndLadder(STATE.ladder);
      });
    });
    const lSort = document.getElementById('ladder-sort');
    if (lSort) {
      lSort.addEventListener('change', () => {
        activeSortKey = lSort.value;
        if (STATE) renderPodiumAndLadder(STATE.ladder);
      });
    }
    const lToggle = document.getElementById('toggle-all-ladder-btn');
    if (lToggle) {
      lToggle.addEventListener('click', () => {
        showAllLadder = !showAllLadder;
        if (STATE) renderPodiumAndLadder(STATE.ladder);
      });
    }

    // Founding 100 tabs & search
    document.querySelectorAll('[data-f100-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeF100Tab = btn.getAttribute('data-f100-tab') || 'roster';
        document.querySelectorAll('[data-f100-tab]').forEach((b) => {
          const on = b === btn;
          b.classList.toggle('active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        ['roster', 'waitlist', 'supporters'].forEach((k) => {
          const p = document.getElementById(`f100-pane-${k}`);
          if (p) p.hidden = k !== activeF100Tab;
        });
      });
    });
    const fSearch = document.getElementById('founder-search');
    if (fSearch) {
      fSearch.addEventListener('input', () => {
        founderQuery = fSearch.value;
        if (STATE) renderFounding100(STATE.sub_club, STATE.goals);
      });
    }

    // Engineering Archive Drawer triggers & tabs
    ['closing-archive-btn', 'footer-archive-btn'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', () => openProjectLibrary('notes'));
    });

    document.querySelectorAll('[data-hub-tab]').forEach((btn) => {
      btn.addEventListener('click', () => openProjectLibrary(btn.getAttribute('data-hub-tab')));
    });

    const dnSearch = document.getElementById('devnotes-search');
    const list = document.getElementById('devnotes-timeline');
    list.addEventListener('toggle', e=>{
      const entry=e.target.closest('[data-entry]');
      if (!entry || !list.contains(entry) || dnQuery.trim()) return;
      const source=e.target.classList.contains('journal-source');
      const set=source ? originalOpen : developerView ? closedNotes : expandedNoteIds;
      const save=!source && developerView ? !e.target.open : e.target.open;
      if(save)set.add(entry.dataset.entry);
      else set.delete(entry.dataset.entry);
    },true);
    list.addEventListener('click',e=>{
      if(e.target.closest('[data-reset-notes]')){
        resetNotes();renderDevNotesList(STATE.engineering.notes);dnSearch.focus();
      }
    });
    document.querySelectorAll('[data-reading]').forEach(btn=>btn.addEventListener('click',()=>{
      developerView=btn.dataset.reading==='tech';
      expandedNoteIds.clear();closedNotes.clear();originalOpen.clear();lastNotesKey='';
      document.querySelectorAll('[data-reading]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
      if(STATE?.engineering)renderDevNotesList(STATE.engineering.notes);
    }));
    document.querySelectorAll('[data-dn-topic]').forEach(b=>b.setAttribute('aria-pressed',String(b.classList.contains('active'))));


    if (dnSearch) {
      dnSearch.addEventListener('input', () => {
        dnQuery = dnSearch.value;
        if (STATE && STATE.engineering) renderDevNotesList(STATE.engineering.notes || []);
      });
    }
    document.querySelectorAll('[data-dn-topic]').forEach((btn) => {
      btn.addEventListener('click', () => {
        dnTopic = btn.getAttribute('data-dn-topic') || 'all';
        document.querySelectorAll('[data-dn-topic]').forEach((b) => { b.classList.toggle('active', b === btn); b.setAttribute('aria-pressed',String(b===btn)); });
        if (STATE && STATE.engineering) renderDevNotesList(STATE.engineering.notes || []);
      });
    });
    const dnToggle = document.getElementById('toggle-all-notes-btn');
    if (dnToggle) {
      dnToggle.addEventListener('click', () => {
        showAllNotes = !showAllNotes;
        if (STATE && STATE.engineering) renderDevNotesList(STATE.engineering.notes || []);
      });
    }

    // Global delegated clicks (Player rows, podium, preview notes, note expanders, backdrops)
    document.addEventListener('click', (e) => {
      const pTarget = e.target.closest('[data-open-player]');
      if (pTarget) {
        openPlayerDrawer(pTarget.getAttribute('data-open-player'));
        return;
      }
      const noteCard = e.target.closest('[data-open-archive-note]');
      if (noteCard) {
        const nid = noteCard.getAttribute('data-open-archive-note');
        resetNotes(); if (nid) { expandedNoteIds.add(nid);closedNotes.delete(nid); }
        openProjectLibrary('notes');
        if (STATE && STATE.engineering) renderDevNotesList(STATE.engineering.notes || []);
        return;
      }
      if (e.target.id === 'player-drawer') {
        closeAllDrawers();
      }
    });

    ['drawer-close-btn'].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) btn.addEventListener('click', closeAllDrawers);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeAllDrawers();
    });
  }

  function initMaxPlayer() {
    const panel = document.querySelector('.max-demo');
    if (!panel) return;
    const audio = panel.querySelector('audio');
    const play = panel.querySelector('.max-play');
    const sound = panel.querySelector('.max-sound');
    const topics = Array.from(panel.querySelectorAll('.max-topics button'));
    const seek = panel.querySelector('.max-seek');
    const wave = panel.querySelector('#max-shape');
    const progress = panel.querySelector('#max-complete');
    const clock = panel.querySelector('.max-clock');
    const status = panel.querySelector('.max-feedback');
    // A fully buffered clip stays seekable on static servers without HTTP range support.
    const clips = new Map();
    let selected;
    let revision = 0;
    let request = 0;
    const formatTime = seconds => '0:' + String(Math.round(seconds)).padStart(2,'0');
    function paint() {
      const duration = Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration : Number(selected.dataset.duration);
      const t = Math.min(duration, audio.currentTime || 0);
      clock.textContent = formatTime(t) + ' / ' + formatTime(duration);
      seek.max = duration;
      seek.value = t;
      seek.setAttribute('aria-valuetext', formatTime(t) + ' of ' + formatTime(duration));
      progress.setAttribute('width', String(430 * t / duration));
      if (!audio.paused && !audio.ended) request = requestAnimationFrame(paint);
    }
    function refresh() {
      cancelAnimationFrame(request);
      const playing = !audio.paused && !audio.ended;
      panel.classList.toggle('is-playing', playing);
      play.setAttribute('aria-label', (playing ? 'Pause' : audio.ended ? 'Replay' : 'Play') +
        ' Max’s ' + selected.textContent + ' sample');
      play.title = play.getAttribute('aria-label');
      sound.setAttribute('aria-label', audio.muted ? 'Unmute Max' : 'Mute Max');
      sound.title = sound.getAttribute('aria-label');
      panel.classList.toggle('is-muted', audio.muted);
      paint();
    }
    function start() {
      const current = ++revision;
      status.textContent = '';
      if (audio.ended) audio.currentTime = 0;
      audio.play().catch(() => {
        if (current !== revision) return;
        status.textContent = 'Couldn’t play this clip. Try the audio link below.';
        refresh();
      });
    }
    function select(button) {
      if (button === selected) return;
      const resume = selected && !audio.paused;
      revision++;
      audio.pause();
      selected = button;
      topics.forEach(btn => {
        btn.setAttribute('aria-pressed',String(btn === selected));
        document.getElementById(btn.getAttribute('aria-controls')).hidden = btn !== selected;
      });
      status.textContent = '';
      const heights = button.dataset.wave.split(',').map(Number);
      wave.setAttribute('d', heights.map((h,i) => 'M'+(2.5+i*5)+' '+(48-h)+'v'+(h*2)).join(' '));
      panel.querySelector('.max-open').href = button.dataset.src;
      const ready = src => {
        if (selected !== button) return;
        audio.src = src;
        audio.load();
        play.disabled = false;
        seek.disabled = false;
        refresh();
        if (resume) start();
      };
      if (clips.has(button)) {
        ready(clips.get(button));
      } else {
        play.disabled = true;
        seek.disabled = true;
        refresh();
        fetch(button.dataset.src).then(response => {
          if (!response.ok) throw new Error('Clip unavailable');
          return response.blob();
        }).then(blob => {
          if (!clips.has(button)) clips.set(button, URL.createObjectURL(blob));
          ready(clips.get(button));
        }).catch(() => ready(button.dataset.src));
      }
    }
    topics.forEach(btn => btn.addEventListener('click', () => select(btn)));
    play.addEventListener('click', () => {
      if (audio.paused) start();
      else { revision++; audio.pause(); }
    });
    sound.addEventListener('click', () => { audio.muted = !audio.muted; refresh(); });
    seek.addEventListener('input', () => {
      audio.currentTime = Number(seek.value);
      refresh();
    });
    for (const event of ['playing','pause','ended','loadedmetadata','seeked','volumechange']) {
      audio.addEventListener(event, refresh);
    }
    window.addEventListener('pagehide', () => audio.pause());
    select(topics[0]);
  }
  document.addEventListener('DOMContentLoaded', () => {
    initReels();renderArenaView('gp');
    bindEvents();
    initMaxPlayer();
    renderTeam();
    initMotionChoreography();
    const lab=document.querySelector('.skin-lab');
    lab.addEventListener('toggle',()=>{
      if(lab.open&&!lab.dataset.ready){lab.dataset.ready='1';initMarbleForgeCanvas();}
      else if(lab.open){window.dispatchEvent(new Event('resize'));lab.resume?.();}
    });
    const initialHash = location.hash;
    fetchLiveState().then(() => {
      if (location.hash !== initialHash) return;
      // Live emotes, rankings and founder rows move section anchors after first paint.
      if (['#max', '#vice-grip', '#project-story', '#vg-scrolly', '#marbles', '#founding-100', '#merch', '#moderators'].includes(initialHash)) {
        document.getElementById(initialHash.slice(1)).scrollIntoView({block: 'start', behavior: 'instant'});
      } else {
        showProjectRoute();
      }
    });
    


  });
})();

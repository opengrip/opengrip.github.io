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
      title:'Grand Prix', tag:'FIVE-SECTOR RACE', img:'/assets/arenas/grand_prix.jpg',
      alt:'The final descent through the Eclipse Void',
      desc:'Track profiles and shortcuts change each race. Teal pads accelerate and gold springs launch. Use !boost once. Racers in 11th or lower can zap the leader.',
      cmds:['!play','!boost','!zap'],rule:'One boost per race',
    },
    lava: {
      title:'Collapse Royale', tag:'LAST MARBLE STANDING', img:'/assets/arenas/lava_royale.jpg',
      alt:'A crater surrounded by molten lava',
      desc:'Five arenas, one survivor. Avoid volcanic lava pools, break free of the ice, dodge reactor surges and steer clear of Sky Foundry’s giant fan. A rescue can save you once before 78 seconds.',
      cmds:['!play','!landslide','!bomb','!ice'],rule:'One hazard per viewer',
    },
    abyss: {
      title:'Abyssal Rift', tag:'DEEP-SEA SURVIVAL', img:'/assets/arenas/abyssal_rift.jpg',
      alt:'The submerged ruins of the Abyssal Rift',
      desc:'Currents pull swimmers and food into spirals. Ride the manta wake and grow 18% heavier to swallow a rival. Use !manta to send a giant after the leader, or choose a mine or feast.',
      cmds:['!play','!manta','!mine','!feast'],rule:'One move per viewer per match',
    },
    tide: {
      title:'Midnight Tide', tag:'THE GETAWAY', img:'/assets/arenas/midnight_tide.jpg',
      alt:'The neon waterfront at twilight',
      desc:'Six crew roles share one getaway. Collect cash, dodge traffic and avoid the police. Use !rush to smash through barricades or !smoke to slow pursuit. The last marble free wins.',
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

    // Sticky Scrollytelling 3-Act Observer for GTA: Vice Grip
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
     2. GTA: VICE GRIP — STICKY STAGE, ROADMAP, DXR 1.1 & FPS CHART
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

    function drawFrame() {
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

      if (!REDUCED_MOTION) requestAnimationFrame(drawFrame);
    }

    drawFrame();
  }

  function renderArenaView(key) {
    activeArenaKey = ARENAS[key] ? key : 'gp';
    const a = ARENAS[activeArenaKey];
    document.querySelectorAll('[data-arena]').forEach((btn) => {
      const on = btn.getAttribute('data-arena') === activeArenaKey;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    const img = document.getElementById('arena-img');
    const tag = document.getElementById('arena-tag');
    const title = document.getElementById('arena-title');
    const desc = document.getElementById('arena-desc');
    const cmds = document.getElementById('arena-cmds');
    if (img) { img.src = a.img; img.alt = a.alt; }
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
          <div class="mini-note-title">${esc(n.title)}</div>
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

  function renderDevNotesList(allNotes) {
    const wrap = document.getElementById('devnotes-timeline');
    const cntEl = document.getElementById('devnotes-count-txt');
    const toggleBtn = document.getElementById('toggle-all-notes-btn');
    if (!wrap) return;

    const q = dnQuery.trim().toLowerCase();
    const filtered = (allNotes || []).filter((n) => {
      if (dnTopic !== 'all' && n.topic !== dnTopic) return false;
      if (!q) return true;
      const hay = `${n.date} ${n.title} ${n.category} ${(n.bullets || []).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });

    const isFiltered = q.length > 0 || dnTopic !== 'all';
    const vis = (showAllNotes || isFiltered) ? filtered : filtered.slice(0, 4);

    if (!vis.length) {
      wrap.innerHTML = `<div class="subsys-card" style="text-align:center;color:var(--ink-muted)">No dev notes matched "${esc(dnQuery)}".</div>`;
    } else {
      wrap.innerHTML = vis.map((n) => {
        const bullets = Array.isArray(n.bullets) ? n.bullets : [];
        const isExp = expandedNoteIds.has(n.id) || q.length > 0;
        const shown = isExp ? bullets : bullets.slice(0, 3);
        const hiddenCnt = bullets.length - shown.length;
        return `
          <article class="note-entry">
            <div>
              <span class="note-date">${esc(fmtShortDate(n.date))}</span>
              <span class="note-topic ${esc(n.topic)}">${esc(n.topic_label)}</span>
            </div>
            <div>
              <h5 class="note-title">${esc(n.title)}</h5>
              ${(n.chips && n.chips.length) ? `<div class="note-chips">${n.chips.map((c) => `<span class="metric-chip">${esc(c)}</span>`).join('')}</div>` : ''}
              <ul class="note-bullets">${shown.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>
              ${bullets.length > 3 ? `<button type="button" class="note-more-btn" data-toggle-note="${esc(n.id)}">${isExp ? 'Collapse −' : `Read +${hiddenCnt} more point${hiddenCnt === 1 ? '' : 's'} +`}</button>` : ''}
            </div>
          </article>
        `;
      }).join('');
    }

    if (cntEl) cntEl.textContent = `Showing ${vis.length} of ${filtered.length} verified engineering entries`;
    if (toggleBtn) {
      if (isFiltered || filtered.length <= 4) {
        toggleBtn.style.display = 'none';
      } else {
        toggleBtn.style.display = 'inline-flex';
        toggleBtn.textContent = showAllNotes ? 'Show latest 4' : `Show All (${filtered.length})`;
      }
    }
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

    // GTA: Vice Grip Header Specs & Scrollytelling Panels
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
    if (dnSearch) {
      dnSearch.addEventListener('input', () => {
        dnQuery = dnSearch.value;
        if (STATE && STATE.engineering) renderDevNotesList(STATE.engineering.notes || []);
      });
    }
    document.querySelectorAll('[data-dn-topic]').forEach((btn) => {
      btn.addEventListener('click', () => {
        dnTopic = btn.getAttribute('data-dn-topic') || 'all';
        document.querySelectorAll('[data-dn-topic]').forEach((b) => b.classList.toggle('active', b === btn));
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
        if (nid) expandedNoteIds.add(nid);
        openProjectLibrary('notes');
        if (STATE && STATE.engineering) renderDevNotesList(STATE.engineering.notes || []);
        return;
      }
      const moreBtn = e.target.closest('[data-toggle-note]');
      if (moreBtn) {
        const nid = moreBtn.getAttribute('data-toggle-note');
        if (expandedNoteIds.has(nid)) expandedNoteIds.delete(nid);
        else expandedNoteIds.add(nid);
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
    renderArenaView('gp');
    bindEvents();
    initMaxPlayer();
    renderTeam();
    initMotionChoreography();
    initMarbleForgeCanvas();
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

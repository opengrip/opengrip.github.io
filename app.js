/* ==========================================================================
   OPENGRIP — STREAMER-FIRST SCROLLYTELLING & LIVE COMMUNITY ENGINE
   ========================================================================== */
(() => {
  'use strict';

  const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let STATE = null;
  let activeArenaKey = 'gp';
  let activeMarbleSkin = 'classic';
  let activeTierFilter = 'all';
  let activeSortKey = 'mmr';
  let ladderQuery = '';
  let showAllLadder = false;


  let activeArchiveTab = 'guide';
  let dnTopic = 'all';
  let dnQuery = '';
  let showAllNotes = false;
  const expandedNoteIds = new Set();

  const ARENAS = {
    gp: {
      title:'Grand Prix', tag:'ONE CONTINUOUS COURSE', img:'/assets/arenas/grand_prix.jpg',
      alt:'The final descent through the Eclipse Void',
      desc:'Race across the ceiling, spiral into the whirlpool and reach the cathedral first. Keep an eye on the cage. A portal lets the prisoner rejoin the pack on the final stretch.',
      cmds:['!boost', '!zap'],rule:'One boost per race. Save it for a clear stretch.',
    },
    lava: {
      title:'Collapse Royale', tag:'LAST MARBLE STANDING', img:'/assets/arenas/lava_royale.jpg',
      alt:'A crater surrounded by molten lava',
      desc:'Vote for Caldera, Frostfire, Sky Foundry, Reactor or Blackwater. Dodge the eruptions, outrun the avalanche or jump a kraken swipe. Last marble standing wins.',
      cmds:['!map 1–5', '!landslide', '!ice', '!gust', '!plume', '!curse'],rule:'One vote per viewer. Switch your pick before the draw. Use one hazard on the chosen map.',
    },
    abyss: {
      title:'Abyssal Rift', tag:'DEEP-SEA SURVIVAL', img:'/assets/arenas/abyssal_rift.jpg',
      alt:'The submerged ruins of the Abyssal Rift',
      desc:'Junglers ambush from the void. Hunters chase the smallest rivals. Foragers chain orbs and Surfers ride manta wakes. Grow big enough to swallow the competition.',
      cmds:['!manta', '!mine', '!feast'],rule:'Choose one move per match. Even the biggest marble can get cornered.',
    },
    tide: {
      title:'Midnight Tide', tag:'THE GETAWAY', img:'/assets/arenas/midnight_tide.jpg',
      alt:'The neon waterfront at twilight',
      desc:'Grab cash in the bank and outrun the police. Thread the train crossing, then take the bridge or flee by speedboat. Only one marble makes it home with the loot.',
      cmds:['!rush', '!smoke'],rule:'Choose one move in the first 15 seconds of each wanted level.',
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
        if (!current.item.classList.contains('active')) {
          railItems.forEach((it) => it.classList.toggle('active', it === current.item));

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
    emblemImg.addEventListener('load',lab.resume);
    lab.addEventListener('click',()=>{if(REDUCED_MOTION)lab.resume()});
    window.addEventListener('resize',lab.resume);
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

      // A circular inlay inside the glass. Crop the source to fill the rotating disc.
      if (activeMarbleSkin === 'sub-pfp' && emblemImg.complete && emblemImg.naturalWidth > 0) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle * 0.5);
        const radius=R*.91, side=Math.min(emblemImg.naturalWidth,emblemImg.naturalHeight);
        ctx.beginPath();
        ctx.arc(0,0,radius,0,Math.PI*2);
        ctx.clip();
        ctx.drawImage(emblemImg,(emblemImg.naturalWidth-side)/2,(emblemImg.naturalHeight-side)/2,side,side,-radius,-radius,2*radius,2*radius);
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
    lava:[[0,'Caldera'],[16,'Frostfire'],[22,'Sky Foundry'],[29,'Reactor'],[36,'Blackwater']],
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
        const url='/assets/reels/'+current+'.mp4'+(current==='lava'?'?v=five1':'');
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
      const chapterTitle=stage.querySelector('.film-bar span');
      if(chapterTitle)chapterTitle.textContent=key==='lava'?'5 MAPS · PICK A MAP':'JUMP TO A SCENE';
      video.pause();video.removeAttribute('src');
      video.poster='/assets/reels/'+key+'.jpg'+(key==='lava'?'?v=five1':'');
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
    const card = document.querySelector('.film-aside .arena-identity');
    if (card && !REDUCED_MOTION) card.animate?.([{opacity:.56,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:240});
    if (desc) desc.textContent = a.desc;
    if (cmds) {
      const help={'!map 1–5':'Pick one map. Each vote adds a ticket.','!boost':'Get a burst of speed','!zap':'Zap the leader from 11th or lower','!landslide':'Break the floor on Caldera','!gust':'Call in a gust of wind','!ice':'Freeze a patch of ground','!plume':'Trigger a radiation pulse','!curse':'Draw out the kraken','!manta':'Send a manta after the leader','!mine':'Drop a mine','!feast':'Spawn extra food','!rush':'Get a three-second speed burst','!smoke':'Break a police target lock'};
      cmds.innerHTML=a.cmds.map(c=>'<div class="cmd-line"><code class="cmd-pill">'+esc(c)+'</code><span>'+esc(help[c])+'</span></div>').join('');
    }
  }

  function renderPodiumAndLadder(ladder) {
    renderTopFive(ladder);
    if(!document.getElementById('ladder-tbody'))return;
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
          <div class="podium-info">
            <div class="podium-rank">RANK #${p.rank} · ${esc(p.division)}</div>
            <div class="podium-name" title="${esc(p.name)}">${esc(p.name)}</div>
            <div class="podium-meta">${p.wins}W · ${p.podiums} Podiums · ${p.win_pct}% Win</div>
          </div>
          <div class="podium-sr tabular">${p.mmr}<span>SR</span></div>
        </button>
      `).join('');
    }

    // Filter + Sort Table
    const q = ladderQuery.trim().toLowerCase();
    const filtered = players.filter((p) => {
      if (activeTierFilter === 'founders' && !p.is_founder) return false;
      if (activeTierFilter === 'top10' && !p.top10_badge) return false;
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
    const table=tbody?.closest('table');
    if(table)table.dataset.sort=activeSortKey;
    if (tbody) {
      if (!visible.length) {
        tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;color:var(--ink-muted);padding:28px">No players matched that filter.</td></tr>`;
      } else {
        tbody.innerHTML = visible.map((p) => `
          <tr class="ladder-row" tabindex="0" data-open-player="${esc(p.name)}">
            <td class="tabular" style="color:var(--ink-muted);font-weight:700">${p.qualified?'#'+p.rank:'—'}</td>
            <td>
              <div class="player-cell">
                ${avatarHtml(p)}
                <div>
                  <span class="player-name">${esc(p.name)}</span>
                  <span class="player-tags">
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
     4. COMMUNITY TOTALS
     ======================================================================== */
  function renderFounding100(sc, goals) {
    if (!sc) return;

    const claimedEl = document.getElementById('f100-claimed');
    const waitEl = document.getElementById('f100-waitlist');
    const pfpEl = document.getElementById('f100-pfp-goal');
    if (claimedEl) claimedEl.textContent = `${sc.founding_count ?? 0} / 100`;
    if (waitEl) waitEl.textContent = String(sc.waitlist_count ?? 0);
    if (pfpEl && goals) pfpEl.textContent = `${goals.subscribers} / ${goals.sub_goal}`;

  }

  const libraryRoutes = {guide:'dev-notes',notes:'build-log',eras:'history',arch:'architecture',reference:'reference'};
  function initCasebook(){
    const box=document.querySelector('.byte-demo');
    function bytes(value){
      const view=new DataView(new ArrayBuffer(4));
      view.setFloat32(0,value,true);
      return new Uint8Array(view.buffer);
    }
    const previous=bytes(1),actual=bytes(-4),target=bytes(1.5);
    function update(mode){
      const whole=mode==='four';
      const mask=Array.from(target,(v,i)=>whole||v!==previous[i]);
      const result=actual.map((v,i)=>mask[i]?target[i]:v);
      const value=new DataView(result.buffer).getFloat32(0,true);
      box.dataset.mode=mode;
      for(const b of box.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.repair===mode));
      for(const [id,data] of Object.entries({previous,actual,target,result})){
        box.querySelector('[data-value="'+id+'"]').innerHTML=Array.from(data,(v,i)=>
          '<i class="'+(id==='result'&&mask[i]?'updated':'')+'">'+v.toString(16).toUpperCase().padStart(2,'0')+'</i>').join('');
      }
      box.querySelector('.byteVerdict strong').textContent=(value>0?'+':'−')+Math.abs(value).toFixed(1);
      box.querySelector('.byteVerdict span').textContent=whole?
        'All four bytes match. The solver reads the intended position, and the next field stays intact.':
        'Only the third byte changed since the last CPU write. The fourth still comes from the GPU, so the strand jumps in the opposite direction.';
    }
    box.addEventListener('click',e=>{const b=e.target.closest('[data-repair]');if(b)update(b.dataset.repair);});
    update('one');
  }
  function bindCaseLinks(){
    document.querySelectorAll('[data-case]').forEach(a=>a.addEventListener('click',()=>{
      document.querySelector('[data-trace="'+a.dataset.case+'"]').click();
    }));
  }
  function renderLighting(groups){
    const examples=[
      ['Window reflections','Look at the same window across two frames. If the object it reflects moves, the ray must hit its new position. Reusing lighting from a previous frame for the new hit can leave a ghost image.'],
      ['Sunlight and local lamps','A nearby lamp casts light in a different direction from the sun. An object can be in sunlight and still block the lamp. Each shadow test needs the right light and geometry.'],
      ['Distant streetlights','A distant building may use a simpler model. If the renderer switches that model before its shadow data is ready, the shadow can pop as the camera pulls away.'],
      ['Beams and particles','A beam needs to stop at a wall. A particle needs to know where it hit. Both can ask the same scene geometry a question and use the answer for very different effects.']
    ];
    const dst=document.getElementById('ray-examples');
    if(!dst||dst.childElementCount||!groups?.length)return;
    dst.innerHTML=examples.map(([title,body],i)=>{
      const shaders=groups[i]?.shaders||[];
      return '<article class="og-ray"><h4>'+title+'</h4><p>'+body+'</p><div class="pass-grid">'+
        shaders.map(sh=>'<p><code>'+esc(sh.name)+'</code>'+esc(sh.desc)+'</p>') .join('')+'</div></article>';
    }).join('');
  }


  function installTimingLab(){
    const lab=document.querySelector('.lab-box');
    const cpu=lab.querySelector('[data-cpu]'),gpu=lab.querySelector('[data-gpu]');
    function update(){
      const c=Number(cpu.value),g=Number(gpu.value),time=Math.max(c,g);
      for(const [id,ms] of [['cpu',c],['gpu',g]]){
        lab.querySelector('#'+id+'-ms').textContent=ms+' ms';
        lab.querySelector('.lab-'+id).style.width=(ms/40*100)+'%';
      }
      lab.querySelector('.lab-result b').textContent=(1000/time).toFixed(1)+' FPS';
      lab.querySelector('.lab-result span').textContent=c===g?'Equal times':(c>g?'CPU':'GPU')+' limited';
      const improve=c===g?'Both stages need to finish sooner.':c>g?'A faster GPU still has to wait for the CPU.':'The GPU is still drawing when the CPU finishes its work.';
      lab.querySelector('.lab-result-text').textContent=improve+' '+(time<=1000/60?'Both fit the 60 FPS budget.':'The slower stage takes '+(time-1000/60).toFixed(1)+' ms more than the 60 FPS budget.');
    }
    lab.addEventListener('input',update);update();
  }
  function publicationFacts(data){
    const date=new Date(data.generated_at_utc);
    const dateLabel=Number.isFinite(+date)?date.toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'}):'Date unavailable';
    const time=document.getElementById('stats-date');
    if(time)time.textContent='Stream snapshot · '+dateLabel;
  }


  function initFrameGuide() {
    installTimingLab();bindCaseLinks();
    const guide=document.querySelector('.frame-guide');
    const choices=Array.from(guide.querySelectorAll('[data-trace]'));
    function choose(b) {
      for(const choice of choices){
        choice.setAttribute('aria-pressed',String(choice===b));
        document.getElementById(choice.getAttribute('aria-controls')).hidden=choice!==b;
      }
    }
    guide.addEventListener('click',e=>{
      const button=e.target.closest('[data-trace]');
      if(button)choose(button);
      const related=e.target.closest('[data-log-query]');
      if(!related)return;
      resetNotes();
      dnQuery=related.dataset.logQuery;
      document.querySelector('#devnotes-search').value=dnQuery;
      if(STATE?.engineering) renderDevNotesList(STATE.engineering.notes);
      openProjectLibrary('notes');
    });
  }


  function showProjectRoute(){
    const fragment=location.hash.slice(1);
    if(!fragment&&document.getElementById('dev-notes')){setArchiveTab('guide');return}
    if(!fragment)return;
    if(fragment==='inside-a-fix'||fragment.startsWith('entry-')){
      if(!document.getElementById('dev-notes')){location.replace('/dev/#'+fragment);return}
      chooseEntry(fragment==='inside-a-fix'?'hair':fragment.slice(6));return;
    }
    const tab=Object.keys(libraryRoutes).find(k=>libraryRoutes[k]===fragment);
    const topic=fragment==='lighting';
    const legacy=fragment==='faq'||fragment==='build-library'||fragment==='frame-lab';
    if(!document.getElementById('dev-notes')){
      if(tab||topic||legacy) location.replace('/dev/#'+fragment);
      else if(fragment==='leaderboard'&&!document.getElementById('leaderboard'))location.replace('/leaderboard/');
      return;
    }
    if(!tab&&!topic&&!legacy)return;
    if(focusEntry){focusEntry='';if(STATE?.engineering)renderDevNotesList(STATE.engineering.notes)}
    setArchiveTab(topic?'arch':tab||'guide');
    const target=document.getElementById(topic||fragment==='frame-lab'?fragment:'dev-notes');
    if(target instanceof HTMLDetailsElement)target.open=true;
    if(target)requestAnimationFrame(()=>target.scrollIntoView({block:'start',behavior:'instant'}));
  }
  document.addEventListener('click',e=>{
    const anchor=e.target.closest('a[href^="#"]');
    if(anchor&&anchor.hash===location.hash)showProjectRoute();
  });
  function openProjectLibrary(key = 'notes') {
    if (!document.getElementById('dev-notes')) { location.href='/dev/#'+libraryRoutes[key]; return; }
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
      btn.tabIndex=on?0:-1;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    Object.keys(libraryRoutes).forEach((k) => {
      const pane = document.getElementById(`hub-pane-${k}`);
      if (pane) pane.hidden = k !== tabKey;
    });
  }

  const portKeys=['desc','submit','tex','rt','res','buffer','dstorage','xmem'];
  const portDate=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
  const portClock=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'UTC'});
  let lastPort=null;
  function renderProgress(eng,date) {
    const p=eng?.progress,stamp=Date.parse(date);
    const count=x=>Number.isSafeInteger(x)&&x>=0&&x<=100000000;
    if(!p||!Number.isFinite(stamp)||(lastPort&&stamp<lastPort.stamp)||
       ![p.baseline,p.remaining,p.runtime,p.boundary,p.unclassified].every(count)||
       !p.baseline||p.remaining>p.baseline||p.runtime+p.boundary+p.unclassified!==p.remaining||
       !portKeys.every(k=>count(p.parts?.[k]))||portKeys.reduce((sum,k)=>sum+p.parts[k],0)!==p.remaining)return;
    const fmt=n=>n.toLocaleString('en-US');
    const percent=p.remaining?Math.min(99.9,Number((100*(1-p.remaining/p.baseline)).toFixed(1))):100;
    const labels={retired:percent.toFixed(1)+'%',rest:(100-percent).toFixed(1)+'%'};
    for(const key of ['baseline','remaining','runtime','boundary','unclassified'])labels[key]=fmt(p[key]);
    for(const key of portKeys)labels[key]=fmt(p.parts[key]);
    const when=(node,t)=>{node.dateTime=new Date(t).toISOString();node.textContent=portDate.format(t)+' · '+portClock.format(t)+' UTC'};
    const r=p.run;
    const run=document.querySelector('[data-port-run]');
    const hasRun=r&&Number.isFinite(Date.parse(r.ended))&&count(r.frames)&&count(r.seconds)&&['avg','med','low','peak'].every(key=>Number.isFinite(r[key])&&r[key]>=0&&r[key]<1e6);
    if(run){
      run.hidden=!hasRun;
      if(hasRun){
        for(const k of ['frames','seconds'])labels[k]=fmt(r[k]);
        for(const k of ['avg','low','med','peak'])labels[k]=r[k].toFixed(1);
        when(run.querySelector('time'),Date.parse(r.ended));
      }
    }
    document.querySelectorAll('[data-port-value]').forEach(el=>{
      const key=el.dataset.portValue;
      if(Object.hasOwn(labels,key))el.textContent=labels[key];
    });
    document.querySelectorAll('[data-port-stamp]').forEach(el=>when(el,stamp));
    const lf=eng?.live_focus;
    if(lf&&typeof lf.task==='string'&&lf.task.trim()){
      document.querySelectorAll('[data-focus-badge]').forEach(el=>{if(typeof lf.badge==='string'&&lf.badge.trim())el.textContent=lf.badge.trim()});
      document.querySelectorAll('[data-focus-task]').forEach(el=>el.textContent=lf.task.trim());
      document.querySelectorAll('[data-focus-detail]').forEach(el=>{if(typeof lf.detail==='string'&&lf.detail.trim())el.textContent=lf.detail.trim()});
    }
    document.querySelectorAll('[data-port-panel] .port-meter i').forEach(el=>{
      const part=el.closest('[data-system]')?.dataset.system;
      el.style.width=(part?(p.remaining?100*p.parts[part]/p.remaining:0):percent)+'%';
    });
    lastPort={stamp,doc:{measured_utc:new Date(stamp).toISOString(),metric:'Tracked translation code reduction',percent_retired:percent,baseline_lines:p.baseline,remaining_lines:p.remaining,runtime_lines:p.runtime,boundary_lines:p.boundary,unclassified_lines:p.unclassified,lines_by_subsystem:Object.fromEntries(portKeys.map(k=>[document.querySelector('[data-system="'+k+'"] th')?.textContent||k,p.parts[k]]))}};
    if(hasRun)lastPort.doc.run={source:'F3',ended_utc:new Date(Date.parse(r.ended)).toISOString(),elapsed_seconds:r.seconds,frames:r.frames,avg_fps:r.avg,median_fps:r.med,low_1_pct_fps:r.low,peak_fps:r.peak};
    const button=document.querySelector('[data-port-download]');
    if(button)button.hidden=false;
  }
  document.querySelector('[data-port-download]')?.addEventListener('click',()=>{
    if(!lastPort)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(lastPort.doc,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='opengrip-progress-'+lastPort.doc.measured_utc.slice(0,10)+'.json';
    a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
  });

  let oldestFirst=false;
  let focusEntry='';
  function clearEntry(){
    if(!focusEntry)return;
    focusEntry='';
    if(location.hash.startsWith('#entry-'))history.replaceState(history.state,'','#build-log');
  }
  function chooseEntry(id){
    setArchiveTab('notes');
    if(!STATE?.engineering)return;
    const note=STATE.engineering.notes.find(n=>n.id===id);
    focusEntry='';resetNotes();
    showAllNotes=false;
    focusEntry=note?id:'';
    if(note){
      closedNotes.delete(id);
      if(id==='hair')expandedNoteIds.add(id);
    }
    renderDevNotesList(STATE.engineering.notes);
    const panel=document.getElementById('dev-notes');
    requestAnimationFrame(()=>{
      panel.scrollIntoView({block:'start',behavior:'instant'});
      const heading=document.querySelector('#devnotes-timeline [data-entry] h4');
      if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true})}
    });
  }
  function renderStories(eng) {
    const root=document.getElementById('journal-stories');
    if(!root)return;
    const latest=eng.notes.find(n=>n.evidence!=='Code activity');
    const cards=[[latest?.id,'Latest note'],['work-2026-12-21','VRAM pager'],['work-rt-memory','Hardware ray tracing']];
    root.innerHTML=cards.map(([id,label])=>{
      const n=eng.notes.find(x=>x.id===id);
      if(!n)return '';
      return '<a href="#entry-'+esc(n.id)+'"><small>'+label+' · '+esc(fmtShortDate(n.date).split(',')[0])+'</small><strong>'+esc(n.title)+'</strong><i aria-hidden="true">↗</i></a>';
    }).join('');
    document.querySelectorAll('[data-activity-link]').forEach(a=>{
      const recent=eng.activity;
      a.hidden=!recent;
      if(recent)a.textContent=fmtShortDate(recent.date)+' · Since the last article, '+recent.changes+(recent.changes===1?' code change across ':' code changes across ')+recent.areas.join(', ')+'.';
    });
    const series=document.getElementById('history-caption');
    const first=eng.notes.at(-1);
    if(series&&latest&&first)series.textContent=fmtShortDate(first.date)+' – '+fmtShortDate(latest.date)+'  /  '+eng.eras.length+' chapters';
  }
  function renderReadingPath(notes){
    const panel=document.getElementById('reading-path');
    const card=notes.findIndex(n=>n.id===focusEntry);
    panel.hidden=card<0;
    if(card<0){panel.replaceChildren();return}
    const link=(n,label)=>n?'<a href="#entry-'+esc(n.id)+'" title="'+esc(n.title)+'">'+label+'</a>':'<span></span>';
    panel.innerHTML=link(notes[card+1],'← Earlier')+'<a href="#build-log">Full build log</a>'+link(notes[card-1],'Later →');
  }
  document.getElementById('chronology')?.addEventListener('click',e=>{
    oldestFirst=!oldestFirst;
    e.currentTarget.textContent=oldestFirst?'Oldest first ↑':'Newest first ↓';
    e.currentTarget.setAttribute('aria-pressed',String(oldestFirst));
    clearEntry();
    if(STATE?.engineering)renderDevNotesList(STATE.engineering.notes);
  });
  let journalStamp=0,readingJournal=false;
  async function refreshJournal(){
    if(!baseData || document.hidden || readingJournal)return;
    readingJournal=true;
    try{
      const feed='https://raw.githubusercontent.com/opengrip/opengrip.github.io/community-live/journal.json';
      const r=await readPublishedFeed(feed);
      if(!r.ok)return;
      const {engineering:eng,generated_at_utc:date}=await r.json();
      const stamp=Date.parse(date);
      if(!Number.isFinite(stamp)||stamp<=journalStamp||eng?.version!==1||!Array.isArray(eng.notes)||!eng.notes.length||!Array.isArray(eng.eras)||eng.reviewed<baseData.engineering.reviewed)return;
      if(stamp<Date.parse(baseData.generated_at_utc))return;
      journalStamp=stamp;
      renderProgress(eng,date);
      if(!document.getElementById('dev-notes'))return;
      const revision=JSON.stringify(eng);
      if(revision===lastArchive)return;
      const missing=location.hash.startsWith('#entry-')&&!focusEntry;
      STATE.engineering=eng;
      lastArchive=revision;
      renderEngineeringArchive(eng);
      if(missing)showProjectRoute();
    }catch{ /* The embedded edition stays readable during an outage. */ }
    finally{readingJournal=false}
  }


  const topics = {dx12:'DirectX 12', memory:'Memory', perf:'Performance', rt:'Ray tracing', shaders:'Shaders'};
  let developerView=false, lastNotesKey='';
  const closedNotes=new Set();
  function renderEngineeringArchive(eng){
    if(!eng)return;
    const total=eng.notes.length;
    document.getElementById('hub-tab-notes-btn').textContent='Build log ('+total+')';
    renderStories(eng);
    renderDevNotesList(eng.notes);
    document.getElementById('eras-list').innerHTML=eng.eras.map(e=>{
      const notes=eng.notes.filter(n=>n.date>=e.start&&n.date<=e.end);
      const first=notes.find(n=>n.id===e.entry)||notes[0];
      const link=n=>'<a href="#entry-'+esc(n.id)+'">'+esc(n.title)+' ↗</a>';
      const rest=notes.filter(n=>n!==first).sort((a,b)=>a.date.localeCompare(b.date));
      return '<article class="og-era"><div><small>'+esc(e.era)+'</small><time>'+esc(e.dates)+'</time></div>'+
        '<div><h5>'+esc(e.title)+'</h5><p>'+esc(e.detail)+'</p>'+(first?link(first):'')+
        (rest.length?'<details class="era-notes"><summary>'+rest.length+(rest.length===1?' more note':' more notes')+' in this chapter</summary><ul>'+
        rest.map(n=>'<li>'+link(n)+'</li>').join('')+'</ul></details>':'')+'</div></article>';
    }).join('');
  }
  function renderDevNotesList(allNotes) {
    const wrap=document.getElementById('devnotes-timeline');
    if(!wrap)return;
    const count=document.getElementById('devnotes-count-txt');
    const toggle=document.getElementById('toggle-all-notes-btn');
    const q=dnQuery.trim().toLowerCase();
    const words=q.split(/\s+/).filter(Boolean);
    const filtered=allNotes.filter(n=>{
      if(focusEntry)return n.id===focusEntry;
      if(dnTopic!=='all'&&!(n.topics||[n.topic]).includes(dnTopic))return false;
      const hay=[n.date,fmtShortDate(n.date),...(n.topics||[n.topic]).map(t=>topics[t]),n.title,n.intro,n.tech,n.evidence,...(n.bullets||[])].join(' ').toLowerCase();
      return words.every(w=>hay.includes(w));
    });
    if(oldestFirst)filtered.reverse();
    const paging=dnTopic==='all'&&!q&&!focusEntry;
    const vis=paging&&!showAllNotes?filtered.slice(0,4):filtered;
    const key=JSON.stringify([vis,developerView,dnTopic,q,showAllNotes,allNotes.length,focusEntry,oldestFirst]);
    if(key===lastNotesKey)return;
    lastNotesKey=key;
    renderReadingPath(allNotes);
    document.querySelector('.archive-notes-controls').hidden=!!focusEntry;
    count.textContent=focusEntry?'':vis.length+' of '+filtered.length+(filtered.length===1?' note':' notes');
    toggle.hidden=!paging||filtered.length<=4;
    toggle.textContent=showAllNotes?(oldestFirst?'Show first four':'Show latest four'):'All '+filtered.length+' notes';
    wrap.innerHTML=vis.map(n=>{
      const {topic,title,intro,tech,evidence}=n;
      const open=developerView?!closedNotes.has(n.id):expandedNoteIds.has(n.id);
      const visible=[title,intro,topics[topic],n.date,fmtShortDate(n.date),evidence].join(' ').toLowerCase();
      const deep=words.some(w=>!visible.includes(w));
      const status=evidence==='Rolled back'||evidence==='Open question'?'caution':evidence==='Code activity'?'auto':'';
      return `<article class="journal" data-topic="${esc(topic)}" data-entry="${esc(n.id)}">
        <div class="journal-meta"><time datetime="${esc(n.date)}">${esc(fmtShortDate(n.date))}</time>
          <span>${esc(topics[topic])}</span>
          ${evidence?'<b class="journal-proof '+status+'">'+esc(evidence)+'</b>':''}
          ${focusEntry?'':'<a class="note-link" href="#entry-'+esc(n.id)+'" aria-label="Open entry · '+esc(title)+'">Read entry ↗</a>'}
        </div>
        <div class="journal-body">
          <h4>${esc(title)}</h4>
          <p>${esc(intro)}</p>
          <details class="journal-tech" ${open||deep?'open':''}>
            <summary><span aria-hidden="true">&lt;/&gt;</span> Technical breakdown</summary>
            <div class="journal-inset">
              <p>${esc(tech)}</p>
              ${n.id==='hair'?document.getElementById('float-example').innerHTML:''}
              ${n.bullets?.length?'<section class="journal-source"><h5>How to check it</h5><ul>'+n.bullets.map(b=>'<li>'+esc(b)+'</li>').join('')+'</ul></section>':''}
            </div>
          </details>
        </div>
      </article>`;
    }).join('')||'<div class="journal-empty">No matching notes. <button type="button" data-reset-notes>Clear filters</button></div>';
    if(wrap.querySelector('.byte-demo'))initCasebook();
  }


  function resetNotes() {
    clearEntry();dnTopic='all'; dnQuery='';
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
    if(document.querySelector('.air-label')) document.querySelector('.air-label').hidden = viewers <= 0;
    if(document.querySelector('.signal-strip')) document.querySelector('.signal-strip').hidden = offline;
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
    const subs = Number(goals.subscribers ?? 0);
    const subGoal = Math.max(1, Number(goals.sub_goal || 200));
    const subPct = Math.min(100, Math.round((subs / subGoal) * 100));
    const subVal = document.getElementById('hero-sub-val');
    const subBar = document.getElementById('hero-sub-bar');
    const subNote = document.getElementById('hero-sub-note');
    if (subVal) subVal.textContent = `${subs} / ${subGoal}`;
    if (subBar) subBar.style.width = `${subPct}%`;
    if (subNote) {
      const rem = Math.max(0, subGoal - subs);
      subNote.textContent = 'Subscribers can use profile pictures and custom victory lines. '+(subs<225?'At 225 subscribers, we launch the website.':'Website goal reached!');
    }

    // Monumental Proof Counters
    animateCounter(document.getElementById('stat-subs'), subs);
    animateCounter(document.getElementById('stat-players'), ladder.total_players ?? 0);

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

    publicationFacts(data);
    renderLighting(tel.dxr_groups);

    const revision = JSON.stringify(data.engineering);
    if (revision !== lastArchive) {
      if(document.getElementById('dev-notes'))renderEngineeringArchive(data.engineering);
      lastArchive = revision;
    }

    // Unified Marbles Ladder
    renderPodiumAndLadder(ladder);

    // Founding 100 Monument
    if(document.getElementById('founding-100'))renderFounding100(sc, goals);

    // Footer UTC Timestamp
    const ft = document.getElementById('footer-sync-ts');
    if (ft && data.generated_at_utc) {
      ft.textContent = `${offline ? "Snapshot" : "Live sync"} · ${data.generated_at_utc.replace('T', ' ').replace('Z', ' UTC')}`;
    }
  }

  // The branch URL can serve an old round for several minutes. Resolve the
  // published revision once, then read only that immutable JSON snapshot.
  const feedRef='https://api.github.com/repos/opengrip/opengrip.github.io/git/ref/heads/community-live';
  const feedKey='opengrip.feed.revision.v1';
  let recentRef=null;
  const publicGet=(url,timeout)=>fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(timeout)});
  async function feedRevision(){
    const now=Date.now();
    let known=recentRef;
    try{
      const shared=JSON.parse(localStorage.getItem(feedKey));
      if(shared?.at>(known?.at||0))known=shared;
    }catch{}
    if(known&&now>=known.at&&now-known.at<95000&&/^[0-9a-f]{40}$/.test(known.sha))return known.sha;
    try{
      const r=await publicGet(feedRef,3500);
      if(!r.ok)return '';
      const sha=(await r.json())?.object?.sha;
      if(!/^[0-9a-f]{40}$/.test(sha))return '';
      recentRef={sha,at:now};
      try{localStorage.setItem(feedKey,JSON.stringify(recentRef))}catch{}
      return sha;
    }catch{return ''}
  }
  async function readPublishedFeed(url){
    if(url.startsWith('/'))return publicGet(url+'?t='+Date.now(),12000);
    const sha=await feedRevision();
    if(sha){
      try{
        const specific=await publicGet(url.replace('/community-live/','/'+sha+'/'),9000);
        if(specific.ok)return specific;
      }catch{}
    }
    return publicGet(url+'?t='+Math.floor(Date.now()/60000),12000);
  }

  const liveUrl='https://raw.githubusercontent.com/opengrip/opengrip.github.io/community-live/standings.json';
  const clubSearch=document.getElementById('founder-search');
  let listMode='founders';
  const wall=document.getElementById('founder-wall');
  function renderFounders(sc) {
    if(!wall)return;
    const queue=listMode==='waitlist', more=wall.querySelector('.og-more');
    const query=(clubSearch?.value||'').trim().toLowerCase().replace(/^[@#]/,'');
    const byRank=/^#?[0-9]+$/.test(clubSearch.value.trim());
    const list=(sc?.[listMode]||[]).filter(f=>byRank?f.rank===Number(query):!query||f.name.toLowerCase().includes(query));
    const grid=document.getElementById('founders-grid');
    grid.innerHTML=list.map(f=>'<li><span>#'+String(Number(f.rank)).padStart(3,'0')+'</span><b>'+esc(f.name)+'</b>'+(queue&&f.rank===101?'<em>Up next</em>':'')+'</li>').join('');
    document.getElementById('wait-total').textContent=sc?.waitlist_count??'';
    document.getElementById('queue-info').hidden=!queue;
    const expanded=wall.classList.contains('expanded');
    wall.classList.toggle('searching', !!query || list.length<=12);
    more.hidden=!!query || list.length<=12;
    more.textContent=expanded?'Show fewer':queue?'Show full waiting list':'Show all founders';
    more.setAttribute('aria-expanded',String(expanded));
    document.getElementById('founders-count').textContent=query?list.length+' matches':list.length+' listed';
    wall.querySelectorAll('[data-roster]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.roster===listMode)));
  }
  function chooseRoster(mode){
    if(!wall)return;
    listMode=mode;clubSearch.value='';
    wall.classList.remove('expanded');
    renderFounders(STATE?.sub_club);
  }
  wall?.querySelectorAll('[data-roster]').forEach(b=>b.addEventListener('click',()=>chooseRoster(b.dataset.roster)));
  wall?.querySelector('.og-more').addEventListener('click',()=>{
    const expanded=wall.classList.toggle('expanded');
    renderFounders(STATE?.sub_club);
    if(!expanded)wall.scrollIntoView({block:'start'});
  });
  const jumpQueue=document.getElementById('f100-waitlist')?.parentElement;
  if(jumpQueue){
    jumpQueue.setAttribute('role','button');jumpQueue.tabIndex=0;
    const go=()=>{chooseRoster('waitlist');wall.scrollIntoView({block:'start'});wall.querySelector('[data-roster=waitlist]').focus({preventScroll:true})};
    jumpQueue.addEventListener('click',go);
    jumpQueue.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go()}});
  }
  clubSearch?.addEventListener('input',()=>renderFounders(STATE?.sub_club));
  let publishedAt=0, checking=false, baseData;
  function freshness(){
    const minutes=Math.max(0,Math.floor((Date.now()-publishedAt)/60000));
    const text=!publishedAt?'Waiting for standings':minutes<1?'Updated just now':minutes<60?'Updated '+minutes+' min ago':'Last update '+new Date(publishedAt).toLocaleString();
    document.querySelectorAll('[data-standings-time]').forEach(node=>{
      node.textContent=text;
      node.classList.toggle('fresh',!!publishedAt&&minutes<20);
    });
  }
  async function refreshStandings(){
    if(checking || document.hidden || !baseData)return;
    checking=true;
    try{
      const res=await readPublishedFeed(liveUrl);
      if(!res.ok)throw Error('Feed unavailable');
      const update=await res.json(), stamp=Date.parse(update.generated_at_utc);
      if(!Number.isFinite(stamp)||stamp<=publishedAt||!Array.isArray(update.ladder?.players)||!Array.isArray(update.sub_club?.founders))return;
      const model={...baseData, ladder:update.ladder, goals:update.goals, generated_at_utc:update.generated_at_utc, sub_club:{...baseData.sub_club,...update.sub_club}};
      const selected=document.activeElement?.dataset?.openPlayer;
      const drawer=document.getElementById('player-drawer');
      const active=drawer&&!drawer.hidden?document.getElementById('drawer-name')?.textContent:null;
      hydrate(model,true);
      renderFounders(model.sub_club);
      if(active){
        if(model.ladder.players.some(p=>p.name===active))openPlayerDrawer(active);
        else {drawer.hidden=true;document.body.style.overflow='';}
      }
      if(selected)Array.from(document.querySelectorAll('[data-open-player]')).find(el=>el.dataset.openPlayer===selected)?.focus({preventScroll:true});
      publishedAt=stamp;
    }catch(error){
      if(!publishedAt)document.querySelectorAll('#top-five-rows,#ladder-count-txt,#founders-count').forEach(el=>el.textContent='Standings unavailable. Retrying shortly.');
    }finally{checking=false;freshness();}
  }
  async function fetchLiveState(){
    const res=await fetch('/data/snapshot.json',{cache:'no-cache'});
    if(!res.ok)return;
    baseData=await res.json();
    hydrate(baseData,true);
    renderProgress(baseData.engineering,baseData.generated_at_utc);
    if(document.getElementById('dev-notes')){
      document.addEventListener('visibilitychange',refreshJournal);
      setInterval(refreshJournal,60000);
      refreshJournal();
      return;
    }
    if(document.querySelector('.port-home')){
      document.addEventListener('visibilitychange',refreshJournal);
      setInterval(refreshJournal,60000);
      refreshJournal();
    }
    if(!document.querySelector('#founder-wall,#ladder-tbody,#top-five-rows'))return;
    document.addEventListener('visibilitychange',refreshStandings);
    setInterval(refreshStandings,60000);
    await refreshStandings();
  }

  /* ========================================================================
     7. EVENT DELEGATION & BOOTSTRAP
     ======================================================================== */
  function renderTopFive(ladder) {
    if (!ladder) return;
    document.querySelectorAll('[data-season]').forEach(el => {
      const amount = ladder[el.dataset.season];
      el.textContent = Number.isFinite(+amount) ? (+amount).toLocaleString() : '—';
    });
    const rows = document.getElementById('top-five-rows');
    if (!rows || !Array.isArray(ladder.players)) return;
    const top = ladder.players.filter(p => p.qualified && p.rank > 0)
      .sort((a,b) => a.rank - b.rank).slice(0,5);
    rows.innerHTML = top.map(p => `
      <div class="og-rank-row"><b class="og-place tabular">#${esc(p.rank)}</b>
        <strong>${esc(p.name)}</strong><span class="og-tier">${esc(p.division)}</span>
        <b class="og-rating tabular">${Number(p.mmr).toLocaleString()} SR</b>
      </div>`).join('') || '<p>Standings appear after the first placements.</p>';
  }


  function bindEvents() {
    // Marble Forge skin & action triggers
    document.querySelectorAll('[data-skin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeMarbleSkin = btn.getAttribute('data-skin') || 'classic';
        document.querySelectorAll('[data-skin]').forEach(b=>{b.classList.toggle('active',b===btn);b.setAttribute('aria-pressed',String(b===btn));});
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
    if(lSearch){
    const compact=window.matchMedia('(max-width:560px)');
    const choices=Array.from(document.getElementById('ladder-sort').options);
    const originalLabels=choices.map(opt=>opt.textContent);
    const labelSearch=()=>{
      lSearch.placeholder=compact.matches?'Search racers':'Search all ranked competitors...';
      choices.forEach((option,i)=>{
        option.textContent=compact.matches ? originalLabels[i].replace('SR Rating','SR').replace('Grip Coins','Coins') : originalLabels[i];
      });
    };
    compact.addEventListener('change',labelSearch);labelSearch();
    }
    document.getElementById('ladder-tbody')?.addEventListener('keydown',e=>{
      if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-open-player]')){e.preventDefault();e.target.click();}
    });
    if (lSearch) {
      lSearch.addEventListener('input', () => {
        ladderQuery = lSearch.value;
        if (STATE) renderPodiumAndLadder(STATE.ladder);
      });
    }
    document.querySelectorAll('[data-tier-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTierFilter = btn.getAttribute('data-tier-filter') || 'all';
        document.querySelectorAll('[data-tier-filter]').forEach((b) => { b.classList.toggle('active', b === btn);b.setAttribute('aria-pressed',String(b===btn)); });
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
    // Engineering Archive Drawer triggers & tabs
    ['closing-archive-btn', 'footer-archive-btn'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('click', () => openProjectLibrary('guide'));
    });

    document.querySelectorAll('[data-hub-tab]').forEach((btn) => {
      const key=btn.dataset.hubTab;
      const pane=document.getElementById('hub-pane-'+key);
      btn.id=btn.id||'library-'+key;
      btn.setAttribute('aria-controls',pane.id);
      btn.tabIndex=key===activeArchiveTab ? 0 : -1;
      pane.setAttribute('role','tabpanel');
      pane.setAttribute('aria-labelledby',btn.id);
      pane.tabIndex=0;
      btn.addEventListener('click',()=>{
        if(focusEntry){clearEntry();if(STATE?.engineering)renderDevNotesList(STATE.engineering.notes)}
        setArchiveTab(key);
        // Switch in place. Only links from elsewhere should scroll to this panel.
        history.replaceState(history.state,'','#'+libraryRoutes[key]);
      });
      btn.addEventListener('keydown',ev=>{
        const items=Array.from(btn.parentElement.querySelectorAll('[data-hub-tab]'));
        const i=items.indexOf(btn);
        const j={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:items.length-1}[ev.key];
        if(j===undefined)return;
        ev.preventDefault();
        const next=items[(j+items.length)%items.length];
        next.focus({preventScroll:true});next.click();
      });
    });

    const dnSearch = document.getElementById('devnotes-search');
    const list = document.getElementById('devnotes-timeline');
    list?.addEventListener('toggle', e=>{
      const entry=e.target.closest('[data-entry]');
      if (!entry || !list.contains(entry) || dnQuery.trim()) return;
      const set=developerView?closedNotes:expandedNoteIds;
      if(developerView?!e.target.open:e.target.open)set.add(entry.dataset.entry);
      else set.delete(entry.dataset.entry);
    },true);
    list?.addEventListener('click',e=>{
      if(e.target.closest('[data-reset-notes]')){
        resetNotes();renderDevNotesList(STATE.engineering.notes);dnSearch.focus();
      }
    });
    document.querySelectorAll('[data-reading]').forEach(btn=>btn.addEventListener('click',()=>{
      developerView=btn.dataset.reading==='tech';
      expandedNoteIds.clear();closedNotes.clear();lastNotesKey='';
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
    if(document.querySelector('.frame-guide'))initFrameGuide();
    if(document.querySelector('#game-film')){initReels();renderArenaView('gp');}
    bindEvents();
    initMaxPlayer();
    initMotionChoreography();
    const lab=document.querySelector('.skin-lab');
    lab?.addEventListener('toggle',()=>{
      if(lab.open&&!lab.dataset.ready){lab.dataset.ready='1';initMarbleForgeCanvas();}
      else if(lab.open){window.dispatchEvent(new Event('resize'));lab.resume?.();}
    });
    const initialHash = location.hash;
    fetchLiveState().then(() => {
      if (location.hash !== initialHash) return;
      // Live emotes, rankings and founder rows move section anchors after first paint.
      if (['#max', '#vice-grip', '#marbles', '#founding-100', '#merch'].includes(initialHash)) {
        document.getElementById(initialHash.slice(1))?.scrollIntoView({block: 'start', behavior: 'instant'});
      } else {
        showProjectRoute();
      }
    });



  });
})();

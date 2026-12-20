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

  const libraryRoutes = {faq:'faq',guide:'dev-notes',notes:'build-log',eras:'history',arch:'architecture',reference:'reference'};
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
    installTimingLab();initCasebook();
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
    if(!fragment)return;
    const tab=Object.keys(libraryRoutes).find(k=>libraryRoutes[k]===fragment);
    const topic=['lighting','inside-a-fix'].includes(fragment);
    const legacy=fragment==='build-library'||fragment==='frame-lab';
    if(!document.getElementById('dev-notes')){
      if(tab||topic||legacy) location.replace('/dev/#'+fragment);
      else if(fragment==='leaderboard'&&!document.getElementById('leaderboard'))location.replace('/leaderboard/');
      return;
    }
    if(!tab&&!topic&&!legacy)return;
    setArchiveTab(topic?'faq':tab||'guide');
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

  function renderEngineeringArchive(eng) {
    if (!eng) return;
    const totalN = Number(eng.notes_count || (eng.notes || []).length || 0);
    const cntBtn = document.getElementById('archive-total-count');
    if (cntBtn) cntBtn.textContent = String(totalN);
    const tabBtn = document.getElementById('hub-tab-notes-btn');
    if (tabBtn && totalN > 0) tabBtn.textContent = `Build log (${totalN})`;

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

    const eraTitles=['The first picture and hardware ray tracing','Managing video memory','Fixing the shoreline, lighting and hair','Connecting the engine to Windows','Retiring duplicate work','Direct GPU access and shader changes','One buffer for shared graphics data'];
    const eraNotes=['The first build averaged 3.9 FPS. The team then brought up hardware ray tracing and checked that all 26 identified shader programs compiled.','Temporary graphics settings moved into CPU-visible video memory. The team also reduced repeated copies and changed how long GPU resources stayed allocated.','A frame recorder helped track down black sand, missing eye lighting and hair artifacts. Later tests recorded a faster boat scene.','The engine started passing resource and command information directly to the PC renderer. GPU texture conversion and parallel loading followed.','The team removed duplicate resource tables and retired console-specific ray-tracing components. Lines removed measure code size, not speed.','The renderer fetched triangle data directly for ray tracing. The team also worked on buffer lifetimes, shader precision and cache reuse.','A 100 MiB region moved to one GPU resource. The team also restored the return path for water heights.'];
    const erasEl = document.getElementById('eras-list');
    if (erasEl && Array.isArray(eng.eras)) {
      erasEl.innerHTML = eng.eras.map((e,i) => `
        <div class="era-row">
          <div>
            <div class="note-date" style="color:var(--cyan)">${esc(e.era.replace("Era","Experiment"))}</div>
            <div class="meta-k" style="margin-top:2px">${esc(e.dates.replace(' (Active)',''))}</div>
          </div>
          <div>
            <strong style="display:block;margin-bottom:4px;font-family:var(--font-display)">${esc(eraTitles[i]||e.title)}</strong>
            <span style="font-size:0.86rem;color:var(--ink-soft)">${esc(eraNotes[i]||e.detail)}</span>
          </div>
        </div>
      `).join('');
    }

  }

  const noteCopy = new Map([
 [
  "dn-1",
  [
   "dx12",
   "Why the boat finally floated",
   "The waves looked right, but the boat sat too low. Once the physics system got the water height again, the boat stayed afloat through the scene change.",
   "The GPU generates the ocean surface. Restoring the readback gave CPU buoyancy calculations access to that result. The same build also recorded rendering commands directly through DirectX 12 and batched changes to a separate memory region called Slice 2.",
   [],
   "2026-12-13"
  ]
 ],
 [
  "dn-2",
  [
   "memory",
   "One home for 100 MiB of graphics data",
   "The game kept extra copies of the same data and spent time checking which one was current. We put that region in one place on the graphics card.",
   "Slice 4 now uses a single GPU resource. CPU writers report the ranges they changed, leaving GPU-written data intact. The team also moved texture preparation out of the repeated upload path.",
   [],
   "2026-12-12"
  ]
 ],
 [
  "dn-3",
  [
   "dx12",
   "A shorter route from the game to the GPU",
   "Hundreds of drawing instructions per frame could finally go straight to Windows. The processor spent less time preparing the scene.",
   "The direct draw path records into ID3D12GraphicsCommandList7. The tracked command-list calls fell from 10,500 to 21, and CPU preparation fell below 10 ms in this test. Those counts refer to calls in the old path, not the number of objects drawn.",
   [
    "Massive multi-subsystem layer-rip sprint live on stream (0 errors, 0 panics, 0 TDRs): direct PC draw path is now live, routing hundreds of draws/frame straight onto Windows ID3D12GraphicsCommandList7 while clearing the two main legacy draw gates (flags 1,459 -> 0, udata 440 -> 0) and unlocking the final gate toward 80-90% direct PC draws.",
    "legacy command-list translation dropped ~98% from 10,500 calls (139 ms) down to 21-22 calls (6.1-6.6 ms) with 0.0 deferred pieces.",
    "no-VirtualProtect static freeze cut write-watch traffic 40% (5.7 -> 3.2-3.9 MB/f), dropped unwatched copies to 0.0 MB/f, and brought watch overhead to 2.0-2.4 ms.",
    "even unoptimized fast test builds hit 41.6 FPS outdoors with CPU prep breaking under 10 ms (9.7 ms)",
    "and upgraded the F3 HUD with 5s gameplay Peak FPS, live VRAM->RAM spill, RAM->Disk pagefile spill, and Texture Queue readouts."
   ],
   "2026-12-10"
  ]
 ],
 [
  "dn-4",
  [
   "rt",
   "Reflections at full resolution",
   "We raised the resolution of reflections and changed how the game prepares lighting effects for reuse.",
   "The build paired full-resolution reflections with DLSS Ray Reconstruction preset F. It also split the pipeline library into 32 parts and compacted static ray-tracing geometry to reduce its memory footprint.",
   [
    "Landed a major Wave of permanent PC-port upgrades across RT, PSO caching, memory, and synchronization: enabled full-res RT reflections (technique 10/11 + 16x16 LDS temporal resolve halo fix + Stock Ultra ray counts) paired with DLSS-RR Preset F and 1x1 GPU auto-exposure.",
    "shipped static BLAS compaction + suballocator, O(1) 320-byte BLAS cache key, and idle BLAS VRAM eviction.",
    "sharded ID3D12PipelineLibrary into 32 independent mapped shards (eliminating monolithic save stalls) with PSO warming dedup and parallel background workers for instant boot.",
    "added NVIDIA DRS 0x001ABC0F 2 GB shader heap cap and Zen 5 ThinLTO + PGO release build pipeline.",
    "wired native WaitOnAddress fence hook and gated dev-only diagnostics modules out of release builds.",
    "and actively testing Phase B.4 4 KiB write-watch graphics heap & barrier routing."
   ],
   "2026-12-10"
  ]
 ],
 [
  "dn-5",
  [
   "shaders",
   "Why a math shortcut showed up in glass",
   "A tiny difference in how a graphics chip divides numbers can change where a reflection lands. We used more precise math for glass and screen-space reflections.",
   "Shader translator versions 24 and 25 restored exact floating-point division on sensitive paths. Other changes widened memory transfers to 128 bits and adjusted how shadow calculations divide work across 32 lanes.",
   [
    "Upgraded the live RDNA2-to-SM6.6 DXIL shader translator to v24/v25: added LDG.E.128 flat loads, LDS.128/STS.128 vector bounds, and diamond fusion.",
    "fixed USER_ZERO mesh flicker, exact fdiv glass/SSR artifacts, and Wave32 tiled shadow folding.",
    "trimmed dead legacy RT paths and hardened Layer 2/3 VRAM eviction and texture-destroy block clearing."
   ],
   "2026-12-09"
  ]
 ],
 [
  "dn-6",
  [
   "perf",
   "A memory cleanup removed a long pause",
   "The renderer sometimes tried to track memory it had already given back. Stopping that wasted work removed a pause that could cost an entire frame.",
   "Retired CPU-visible GPU addresses could trigger fresh tracking allocations. Blocking those allocations removed a reported 45 ms stall. This build averaged 42.3 FPS and recorded a 25.3 FPS 1% low.",
   [
    "decoupled dynamic descriptor tables into a 69 MiB non-watched WB ring (-40% w4k)",
    "shipped lock-free partial_until/epoch texture bypass, HOT_FRAMES 8->2, and MEM_WRITE_WATCH cold-freeze lifting 1% lows to 25.3 FPS (+29% vs prior PB) with 63.4 FPS live peak.",
    "hooked native sga::Texture lifecycle (Init/EnsurePlaced/Destroy) + Slice 4 lock-free writeback bitmap (-45% watch_ask)"
   ],
   "2026-12-08"
  ]
 ],
 [
  "dn-7",
  [
   "memory",
   "Fewer checks on memory the CPU can reach directly",
   "The CPU can write some data straight into graphics memory. We changed where those writes land and how the CPU reads results back.",
   "Two allocation pools moved to the direct ReBAR path. The WATCH_TOP measurement dropped 56%. Readback used cacheable memory, and split barriers separated the start and completion of GPU synchronization.",
   [],
   "2026-12-08"
  ]
 ],
 [
  "dn-8",
  [
   "perf",
   "How smooth was a 40 FPS run?",
   "The average reached 39.9 FPS, but the slowest frames still felt different. The 1% low was 23 FPS, a better indication of the dips viewers could see.",
   "The 1440p Ultra run used hardware ray tracing without frame generation. Median performance was 40.7 FPS and the fastest five-second window reached 56.3 FPS. The team also retired the older ray-tracing implementation.",
   [
    "Retired dead legacy native module (-9,687 lines, 100% superseded by native DXR 1.1 native module), backed the 227 MB 5-slice graphics heap with native 4 KiB MEM_WRITE_WATCH (eliminating g64k VEH faults), backed Slice34 triple-ring pool in-place via OpenExistingHeapFromAddress1 (0 VRAM, 0 w4k), cached refused GetWriteWatch spans (-82% refused syscalls), cut pinned shadow RAM from 983 MB down to 79-296 MB via Weak<Shadow>, ported a D3D12 TLSF texture pool allocator, and enabled GPU_TLAS_ONLY_EMPTY=1 to stop spinning reflections."
   ],
   "2026-12-07"
  ]
 ],
 [
  "dn-9",
  [
   "memory",
   "Giving incoming textures room to land",
   "Textures need temporary space while they move to the graphics card. A reusable pool gave those transfers a predictable place to go.",
   "This batch used a 256 MB upload pool. The test recorded 98.6% high-quality textures and 9.9 GB of video memory in use. The 1% low was 17.3 FPS.",
   [
    "Shipped three focused performance batches: Batch 04 enabled release LTO, clean defaults/presets, read-only trampolines, and purged dead preflight scaffolding.",
    "Batch 05 fixed native module heap thrash, native module upload caps, retired_q draining, native module WC TLB shootdowns, and GPU-wait ahead/present.",
    "Batch 06 tuned native module to a 256 MB pool, skipped redundant once-texture digests, whitelisted texback readbacks, and prepped Agility SDK.",
    "Live BATCH06 run verified 33.1 FPS avg, 46.6 peak, 17.3 FPS 1% low, 9.9 GB VRAM, 98.6% HQ textures (5 ms mean), and 0 crashes (Batch 07 mid-frame SetDescriptorHeaps elimination and JOIN_BARRIERS/BARRIER_OPT defaults up next)"
   ],
   "2026-12-07"
  ]
 ],
 [
  "dn-10",
  [
   "memory",
   "Keeping graphics memory valid until work finishes",
   "A memory block could be handed back while the graphics card still needed it. We tightened the rules for when it was safe to reuse.",
   "The first three stability batches addressed ReBAR resource lifetime, enhanced barriers, Windows I/O and ray-tracing resource bindings. These changes targeted incorrect reuse and ordering across the CPU and GPU.",
   [
    "Completed a three-batch P0 stability sweep with zero regressions: Batch 01 eliminated Layer 2 ReBAR use-after-free/leaks, grcBuffer Destroy mask bugs, ABA slot races, peek_all_overlapping gaps, and WC TOCTOU.",
    "Batch 02 hardened RT UAV barriers, Enhanced Buffer Barrier sync/leaks, Rec aliasing, multi-list UAVs, ahead barriers, and loading-screen VRAM leaks.",
    "Batch 03 fixed DirectStorage IoRing safety, RT bindless R16_UINT/NaN handling, RT pool/compaction, DXBC alignment, and Streamline Reflex/hudless hooks."
   ],
   "2026-12-07"
  ]
 ],
 [
  "dn-11",
  [
   "dx12",
   "Preparing a frame on several CPU threads",
   "Different parts of the scene can be prepared at the same time. We enabled that path by default so more CPU threads could share the work.",
   "Render workers recorded directly to DirectX 12 command lists. The configuration enabled 16 logical threads and used enhanced buffer barriers to order dependent operations.",
   [
    "Flipped native runtime config on by default for direct parallel SubRenderThread ID3D12GraphicsCommandList recording, cached ID3D12GraphicsCommandList7 with PC-safe per-resource D3D12_BUFFER_BARRIER Enhanced Barriers, eliminated black flickers via native runtime config + bounded raw_root_srv, enabled 16T SMT worker defaults (UNLOCK_AFFINITY=2, WIDE=8, LAND=4), wired live zero-restart runtime toggles + 2 MB parallel texture detile, and shipped crash-proof AVX2 vmovntdqa (+mfence) streaming loads for >=256 KiB linear WC textures and >=2 MiB pause-menu maps."
   ],
   "2026-12-06"
  ]
 ],
 [
  "dn-12",
  [
   "memory",
   "Sending frequently changing data straight to the card",
   "Some small updates took a detour through system memory. We started writing eligible updates directly into memory on the graphics card.",
   "The GPU_UPLOAD path exposes a 512 MB allocation through Resizable BAR. Buffer allocation and release now track which ranges can use that path and which still need staging.",
   [
    "Installed native grcBuffer::Init/AllocBufferMem/Destroy hooks plus 5 verified Final Ranges hooks (TexLock/TexUnlock/PagerWB/RelOne/RelBundle), moved pool_idx=1 buffers to zero-copy D3D12 GPU_UPLOAD ReBAR (DIRECT_BAR raised to 512 MB cap cutting WATCH_TOP 3x), added 4 MiB pooled ReBAR DIRECT_SLABS, triple-buffered Slice34 ReBAR pools, native STREAMED_CHUNKS for pgStreamer, DynamicRingAlloc 256-byte native CBV alignment detour, and cache-line-padded Win32 SRWLOCK + lock-free SHADER_HEAPS snapshots."
   ],
   "2026-12-06"
  ]
 ],
 [
  "dn-13",
  [
   "dx12",
   "Fitting the game’s resource directory onto the GPU",
   "The renderer needs a directory that tells it where to find textures and buffers. We resized that directory to fit the graphics card’s limits.",
   "The graphics heap layout went from 216 segments to 92. That put the descriptor tables inside the supported range. A separate compute pass started rearranging incoming texture data asynchronously.",
   [
    "Completed Layer 1 native descriptor tables (InitGraphicsHeaps segment clamp 216 -> 92 fitting 100% inside NVIDIA's in-place descriptor heap, TableGroup bitmasks, View::Placed direct_cbv, Present GPU-fence recycling, 6-site 256B CBV align), moved async CS_Detile onto the COMPUTE queue, skipped dead card.before hashes for inline_rb (16 -> 0 hash passes/f), and enabled allocator_trim + slot_evict + 2 GB ReBAR defaults (cutting VRAM 13.0 -> 10.7 GB and shared spill 3.1 -> 2.1 GB)"
   ],
   "2026-12-05"
  ]
 ],
 [
  "dn-14",
  [
   "rt",
   "Ray tracing reads geometry directly",
   "Light rays need to know which surfaces they hit. We gave the ray tracer direct access to the same triangles used to draw the scene.",
   "The DXR 1.1 path fetched vertex and index buffers through bindless descriptors. All 64 checks in that test passed. Its reported 1% low improved by 35% against the comparison build.",
   [
    "Ported strict native DXR 1.1 RT stack with direct bindless VB/IB triangle fetch (native runtime config), blake3 BLAS/TLAS deduplication, safe AS ping-pong retention, normalized 9-sample Poisson shadow blur, and TLAS/shader crash fixes, reaching 99.9%+ live DXR 1.1 TLAS/bind parity with 0 skips.",
    "Also wired exact F3 1% low / /frametimes telemetry and lifted 1% lows +35% / 0.1% lows +74%."
   ],
   "2026-12-05"
  ]
 ],
 [
  "dn-15",
  [
   "dx12",
   "Letting Windows use more of the CPU",
   "The original scheduling rules restricted which cores could work on a frame. We lifted that restriction and moved more rendering tasks onto Windows.",
   "The first four changes included removing a seven-core affinity mask and shifting DirectX 12 and ray-tracing work onto PC execution paths. Memory synchronization and shader work were still ongoing at this point.",
   [
    "Step 2A/2B added lazy WC_BAR for read-only ReBAR buffers, frozen-gap splits in AskTask::Run, default-on ws_readback skipping, and cold_freeze on ws_muted buffers."
   ],
   "2026-12-04"
  ]
 ],
 [
  "dn-16",
  [
   "memory",
   "Releasing textures the game no longer needs",
   "Old textures were taking up space that new scenes could use. Connecting the game’s release signal freed about 1.26 GB from the tracked texture allocation.",
   "The renderer now responds to FreeStreamingTextureMem. This pass also compacted shader bindings and grouped static ray-tracing allocations into larger blocks.",
   [
    "Eliminated the last 3 core runtime root-signature leaks via post-DCE root/user_data compaction, cut card_copies VRAM by -196 MB and CARD_COMPARE/copybacks by -97%/-42% via native heap classes, hooked FreeStreamingTextureMem for native texture eviction freeing -1.26 GB title_tex, trimmed hw_rt workspace VRAM from 69 -> 25 MB while preserving car trim via evict_slots, suballocated static BLASes into dedicated static_blas_slabs (99% HW RT match, 0 crashes), and enabled native runtime config by default."
   ],
   "2026-12-03"
  ]
 ],
 [
  "dn-17",
  [
   "dx12",
   "Less code between a draw and the graphics card",
   "We removed a redundant stage from the renderer. That made the path easier to follow when a scene drew incorrectly.",
   "The change retired a layer of roughly 1,983 net lines and moved ray-tracing parameters into root constants. The line count describes code removed, not time saved per frame.",
   [
    "Ripped out the entire native module / native runtime config layer (-1,983 net lines in one commit, , verified 6,724 frames / 0 crashes) and eliminated the bindless RT sentinel root constant while unblocking wholly-unmapped bindless slot_evict (34.2 median FPS, 44.7 peak, 0 sub-10 freezes, 11.42 GB VRAM peak, 94% HW RT match)"
   ],
   "2026-12-03"
  ]
 ],
 [
  "dn-18",
  [
   "perf",
   "Two systems were waiting on each other at the water",
   "Water updates could freeze when two parts of the renderer each held a lock the other needed. We changed how they coordinate.",
   "The deadlock involved the texture readback ticket table and the physical memory map. Separate fixes addressed a GPU page fault and flicker in calculations spanning 64 shader lanes.",
   [
    "Fixed the AB-BA lock-order deadlock between texback::TICKETS and xmem::PHYSICAL during water readback, eliminated 0x887A0006 GPU MMU page faults by raising the bury_lag floor to 48 -> 64, restored Wave64 waveGetLaneIndex & split s_mov_b32 mask-copy fix cutting interview black flicker, shipped immediate wake-on-remap texture streaming + DirectStorage write wake, landed REPLACED refcount guard / dstorage file leak fix / AHEAD_WORKERS=4 / HW_RT_POOL=1, and deleted runtime module (-480L) plus native runtime config/WIDE_SPIN/GUARD_HOT (-231L)"
   ],
   "2026-12-03"
  ]
 ],
 [
  "dn-19",
  [
   "memory",
   "Reusing scratch space instead of throwing it away",
   "The texture converter kept shrinking its workspace and then asking for it back. We stopped that repeated allocation cycle.",
   "The change targeted the scratch allocator used for GPU texture detiling. A 7,629-frame test recorded a steady average of 33.6 FPS and no errors.",
   [
    "Deleted native module (-889L) and fixed gpu_detile Scratch::trim thrash (33.6 steady avg FPS, 7,629 frames, 0 errors), deleted native module (-401L) with lock-free argument_copies & XMA audio decoder thread priority boost, eliminated 26-67 cross-queue GPU fence waits/frame, shipped zero-copy card_steps fast path & restored DLSS Quality 1707x960, split DirectStorage BCPack from raw/zlib, deleted native module & runtime module (-700L), deleted native runtime config / SEND_BAR / DIRECT_WC_BAR (-860L), and tuned 9800X3D 4/4/4 worker threads (+2.3 med FPS)"
   ],
   "2026-12-03"
  ]
 ],
 [
  "dn-20",
  [
   "rt",
   "Building the ray-tracing scene on PC",
   "We removed a console-specific dependency that prepared scene geometry for ray tracing. The PC renderer could now take over that work.",
   "A compute shader rebuilt the leaf records used by the geometry hierarchy. This change also introduced native DirectX 12 fences to signal when submitted work had finished.",
   [
    "Shipped direct native ExecuteIndirect, deleted broken CarryRing (-356L), deleted descriptor_sites/write_sites/global memcpy hook (-1,360L), deleted sync_heaps/port_descriptors/port_journal (-1,400L, 6096954, heaps_wait=0.0ms), skipped 40k/f draw::bind QPC timers, ripped legacy dstorage I/O modes & xmem Wine shims (-570L), ripped indirect/merge (-1,060L) + Stage 3A pure-Rust DXR prebuild, 100% deleted XboxBvhBuilder.dll via Stage 3B native REHYDRATE_LEAVES_HLSL (97% RT match, 0 sub-10 freezes), shipped native ID3D12Fence, and offloaded card_before to core runtime (send 1.4ms -> 0.2ms)"
   ],
   "2026-12-03"
  ]
 ],
 [
  "dn-21",
  [
   "dx12",
   "Connecting the engine to Windows in more places",
   "The game could hand more of its work directly to the PC renderer. One memory cleanup task also moved off the busiest thread.",
   "This checkpoint recorded 25 active engine integration points. The memory sweep moved off the critical path, and the build reported a 482 MB reduction in RAM use.",
   [
    "Landed +2,791 lines of native CoreEngine v9 D3D12 hook infrastructure across and : Native Hooks #3 (indirect draws/dispatches), #4 (CBV/null-SRV), and #5/#6 bringing Gripped.exe to 25 live native hooks inside native module (+1,586 lines), runtime module (+382 lines), and native module (+254 lines)",
    "Also offloaded sweep off the main thread in native module, added a 64 KiB placed UAV pool, trimmed RT workspaces by -482 MB VRAM, and fixed prelude scratch."
   ],
   "2026-12-02"
  ]
 ],
 [
  "dn-22",
  [
   "perf",
   "Keeping the SSD busy during scene changes",
   "Fast storage only helps when the game asks for data early enough. We restored the workers that read and prepare textures ahead of the camera.",
   "Eight DirectStorage workers handled file reads at normal priority. Six additional workers prepared textures in advance, separating disk access from the work needed before upload.",
   [
    "Restored 8 normal-priority DirectStorage I/O workers and 6 ahead texture workers in runtime module so NVMe asset streaming keeps full throughput without starving background texture uploads."
   ],
   "2026-12-02"
  ]
 ],
 [
  "dn-23",
  [
   "perf",
   "Why adding more workers made the wait worse",
   "Several CPU threads kept lining up to change the same records. We reduced the number of times they had to wait for exclusive access.",
   "The lookup path now checks lock state before attempting a write. The team also removed unnecessary queue drains and reduced competition between worker threads.",
   [],
   "2026-12-02"
  ]
 ],
 [
  "dn-24",
  [
   "perf",
   "A 60 ms pause before the scene could draw",
   "Repeated requests for temporary memory could stall more than three frames at 60 FPS. Reusing that space removed a large source of startup work.",
   "The trace attributed about 60 ms to ray-tracing workspace and metadata allocation. This pass also adjusted cold-start streaming and prepared cached data before drawing.",
   [
    "Eliminated 60 ms DXR workspace and metadata allocation churn in native module, paced cold-start texture/asset streaming in native module and native module to smooth opening frames, and added offline gripped warm --pack pipeline library packing in native module and runtime module."
   ],
   "2026-12-02"
  ]
 ],
 [
  "dn-25",
  [
   "perf",
   "A cleaner shutdown and a clearer memory meter",
   "Closing the game could leave it running in the background. We fixed the exit path and clarified what the shared-memory number meant.",
   "The process now exits when its window closes. The HUD distinguishes shared GPU memory from dedicated VRAM. Shared usage by itself cannot establish that the card ran out of memory.",
   [
    "Cleaned the Phase 4 shader cache path in host.runtime module, fixed permanent window-close exit handling in core runtime module (+84 lines) so closing the window exits cleanly instead of hanging background threads, and made the F3 HUD shared-memory readout label accurate in native module."
   ],
   "2026-12-02"
  ]
 ],
 [
  "dn-26",
  [
   "rt",
   "Keeping ray-tracing updates from colliding",
   "Two updates could try to write to the same chunk of graphics memory. We put those writes in order and protected the table that points to the geometry.",
   "The Blackwell path serialized writes to shared BVH allocations and guarded changes to the live BLAS table. The build also reduced how much shared memory stayed pinned.",
   [
    "Serialized Blackwell BVH slab writes and guarded live blas_table patches in hw_rt.runtime module to prevent concurrent GPU read/write hazards on RTX 5080, while cutting loose shared-RAM pins across native module, native module, and runtime module to reduce WDDM spillover under heavy loads."
   ],
   "2026-12-02"
  ]
 ],
 [
  "dn-27",
  [
   "rt",
   "Keeping an object alive until its last reflection",
   "An object can leave the camera’s view while the GPU is still tracing rays against it. We delayed recycling its memory until that work finished.",
   "A top-level acceleration structure references geometry in lower-level structures. The renderer now holds those BLAS allocations until the GPU fence for the referencing TLAS work completes.",
   [
    "Extended exact GPU-fence lifetime tracking in native module so deferred BLAS GPU buffers retire only after every in-flight TLAS command list confirms D3D12 fence completion (letting BLAS_RETIRE_DELAY_FRAMES drop 6 -> 4 safely), and updated acquire_workspace to reuse GPU-fence-completed workspaces immediately while capping kept burst buffers at 8 MiB."
   ],
   "2026-12-02"
  ]
 ],
 [
  "dn-28",
  [
   "memory",
   "Replacing a timing guess with a completion signal",
   "The renderer used to estimate when the GPU was done with a block of memory. Now it waits for a signal from the work that used it.",
   "Per-command-list DirectX 12 fences replaced the submission watermark. The change covers ray-tracing workspaces and geometry that changes as a character moves.",
   [
    "Replaced heuristic submit_watermark retirement guesses in native module and native module with exact per-HostList D3D12 GPU completion fences so BLAS/TLAS workspaces and skinned character BLASes are never reused before the GPU finishes executing them.",
    "Added burst caps (MAX_COMPACTIONS_PER_FRAME=64 on a 2.0 ms CPU budget, WORKSPACE_RING=8, WORKSPACE_MAX_KEEP_BYTES=4 MiB) to stop multi-10ms WDDM allocation spikes during busy cutscenes, and updated the F3 AVG FPS counter to ignore 60 FPS menu and loading screens (draws >= 300)"
   ],
   "2026-12-02"
  ]
 ],
 [
  "dn-29",
  [
   "perf",
   "Getting evidence from a GPU crash",
   "A frozen display gave us little to work with. We added a way to capture what the graphics card was doing when it stopped.",
   "NVIDIA Aftermath now records GPU crash dumps and shader debug information. This build also addressed faults in the ray-tracing structures that organize individual objects and the wider scene.",
   [
    "Wired NVIDIA Nsight Aftermath SDK (.nv-gpudmp + .nvdbg) directly into Gripped.exe to catch full-speed RTX 5080 hardware faults, decoded and fixed DXR BLAS/TLAS GPU page faults in native module, shipped Pillar 3B texture streaming and shadow/xmem/watch updates, and upgraded the F3 overlay with whole-run AVG FPS and exact multi-tier diagnostic labels."
   ],
   "2026-12-02"
  ]
 ],
 [
  "dn-30",
  [
   "memory",
   "Moving small updates without copying the gaps",
   "When only scattered pieces of a buffer changed, copying the whole range wasted time. The new path moved those pieces more efficiently.",
   "Sparse copies ran 5.6 times faster in this comparison, and upload allocations fell 85%. Separately, Windows I/O Ring handled asynchronous reads at a queue depth of 72.",
   [
    "Landed Win11 IoRing v3 (QD=72) async DirectStorage with pre-registered file handles, DirectStorage batch coalescing, BCPack scratch reuse, lazy StagingUpload (-85% upload allocations), CARD_CPU_HEAP=1, zero-VirtualQuery placeholder sparse copies (5.6x faster copies), and low-RAM GPU detile scratch trimming."
   ],
   "2026-12-02"
  ]
 ],
 [
  "dn-31",
  [
   "shaders",
   "The GPU takes over texture rearrangement",
   "The game stores pixels in an order designed for console hardware. The graphics card began rearranging them into a form the PC renderer could use.",
   "A compute pass handled detiling. The team also connected the engine’s descriptor-table updates and recorded zero shader faults in the 3,782 shaders checked.",
   [
    "Shipped Native Hook #1 (FillGfx/CsDescriptorTable + FillTableGeneric), Native Flush Hooks #2a/#2b/#2c (-41.4% command translation calls, copies_ms p90 27.0 -> 11.3 ms), Dual-Queue GPU Compute Detiler (CS_Detile >= 128 KiB, texture stalls -4.9x to -17.5x), barrier coalescing, and Stage 14 live diagnostic MCP suite confirming 0 dropped/faulted shaders out of 3,782 live-translated shaders.",
    "Final 3.8-min soak held 28.2-32.7 ms (31-35 FPS) steady in indoor scenes on RTX 5080 (1440p Ultra, 100% HW RT, 0 crashes)"
   ],
   "2026-12-02"
  ]
 ],
 [
  "dn-32",
  [
   "perf",
   "Ten clean runs made room for deeper profiling",
   "After ten runs without a crash, the next question was where the time went on each frame.",
   "The series peaked around 38 FPS. The next investigation covered Nsight profiling, ray reconstruction and GPU texture conversion. Those items were planned work at this checkpoint.",
   [
    "With Waves 73 through 84 delivering 10 consecutive clean runs (37.8 to 37.9 peak FPS, 22.2 to 22.6 full-loop average, 65% to 69.6% instant textures, 10.5 to 10.9 GB VRAM, 0 crashes), NVIDIA Nsight Graphics 2026.4.1 + MCP (ngfx-mcp.exe, 14 live tools) is now wired directly to our RTX 5080.",
    "Next work targets real hardware GPU traces on Stage 10 compute hotspots, tuning wired DLSS Ray Reconstruction (native module + Transformer Presets K and F), investigating indoor sky-ray GI spikes, moving Xbox texture detiling and BCPack unpacking onto DX12 compute shaders (keeping game files untouched), and enforcing 0x2004 GPU-only heaps."
   ],
   "2026-12-01"
  ]
 ],
 [
  "dn-33",
  [
   "rt",
   "Building the ray-tracing scene in batches",
   "Instead of assembling the scene one piece at a time, workers could prepare groups of objects together.",
   "The two-phase TLAS builder prepared batches concurrently. Three full runs averaged 20.7–22.2 FPS, with no graphics driver resets recorded.",
   [
    "Waves 82d, 83, and 84 passed full 30 to 46 bucket loops with 0 crashes, 0 TDRs, 20.7 to 22.2 FPS full-loop average, 35.0 to 37.8 FPS peak, 10.7 to 10.8 GB median VRAM, and 64.2% to 69.6% instant textures."
   ],
   "2026-12-01"
  ]
 ],
 [
  "dn-34",
  [
   "perf",
   "Measuring the whole trip through the scene",
   "A fast opening can hide a slow finish. We started comparing the full sequence alongside the fastest moments.",
   "The full run averaged 22.6 FPS and peaked at 37.9. The build moved command-list summaries off the main path and combined repeated refresh work.",
   [
    "Waves 78 through 81 cleared 4 consecutive clean runs (0 crashes, 10.5 to 10.8 GB VRAM, 63.2% to 65.6% instant textures), with Wave 78 reaching 22.6 FPS full loop average (37.9 peak) and Wave 81 hitting 22.0 FPS average (37.5 peak), beating the original full loop Wave 44 baseline (21.4 avg / 32.1 peak)",
    "Added background ListSummary and merged refresh_spans inside HostList::close (10x to 20x fewer refresh spans per list), fused scatter pair and bulk copy chunks, biggest first heavy buffer and texture scheduling, 64 MiB blas_table_ring tuning, crash safe native runtime config tracking, inline recording for <=3 small preludes, and tighter has_hw_rt tagging so RT lists join cleanly under native runtime config."
   ],
   "2026-12-01"
  ]
 ],
 [
  "dn-35",
  [
   "perf",
   "A limit on resource entries could freeze the game",
   "The game requested more texture and buffer references than the graphics card’s table could hold. We limited the space reserved for those references.",
   "The shader-visible descriptor heap was constrained to NVIDIA’s one-million-entry limit. The boat segment also ran 13.4% faster in the recorded comparison.",
   [
    "Ported the NVIDIA 1M shader-visible descriptor heap clamp (USER_TITLE_VIEWS) so out-of-range title picks route to the safe null slot (999,999) instead of reading another draw's dynamic table and triggering DXGI_ERROR_DEVICE_HUNG / nvlddmkm 153.",
    "Added memory-pressure idle buffer trimming and clean device-removal worker exit in native module, and skipped redundant Box16/Box32 rehydration passes in Wave 73 (lifting open-world boat FPS +13.4% from 14.5 to 16.5 FPS with 0 BLAS/TLAS errors)",
    "Waves 76 and 77 finished clean at 21.1 to 21.8 FPS average, 36.4 to 37.5 peak FPS, 10.3 to 10.6 GB VRAM, and up to 66.3% instant textures."
   ],
   "2026-12-01"
  ]
 ],
 [
  "dn-36",
  [
   "perf",
   "Why the boat ran slower than indoor scenes",
   "Once the CPU kept the GPU supplied with work, the outdoor view still took longer to draw. That gave us a reason to look at the graphics workload.",
   "The trace reported 0.0 ms of GPU idle time in the measured interval. Interiors reached 22.4 FPS and the boat scene reached 14.6 FPS. The idle figure describes that capture only.",
   [
    "Zero crashes, zero errors, and zero TDRs straight into steady open-world boat play (frame 4797+)",
    "Enabled in-place raw constant buffers (native runtime config for read-only buffers), disabled broken native runtime config texture pre-hash copies, enabled parallel GetWriteWatch (native runtime config), merged triple JOURNAL.write locks into one, cut exclusive GUARDS.write upgrades (port_guard spins dropped 3,376 -> 939), shrunk CARD_WORK and QUEUE_ORDER holds, fixed release double scans in range_memo, and added incremental BLAS hash-table refit patching while keeping uav_barrier(None) before TLAS builds.",
    "Interior/interview scenes hit 20.6 to 22.4 FPS (44.7 to 48.6 ms/f, submit CPU 19.9 ms/f, steps_refresh 7.9 ms, card_before 1.7 ms, hw_rt_cpu 4.47 ms), and open-world boat climbed to 14.5 to 14.6 FPS (68.5 to 69.0 ms/f) with card_before halved (4.9 -> 2.0-2.3 ms) and hw_rt_cpu down 40% to 70%."
   ],
   "2026-12-01"
  ]
 ],
 [
  "dn-37",
  [
   "perf",
   "The coastline climbed out of single-digit FPS",
   "The late boat scene rose from 7.7 FPS to between 12.6 and 13.8 FPS. It was still slow, but the improvement held in the demanding part of the run.",
   "Frame time fell from about 130 ms to 72–79 ms. The comparison also reported 1.8 GB less VRAM use. The capture tool was taking two screenshots per second.",
   [
    "Verified 0 errors and 0 TDRs across Waves 70 to 71b.",
    "Late boat and open-world coast FPS jumped +65% to +80% from 7.7 FPS (130 ms/f) in Wave 69d to 12.6 to 13.8 FPS (72 to 79 ms/f) even while running 2 FPS captures and 6-frame bursts.",
    "Peak boat VRAM dropped from 14,005 MB to 12,177 MB (~1.8 GB saved), shared RAM spill dropped from 6,944 MB to 5,226 MB, free system RAM doubled from 2,108 MB to 4,232 MB, and static BLAS arena page ownership was fixed in native module (track_packed)"
   ],
   "2026-12-01"
  ]
 ],
 [
  "dn-38",
  [
   "shaders",
   "More ocean effects and a fix for mangrove leaves",
   "We updated another group of water effects and corrected how foliage appeared along the shore.",
   "The count of converted ocean and wave-simulation shaders rose from 62 to 81. A new F3 indicator also identified runs where expensive diagnostics could affect performance.",
   [
    "Wave 68 and Wave 69d passed full 235-second runs (573 shots, eight 6-frame consecutive /burst captures, 4 artifact audits, and raw fp16 /probe/buffers pixel readbacks) with 0 crashes, 0 TDRs, 100.0% HW RT coverage, and errors: 0 across every scene on Full RT Ultra dev settings.",
    "Folded 19 additional Wave64 ocean, FFT, water, and ray-binning shaders (62 -> 81, unblocking v_permlanex16_b32 dead OP_SEL[3] for water LOD stitching), fixed NaN-cluster black holes in water_refl_sanitize, fixed the Wave 67/68 neon-green mangrove foliage regression by removing 4 over-folded RTGI ray-binning shaders while keeping IntegrateIrradianceSH folded, wired Streamline DLSS Ray Reconstruction G-buffer unpacking (native module), and shipped the giant HEAVY DIAGNOSTICS RUNNING warning banner beside the F3 menu."
   ],
   "2026-12-01"
  ]
 ],
 [
  "dn-39",
  [
   "shaders",
   "Following a water glitch across 7,594 frames",
   "Water effects rely on earlier calculations finishing in the right order. A frame-by-frame trace found several places where that order was uncertain.",
   "The capture flagged seven integration issues, including five water shaders without the expected synchronization barriers. These were findings to investigate, not seven confirmed visual fixes.",
   [
    "Ran our new in-process DX12 Inspector (native module + flight_recorder.py + live DIAG sparkline HUD) across a clean 7,594-frame run (5,458 DLSS frames, 0 crashes, 0 dropped shaders, 17 Present-to-Present GPU X-Rays, 200 RDNA2 shaders archived, 96.1% avg / 99% peak TLAS match, 8.6 ms avg HW RT CPU)",
    "Hard proof caught 7 real miswired hookups: (1) host view heap capped at 1,000,000 vs 1,245,184 title slots so views past 1M read NULL. (2) 8,192+ placed BC1/BC4/BC7 UAV texture writes dropped to NULL. (3) Streamline presentCommon never called when native runtime config (internal GC leak), plus DLSS reactive=false. (4) 5 Wave64 water compute shaders using LDS (3-22 ops) with 0 barriers (CS_Classification_Water, CS_CullWaterPatches, CS_CullWaterPatchesUsingCalmingInfo, CS_RayPrePass_Water_SSR, CS_Tiling_Generate_Water) plus the exact water SSR halo chain through PS_ResolveWaterSurface. (5) 200+ unnotified stale indexed textures and 98,000+ descriptor writes bypassing the 6 patched stores. (6) native runtime config doing 0.0 KB in-place because native runtime config while buf copies burned 3.9-5.3 ms/f. (7) Stage 10 Compute averaging 19.43 ms/f (58.09 ms peak on Frame 6914) led by CS:8f9eb68d0c6dd5cf (28.55 ms single dispatch) and CS:82a2ad6d07417d36 (6.44 ms)",
    "Also captured the exact 6-RTV G-Buffer formats (RTV0 SRGB, RTV1/2 UNORM, DSV R32G8X24_TYPELESS, DLSS_MOTION R16G16_FLOAT) needed for DLSS Ray Reconstruction."
   ],
   "2026-12-01"
  ]
 ],
 [
  "dn-40",
  [
   "shaders",
   "What made black hair float in the intro",
   "A shortcut in the shader compiler changed how the opening shot drew hair. Undoing that shortcut removed the floating black artifact in the test.",
   "The team reverted an optimization that simplified integer shifts and masks. That isolated the intro artifact. Hair motion during later camera cuts is a separate test case.",
   [
    "Confirmed live that reverting #2357's shift-mask integer folds in native module (#4567) fixed floating black character intro hair artifact.",
    "Live telemetry also proved why RT_DIR_SHADOWS=3 caused Cal's missing head shadow and frame drops: it collapsed TLAS match from 99% (264k/266k, 7.09 ms HW RT CPU) down to 32% (410k BLAS misses, 103k zero-leaf), spiked hle_blas_builds 24x (816k), thrashed the 10,240 dyn_blases cap, and drove HW RT CPU to 32-40 ms (and all 4 CS_TraceShadowRays_* passes still skip Loop 1 via dynamic ResourceHeap param=228)",
    "Confirmed RT_GI=2 hung entering the coffee shop via nvlddmkm ID=153 at frame 4255 despite healthy VRAM (9.5/15.2 GB) and RAM (2.4 GB free), while RT_GI=1 + RT_DIR_SHADOWS=0 stayed crash free.",
    "Noted Wave 55 also introduced new shader flashing in the coffee shop and interview (suspected native runtime config, #2043, or #2365) queued for isolation."
   ],
   "2026-12-01"
  ]
 ],
 [
  "dn-41",
  [
   "shaders",
   "Getting the sand back on the beach",
   "Parts of the shoreline rendered solid black. We changed when small textures became available to the terrain renderer.",
   "The fix applied immediate host copies to eligible textures up to 1 MiB that were written through unordered access views. The team updated both batched and individual uploads.",
   [
    "Fixed solid black beach and shore terrain by updating both batched (runtime module) and single-record (native module) mesh clamps to emit (X, 1, 1) for Series X X-only mesh dispatches (#996), paired with immediate host copies for small <=1 MiB UAV-only textures (#1183, native runtime config, n=256 fired live) so the 256x256 R16_UINT terrain virtual-texture page table binds cleanly.",
    "Also landed native runtime config (#1912) ahead of decoration/skin bakes and gray stand-ins for waiting 1D/3D/cubemap slots (#3780)",
    "Live run cleared 5,004+ DLSS frames with 0 crashes, 0 shader misses, 12.1/14.1 GB VRAM, and confirmed clean beach sand."
   ],
   "2026-11-30"
  ]
 ],
 [
  "dn-42",
  [
   "perf",
   "Making the first few seconds smoother",
   "Some early frames arrived unevenly while the game prepared graphics effects. We adjusted the timing and built more effects before the scene started.",
   "The offline warmup covered 4,215 pipeline states. This build also changed presentation pacing and the conversion of 64-lane shader work for the PC GPU.",
   [
    "Landed native runtime config (native module, #4635) holding ~90% of early frames cleanly (54.8 FPS peak, 9.57 GB avg VRAM), full Wave64 folding (native module, MAX_VGPRS=512) with folded-first water TransmissionVolumetrics (#4496) and local-wave lightAtlas (#3896), bitwise native runtime config on pixel exports and float stores, single-select v_readfirstlane_b32 (#4357) for NVIDIA 621.40, and the #4170 image_bvh* fold guard.",
    "Offline victory warm --used --jobs 8 pre-compiled all 4,215/4,215 NVIDIA PSOs cleanly (0 failures, 3,777 live hits / 0 misses)",
    "Also verified live that native runtime config and latch rewrites caused GPU hangs and reverted both cleanly.",
    "confirmed native runtime config is unused while DLSS 4.5 intercepts 100% of frames."
   ],
   "2026-11-30"
  ]
 ],
 [
  "dn-43",
  [
   "rt",
   "Bringing back eyes in indoor lighting",
   "A missing lighting result made eyes look wrong indoors. We fixed that path and reduced the CPU work needed for ray tracing.",
   "The visual fix involved CS_RayMiss. A separate cache for geometry preparation cut the measured CPU cost from 10.62 ms to 8.12 ms. That saving applies to this stage alone.",
   [
    "Cut HW RT CPU by -24% (10.62 -> 8.12 ms) via dedicated unpack_prebuild_cache, cut CPU Prep (19.6 -> 18.2 ms) and steps_refresh (12.7 -> 11.3 ms), and enabled true async native runtime config with send_thread_drain before Present (cutting send 10x from 2.2 ms / 20.1 ms max to 0.1-0.2 ms) plus per-list 256-slot dynamic descriptor bump slabs and VB/IB/root caching (38.0 FPS streaming peak, 0 crashes)",
    "Fixed glowing indoor character eyes via a CS_RayMiss (06bb6e728c7c99bf) compute dispatch filter keeping water skylight (layer 2) while filtering indoor opaque/alpha layers, ported native module, and verified native runtime config must stay OFF with Hardware RT active (98-99% RTX 5080 busy, 99.2% texture coverage)"
   ],
   "2026-11-30"
  ]
 ],
 [
  "dn-44",
  [
   "rt",
   "Making writes finish before the next effect reads them",
   "A lighting effect could start reading a buffer before the previous effect finished changing it. We corrected the handoff between those two operations.",
   "The renderer now transitions affected buffers from unordered writes to shader reads. The review also found three high-priority synchronization issues in the DirectX ray-tracing path.",
   [
    "Cross-checked intermittent 0x887A0006 and nvlddmkm 153 hangs against upstream core runtime and audited native module, catching two real D3D12 rule violations: missing per-list BufferStates (UAV -> Read) transitions on Shadow::buffer in native module (#583) and 3 P0 BuildRaytracingAccelerationStructure synchronization hazards in native module.",
    "Patching all four onto the Wave 44 PB baseline delivered two straight runs with 0 crashes and 0 nvlddmkm resets (27.5 FPS median while streaming live)"
   ],
   "2026-11-30"
  ]
 ],
 [
  "dn-45",
  [
   "perf",
   "A test run averaged more than 30 FPS",
   "One run averaged 33.1 FPS without generating extra frames. The median was higher, which tells us slower stretches pulled the average down.",
   "The run recorded a 38.5 FPS median, 44.3 FPS peak and 10.8 GB of VRAM use. The graphics settings included ray-traced reflections and shadows. These numbers describe one build and scene sequence.",
   [
    "Wave 44 on PS5 Pro Ultra RT (BVH=3, Ultra Local/LOD RT Shadows, Ultra-tier RT Reflections, 1440p DLSS 4.5 Quality, No Frame Gen) broke past 30 FPS: 33.1 FPS avg, 38.5 FPS median across 21 steady gameplay buckets, 44.3 FPS peak (+808% / 9.1x since Day 1), 19.3 ms CPU prep+copy (15.6 ms prep, 3.7 ms copy), 10.8 GB median VRAM (12.4 GB peak under 14.1 GB cap), 28.7 GB system RAM (3.3 GB free), 100% hardware RT (26/26), and 0 crashes."
   ],
   "2026-11-30"
  ]
 ],
 [
  "dn-46",
  [
   "perf",
   "How much did streaming cost the game?",
   "The way OBS captured the picture affected the game itself. Switching capture methods recovered 2.7 FPS in this comparison.",
   "The original capture path introduced D3D11-on-12 work into the renderer. The test used 1080p Windows Graphics Capture and reduced the cost of drawing the F3 performance graph.",
   [
    "Proved OBS Game Capture injects D3D11on12 directly into Gripped.exe live D3D12/DLSS command queue and trips nvlddmkm 153, while clean Window Capture (WGC) + 1920x1080 Base Canvas (no downscale pass, 44% less GPU fillrate) + Preview OFF + non-Admin OBS + Windows HAGS OFF + TdrDelay=10 stayed 2-for-2 crash free and gained +2.7 FPS median (24.8 -> 27.5 FPS)",
    "Rebuilt the F3 overlay (native module) with crisp Win32 GDI typography, a live 160-frame frametime graph, and 5x lighter 2 Hz repaints with no per-frame heap churn."
   ],
   "2026-11-30"
  ]
 ],
 [
  "dn-47",
  [
   "memory",
   "Keeping enough space free on the graphics card",
   "Once video memory filled up, Windows could move data into slower system memory. We left more headroom to avoid that sudden slowdown.",
   "The tested configuration kept usage below 85% of the video memory budget, around 10.8–12 GB. The team also skipped a redundant 174 MB transfer.",
   [
    "Wave 43 locked native runtime config (clean trees), dropped native runtime config from 96 to 36 so VRAM stayed safely under 85% (~10.8-12 GB, avoiding WDDM PCIe paging), and enrolled the 5-piece 174 MB arena (0xe820000) into chunked ws_readback to cut redundant compares and CopyQueue waits."
   ],
   "2026-11-30"
  ]
 ],
 [
  "dn-48",
  [
   "perf",
   "One preparation step fell from 27.7 to 2.3 ms",
   "We found a part of frame preparation that repeatedly checked the same data. Remembering which ranges were already handled cut most of that work.",
   "The measured card_before stage fell to 2.3 ms. A separate range cache skipped 60–450 MB of repeated reads per frame. Other stages still contributed to total frame time.",
   [
    "Two straight runs with 0 crashes and 0 errors.",
    "Dirty-range coalescing dropped dirty ranges from 22,239/f down to 166 to 235/f (cutting card_before from 27.7 ms to 2.3 ms), range_memo skipped 60 to 450 MB/f of redundant reads (steps_refresh 14.0 -> 10.8 ms), and light scenes hit 32.0 FPS median / 36.5 peak (beating Wave 38D)",
    "Isolated both regressions: DYNAMIC_MESH_COUNTS=1 broke foliage, and BURY_LAG=96 pinned 377k dead objects plus 703 MB dead RT BLASes (pushing VRAM to 94.9% / 13.7 GB and triggering WDDM PCIe demotion)"
   ],
   "2026-11-30"
  ]
 ],
 [
  "dn-49",
  [
   "memory",
   "A GPU hang traced to memory released too early",
   "Windows sometimes stopped the graphics task because the card was still using memory the renderer had retired.",
   "The fix changed when the renderer releases a DirectX 12 heap. The failure appeared as DXGI_ERROR_DEVICE_HUNG, code 0x887A0006. A clean run covers this failure path only.",
   [
    "Fixed heap retirement in native module, eliminating the intermittent 0x887A0006 crash signature that had recurred since Wave 7 (350 D3D12 heap frees, 0 crashes, 0 errors, clean trees, zero black flicker)",
    "Also completed full clean-room static reverse engineering of the retail binary (UMA memory classes, CoreEngine allocators/scatter mappers, top 9 fault hotspots, hardcoded Xbox thread affinity masks 0x3F00/0x1F00, 82-field Settings struct, FidelityFX/camera/HDR/display tables, GameInput, SHAPE/Opus/DSP audio, and reference PC DX12 comparison)"
   ],
   "2026-11-30"
  ]
 ],
 [
  "dn-50",
  [
   "rt",
   "Two objects could overwrite the same geometry",
   "The allocator accidentally offered a block of memory that another object was still using. A new allocation could overwrite the first object’s triangles.",
   "The pool now checks a resource’s actual width against its expected capacity before reuse. A separate change stopped temporary scene-building data from keeping retired 32 MiB blocks alive.",
   [
    "Wave 40B fixed a critical native module bug where drain_retired placed shared 32 MiB RTAS slabs into dyn_blas_pool without checking res.GetDesc.Width == cap, allowing offset 0 of live traced slabs to be overwritten, and stopped tlas_pool_staging from pinning dead slabs in VRAM.",
    "Also shipped runtime toggles in native module (BVH_RADIUS=600, BVH_DETAIL_RADIUS=64, and Tier 2 roughness early-out for RT_GI=2)",
    "Measured REFIT_DECAY=96 as a net regression (7.5 to 16.0 ms HW RT CPU vs 3.0 to 4.1 ms off, zero FPS gain since all 12 RT trace shaders run in 0.91 ms on RTX 5080) and turned it off."
   ],
   "2026-11-30"
  ]
 ],
 [
  "dn-51",
  [
   "rt",
   "How far should rays look for objects?",
   "We planned a test of how much distant geometry the renderer needs to keep for indirect lighting and how quickly a frame responds to input.",
   "The proposed comparison paired high ray-traced global illumination with a scene radius of 450 and NVIDIA Reflex timing markers. This entry records a test plan.",
   [
    "Queued right after the DRED crash fix: testing native runtime config (safe High RTGI) and BVH_RADIUS=450, wiring native NVIDIA Reflex/PCL frame pacing plus optional DLSS Frame Gen (Wave 41), forwarding Xbox's PAGE_GRAPHICS_COHERENT (0x20000) flag in native module to skip unnecessary readbacks on 6.27 GB of GPU heap, and testing native runtime config sparse VRAM mip tiling."
   ],
   "2026-11-30"
  ]
 ],
 [
  "dn-52",
  [
   "rt",
   "A missing resource reference could stop the GPU",
   "A cleanup task removed a reference to geometry that the graphics card still needed. Fixing the timing let us test dense city scenes again.",
   "The cleanup pass had cleared a live resource descriptor. Following the fix, the Ultra ray-tracing test recorded 21.6 FPS in the city and 19.6 FPS in the denser section.",
   [
    "Root-caused the 0x887A0006 TDR to sweep_free_dynamic_kept calling null_view on live in-flight GPU descriptors under native runtime config once VRAM crossed 70%.",
    "Skipping the 131,072-slot active ring tail fixed it completely (0 crashes, 0 errors over 4m30s / 45 samples)",
    "New Ultra RT (BVH=3) records: 21.6 FPS City, 19.6 FPS Dense City (+14% faster than stock non-High-RT S27f), 22.7 Mid, 30.4 Light, 37.2 Peak, 85.5% GPU Busy (5.4 ms idle), 21.0 ms CPU prep, and 4.9 ms HW RT CPU (-66% vs stock)"
   ],
   "2026-11-30"
  ]
 ],
 [
  "dn-53",
  [
   "memory",
   "Which data actually needs to come back from the GPU?",
   "We found a large pool of graphics data that the CPU rarely needs to read. Copying everything back was wasting bandwidth.",
   "The allocation review distinguished CPU-coherent memory, write-combined uploads and GPU read/write storage. The last group accounted for 6,276 MB and became the target for selective readback.",
   [
    "Identified that Xbox splits GPU allocations into Onion coherent memory (1,735 MB), Garlic write-combined memory (4,619 MB), and non-coherent GPU R/W memory (6,276 MB, Gripped.exe main streaming heap)",
    "Forwarding the coherent flag from native module into core runtime targets eliminating unnecessary PCIe copy-back across 6.27 GB of GPU-only memory to push sustained FPS past 30 FPS on High RT."
   ],
   "2026-11-29"
  ]
 ],
 [
  "dn-54",
  [
   "perf",
   "The opening and the city tell different stories",
   "The same build reached 25.8 FPS in the opening and 20.5 FPS in the city. Recording both made the cost of the busier scene visible.",
   "The Ultra ray-tracing run used no frame generation. Changes included skipping unnecessary readbacks, trimming 370 MB of workspace and checking for unused video memory once per second.",
   [
    "Clean 0-crash, 0-error breakthrough on full Ultra RT (BVH=3 + Refl=3 + Local=3, DLSS 4.5 Quality Preset M, No FG) combining Working-Set Copy-Back Skipper (WS_READBACK_SKIP=1), tight 1 MiB loose windows, -370 MB hw_rt workspace trim, and 1x/sec dynamic-slot VRAM sweeping.",
    "Beat stock non-High-RT S27f on every CPU metric (prep 22.0 ms, watch lock 0.9 ms, steps_refresh 13.5 ms, 0.0 ms GPU wait, 14.4 GB textures uploaded, +61.4% city FPS vs Wave 32)"
   ],
   "2026-11-29"
  ]
 ],
 [
  "dn-55",
  [
   "rt",
   "Checking that rays really ran on the graphics card",
   "We counted how often the game sent ray-tracing work to hardware and checked whether it fell back to software.",
   "The capture averaged 21 hardware ray-tracing dispatches and 3.38 ms of CPU preparation per frame. The software geometry traversal counter stayed at zero.",
   [
    "Stabilized BVH=3 (Profile 3) with 0 crashes, tuned HW RT CPU overhead down to 3.38 ms/frame across 21.0 HW RT dispatches/frame (0.0 SW BVH), verified packed u8 shadow settings (+0x13C/+0x140/+0x141), and published standalone technical references for RT/BVH auditing , DXR ABI capture + Wave64-to-Warp32 translation , and the stream HUD kit."
   ],
   "2026-11-29"
  ]
 ],
 [
  "dn-56",
  [
   "memory",
   "Copying a smaller piece when only a few bytes change",
   "One small edit could trigger a much larger transfer. The next test narrowed the area the renderer checks for changes.",
   "The proposal divided 64 KiB blocks into 4 KiB pages in a 174 MB shared heap. The finer tracking was intended to reduce unnecessary comparisons and readbacks.",
   [
    "With Parts 1-4 live (WC ReBAR promotion, Cold Freeze v2, 2.2 GB Direct ReBAR arena, and Read Trap v2), Wave 16 tackles the final unified-memory piece: upgrading CARD_COMPARE and relay readback to track 4 KiB sub-pages inside the 174 MB 32-bit shared heap (0x7630000) instead of copying whole 64 KiB blocks, plus profiling the remaining ~17 ms in steps_refresh."
   ],
   "2026-11-29"
  ]
 ],
 [
  "dn-57",
  [
   "memory",
   "Writing directly into a 2.2 GB graphics buffer",
   "We moved a large upload area onto the graphics card and tested where direct writes saved work. The first timing comparison came out about even.",
   "The CPU mapped 2,199 MB of video memory through Resizable BAR. The second read-tracking test was limited to page-aligned buffers at least 64 KiB in size.",
   [
    "Wave 14b/14d put the 2,199 MB WC arena into Direct ReBAR VRAM (lifting instant-ready textures to 65.4% at 10.0 GB median VRAM)",
    "Wave 15 shipped Read Trap v2 strictly gated to >=64 KiB page-aligned buffers (up to 16 MiB) with 16 DirectStorage workers, 8 wide-refresh threads, 0 errors, and zero audio false-sharing.",
    "Wall-clock timestamps vs draw peaks also proved scene playback runs at exact 1.00x real time (15.9 s vs S27f's 16.0 s)"
   ],
   "2026-11-29"
  ]
 ],
 [
  "dn-58",
  [
   "memory",
   "Skipping memory that stayed unchanged",
   "Thousands of memory blocks stayed the same between frames. Checking them again was taking time away from drawing the scene.",
   "The renderer skipped 2,655 unchanged blocks. Time in the Windows GetWriteWatch query fell from 6.1 to 3.5 ms per frame, a 42.6% reduction for that query.",
   [
    "Cold Freeze v2 froze 2,655 unchanged static private RAM blocks, slashing Windows GetWriteWatch overhead (watch_ask) by -42.6% (6.1 -> 3.5 ms/frame)",
    "Wave 13B also isolated why v1 Read Trap caused 404 stalls and distorted audio: tiny <4 KiB buffers shared OS pages with hot CPU data, proving Read Trap v2 must gate strictly to >=64 KiB whole-page GPU buffers."
   ],
   "2026-11-29"
  ]
 ],
 [
  "dn-59",
  [
   "rt",
   "Recovering missing geometry in reflections",
   "The ray tracer misread one way the game stores triangles. Decoding those records correctly brought hundreds of millions of triangle references back into the test.",
   "The affected path used compressed 16-bit index data. The capture reported 414.9 million dynamic triangle references across the run. That figure counts work over time, not unique triangles in one frame.",
   [
    "Implemented XboxBvhBuilder's LoadTriangles mode-4 compressed index decoder in UNPACK_DIRECT_BLAS plus Part 1 of unified-memory replacement (WC ReBAR promotion for >=64 KB buffers)",
    "Verified live with 0 crashes and 0 errors: rescued 414.9 million live dynamic RT triangles, wiped out all 7 medium WC readback offenders, and cut buffer compares by -28%."
   ],
   "2026-11-29"
  ]
 ],
 [
  "dn-60",
  [
   "perf",
   "Tracking the climb from 3.9 to 23.6 FPS",
   "We put the performance history on stream so viewers could follow progress beyond a single good run.",
   "The chart drew from 130 logs without frame generation. The earliest software-based geometry test averaged 3.9 FPS. Wave 4D averaged 23.6 FPS after several changes to the renderer.",
   [],
   "2026-11-29"
  ]
 ],
 [
  "dn-61",
  [
   "rt",
   "Giving many meshes one shared workspace",
   "Creating a separate graphics allocation for each mesh cost several milliseconds a frame. We grouped the work into larger blocks and reused the temporary space.",
   "The earlier path spent 6.7–10.4 ms per frame creating heaps and updating residency priorities. The new layout used 256-byte alignment and a ring of 16 workspaces.",
   [
    "Replaced per-mesh D3D12 BLAS resource wrappers in native module (which burned 6.7-10.4 ms/frame on Windows CreateHeap and SetResidencyPriority storms, plus a placed-buffer size bug from Wave 7) with direct 256-byte linear GPU VA slabs (10 ns alloc, zero kernel calls, 4-5x less VRAM), expanded the workspace ring from 3 to 16 slots, and restored ~100 ms spike ceilings at 20.3 FPS avg / 35.6 peak while streaming."
   ],
   "2026-11-29"
  ]
 ],
 [
  "dn-62",
  [
   "memory",
   "Moving frequently read settings closer to the GPU",
   "The card repeatedly reads small blocks of scene settings. Storing them in video memory reduced how long it waited for those values.",
   "Constant-buffer scratch data moved from system RAM to CPU-visible GDDR7 on an RTX 5080. The measured GPU wait fell 28% and the worst spike fell 76%.",
   [
    "Moved per-submission constant-buffer scratch chunks from PCIe system RAM straight into RTX 5080 ReBAR GDDR7 VRAM (native runtime config), packed raw CBVs at 16 bytes, cached GPU addresses (-46,000 COM GetGPUVirtualAddress calls/frame), and added per-list CBV deduplication.",
    "Result with live OBS: GPU wait dropped 30.1 -> 21.6 ms (-28.2%, exposing a ~40-46 FPS sustained RTX 5080 GPU ceiling at 1440p DLSS 4.5 Quality + High RT, No FG), worst 5s spike dropped 557.6 -> 129.2 ms (-76.8%), DirectStorage jumped +79% to 110.8 MB/s, peak VRAM held at 11.6 / 15.2 GB, 0 crashes."
   ],
   "2026-11-29"
  ]
 ],
 [
  "dn-63",
  [
   "shaders",
   "Checking 300 ways to draw a mesh",
   "We ran the geometry programs through two different renderers to catch problems before they reached the game.",
   "All 300 mesh shader validation cases passed on the RTX 5080 and the Windows software reference renderer, WARP. These tests checked shader validity. They did not check every scene for visual defects.",
   [
    "All 300 Wave 5B mesh shader validation tests passed on RTX 5080 and WARP alongside dynamic mesh cull hardening and ~1 GB RAM staging-pool relief.",
    "Published a standalone developer guide for our NVIDIA RTX DXR 1.1 hardware RT pipeline."
   ],
   "2026-11-29"
  ]
 ],
 [
  "dn-64",
  [
   "dx12",
   "What an established PC renderer taught us",
   "We compared how another PC engine loads assets, schedules graphics work and manages frame timing. That gave us a reference for our own design.",
   "The review covered the DirectX 12 Agility SDK, Streamline, DLSS, Reflex and DirectStorage. These were features of the reference implementation, not a list of completed OpenGrip features.",
   [
    "Audited a reference native PC DX12 engine port (Agility SDK 611, Streamline 2.9.1, DLSS 310.4 + 2x/3x/4x MFG, Reflex/PCL, DirectStorage 1.2 + Oodle)",
    "It uses standard DXR 1.1 compute shaders (no NRD, no DLSS-RR) with a custom CoreEngine temporal/bilateral denoiser, pre-baked .ybvh BLAS assets, GPU bvh_skinning, and per-category BVH radius/density caps (Static, Dynamic, Vehicle, HDVehicle, Tree, Grass)"
   ],
   "2026-11-29"
  ]
 ],
 [
  "dn-65",
  [
   "rt",
   "All 26 ray-tracing programs compiled",
   "Every ray-tracing program we had identified at this stage could run through the PC shader compiler. That gave us a starting point for checking the actual lighting.",
   "All 26 programs compiled into DirectX 12 shader binaries. Compilation establishes that the GPU can accept the code. Correct lighting still depends on the inputs, geometry and execution order.",
   [
    "All 26 identified ray-tracing shaders translate and compile into valid D3D12 host PSOs at startup.",
    "Right now 16 fire every frame (19-20 dispatches/frame, 100% HW RT, 0.0 SW BVH), 1 (CS_RTDistantLODLightShadow) fires in distant-light scenes, and 9 stay ready on standby because the engine only calls them in alternate modes or scenes (Checkerboard shadows, TiledFarOnly fallbacks, DistantShadowTrace vista passes, and CS_CollisionRaytraced)"
   ],
   "2026-11-29"
  ]
 ],
 [
  "dn-66",
  [
   "shaders",
   "Why a group of 64 threads had to work in pairs",
   "Some graphics programs expect 64 workers to exchange values at once. On the test GPU, groups of 32 had to coordinate to produce the same result.",
   "The affected Wave64 shaders used cross-lane operations and shared memory. Converting them to Wave32 required preserving those exchanges and staying within the shared-memory limit for each thread group.",
   [
    "Xbox RDNA 2 shaders default to 64-lane waves, while NVIDIA GPUs execute 32-lane warps.",
    "Compute shaders using cross-lane intrinsics or 1024-thread groups exceeding 32 KiB shared memory produce water/lighting corruption or refused PSOs until patched cleanly for Wave32."
   ],
   "2026-11-28"
  ]
 ]
]);
  const topics = {dx12:'DirectX 12', memory:'Memory', perf:'Performance', rt:'Ray tracing', shaders:'Shaders'};
  let developerView = false;
  let lastNotesKey = '';
  const originalOpen = new Set();
  const closedNotes = new Set();
  function edition(n) {
    const copy = noteCopy.get(n.id);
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
              ${n.bullets?.length ? `<section class="journal-source">
                <h5>Technical excerpts</h5>
                <ul>${(n.bullets||[]).map(b=>'<li>'+esc(b)+'</li>').join('')}</ul>
              </section>` : ''}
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
    if(data.engineering){
      data.engineering.notes=Array.from(noteCopy,([id,[topic,title,,,bullets,date]])=>({id,topic,title,bullets,date}));
      data.engineering.notes_count=data.engineering.notes.length;
    }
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
      const res=await fetch(liveUrl+'?t='+Math.floor(Date.now()/60000),{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)});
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
      const source=e.target.classList.contains('journal-source');
      const set=source ? originalOpen : developerView ? closedNotes : expandedNoteIds;
      const save=!source && developerView ? !e.target.open : e.target.open;
      if(save)set.add(entry.dataset.entry);
      else set.delete(entry.dataset.entry);
    },true);
    list?.addEventListener('click',e=>{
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

(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const startOverlay = document.getElementById("startOverlay");
  const startBtn = document.getElementById("startBtn");
  const muteBtn = document.getElementById("muteBtn");
  const nextBtn = document.getElementById("nextBtn");
  const retryBtn = document.getElementById("retryBtn");
  const pointerReadout = document.getElementById("pointerReadout");

  const W = 960;
  const H = 540;
  const RPM_STEP = 8;
  const prefersReducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function mapPointerToCanvas(clientX, clientY, rect = canvas.getBoundingClientRect()) {
    const scaleX = W / rect.width;
    const scaleY = H / rect.height;
    return {
      x: Math.max(0, Math.min(W, (clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(H, (clientY - rect.top) * scaleY))
    };
  }

  let audioCtx = null;

  function ensureAudio() {
    if (!audioCtx && (window.AudioContext || window.webkitAudioContext)) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  }

  function playCue(type) {
    if (state.muted || !audioCtx || audioCtx.state !== "running") return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (type === "action") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(480, now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.08);
    } else if (type === "warning") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(220, now);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.18);
    } else if (type === "complete") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(554, now + 0.09);
      osc.frequency.setValueAtTime(659, now + 0.18);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.start(now);
      osc.stop(now + 0.35);
    } else if (type === "fail") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.linearRampToValueAtTime(140, now + 0.28);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.3);
    }
  }

  function toggleMute() {
    state.muted = !state.muted;
    muteBtn.textContent = state.muted ? "AUDIO: MUTED" : "AUDIO: ON";
    muteBtn.classList.toggle("muted", state.muted);
  }

  const state = {
    running: false,
    muted: false,
    level: 1,
    gameOver: false,
    completed: false,
    endReason: "",
    lastDamageSource: "Flywheel integrity depleted by sustained redline breach.",
    time: 0,
    score: 0,
    goalProgress: 0,
    goalTarget: 20,
    integrity: 100,
    firstInteractionDone: false,
    hazardsActive: false,
    selectedId: null,
    lastUsedSwitch: 0,
    empTimer: 9.0,
    empInterval: 9.0,
    empFlash: 0,
    lastActionText: "NONE",
    keys: {},
    shafts: [],
    flywheels: [],
    tangles: [],
    steamVent: null,
    carriage: null
  };

  function createShaft(id, label, x, y, initialRpm, throttleKey, brakeKey) {
    const resetValue = {
      rpm: initialRpm,
      state: "idle"
    };
    return {
      id,
      label,
      x,
      y,
      throttleKey,
      brakeKey,
      shape: { type: "circle", r: 60 },
      throttleBtn: { offsetX: -102, offsetY: 86, w: 96, h: 26 },
      brakeBtn: { offsetX: 6, offsetY: 86, w: 96, h: 26 },
      rpm: resetValue.rpm,
      lockTimer: 0,
      state: resetValue.state,
      resetValue
    };
  }

  function createFlywheel(id, label, x, y, initialLoad) {
    const resetValue = {
      load: initialLoad,
      angle: 0,
      state: "idle"
    };
    return {
      id,
      label,
      x,
      y,
      shape: { type: "circle", r: 46 },
      redline: 88,
      load: resetValue.load,
      angle: resetValue.angle,
      state: resetValue.state,
      resetValue
    };
  }

  function createCarriage(x, y) {
    const resetValue = { x, y, state: "idle" };
    return {
      x: resetValue.x,
      y: resetValue.y,
      shape: { type: "circle", r: 12 },
      speed: 220,
      state: resetValue.state,
      resetValue
    };
  }

  function initSimulation(level = state.level) {
    state.level = level;
    state.time = 0;
    state.score = 0;
    state.goalProgress = 0;
    state.goalTarget = level === 2 ? 22 : 20;
    state.integrity = 100;
    state.firstInteractionDone = false;
    state.hazardsActive = level === 2;
    state.selectedId = null;
    state.lastUsedSwitch = 0;
    state.empInterval = level === 2 ? 10.0 : 9.0;
    state.empTimer = state.empInterval;
    state.empFlash = 0;
    state.lastActionText = "NONE";
    state.gameOver = false;
    state.completed = false;
    state.endReason = "";
    state.lastDamageSource = "Flywheel integrity depleted by sustained redline breach.";
    state.keys = {};
    nextBtn.classList.add("hidden");

    state.shafts = [
      createShaft(0, "NODE 1 // WARP SHAFT", 300, 175, 58, "Q", "1"),
      createShaft(1, "NODE 2 // WEFT SHAFT", 660, 175, 64, "E", "2")
    ];

    state.flywheels = [
      createFlywheel(0, "COUPLED FLYWHEEL A", 360, 365, 52),
      createFlywheel(1, "COUPLED FLYWHEEL B", 600, 365, 56)
    ];

    state.tangles = level === 2
      ? [
          { x: 180, y: 420, vx: 70, vy: -38, r: 18, phase: 0 },
          { x: 780, y: 400, vx: -75, vy: 42, r: 20, phase: 1.7 }
        ]
      : [];

    state.steamVent = level === 2
      ? { x: 480, y: 430, r: 48, phase: "recovery", timer: 4.5, warnDur: 3.0, activeDur: 3.0, recDur: 4.5 }
      : null;

    state.carriage = createCarriage(W * 0.5, H * 0.78);
  }

  // Unified action handler for both keyboard and pointer input
  function applyShaftAction(index, action) {
    if (!state.running || state.gameOver || state.completed) return false;
    const shaft = state.shafts[index];
    if (!shaft || shaft.lockTimer > 0) return false;

    if (action === "throttle") {
      if (state.level === 2 && shaft.rpm >= 75) {
        state.lastActionText = `N${index + 1} THROTTLE RESTRICTED (>=75)`;
        return false;
      }
      shaft.rpm = Math.min(105, shaft.rpm + RPM_STEP);
      state.lastActionText = `N${index + 1} THROTTLE +${RPM_STEP}`;
    } else if (action === "brake") {
      shaft.rpm = Math.max(18, shaft.rpm - RPM_STEP);
      state.lastActionText = `N${index + 1} BRAKE -${RPM_STEP}`;
    }

    state.selectedId = index;
    state.lastUsedSwitch = index;
    shaft.state = shaft.rpm <= 65 ? "completed" : "selected";
    state.firstInteractionDone = true;
    playCue("action");
    return true;
  }

  function update(dt) {
    if (!state.running || state.gameOver || state.completed) return;

    state.time += dt;
    state.score += dt * 10;
    if (state.empFlash > 0) {
      state.empFlash = Math.max(0, state.empFlash - dt * 2.2);
    }
    if (state.level === 2) {
      state.empTimer -= dt;
      if (state.empTimer <= 0) {
        state.empTimer = state.empInterval;
        state.empFlash = 1.0;
        const target = state.shafts[state.lastUsedSwitch];
        if (target) target.lockTimer = 3.5;
        playCue("warning");
      }
    }

    for (const s of state.shafts) {
      if (s.lockTimer > 0) s.lockTimer = Math.max(0, s.lockTimer - dt);
      const surge = Math.sin(state.time * (0.85 + s.id * 0.2) + s.id) * 6;
      s.rpm = Math.max(18, Math.min(105, s.rpm + (4 + surge * 0.25) * dt));
      if (s.rpm <= 65) {
        s.state = "completed";
      } else if (state.selectedId === s.id) {
        s.state = "selected";
      } else {
        s.state = "idle";
      }
    }

    // Coupled flywheels: drive from linked shaft + exchange angular speed between linked wheels
    const couplingRate = 0.85;
    for (let i = 0; i < state.flywheels.length; i++) {
      const fw = state.flywheels[i];
      const linkedShaft = state.shafts[i];
      fw.load += (linkedShaft.rpm - fw.load) * 1.2 * dt;
    }

    const f0 = state.flywheels[0];
    const f1 = state.flywheels[1];
    const exchange = (f1.load - f0.load) * couplingRate * dt;
    f0.load += exchange;
    f1.load -= exchange;

    let bothBelowRedline = true;
    for (const fw of state.flywheels) {
      const spinScale = prefersReducedMotion ? 0.2 : 1.0;
      fw.angle += (fw.load / 45) * Math.PI * dt * spinScale;
      const overRedline = fw.load > fw.redline;
      if (overRedline) bothBelowRedline = false;
      fw.state = overRedline ? "selected" : fw.load <= 65 ? "completed" : "idle";

      if (overRedline) {
        state.integrity -= (fw.load - fw.redline) * 1.1 * dt;
        state.lastDamageSource = "Flywheel integrity depleted by sustained redline breach.";
      }
    }

    if (bothBelowRedline && state.integrity > 0 && !state.gameOver) {
      state.goalProgress = Math.min(state.goalTarget, state.goalProgress + dt);
      if (state.goalProgress >= state.goalTarget) {
        state.completed = true;
        state.endReason = state.level === 1
          ? "Both coupled flywheels governed below redline for 20s."
          : "Level 2 mastered: flywheels governed amid EMP & tangled warp.";
        if (state.level === 1) {
          nextBtn.classList.remove("hidden");
        }
        playCue("complete");
      }
    }

    let dx = 0;
    let dy = 0;
    if (state.keys["ArrowLeft"]) dx -= 1;
    if (state.keys["ArrowRight"]) dx += 1;
    if (state.keys["ArrowUp"]) dy -= 1;
    if (state.keys["ArrowDown"]) dy += 1;

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      state.carriage.x += (dx / len) * state.carriage.speed * dt;
      state.carriage.y += (dy / len) * state.carriage.speed * dt;
      state.carriage.state = "selected";
    } else {
      state.carriage.state = "idle";
    }

    state.carriage.x = Math.max(28, Math.min(W - 28, state.carriage.x));
    state.carriage.y = Math.max(72, Math.min(H - 28, state.carriage.y));

    if (state.level === 2) {
      for (const t of state.tangles) {
        t.phase += dt * 3;
        t.x += t.vx * dt;
        t.y += t.vy * dt;
        if (t.x < 36 || t.x > W - 36) t.vx *= -1;
        if (t.y < 80 || t.y > H - 36) t.vy *= -1;
        if (Math.hypot(t.x - state.carriage.x, t.y - state.carriage.y) < t.r + state.carriage.r) {
          state.integrity -= 24 * dt;
          state.lastDamageSource = "Carriage entangled in warp threads.";
        }
      }

      const v = state.steamVent;
      if (v) {
        v.timer -= dt;
        if (v.timer <= 0) {
          if (v.phase === "recovery") { v.phase = "warning"; v.timer = v.warnDur; }
          else if (v.phase === "warning") { v.phase = "active"; v.timer = v.activeDur; }
          else { v.phase = "recovery"; v.timer = v.recDur; }
        }
        if (v.phase === "active" && Math.hypot(v.x - state.carriage.x, v.y - state.carriage.y) < v.r + state.carriage.r) {
          state.integrity -= 28 * dt;
          state.lastDamageSource = "Carriage damaged by active steam vent.";
        }
      }
    }

    if (state.integrity <= 0 && !state.completed) {
      state.integrity = 0;
      state.gameOver = true;
      state.endReason = state.lastDamageSource;
      playCue("fail");
    }
  }

  function stateStrokeColor(itemState) {
    if (itemState === "completed") return "#57c478";
    if (itemState === "selected") return "#ffe082";
    return "#e0b36a";
  }

  function drawLoftBackground() {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, "#171310");
    bgGrad.addColorStop(1, "#110e0b");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "rgba(196, 168, 120, 0.05)";
    for (const wx of [120, 480, 840]) {
      ctx.beginPath();
      ctx.arc(wx, 125, 48, Math.PI, 0);
      ctx.lineTo(wx + 48, 250);
      ctx.lineTo(wx - 48, 250);
      ctx.closePath();
      ctx.fill();
    }

    ctx.strokeStyle = "rgba(90, 68, 46, 0.25)";
    ctx.lineWidth = 8;
    for (const rx of [190, 480, 770]) {
      ctx.beginPath();
      ctx.moveTo(rx, 50);
      ctx.lineTo(rx, H);
      ctx.stroke();
    }

    ctx.strokeStyle = "rgba(160, 130, 92, 0.07)";
    ctx.lineWidth = 1;
    for (let x = 36; x < W; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 52);
      ctx.lineTo(x, H - 16);
      ctx.stroke();
    }

    ctx.fillStyle = "#221b15";
    ctx.fillRect(0, 0, W, 50);
    ctx.strokeStyle = "#6e522e";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 50);
    ctx.lineTo(W, 50);
    ctx.stroke();

    ctx.fillStyle = "#f2e4cc";
    ctx.font = "bold 15px Segoe UI";
    ctx.fillText(`LEVEL ${state.level} // LOOM TACHOMETER`, 18, 31);

    ctx.font = "13px Segoe UI";
    ctx.fillStyle = "#d9c29c";
    ctx.fillText(`INT: ${Math.ceil(state.integrity)}%`, 270, 31);

    const pct = Math.round((state.goalProgress / state.goalTarget) * 100);
    ctx.fillStyle = state.completed ? "#57c478" : "#ffe082";
    ctx.fillText(`GOAL: ${state.goalProgress.toFixed(1)}/${state.goalTarget}s (${pct}%)`, 365, 31);

    ctx.fillStyle = "#d9c29c";
    ctx.fillText(`TIME: ${state.time.toFixed(1)}s`, 570, 31);
    ctx.fillText(`SCORE: ${Math.floor(state.score)}`, 685, 31);
    ctx.fillStyle = "#8ab89a";
    ctx.fillText(state.completed ? "FROZEN" : "ACTIVE", 805, 31);
  }

  function drawCouplingBelt() {
    const f0 = state.flywheels[0];
    const f1 = state.flywheels[1];
    ctx.save();
    ctx.strokeStyle = "#8c6b3f";
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(f0.x, f0.y - 44);
    ctx.lineTo(f1.x, f1.y - 44);
    ctx.moveTo(f0.x, f0.y + 44);
    ctx.lineTo(f1.x, f1.y + 44);
    ctx.stroke();
    ctx.restore();
  }

  function drawTachometer(shaft) {
    const r = shaft.shape.r;
    ctx.save();
    ctx.translate(shaft.x, shaft.y);

    if (shaft.state === "selected") {
      ctx.beginPath();
      ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 224, 130, 0.55)";
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    ctx.fillStyle = "#2b2118";
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = stateStrokeColor(shaft.state);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, r - 10, Math.PI * 0.1, Math.PI * 0.45);
    ctx.strokeStyle = "#e85445";
    ctx.lineWidth = 6;
    ctx.stroke();

    const ratio = Math.min(1, Math.max(0, shaft.rpm / 105));
    const needleAngle = Math.PI * 0.75 + ratio * Math.PI * 1.5;
    ctx.save();
    ctx.rotate(needleAngle);
    ctx.strokeStyle = "#fff0cc";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(r - 14, 0);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = stateStrokeColor(shaft.state);
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#faf0de";
    ctx.font = "bold 12px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText(shaft.label, 0, r + 18);
    ctx.fillStyle = shaft.rpm > 85 ? "#ff7666" : "#f0d7a8";
    ctx.fillText(`${Math.round(shaft.rpm)} RPM`, 0, 30);

    // Throttle button
    const tb = shaft.throttleBtn;
    ctx.fillStyle = "#6b382a";
    ctx.fillRect(tb.offsetX, tb.offsetY, tb.w, tb.h);
    ctx.strokeStyle = stateStrokeColor(shaft.state);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(tb.offsetX, tb.offsetY, tb.w, tb.h);
    ctx.fillStyle = "#fff6e5";
    ctx.font = "bold 11px Segoe UI";
    ctx.fillText(`[${shaft.throttleKey}] THROTTLE +`, tb.offsetX + tb.w / 2, tb.offsetY + 17);

    // Brake button
    const bb = shaft.brakeBtn;
    ctx.fillStyle = "#2f6b3e";
    ctx.fillRect(bb.offsetX, bb.offsetY, bb.w, bb.h);
    ctx.strokeStyle = stateStrokeColor(shaft.state);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bb.offsetX, bb.offsetY, bb.w, bb.h);
    ctx.fillStyle = "#fff6e5";
    ctx.fillText(`[${shaft.brakeKey}] BRAKE -`, bb.offsetX + bb.w / 2, bb.offsetY + 17);

    if (shaft.id === 0 && !state.firstInteractionDone && state.running) {
      const pulse = prefersReducedMotion ? 0.9 : 0.65 + 0.35 * Math.sin(state.time * 5);
      ctx.fillStyle = `rgba(245, 210, 122, ${pulse})`;
      ctx.font = "bold 12px Segoe UI";
      ctx.fillText("HINT: PRESS Q/1 OR CLICK THROTTLE/BRAKE", 0, tb.offsetY + 44);
    }

    ctx.restore();
  }

  function drawFlywheel(fw) {
    const r = fw.shape.r;
    ctx.save();
    ctx.translate(fw.x, fw.y);

    ctx.save();
    ctx.rotate(fw.angle);
    ctx.strokeStyle = fw.load > fw.redline ? "#ff5c4d" : stateStrokeColor(fw.state);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(r, 0);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = "#faf0de";
    ctx.font = "bold 12px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText(fw.label, 0, r + 20);
    ctx.fillStyle = fw.load > fw.redline ? "#ff7666" : "#ebd4ad";
    ctx.fillText(`LOAD ${Math.round(fw.load)} / REDLINE ${fw.redline}`, 0, r + 36);
    ctx.fillStyle = fw.load > fw.redline ? "#ff5c4d" : "#57c478";
    ctx.fillText(fw.load > fw.redline ? "ERROR: REDLINE" : "OK: GOVERNED", 0, r + 52);

    ctx.restore();
  }

  function drawCarriage() {
    const c = state.carriage;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.fillStyle = c.state === "selected" ? "#ffe082" : "#f2cf88";
    ctx.beginPath();
    ctx.arc(0, 0, c.shape.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#2b2016";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }

  function render() {
    drawLoftBackground();
    drawCouplingBelt();

    for (const s of state.shafts) {
      drawTachometer(s);
    }
    for (const fw of state.flywheels) {
      drawFlywheel(fw);
    }
    if (state.level === 2) {
      for (const t of state.tangles) {
        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.strokeStyle = "#d96b43";
        ctx.lineWidth = 2.2;
        for (let i = 0; i < 5; i++) {
          ctx.beginPath();
          const a = t.phase + i * 1.25;
          ctx.arc(Math.cos(a) * 4, Math.sin(a) * 4, t.r - 3, 0, Math.PI * 1.4);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    drawCarriage();

    if (state.empFlash > 0 && !prefersReducedMotion) {
      ctx.fillStyle = `rgba(78, 205, 196, ${state.empFlash * 0.22})`;
      ctx.fillRect(0, 0, W, H);
    }

    if (state.completed) {
      ctx.fillStyle = "rgba(15, 11, 8, 0.78)";
      ctx.fillRect(0, 50, W, H - 50);
      ctx.fillStyle = "#57c478";
      ctx.font = "bold 30px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText("LEVEL 1 COMPLETE — LOFT GOVERNED", W / 2, H / 2 - 26);
      ctx.font = "15px Segoe UI";
      ctx.fillStyle = "#f2e4cc";
      ctx.fillText(state.endReason, W / 2, H / 2 + 4);
      ctx.fillStyle = "#d9c29c";
      ctx.fillText(`Score: ${Math.floor(state.score)} | Time: ${state.time.toFixed(1)}s — Click RETRY to Restart`, W / 2, H / 2 + 32);
      ctx.textAlign = "left";
    }

    if (state.gameOver) {
      ctx.fillStyle = "rgba(15, 11, 8, 0.78)";
      ctx.fillRect(0, 50, W, H - 50);
      ctx.fillStyle = "#ff6b5b";
      ctx.font = "bold 30px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText("LOFT SHUTDOWN — FAILURE", W / 2, H / 2 - 26);
      ctx.font = "15px Segoe UI";
      ctx.fillStyle = "#f2e4cc";
      ctx.fillText(state.endReason, W / 2, H / 2 + 4);
      ctx.fillStyle = "#d9c29c";
      ctx.fillText(`Final Score: ${Math.floor(state.score)} — Click RETRY or Press R`, W / 2, H / 2 + 32);
      ctx.textAlign = "left";
    }
  }

  let lastTs = 0;
  function loop(ts) {
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0;
    lastTs = ts;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  window.addEventListener("keydown", (e) => {
    if (e.repeat) return;
    ensureAudio();
    state.keys[e.code] = true;
    if (e.code === "KeyM") toggleMute();
    if (e.code === "KeyQ") applyShaftAction(0, "throttle");
    if (e.code === "Digit1") applyShaftAction(0, "brake");
    if (e.code === "KeyE") applyShaftAction(1, "throttle");
    if (e.code === "Digit2") applyShaftAction(1, "brake");
    if (e.code === "KeyR" && state.gameOver) {
      initSimulation();
    }
  });

  window.addEventListener("keyup", (e) => {
    state.keys[e.code] = false;
  });

  window.addEventListener("blur", () => {
    state.keys = {};
  });

  canvas.addEventListener("pointermove", (e) => {
    const pt = mapPointerToCanvas(e.clientX, e.clientY);
    pointerReadout.textContent = `PTR: (${Math.round(pt.x)}, ${Math.round(pt.y)})`;
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (!state.running || state.gameOver) return;
    const pt = mapPointerToCanvas(e.clientX, e.clientY);
    for (const s of state.shafts) {
      const tb = s.throttleBtn;
      if (
        pt.x >= s.x + tb.offsetX &&
        pt.x <= s.x + tb.offsetX + tb.w &&
        pt.y >= s.y + tb.offsetY &&
        pt.y <= s.y + tb.offsetY + tb.h
      ) {
        applyShaftAction(s.id, "throttle");
        return;
      }
      const bb = s.brakeBtn;
      if (
        pt.x >= s.x + bb.offsetX &&
        pt.x <= s.x + bb.offsetX + bb.w &&
        pt.y >= s.y + bb.offsetY &&
        pt.y <= s.y + bb.offsetY + bb.h
      ) {
        applyShaftAction(s.id, "brake");
        return;
      }
    }
  });

  startBtn.addEventListener("click", () => {
    ensureAudio();
    initSimulation(1);
    state.running = true;
    startOverlay.classList.add("hidden");
  });

  muteBtn.addEventListener("click", () => {
    ensureAudio();
    toggleMute();
  });

  nextBtn.addEventListener("click", () => {
    initSimulation(2);
    state.running = true;
    startOverlay.classList.add("hidden");
  });

  retryBtn.addEventListener("click", () => {
    initSimulation(state.level);
    state.running = true;
    startOverlay.classList.add("hidden");
  });

  initSimulation();
  requestAnimationFrame(loop);
})();

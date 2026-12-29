(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const startOverlay = document.getElementById("startOverlay");
  const startBtn = document.getElementById("startBtn");
  const retryBtn = document.getElementById("retryBtn");
  const pointerReadout = document.getElementById("pointerReadout");

  const W = 960;
  const H = 540;

  function mapPointerToCanvas(clientX, clientY, rect = canvas.getBoundingClientRect()) {
    const scaleX = W / rect.width;
    const scaleY = H / rect.height;
    return {
      x: Math.max(0, Math.min(W, (clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(H, (clientY - rect.top) * scaleY))
    };
  }

  const state = {
    running: false,
    gameOver: false,
    time: 0,
    score: 0,
    integrity: 100,
    empTimer: 9.0,
    empInterval: 9.0,
    empFlash: 0,
    lastUsedSwitch: 0,
    keys: {},
    shafts: [],
    flywheels: [],
    tangles: [],
    carriage: {
      x: W * 0.5,
      y: H * 0.68,
      r: 12,
      speed: 220
    }
  };

  function initSimulation() {
    state.time = 0;
    state.score = 0;
    state.integrity = 100;
    state.empTimer = state.empInterval;
    state.empFlash = 0;
    state.lastUsedSwitch = 0;
    state.gameOver = false;

    state.carriage.x = W * 0.5;
    state.carriage.y = H * 0.68;

    state.shafts = [0, 1, 2, 3].map((i) => ({
      id: i,
      label: `SHAFT ${i + 1}`,
      rpm: 42 + i * 5,
      damped: false,
      lockTimer: 0,
      x: 138 + i * 228,
      y: 148
    }));

    state.flywheels = [
      { id: 0, label: "FLYWHEEL A (S1+S2)", load: 45, redline: 88, angle: 0, x: 252, y: 318 },
      { id: 1, label: "FLYWHEEL B (S3+S4)", load: 48, redline: 88, angle: 0, x: 708, y: 318 }
    ];

    state.tangles = [
      { x: 180, y: 420, vx: 75, vy: -40, r: 18, phase: 0 },
      { x: 780, y: 400, vx: -80, vy: 45, r: 20, phase: 1.7 }
    ];
  }

  function toggleSwitch(index) {
    if (!state.running || state.gameOver) return;
    const shaft = state.shafts[index];
    if (!shaft || shaft.lockTimer > 0) return;
    shaft.damped = !shaft.damped;
    state.lastUsedSwitch = index;
  }

  function triggerEmpPulse() {
    state.empFlash = 1.0;
    const target = state.shafts[state.lastUsedSwitch];
    if (target) {
      target.lockTimer = 4.5;
    }
  }

  function update(dt) {
    if (!state.running || state.gameOver) return;

    state.time += dt;
    state.score += dt * 10;
    if (state.empFlash > 0) {
      state.empFlash = Math.max(0, state.empFlash - dt * 2.2);
    }

    state.empTimer -= dt;
    if (state.empTimer <= 0) {
      state.empTimer = state.empInterval;
      triggerEmpPulse();
    }

    for (const s of state.shafts) {
      if (s.lockTimer > 0) {
        s.lockTimer = Math.max(0, s.lockTimer - dt);
      }
      const surge = Math.sin(state.time * (0.9 + s.id * 0.25) + s.id) * 14;
      const drive = s.damped ? -26 : 16 + surge * 0.45;
      s.rpm = Math.max(15, Math.min(110, s.rpm + drive * dt));
    }

    const pairs = [
      [state.shafts[0], state.shafts[1]],
      [state.shafts[2], state.shafts[3]]
    ];
    for (let i = 0; i < state.flywheels.length; i++) {
      const fw = state.flywheels[i];
      const avgRpm = (pairs[i][0].rpm + pairs[i][1].rpm) * 0.5;
      fw.load += (avgRpm - fw.load) * 1.4 * dt;
      fw.angle += (fw.load / 45) * Math.PI * dt;

      if (fw.load > fw.redline) {
        state.integrity -= (fw.load - fw.redline) * 1.15 * dt;
      }
    }

    let dx = 0;
    let dy = 0;
    if (state.keys["ArrowLeft"] || state.keys["KeyA"]) dx -= 1;
    if (state.keys["ArrowRight"] || state.keys["KeyD"]) dx += 1;
    if (state.keys["ArrowUp"] || state.keys["KeyW"]) dy -= 1;
    if (state.keys["ArrowDown"] || state.keys["KeyS"]) dy += 1;

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      state.carriage.x += (dx / len) * state.carriage.speed * dt;
      state.carriage.y += (dy / len) * state.carriage.speed * dt;
    }

    state.carriage.x = Math.max(28, Math.min(W - 28, state.carriage.x));
    state.carriage.y = Math.max(72, Math.min(H - 28, state.carriage.y));

    for (const t of state.tangles) {
      t.phase += dt * 3;
      t.x += t.vx * dt;
      t.y += t.vy * dt;

      if (t.x < 36 || t.x > W - 36) t.vx *= -1;
      if (t.y < 80 || t.y > H - 36) t.vy *= -1;

      const dist = Math.hypot(t.x - state.carriage.x, t.y - state.carriage.y);
      if (dist < t.r + state.carriage.r) {
        state.integrity -= 24 * dt;
      }
    }

    if (state.integrity <= 0) {
      state.integrity = 0;
      state.gameOver = true;
    }
  }

  function drawLoftBackground() {
    ctx.fillStyle = "#1c1612";
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(181, 138, 76, 0.08)";
    ctx.lineWidth = 1;
    for (let x = 32; x < W; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 56);
      ctx.lineTo(x, H - 14);
      ctx.stroke();
    }
    for (let y = 64; y < H - 14; y += 28) {
      ctx.beginPath();
      ctx.moveTo(16, y);
      ctx.lineTo(W - 16, y);
      ctx.stroke();
    }

    ctx.fillStyle = "#261e17";
    ctx.fillRect(0, 0, W, 50);
    ctx.strokeStyle = "#7a5b32";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 50);
    ctx.lineTo(W, 50);
    ctx.stroke();

    ctx.fillStyle = "#f2e4cc";
    ctx.font = "bold 16px Segoe UI";
    ctx.fillText("LOOM TACHOMETER // BAY G1325", 18, 31);

    ctx.font = "13px Segoe UI";
    ctx.fillStyle = "#d9c29c";
    ctx.fillText(`INTEGRITY: ${Math.ceil(state.integrity)}%`, 370, 31);
    ctx.fillText(`EMP PULSE IN: ${state.empTimer.toFixed(1)}s`, 530, 31);
    ctx.fillText(`SCORE: ${Math.floor(state.score)}`, 740, 31);
  }

  function drawTachometer(shaft) {
    const r = 52;
    ctx.save();
    ctx.translate(shaft.x, shaft.y);

    ctx.fillStyle = "#251d16";
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = shaft.lockTimer > 0 ? "#4ecdc4" : "#b58a4c";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, r - 8, Math.PI * 0.1, Math.PI * 0.45);
    ctx.strokeStyle = "#d94e41";
    ctx.lineWidth = 5;
    ctx.stroke();

    const ratio = Math.min(1, Math.max(0, shaft.rpm / 110));
    const needleAngle = Math.PI * 0.75 + ratio * Math.PI * 1.5;
    ctx.save();
    ctx.rotate(needleAngle);
    ctx.strokeStyle = "#f5d796";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(r - 12, 0);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = "#d4a65a";
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f2e4cc";
    ctx.font = "bold 11px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText(shaft.label, 0, r + 16);
    ctx.fillStyle = shaft.rpm > 85 ? "#ff6b5b" : "#c7b69c";
    ctx.fillText(`${Math.round(shaft.rpm)} RPM`, 0, 26);

    const btnY = r + 24;
    ctx.fillStyle = shaft.lockTimer > 0 ? "#244747" : shaft.damped ? "#355e3b" : "#5e3328";
    ctx.fillRect(-48, btnY, 96, 24);
    ctx.strokeStyle = shaft.lockTimer > 0 ? "#4ecdc4" : "#c79a53";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-48, btnY, 96, 24);

    ctx.fillStyle = "#f5ead8";
    ctx.font = "bold 11px Segoe UI";
    const statusText = shaft.lockTimer > 0
      ? `EMP ${shaft.lockTimer.toFixed(1)}s`
      : shaft.damped
        ? `[${shaft.id + 1}] DAMPED`
        : `[${shaft.id + 1}] OPEN`;
    ctx.fillText(statusText, 0, btnY + 16);

    ctx.restore();
  }

  function drawFlywheel(fw) {
    const r = 42;
    ctx.save();
    ctx.translate(fw.x, fw.y);

    ctx.save();
    ctx.rotate(fw.angle);
    ctx.strokeStyle = fw.load > fw.redline ? "#ff5c4d" : "#a88148";
    ctx.lineWidth = 5;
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

    ctx.fillStyle = "#f2e4cc";
    ctx.font = "bold 11px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText(fw.label, 0, r + 18);
    ctx.fillStyle = fw.load > fw.redline ? "#ff6b5b" : "#d9c29c";
    ctx.fillText(`LOAD ${Math.round(fw.load)} / REDLINE ${fw.redline}`, 0, r + 33);

    ctx.restore();
  }

  function drawTangles() {
    for (const t of state.tangles) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.strokeStyle = "#d96b43";
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        const a = t.phase + i * 1.25;
        ctx.arc(Math.cos(a) * 4, Math.sin(a) * 4, t.r - 3, 0, Math.PI * 1.4);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawCarriage() {
    const c = state.carriage;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.fillStyle = "#e6c280";
    ctx.beginPath();
    ctx.arc(0, 0, c.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#2b2016";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }

  function render() {
    drawLoftBackground();

    for (const s of state.shafts) {
      drawTachometer(s);
    }
    for (const fw of state.flywheels) {
      drawFlywheel(fw);
    }
    drawTangles();
    drawCarriage();

    if (state.empFlash > 0) {
      ctx.fillStyle = `rgba(78, 205, 196, ${state.empFlash * 0.22})`;
      ctx.fillRect(0, 0, W, H);
    }

    if (state.gameOver) {
      ctx.fillStyle = "rgba(15, 11, 8, 0.78)";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#f2e4cc";
      ctx.font = "bold 30px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText("LOFT SHUTDOWN — REDLINE BREACH", W / 2, H / 2 - 14);
      ctx.font = "16px Segoe UI";
      ctx.fillStyle = "#d9c29c";
      ctx.fillText(`Final Score: ${Math.floor(state.score)} — Click RETRY or Press R`, W / 2, H / 2 + 20);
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
    state.keys[e.code] = true;
    if (e.code === "Digit1") toggleSwitch(0);
    if (e.code === "Digit2") toggleSwitch(1);
    if (e.code === "Digit3") toggleSwitch(2);
    if (e.code === "Digit4") toggleSwitch(3);
    if (e.code === "KeyR" && state.gameOver) {
      initSimulation();
    }
  });

  window.addEventListener("keyup", (e) => {
    state.keys[e.code] = false;
  });

  canvas.addEventListener("pointermove", (e) => {
    const pt = mapPointerToCanvas(e.clientX, e.clientY);
    pointerReadout.textContent = `PTR: (${Math.round(pt.x)}, ${Math.round(pt.y)})`;
  });

  canvas.addEventListener("pointerdown", (e) => {
    if (!state.running || state.gameOver) return;
    const pt = mapPointerToCanvas(e.clientX, e.clientY);
    for (const s of state.shafts) {
      const btnY = s.y + 52 + 24;
      if (pt.x >= s.x - 48 && pt.x <= s.x + 48 && pt.y >= btnY && pt.y <= btnY + 24) {
        toggleSwitch(s.id);
      }
    }
  });

  startBtn.addEventListener("click", () => {
    initSimulation();
    state.running = true;
    startOverlay.classList.add("hidden");
  });

  retryBtn.addEventListener("click", () => {
    initSimulation();
    state.running = true;
    startOverlay.classList.add("hidden");
  });

  initSimulation();
  requestAnimationFrame(loop);
})();

(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const startOverlay = document.getElementById("startOverlay");
  const startBtn = document.getElementById("startBtn");

  const W = canvas.width;
  const H = canvas.height;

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
      y: H * 0.52,
      r: 14,
      speed: 250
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
    state.carriage.y = H * 0.52;

    state.shafts = [0, 1, 2, 3].map((i) => ({
      id: i,
      label: `SHAFT ${i + 1}`,
      rpm: 42 + i * 5,
      targetBase: 55 + i * 4,
      damped: false,
      lockTimer: 0,
      angle: 0,
      x: 185 + i * 303,
      y: 195
    }));

    state.flywheels = [
      { id: 0, label: "FLYWHEEL A (S1+S2)", load: 45, redline: 88, angle: 0, x: 336, y: 390 },
      { id: 1, label: "FLYWHEEL B (S3+S4)", load: 48, redline: 88, angle: 0, x: 942, y: 390 }
    ];

    state.tangles = [
      { x: 240, y: 520, vx: 85, vy: -45, r: 22, phase: 0 },
      { x: 1020, y: 500, vx: -90, vy: 55, r: 24, phase: 1.7 }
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

    // EMP countdown
    state.empTimer -= dt;
    if (state.empTimer <= 0) {
      state.empTimer = state.empInterval;
      triggerEmpPulse();
    }

    // Update shafts
    for (const s of state.shafts) {
      if (s.lockTimer > 0) {
        s.lockTimer = Math.max(0, s.lockTimer - dt);
      }
      const surge = Math.sin(state.time * (0.9 + s.id * 0.25) + s.id) * 14;
      const drive = s.damped ? -26 : 16 + surge * 0.45;
      s.rpm = Math.max(15, Math.min(110, s.rpm + drive * dt));
      s.angle += (s.rpm / 60) * Math.PI * 2 * dt;
    }

    // Coupled flywheels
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

    // Inspection carriage movement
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

    state.carriage.x = Math.max(40, Math.min(W - 40, state.carriage.x));
    state.carriage.y = Math.max(95, Math.min(H - 115, state.carriage.y));

    // Tangled warp threads
    for (const t of state.tangles) {
      t.phase += dt * 3;
      t.x += t.vx * dt;
      t.y += t.vy * dt;

      if (t.x < 50 || t.x > W - 50) t.vx *= -1;
      if (t.y < 110 || t.y > H - 125) t.vy *= -1;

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

    // Subtle warp thread grid
    ctx.strokeStyle = "rgba(181, 138, 76, 0.08)";
    ctx.lineWidth = 1;
    for (let x = 40; x < W; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 70);
      ctx.lineTo(x, H - 90);
      ctx.stroke();
    }
    for (let y = 80; y < H - 90; y += 36) {
      ctx.beginPath();
      ctx.moveTo(20, y);
      ctx.lineTo(W - 20, y);
      ctx.stroke();
    }

    // Top header bar
    ctx.fillStyle = "#261e17";
    ctx.fillRect(0, 0, W, 64);
    ctx.strokeStyle = "#7a5b32";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 64);
    ctx.lineTo(W, 64);
    ctx.stroke();

    ctx.fillStyle = "#f2e4cc";
    ctx.font = "bold 20px Segoe UI";
    ctx.fillText("LOOM TACHOMETER // BAY G1325", 24, 40);

    ctx.font = "15px Segoe UI";
    ctx.fillStyle = "#d9c29c";
    ctx.fillText(`INTEGRITY: ${Math.ceil(state.integrity)}%`, 470, 40);
    ctx.fillText(`EMP PULSE IN: ${state.empTimer.toFixed(1)}s`, 670, 40);
    ctx.fillText(`SCORE: ${Math.floor(state.score)}`, 920, 40);
  }

  function drawTachometer(shaft) {
    const r = 68;
    ctx.save();
    ctx.translate(shaft.x, shaft.y);

    // Dial housing
    ctx.fillStyle = "#251d16";
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = shaft.lockTimer > 0 ? "#4ecdc4" : "#b58a4c";
    ctx.stroke();

    // Redline arc
    ctx.beginPath();
    ctx.arc(0, 0, r - 10, Math.PI * 0.1, Math.PI * 0.45);
    ctx.strokeStyle = "#d94e41";
    ctx.lineWidth = 6;
    ctx.stroke();

    // Needle
    const ratio = Math.min(1, Math.max(0, shaft.rpm / 110));
    const needleAngle = Math.PI * 0.75 + ratio * Math.PI * 1.5;
    ctx.save();
    ctx.rotate(needleAngle);
    ctx.strokeStyle = "#f5d796";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(r - 14, 0);
    ctx.stroke();
    ctx.restore();

    // Center cap
    ctx.fillStyle = "#d4a65a";
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();

    // Label & RPM
    ctx.fillStyle = "#f2e4cc";
    ctx.font = "bold 13px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText(shaft.label, 0, r + 22);
    ctx.fillStyle = shaft.rpm > 85 ? "#ff6b5b" : "#c7b69c";
    ctx.font = "13px Segoe UI";
    ctx.fillText(`${Math.round(shaft.rpm)} RPM`, 0, 34);

    // Switch button below dial
    const btnY = r + 34;
    ctx.fillStyle = shaft.lockTimer > 0 ? "#244747" : shaft.damped ? "#355e3b" : "#5e3328";
    ctx.fillRect(-58, btnY, 116, 30);
    ctx.strokeStyle = shaft.lockTimer > 0 ? "#4ecdc4" : "#c79a53";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-58, btnY, 116, 30);

    ctx.fillStyle = "#f5ead8";
    ctx.font = "bold 12px Segoe UI";
    const statusText = shaft.lockTimer > 0
      ? `EMP LOCK ${shaft.lockTimer.toFixed(1)}s`
      : shaft.damped
        ? `[${shaft.id + 1}] DAMPED`
        : `[${shaft.id + 1}] OPEN`;
    ctx.fillText(statusText, 0, btnY + 19);

    ctx.restore();
  }

  function drawFlywheel(fw) {
    const r = 56;
    ctx.save();
    ctx.translate(fw.x, fw.y);

    ctx.save();
    ctx.rotate(fw.angle);
    ctx.strokeStyle = fw.load > fw.redline ? "#ff5c4d" : "#a88148";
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

    ctx.fillStyle = "#f2e4cc";
    ctx.font = "bold 13px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText(fw.label, 0, r + 24);
    ctx.fillStyle = fw.load > fw.redline ? "#ff6b5b" : "#d9c29c";
    ctx.fillText(`LOAD ${Math.round(fw.load)} / REDLINE ${fw.redline}`, 0, r + 42);

    ctx.restore();
  }

  function drawTangles() {
    for (const t of state.tangles) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.strokeStyle = "#d96b43";
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        const a = t.phase + i * 1.25;
        ctx.arc(Math.cos(a) * 5, Math.sin(a) * 5, t.r - 4, 0, Math.PI * 1.4);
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
    ctx.lineWidth = 3;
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
      ctx.font = "bold 40px Segoe UI";
      ctx.textAlign = "center";
      ctx.fillText("LOFT SHUTDOWN — REDLINE BREACH", W / 2, H / 2 - 18);
      ctx.font = "20px Segoe UI";
      ctx.fillStyle = "#d9c29c";
      ctx.fillText(`Final Score: ${Math.floor(state.score)} — Press R to Restart`, W / 2, H / 2 + 24);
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

  canvas.addEventListener("click", (e) => {
    if (!state.running || state.gameOver) return;
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * W;
    const cy = ((e.clientY - rect.top) / rect.height) * H;
    for (const s of state.shafts) {
      const btnY = s.y + 68 + 34;
      if (cx >= s.x - 58 && cx <= s.x + 58 && cy >= btnY && cy <= btnY + 30) {
        toggleSwitch(s.id);
      }
    }
  });

  startBtn.addEventListener("click", () => {
    initSimulation();
    state.running = true;
    startOverlay.classList.add("hidden");
  });

  initSimulation();
  requestAnimationFrame(loop);
})();

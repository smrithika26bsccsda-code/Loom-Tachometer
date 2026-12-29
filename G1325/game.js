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
    firstInteractionDone: false,
    hazardsActive: false,
    keys: {},
    shafts: [],
    flywheels: [],
    carriage: {
      x: W * 0.5,
      y: H * 0.78,
      r: 12,
      speed: 220
    }
  };

  function initSimulation() {
    state.time = 0;
    state.score = 0;
    state.integrity = 100;
    state.firstInteractionDone = false;
    state.hazardsActive = false;
    state.gameOver = false;

    state.carriage.x = W * 0.5;
    state.carriage.y = H * 0.78;

    // Two-node tachometer array for the introductory loft layout
    state.shafts = [
      { id: 0, label: "NODE 1 // WARP SHAFT", rpm: 58, damped: false, x: 300, y: 175 },
      { id: 1, label: "NODE 2 // WEFT SHAFT", rpm: 64, damped: false, x: 660, y: 175 }
    ];

    // Coupled flywheels below redline limits
    state.flywheels = [
      { id: 0, label: "COUPLED FLYWHEEL A", load: 52, redline: 88, angle: 0, x: 360, y: 365 },
      { id: 1, label: "COUPLED FLYWHEEL B", load: 56, redline: 88, angle: 0, x: 600, y: 365 }
    ];
  }

  function toggleSwitch(index) {
    if (!state.running || state.gameOver) return;
    const shaft = state.shafts[index];
    if (!shaft) return;
    shaft.damped = !shaft.damped;
    state.firstInteractionDone = true;
  }

  function update(dt) {
    if (!state.running || state.gameOver) return;

    state.time += dt;
    state.score += dt * 10;

    for (const s of state.shafts) {
      const surge = Math.sin(state.time * (0.85 + s.id * 0.2) + s.id) * 10;
      const drive = s.damped ? -24 : 14 + surge * 0.4;
      s.rpm = Math.max(18, Math.min(105, s.rpm + drive * dt));
    }

    const avgRpm = (state.shafts[0].rpm + state.shafts[1].rpm) * 0.5;
    for (let i = 0; i < state.flywheels.length; i++) {
      const fw = state.flywheels[i];
      const target = avgRpm + (i === 0 ? -2 : 2);
      fw.load += (target - fw.load) * 1.4 * dt;
      fw.angle += (fw.load / 45) * Math.PI * dt;

      if (fw.load > fw.redline) {
        state.integrity -= (fw.load - fw.redline) * 1.1 * dt;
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

    if (state.integrity <= 0) {
      state.integrity = 0;
      state.gameOver = true;
    }
  }

  function drawLoftBackground() {
    // Low-contrast muted loft backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, "#171310");
    bgGrad.addColorStop(1, "#110e0b");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Distant arched loft windows with soft daylight shafts
    ctx.fillStyle = "rgba(196, 168, 120, 0.05)";
    for (const wx of [120, 480, 840]) {
      ctx.beginPath();
      ctx.arc(wx, 125, 48, Math.PI, 0);
      ctx.lineTo(wx + 48, 250);
      ctx.lineTo(wx - 48, 250);
      ctx.closePath();
      ctx.fill();
    }

    // Timber rafters
    ctx.strokeStyle = "rgba(90, 68, 46, 0.25)";
    ctx.lineWidth = 8;
    for (const rx of [190, 480, 770]) {
      ctx.beginPath();
      ctx.moveTo(rx, 50);
      ctx.lineTo(rx, H);
      ctx.stroke();
    }

    // Muted background warp thread curtains
    ctx.strokeStyle = "rgba(160, 130, 92, 0.07)";
    ctx.lineWidth = 1;
    for (let x = 36; x < W; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 52);
      ctx.lineTo(x, H - 16);
      ctx.stroke();
    }

    // Top HUD bar
    ctx.fillStyle = "#221b15";
    ctx.fillRect(0, 0, W, 50);
    ctx.strokeStyle = "#6e522e";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 50);
    ctx.lineTo(W, 50);
    ctx.stroke();

    ctx.fillStyle = "#f2e4cc";
    ctx.font = "bold 16px Segoe UI";
    ctx.fillText("LOOM TACHOMETER // INTRODUCTORY LOFT", 18, 31);

    ctx.font = "13px Segoe UI";
    ctx.fillStyle = "#d9c29c";
    ctx.fillText(`INTEGRITY: ${Math.ceil(state.integrity)}%`, 410, 31);
    ctx.fillStyle = "#8ab89a";
    ctx.fillText("HAZARDS: INACTIVE", 565, 31);
    ctx.fillStyle = "#d9c29c";
    ctx.fillText(`SCORE: ${Math.floor(state.score)}`, 760, 31);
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
    const r = 60;
    ctx.save();
    ctx.translate(shaft.x, shaft.y);

    // High-contrast brass dial housing
    ctx.fillStyle = "#2b2118";
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#e0b36a";
    ctx.stroke();

    // Redline arc
    ctx.beginPath();
    ctx.arc(0, 0, r - 10, Math.PI * 0.1, Math.PI * 0.45);
    ctx.strokeStyle = "#e85445";
    ctx.lineWidth = 6;
    ctx.stroke();

    // Needle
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

    ctx.fillStyle = "#e0b36a";
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#faf0de";
    ctx.font = "bold 12px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText(shaft.label, 0, r + 18);
    ctx.fillStyle = shaft.rpm > 85 ? "#ff7666" : "#f0d7a8";
    ctx.fillText(`${Math.round(shaft.rpm)} RPM`, 0, 30);

    // High-contrast interactive switch
    const btnY = r + 26;
    ctx.fillStyle = shaft.damped ? "#2f6b3e" : "#783a2a";
    ctx.fillRect(-56, btnY, 112, 26);
    ctx.strokeStyle = "#f2ca80";
    ctx.lineWidth = 2;
    ctx.strokeRect(-56, btnY, 112, 26);

    ctx.fillStyle = "#fff6e5";
    ctx.font = "bold 12px Segoe UI";
    ctx.fillText(shaft.damped ? `[${shaft.id + 1}] DAMPED` : `[${shaft.id + 1}] OPEN`, 0, btnY + 17);

    // First interaction hint on Node 1
    if (shaft.id === 0 && !state.firstInteractionDone && state.running) {
      const pulse = 0.65 + 0.35 * Math.sin(state.time * 5);
      ctx.fillStyle = `rgba(245, 210, 122, ${pulse})`;
      ctx.font = "bold 12px Segoe UI";
      ctx.fillText("HINT: CLICK SWITCH OR PRESS 1", 0, btnY + 44);
    }

    ctx.restore();
  }

  function drawFlywheel(fw) {
    const r = 46;
    ctx.save();
    ctx.translate(fw.x, fw.y);

    ctx.save();
    ctx.rotate(fw.angle);
    ctx.strokeStyle = fw.load > fw.redline ? "#ff5c4d" : "#deb065";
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

    ctx.restore();
  }

  function drawCarriage() {
    const c = state.carriage;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.fillStyle = "#f2cf88";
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
    drawCouplingBelt();

    for (const s of state.shafts) {
      drawTachometer(s);
    }
    for (const fw of state.flywheels) {
      drawFlywheel(fw);
    }
    drawCarriage();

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
      const btnY = s.y + 60 + 26;
      if (pt.x >= s.x - 56 && pt.x <= s.x + 56 && pt.y >= btnY && pt.y <= btnY + 26) {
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

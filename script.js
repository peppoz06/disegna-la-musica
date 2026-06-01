const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");

const micBtn = document.getElementById("micBtn");
const statusEl = document.getElementById("status");
const energyEl = document.getElementById("energy");
const freqEl = document.getElementById("freq");
const complexityEl = document.getElementById("complexity");
const meaningEl = document.getElementById("meaning");

let W, H;
let audioCtx, analyser, dataArray, freqArray;

let nodes = [];
let pulses = [];
let traces = [];

let time = 0;
let energy = 0;
let dominantFreq = 0;
let complexity = 0;
let birdDetected = false;
let lastNodeTime = 0;

function resize() {
  W = canvas.width = window.innerWidth * devicePixelRatio;
  H = canvas.height = window.innerHeight * devicePixelRatio;
  canvas.style.width = window.innerWidth + "px";
  canvas.style.height = window.innerHeight + "px";
}

window.addEventListener("resize", resize);
resize();

micBtn.addEventListener("click", startMicrophone);

async function startMicrophone() {
  audioCtx = new AudioContext();

  analyser = audioCtx.createAnalyser();
  analyser.fftSize = 4096;
  analyser.smoothingTimeConstant = 0.65;

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false
    }
  });

  const source = audioCtx.createMediaStreamSource(stream);
  source.connect(analyser);

  dataArray = new Uint8Array(analyser.fftSize);
  freqArray = new Uint8Array(analyser.frequencyBinCount);

  micBtn.textContent = "MICROFONO ATTIVO";
  micBtn.classList.add("active");
  statusEl.textContent = "ASCOLTO";
}

function analyzeAudio() {
  if (!analyser) return;

  analyser.getByteTimeDomainData(dataArray);
  analyser.getByteFrequencyData(freqArray);

  let sum = 0;
  for (let i = 0; i < dataArray.length; i++) {
    const v = (dataArray[i] - 128) / 128;
    sum += v * v;
  }

  energy = Math.sqrt(sum / dataArray.length);
  energy = Math.min(1, energy * 5.2);

  let maxVal = 0;
  let maxIndex = 0;
  let activeBins = 0;

  for (let i = 4; i < freqArray.length; i++) {
    const v = freqArray[i];

    if (v > maxVal) {
      maxVal = v;
      maxIndex = i;
    }

    if (v > 38) activeBins++;
  }

  dominantFreq = maxIndex * audioCtx.sampleRate / analyser.fftSize;
  complexity = Math.min(1, activeBins / 260);

  birdDetected = detectBirdLikeSound();

  const now = performance.now();

  if (birdDetected && energy > 0.035 && now - lastNodeTime > 70) {
    createNode();
    lastNodeTime = now;
  }
}

function detectBirdLikeSound() {
  if (!freqArray || !audioCtx) return false;

  let low = 0;
  let bird = 0;
  let high = 0;
  let total = 0;
  let peaks = 0;

  for (let i = 0; i < freqArray.length; i++) {
    const f = i * audioCtx.sampleRate / analyser.fftSize;
    const v = freqArray[i];

    total += v;

    if (f < 700) low += v;

    if (f >= 1200 && f <= 9000) {
      bird += v;
      if (v > 120) peaks++;
    }

    if (f > 9500) high += v;
  }

  const birdRatio = bird / Math.max(total, 1);
  const lowRatio = low / Math.max(total, 1);
  const highRatio = high / Math.max(total, 1);

  return (
    energy > 0.025 &&
    birdRatio > 0.35 &&
    lowRatio < 0.38 &&
    highRatio < 0.35 &&
    dominantFreq > 900 &&
    dominantFreq < 9500 &&
    peaks >= 1
  );
}

function createNode() {
  const cx = W * 0.6;
  const cy = H * 0.52;

  const freqNorm = map(dominantFreq, 900, 9500, 0, 1);
  const angle = freqNorm * Math.PI * 2 + time * 0.7;

  const radius =
    map(complexity, 0, 1, 90, Math.min(W, H) * 0.34) *
    devicePixelRatio;

  const x =
    cx +
    Math.cos(angle) * radius +
    random(-35, 35) * devicePixelRatio;

  const y =
    cy +
    Math.sin(angle * 0.75) * radius +
    random(-35, 35) * devicePixelRatio;

  const hue = map(dominantFreq, 900, 9500, 35, 145);

  const node = {
    x,
    y,
    ox: x,
    oy: y,
    vx: random(-0.45, 0.45) * devicePixelRatio,
    vy: random(-0.45, 0.45) * devicePixelRatio,
    r: map(energy, 0, 1, 3, 14) * devicePixelRatio,
    freq: dominantFreq,
    energy,
    complexity,
    hue,
    life: 1,
    phase: random(0, Math.PI * 2)
  };

  nodes.push(node);

  pulses.push({
    x,
    y,
    r: 0,
    life: 1,
    hue
  });

  traces.push({
    points: [{ x, y }],
    hue,
    life: 1
  });

  if (nodes.length > 140) nodes.shift();
  if (traces.length > 40) traces.shift();
}

function updateWorld() {
  for (const n of nodes) {
    const orbitX = Math.sin(time * 0.8 + n.phase) * 0.75 * devicePixelRatio;
    const orbitY = Math.cos(time * 0.6 + n.phase) * 0.75 * devicePixelRatio;

    n.vx += (n.ox - n.x) * 0.0008;
    n.vy += (n.oy - n.y) * 0.0008;

    n.x += n.vx + orbitX;
    n.y += n.vy + orbitY;

    n.vx *= 0.985;
    n.vy *= 0.985;

    n.life *= 0.997;
  }

  for (const p of pulses) {
    p.r += (3.5 + energy * 18) * devicePixelRatio;
    p.life *= 0.93;
  }

  for (const t of traces) {
    t.life *= 0.985;

    const last = t.points[t.points.length - 1];

    t.points.push({
      x: last.x + Math.sin(time * 2 + t.life * 10) * 2.5 * devicePixelRatio,
      y: last.y - 1.4 * devicePixelRatio
    });

    if (t.points.length > 38) t.points.shift();
  }

  pulses = pulses.filter(p => p.life > 0.025);
  traces = traces.filter(t => t.life > 0.05);
}

function drawBackground() {
  ctx.fillStyle = "rgba(2, 3, 3, 0.23)";
  ctx.fillRect(0, 0, W, H);

  const g = ctx.createRadialGradient(
    W * 0.62,
    H * 0.5,
    0,
    W * 0.62,
    H * 0.5,
    Math.max(W, H) * 0.75
  );

  g.addColorStop(0, birdDetected ? "rgba(255, 190, 60, 0.16)" : "rgba(30, 55, 45, 0.08)");
  g.addColorStop(0.35, "rgba(30, 120, 80, 0.055)");
  g.addColorStop(1, "rgba(0, 0, 0, 0.92)");

  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function drawSoftGrid() {
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.035)";
  ctx.lineWidth = 1 * devicePixelRatio;

  const step = 54 * devicePixelRatio;

  for (let x = 0; x < W; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }

  for (let y = 0; y < H; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  ctx.restore();
}

function drawBioMap() {
  const cx = W * 0.62;
  const cy = H * 0.5;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  for (let layer = 0; layer < 7; layer++) {
    ctx.beginPath();

    const points = 260;
    const baseR = (45 + layer * 34) * devicePixelRatio;

    for (let i = 0; i <= points; i++) {
      const a = (i / points) * Math.PI * 2;

      const deform =
        Math.sin(a * 2.7 + time * 0.8 + layer) * 18 +
        Math.sin(a * 5.3 - time * 1.2) * 9 +
        Math.sin(a * 11 + time * 0.5) * 4;

      const activity = birdDetected ? energy : 0.02;
      const r = baseR + deform * devicePixelRatio + activity * 75 * devicePixelRatio;

      const x = cx + Math.cos(a) * r * 1.08;
      const y = cy + Math.sin(a) * r * 0.82;

      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }

    ctx.strokeStyle = birdDetected
      ? `rgba(255, 185, 60, ${0.13 - layer * 0.012})`
      : `rgba(120, 160, 130, ${0.055 - layer * 0.005})`;

    ctx.lineWidth = 1.1 * devicePixelRatio;
    ctx.stroke();
  }

  ctx.restore();
}

function drawConnections() {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i];
      const b = nodes[j];

      const d = dist(a.x, a.y, b.x, b.y);
      const fd = Math.abs(a.freq - b.freq);

      if (d < 145 * devicePixelRatio && fd < 900) {
        const alpha = map(d, 0, 145 * devicePixelRatio, 0.42, 0.015);

        ctx.beginPath();
        ctx.moveTo(a.x, a.y);

        const mx = (a.x + b.x) / 2 + Math.sin(time + i) * 18 * devicePixelRatio;
        const my = (a.y + b.y) / 2 + Math.cos(time + j) * 18 * devicePixelRatio;

        ctx.quadraticCurveTo(mx, my, b.x, b.y);

        ctx.strokeStyle = `hsla(${(a.hue + b.hue) / 2}, 95%, 62%, ${alpha})`;
        ctx.lineWidth = 0.75 * devicePixelRatio;
        ctx.stroke();
      }
    }
  }

  ctx.restore();
}

function drawTraces() {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  for (const t of traces) {
    if (t.points.length < 2) continue;

    ctx.beginPath();

    for (let i = 0; i < t.points.length; i++) {
      const p = t.points[i];
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }

    ctx.strokeStyle = `hsla(${t.hue}, 100%, 62%, ${t.life * 0.22})`;
    ctx.lineWidth = 1.2 * devicePixelRatio;
    ctx.stroke();
  }

  ctx.restore();
}

function drawPulses() {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  for (const p of pulses) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.strokeStyle = `hsla(${p.hue}, 100%, 62%, ${p.life * 0.22})`;
    ctx.lineWidth = 1 * devicePixelRatio;
    ctx.stroke();
  }

  ctx.restore();
}

function drawNodes() {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  for (const n of nodes) {
    const glow = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r * 5);

    glow.addColorStop(0, `hsla(${n.hue},100%,76%,${0.95 * n.life})`);
    glow.addColorStop(0.35, `hsla(${n.hue},100%,55%,${0.28 * n.life})`);
    glow.addColorStop(1, `hsla(${n.hue},100%,45%,0)`);

    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.r * 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `hsla(${n.hue},100%,84%,${n.life})`;
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawSpectrogramLine() {
  if (!freqArray || !audioCtx) return;

  const x0 = W * 0.26;
  const y0 = H * 0.82;
  const graphW = W * 0.66;
  const graphH = H * 0.16;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  ctx.beginPath();

  for (let i = 0; i < freqArray.length; i += 5) {
    const f = i * audioCtx.sampleRate / analyser.fftSize;
    if (f > 10000) break;

    const x = x0 + (f / 10000) * graphW;
    const y =
      y0 -
      Math.pow(freqArray[i] / 255, 1.7) * graphH -
      Math.sin(time * 2 + i * 0.03) * 3 * devicePixelRatio;

    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }

  ctx.strokeStyle = birdDetected
    ? "rgba(255, 215, 95, 0.75)"
    : "rgba(160, 180, 160, 0.22)";

  ctx.lineWidth = 1.3 * devicePixelRatio;
  ctx.stroke();

  ctx.restore();
}

function drawFrequencyLabels() {
  ctx.save();
  ctx.font = `${9 * devicePixelRatio}px monospace`;
  ctx.fillStyle = "rgba(255,230,160,0.62)";

  for (let i = Math.max(0, nodes.length - 8); i < nodes.length; i++) {
    const n = nodes[i];

    ctx.fillText(
      `${Math.round(n.freq)}Hz`,
      n.x + 9 * devicePixelRatio,
      n.y - 7 * devicePixelRatio
    );
  }

  ctx.restore();
}

function updateHUD() {
  energyEl.textContent = energy.toFixed(2);
  freqEl.textContent = dominantFreq ? `${Math.round(dominantFreq)} Hz` : "-- Hz";
  complexityEl.textContent = `${Math.round(complexity * 100)}%`;

  if (!analyser) {
    statusEl.textContent = "IN ATTESA";
    meaningEl.textContent = "SILENZIO";
    return;
  }

  if (birdDetected) {
    statusEl.textContent = "UCCELLO RILEVATO";

    if (dominantFreq > 5200 && complexity > 0.35) {
      meaningEl.textContent = "ALLARME";
    } else if (dominantFreq > 2300 && energy < 0.35) {
      meaningEl.textContent = "CONTATTO";
    } else if (energy > 0.55) {
      meaningEl.textContent = "RICHIAMO";
    } else if (complexity > 0.55) {
      meaningEl.textContent = "CANTO COMPLESSO";
    } else {
      meaningEl.textContent = "SEGNALE AVIARIO";
    }
  } else {
    statusEl.textContent = "ASCOLTO";
    meaningEl.textContent = "NON AVIARIO";
  }
}

function animate() {
  time += 0.016;

  analyzeAudio();
  updateWorld();

  drawBackground();
  drawSoftGrid();
  drawBioMap();
  drawTraces();
  drawConnections();
  drawPulses();
  drawNodes();
  drawFrequencyLabels();
  drawSpectrogramLine();

  updateHUD();

  requestAnimationFrame(animate);
}

function map(v, a, b, c, d) {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return c + t * (d - c);
}

function random(a, b) {
  return a + Math.random() * (b - a);
}

function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

animate();
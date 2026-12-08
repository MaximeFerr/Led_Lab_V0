"use strict";

/* =========================================================
   Module A — Afficheur 7 segments & décodeur hexadécimal
   ========================================================= */

// Table standard (bit 0 = a ... bit 6 = g), hex values per character
const SEG_TABLE = {
  "0": 0x3F, "1": 0x06, "2": 0x5B, "3": 0x4F, "4": 0x66,
  "5": 0x6D, "6": 0x7D, "7": 0x07, "8": 0x7F, "9": 0x27,
  "A": 0x77, "B": 0x7C, "C": 0x39, "D": 0x5E, "E": 0x79, "F": 0x71,
};
// Segment order in table: bit0=a,1=b,2=c,3=d,4=e,5=f,6=g
const SEG_NAMES = ["a", "b", "c", "d", "e", "f", "g"];
const SEG_CLASSES = ["a", "b", "c", "d", "e", "f", "g"];

let demoTimer = null;
let demoValue = 0;
let anodeCommon = false;

function buildSevenSeg(container) {
  for (let i = 0; i < 4; i++) {
    const d = document.createElement("div");
    d.className = "seven-seg";
    d.dataset.index = i;
    for (const s of SEG_CLASSES) {
      const seg = document.createElement("div");
      seg.className = "seg seg-" + s;
      seg.dataset.seg = s;
      d.appendChild(seg);
    }
    const dp = document.createElement("div");
    dp.className = "seg seg-dp";
    d.appendChild(dp);
    container.appendChild(d);
  }
}

function sanitizeHex(str) {
  return str.toUpperCase().replace(/[^0-9A-F]/g, "").slice(0, 4);
}

function renderModuleA() {
  const input = document.getElementById("hexInput");
  let hex = sanitizeHex(input.value);
  if (hex !== input.value) input.value = hex;
  const chk = document.getElementById("chkPadZeros");
  if (hex.length > 0 && !(chk.checked && hex.length < 4)) {
    hex = hex.padStart(4, " "); // right-aligned, left digits blanked
  } else {
    hex = hex.padEnd(4, " ");
  }

  const display = document.getElementById("hexDisplay");
  const digits = display.children;

  let fullValue = 0;
  const rows = [];
  for (let i = 0; i < 4; i++) {
    const ch = hex[i] === " " ? "" : hex[i];
    const el = digits[i];
    if (ch === "") {
      el.classList.add("blanked");
      rows.push({ ch: "-", byte: null });
      continue;
    }
    el.classList.remove("blanked");
    let code = SEG_TABLE[ch];
    if (anodeCommon) code = (~code) & 0x7F;
    fullValue = fullValue * 16 + parseInt(ch, 16);
    for (let b = 0; b < 7; b++) {
      const seg = el.querySelector('[data-seg="' + SEG_NAMES[b] + '"]');
      seg.classList.toggle("on", !!(code & (1 << b)));
    }
    rows.push({ ch, byte: code });
  }

  // Conversions
  document.getElementById("convHex").textContent = "0x" + (hex.trim() || "0");
  document.getElementById("convDec").textContent = hex.trim() ? parseInt(hex, 16).toLocaleString("fr-FR") : "0";
  const bin = hex.trim() ? parseInt(hex, 16).toString(2).padStart(4, "0") : "0";
  document.getElementById("convBin").textContent = "0b" + bin;

  // Byte table
  const tbody = document.getElementById("byteTableBody");
  tbody.innerHTML = "";
  const labels = ["Digit 0 (MSB)", "Digit 1", "Digit 2", "Digit 3 (unités)"];
  rows.forEach((r, i) => {
    const tr = document.createElement("tr");
    if (r.byte === null) {
      tr.innerHTML = "<td>" + labels[i] + "</td><td>—</td><td>éteint</td><td>—</td><td>—</td>";
    } else {
      const binStr = r.byte.toString(2).padStart(7, "0");
      const binHtml = binStr.split("").reverse().map((bit, b) =>
        bit === "1"
          ? '<span class="segments-lit">' + bit + "</span>"
          : '<span class="segments-off">' + bit + "</span>"
      ).join("");
      tr.innerHTML =
        "<td>" + labels[i] + "</td><td>" + r.ch + "</td>" +
        "<td class='mono'>" + binHtml + "</td>" +
        "<td>0b" + binStr + "</td><td>0x" + r.byte.toString(16).toUpperCase().padStart(2, "0") + "</td>";
    }
    tbody.appendChild(tr);
  });

  document.getElementById("ccLabelA").textContent = anodeCommon
    ? "Anode commune : 0 = segment allumé"
    : "Cathode commune : 1 = segment allumé";
}

function stopDemo() {
  if (demoTimer) {
    clearInterval(demoTimer);
    demoTimer = null;
  }
  document.getElementById("btnDemo").classList.remove("active-demo");
  document.getElementById("btnDemo").textContent = "▶ Démo / Compteur";
}

function startDemo() {
  demoValue = 0;
  document.getElementById("btnDemo").classList.add("active-demo");
  document.getElementById("btnDemo").textContent = "■ Stop";
  demoTimer = setInterval(() => {
    demoValue = (demoValue + 1) & 0xFFFF;
    const input = document.getElementById("hexInput");
    input.value = demoValue.toString(16).toUpperCase().padStart(4, "0");
    renderModuleA();
  }, 300);
}

/* =========================================================
   Module B — Matrice LED 8x8
   ========================================================= */

const COLORS = {
  red:   { on: "#ff3b30", off: "#2a1515" },
  green: { on: "#30ff4d", off: "#0f2a12" },
  blue:  { on: "#3b8cff", off: "#0f1a2a" },
  amber: { on: "#ffb300", off: "#2a2008" },
};

let matrix = new Array(64).fill(false);
let isMouseDown = false;
let paintMode = null; // true = drawing on, false = erasing

function hexToRgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")";
}

function buildMatrix(container, interactive) {
  container.innerHTML = "";
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const led = document.createElement("div");
      led.className = "led";
      led.dataset.r = r;
      led.dataset.c = c;
      if (interactive) {
        led.addEventListener("mousedown", (e) => {
          e.preventDefault();
          isMouseDown = true;
          const idx = r * 8 + c;
          paintMode = !matrix[idx];
          matrix[idx] = paintMode;
          renderAll();
        });
        led.addEventListener("mouseenter", () => {
          if (!isMouseDown) return;
          matrix[r * 8 + c] = paintMode;
          renderAll();
        });
      }
      container.appendChild(led);
    }
  }
}

function applyColor(colorKey) {
  const col = COLORS[colorKey];
  document.documentElement.style.setProperty("--led-on", col.on);
  document.documentElement.style.setProperty("--led-off", col.off);
  document.documentElement.style.setProperty("--led-glow", hexToRgba(col.on, 0.75));
}

function computeBytes() {
  const orientation = document.getElementById("selOrientation").value;
  const bytes = new Array(8).fill(0);
  for (let i = 0; i < 64; i++) {
    if (!matrix[i]) continue;
    let byte;
    if (orientation === "row") {
      const r = Math.floor(i / 8), c = i % 8;
      byte = r;
      bytes[byte] |= 1 << c;
    } else {
      const c = Math.floor(i / 8), r = i % 8;
      byte = c;
      bytes[byte] |= 1 << r;
    }
  }
  return bytes;
}

function generateCode() {
  let bytes = computeBytes();
  const polarity = document.getElementById("selPolarity").value;
  if (polarity === "ac") bytes = bytes.map((b) => (~b) & 0xFF);

  const hexLines = bytes.map((b) => "0x" + b.toString(16).toUpperCase().padStart(2, "0"));
  const comment = polarity === "ac" ? "/* Anode commune : bit 0 = segment allumé à 0 */"
                                    : "/* Cathode commune : bit 0 = segment allumé à 1 */";

  const codeC =
    comment + "\n" +
    "// Tableau d'octets LED (8 lignes × 8 bits)\n" +
    "const uint8_t sprite[8] = {\n  " + hexLines.join(", ") + "\n};\n\n" +
    "// Affichage type sur matrice 8x8\n" +
    "for (uint8_t row = 0; row < 8; row++) {\n" +
    "  uint8_t data = sprite[row];\n" +
    "  for (uint8_t col = 0; col < 8; col++) {\n" +
    "    // bit(col) pilote la LED (row, col)\n" +
    "  }\n}";

  const codePy =
    comment + "\n" +
    "# Tableau d'octets LED (8 lignes x 8 bits)\n" +
    "sprite = [" + hexLines.join(", ") + "]\n\n" +
    "# Affichage type sur matrice 8x8\n" +
    "for row in range(8):\n" +
    "    data = sprite[row]\n" +
    "    for col in range(8):\n" +
    "        # bit(col) pilote la LED (row, col)\n" +
    "        pass";

  document.getElementById("codeC").textContent = codeC;
  document.getElementById("codePy").textContent = codePy;

  // Preview
  const preview = document.getElementById("matrixPreview");
  for (let i = 0; i < 64; i++) {
    preview.children[i].classList.toggle("on", matrix[i]);
  }
}

function renderMatrix() {
  const m = document.getElementById("ledMatrix");
  for (let i = 0; i < 64; i++) {
    m.children[i].classList.toggle("on", matrix[i]);
  }
}

function renderAll() {
  renderMatrix();
  generateCode();
}

function shiftMatrix(dir) {
  const next = matrix.slice();
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      let v;
      if (dir === "up") v = matrix[Math.min(r + 1, 7) * 8 + c];
      else if (dir === "down") v = matrix[Math.max(r - 1, 0) * 8 + c];
      else if (dir === "left") v = matrix[r * 8 + Math.min(c + 1, 7)];
      else v = matrix[r * 8 + Math.max(c - 1, 0)];
      next[r * 8 + c] = v;
    }
  matrix = next;
  renderAll();
}

function showToast() {
  const toast = document.getElementById("copyToast");
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 1500);
}

/* =========================================================
   Init & wiring
   ========================================================= */

document.addEventListener("DOMContentLoaded", () => {
  // Tabs
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".module").forEach((m) => m.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(btn.dataset.tab).classList.add("active");
    });
  });

  // Module A
  buildSevenSeg(document.getElementById("hexDisplay"));
  document.getElementById("hexInput").addEventListener("input", (e) => {
    const clean = sanitizeHex(e.target.value);
    e.target.value = clean;
    renderModuleA();
  });
  document.getElementById("chkPadZeros").addEventListener("change", renderModuleA);
  document.getElementById("chkAnodeA").addEventListener("change", (e) => {
    anodeCommon = e.target.checked;
    renderModuleA();
  });
  document.getElementById("btnDemo").addEventListener("click", () => {
    demoTimer ? stopDemo() : startDemo();
  });
  document.getElementById("btnClearA").addEventListener("click", () => {
    stopDemo();
    document.getElementById("hexInput").value = "";
    renderModuleA();
  });
  renderModuleA();

  // Module B
  buildMatrix(document.getElementById("ledMatrix"), true);
  buildMatrix(document.getElementById("matrixPreview"), false);
  document.addEventListener("mouseup", () => { isMouseDown = false; });
  document.addEventListener("mouseleave", () => { isMouseDown = false; });

  document.getElementById("btnClearB").addEventListener("click", () => { matrix.fill(false); renderAll(); });
  document.getElementById("btnAllOn").addEventListener("click", () => { matrix.fill(true); renderAll(); });
  document.getElementById("btnInvertB").addEventListener("click", () => {
    matrix = matrix.map((v) => !v); renderAll();
  });
  document.querySelectorAll(".btn-shift").forEach((b) =>
    b.addEventListener("click", () => shiftMatrix(b.dataset.dir))
  );
  document.getElementById("btnRandom").addEventListener("click", () => {
    matrix = matrix.map(() => Math.random() < 0.4);
    renderAll();
  });
  document.getElementById("selColor").addEventListener("change", (e) => applyColor(e.target.value));
  document.getElementById("selPolarity").addEventListener("change", generateCode);
  document.getElementById("selOrientation").addEventListener("change", generateCode);

  document.querySelectorAll(".btn-copy").forEach((btn) => {
    btn.addEventListener("click", () => {
      const code = document.getElementById(btn.dataset.target).textContent;
      const done = () => {
        btn.classList.add("copied");
        btn.textContent = "Copié ✔";
        showToast();
        setTimeout(() => { btn.classList.remove("copied"); btn.textContent = "Copier"; }, 1500);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(done).catch(() => fallbackCopy(code, done));
      } else {
        fallbackCopy(code, done);
      }
    });
  });

  applyColor("red");
  renderAll();
});

function fallbackCopy(text, cb) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand("copy"); } catch (e) { /* noop */ }
  document.body.removeChild(ta);
  cb();
}
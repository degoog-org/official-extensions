export const BOXES = 5;

const OFFSETS = [0, 180, 30, 150, 210];
const STYLES = {
  all: { sMin: 10, sMax: 100, lMin: 20, lMax: 90 },
  vibrant: { sMin: 70, sMax: 100, lMin: 45, lMax: 60 },
  pastel: { sMin: 20, sMax: 50, lMin: 75, lMax: 90 },
  dark: { sMin: 10, sMax: 30, lMin: 15, lMax: 30 },
  neon: { sMin: 90, sMax: 100, lMin: 50, lMax: 60 },
};

export const STYLE_NAMES = Object.keys(STYLES);

const _between = (min, max) => Math.floor(Math.random() * (max - min)) + min;

const _boxOf = (rgb, background) => {
  const [r, g, b] = rgb;
  const isLight = (r * 299 + g * 587 + b * 114) / 1000 >= 128;
  return {
    background: background ?? `rgb(${r}, ${g}, ${b})`,
    hex: `#${rgb.map((part) => part.toString(16).padStart(2, "0")).join("")}`,
    text: isLight ? "#000000" : "#ffffff",
  };
};

const _fromHsl = (h, s, l) => {
  const lightness = l / 100;
  const spread = (s / 100) * Math.min(lightness, 1 - lightness);
  const channel = (n) => {
    const k = (n + h / 30) % 12;
    return Math.round((lightness - spread * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255);
  };
  return _boxOf([channel(0), channel(8), channel(4)], `hsl(${h}, ${s}%, ${l}%)`);
};

const _fromSeed = (seed) => {
  const color = /^#?([0-9a-f]{3}){1,2}$/i.test(seed) ? `#${seed.replace("#", "")}` : seed;
  if (!CSS.supports("color", color)) return {};
  const probe = document.createElement("span");
  probe.style.color = color;
  document.documentElement.appendChild(probe);
  const found = getComputedStyle(probe).color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  probe.remove();
  return found ? { ..._boxOf(found.slice(1).map(Number)), fixed: true } : {};
};

export const seededBoxes = (seeds) => Array.from({ length: BOXES }, (_, i) => (seeds[i] ? _fromSeed(seeds[i]) : {}));

export const shuffled = (boxes, style, keepSeeds = false) => {
  const { sMin, sMax, lMin, lMax } = STYLES[style] ?? STYLES.vibrant;
  const hue = _between(0, 360);
  return boxes.map((box, i) => {
    if (box.locked || (keepSeeds && box.fixed)) return box;
    return _fromHsl((hue + OFFSETS[i]) % 360, _between(sMin, sMax), _between(lMin, lMax));
  });
};

export const copyText = async (element, text) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const range = document.createRange();
    range.selectNodeContents(element);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    document.execCommand("copy");
    selection.removeAllRanges();
    return false;
  }
};

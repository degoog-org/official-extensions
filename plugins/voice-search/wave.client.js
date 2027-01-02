const IDLE_LEVEL = 0.07;
const CATCH_UP = 0.18;
const STEPS = 160;

const _points = (width, { height, rounds, phase }) => {
  const step = Math.max(2, Math.round(width / STEPS));
  return Array.from({ length: Math.floor(width / step) + 1 }, (_, i) => {
    const x = i * step;
    const along = (x / width) * 2 - 1;
    const fade = (1 - along * along) ** 2;
    return [x, height * fade * Math.sin(along * rounds * Math.PI + phase)];
  });
};

const _shapeOf = (place, time, tallest) => ({
  height:
    tallest *
    (0.65 + 0.35 * Math.sin(time * (1.1 + place * 0.37) + place * 2.1)),
  rounds: 1.6 + place * 0.45,
  phase: time * (3.2 + place * 0.7) + place * 1.7,
});

export const drawWave = (canvas, colors, loudness) => {
  const pen = canvas.getContext("2d");
  const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let level = IDLE_LEVEL;
  let frame = 0;

  const drawLine = (color, points, middle) => {
    const line = new Path2D();
    for (const [x, y] of points) line.lineTo(x, middle + y);
    const area = new Path2D(line);
    for (const [x, y] of points.toReversed()) area.lineTo(x, middle - y * 0.6);
    area.closePath();
    pen.globalAlpha = 0.32;
    pen.fillStyle = color;
    pen.fill(area);
    pen.globalAlpha = 0.9;
    pen.lineWidth = 2 * devicePixelRatio;
    pen.strokeStyle = color;
    pen.stroke(line);
  };

  const draw = (now) => {
    const width = Math.round(canvas.clientWidth * devicePixelRatio);
    const height = Math.round(canvas.clientHeight * devicePixelRatio);
    if (canvas.width !== width || canvas.height !== height)
      Object.assign(canvas, { width, height });
    level += (Math.max(IDLE_LEVEL, loudness()) - level) * CATCH_UP;
    const middle = height / 2;
    const time = isStill ? 0 : now / 1000;
    pen.clearRect(0, 0, width, height);
    pen.globalAlpha = 0.25;
    pen.fillStyle = colors[0];
    pen.fillRect(0, middle - devicePixelRatio / 2, width, devicePixelRatio);
    colors.forEach((color, place) =>
      drawLine(
        color,
        _points(width, _shapeOf(place, time, middle * 0.9 * level)),
        middle,
      ),
    );
    frame = requestAnimationFrame(draw);
  };

  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
};

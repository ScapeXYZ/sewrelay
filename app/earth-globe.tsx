"use client";

import { useEffect, useRef } from "react";

const rad = Math.PI / 180;
// Simplified coastline outlines keep the decorative graphic small.
type Coordinate = readonly [number, number];
const land: readonly Coordinate[][] = [
  [[-17,37],[11,37],[33,32],[43,12],[51,11],[43,-11],[36,-23],[19,-35],[12,-30],[8,-18],[12,-5],[9,5],[-1,5],[-8,4],[-17,13],[-16,26]],
  [[-10,36],[-10,46],[-4,52],[9,55],[18,71],[36,70],[59,73],[98,76],[140,70],[179,67],[160,53],[145,44],[133,35],[122,23],[105,6],[100,13],[86,23],[77,8],[70,20],[63,25],[52,14],[44,14],[35,30],[29,39],[22,40],[17,44],[12,43],[7,44],[2,42]],
  [[-168,65],[-155,72],[-107,74],[-84,81],[-57,70],[-62,49],[-74,43],[-81,27],[-96,19],[-84,11],[-91,10],[-107,23],[-116,33],[-125,49],[-144,60]],
  [[-81,10],[-70,12],[-56,7],[-35,-6],[-43,-23],[-52,-35],[-68,-55],[-75,-47],[-73,-19],[-81,-4]],
  [[-73,79],[-52,84],[-21,77],[-18,67],[-46,60],[-56,65]],
  [[112,-21],[123,-13],[137,-12],[143,-21],[153,-27],[150,-39],[132,-35],[116,-33]],
  [[44,-13],[50,-12],[49,-25],[44,-26]],
];

function isLand(lon: number, lat: number) {
  return land.some(polygon => {
    let inside = false;
    let previous = polygon.at(-1);
    if (!previous) return false;
    for (const point of polygon) {
      const [x, y] = point, [xx, yy] = previous;
      previous = point;
      if ((y > lat) !== (yy > lat) && lon < x + (xx - x) * (lat - y) / (yy - y)) inside = !inside;
    }
    return inside;
  });
}

const dots: Coordinate[] = [];
for (let lat = -63; lat <= 80; lat += 2.7) {
  const gap = 2.7 / Math.cos(lat * rad);
  for (let lon = -178; lon < 180; lon += gap) {
    if (isLand(lon, lat)) dots.push([lon * rad, lat * rad]);
  }
}

export function EarthGlobe() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current;
    const context = node?.getContext("2d");
    if (!node || !context) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0, epoch = 0, rendered = 0;
    const tilt = 13 * rad;
    function draw(time: number) {
      if (!context || !node) return;
      const side = node.width, center = side / 2, radius = side * .414;
      const angle = (10 + (motion.matches ? 0 : 15 * Math.sin((time - epoch) / 17000))) * rad;
      function project(lon: number, lat: number, height = 1): [number, number, number] {
        const front = Math.cos(lat) * Math.cos(lon - angle);
        const north = Math.sin(lat);
        return [center + radius * height * Math.cos(lat) * Math.sin(lon - angle),
          center - radius * height * (north * Math.cos(tilt) - front * Math.sin(tilt)),
          north * Math.sin(tilt) + front * Math.cos(tilt)];
      }
      context.clearRect(0, 0, side, side);
      const fill = context.createRadialGradient(center * .76, center * .65, radius * .13, center, center, radius);
      fill.addColorStop(0, "#2c5144");
      fill.addColorStop(1, "#102c26");
      context.beginPath();
      context.arc(center, center, radius, 0, Math.PI * 2);
      context.fillStyle = fill;
      context.fill();
      context.lineWidth = side * .0018;
      context.strokeStyle = "#688b77";
      context.stroke();
      for (const [lon, lat] of dots) {
        const [x, y, z] = project(lon, lat);
        if (z <= 0) continue;
        context.fillStyle = z > .74 ? "#9ab59b" : "#547767";
        context.beginPath();
        context.arc(x, y, radius * (.0045 + z * .0038), 0, Math.PI * 2);
        context.fill();
      }
      const nigeria: Coordinate = [8.68, 9.08];
      const destinations: Coordinate[] = [[-43, -18], [53, 28], [-7, 52]];
      context.strokeStyle = "#bceb6880";
      for (const [longitude, latitude] of destinations) {
        context.beginPath();
        for (let step = 0; step <= 30; step++) {
          const p = step / 30;
          const [x, y] = project((nigeria[0] + (longitude - nigeria[0]) * p) * rad,
            (nigeria[1] + (latitude - nigeria[1]) * p) * rad, 1 + .16 * Math.sin(Math.PI * p));
          if (step === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        }
        context.stroke();
      }
      const [x,y] = project(nigeria[0] * rad, nigeria[1] * rad);
      context.beginPath();
      context.arc(x, y, radius * .035, 0, Math.PI * 2);
      context.fillStyle = "#bceb6838";
      context.fill();
      context.beginPath();
      context.arc(x, y, radius * .018, 0, Math.PI * 2);
      context.fillStyle = "#bceb68";
      context.fill();
    }
    function tick(time: number) {
      if (!epoch) epoch = time;
      if (time - rendered > 32) { draw(time); rendered = time; }
      frame = requestAnimationFrame(tick);
    }
    function reset() {
      cancelAnimationFrame(frame);
      epoch = performance.now();
      draw(epoch);
      if (!motion.matches && !document.hidden) frame = requestAnimationFrame(tick);
    }
    reset();
    motion.addEventListener("change", reset);
    document.addEventListener("visibilitychange", reset);
    return () => {
      cancelAnimationFrame(frame);
      motion.removeEventListener("change", reset);
      document.removeEventListener("visibilitychange", reset);
    };
  }, []);
  return <canvas ref={canvas} width={640} height={640} role="img"
    aria-label="Illustrative globe centered on Africa, with Nigeria highlighted" />;
}

import React, { useEffect, useRef } from 'react';

const palettes = {
  Concert: ['#ff6743', '#24211e', '#ffad70'],
  Conference: ['#bbadff', '#362b54', '#e1d8ff'],
  Sports: ['#d7ed79', '#244d3b', '#90aa4b'],
  Theatre: ['#eaa5be', '#68273f', '#ffced6'],
  Workshop: ['#91c7d4', '#143e51', '#c9e2db'],
};

// Each category is an original two-ink print. Coordinates are in a fixed design space.
function draw(canvas, category, variant) {
  const ctx = canvas.getContext('2d');
  const [paper, ink, accent] = palettes[category] || palettes.Workshop;
  const { width, height } = canvas;
  ctx.setTransform(width / 800, 0, 0, height / 460, 0, 0);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, 800, 460);
  const ellipse = (x, y, rx, ry) => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  };
  ctx.save();
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  if (category === 'Concert') {
    ctx.translate(variant ? 460 : 505, 245);
    ctx.rotate(-0.38);
    for (let r = 342; r > 62; r -= 5) {
      const wobble = Math.sin(r * 0.052) * 13;
      ellipse(wobble, 0, r, r * 0.82);
      ctx.lineWidth = 2 + (1 + Math.cos(r * 0.057)) * 1.12;
      ctx.stroke();
    }
    ellipse(0, 0, 59, 49);
    ctx.fill();
    ctx.fillStyle = accent;
    ellipse(0, 0, 7, 6);
    ctx.fill();
  } else if (category === 'Conference') {
    ctx.translate(480, 250);
    ctx.rotate(-0.25);
    for (let i = 0; i < 32; i++) {
      const size = 360 - i * 9;
      ctx.save();
      ctx.rotate(i * 0.023);
      ctx.lineWidth = 2.6;
      ctx.strokeRect(-size / 2 - i * 2, -size / 2, size, size);
      ctx.restore();
    }
  } else if (category === 'Sports') {
    ctx.translate(220, -80);
    ctx.rotate(0.43);
    for (let i = 0; i < 20; i++) {
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(i * 15, -50);
      ctx.lineTo(i * 15, 200);
      ctx.arcTo(i * 15, 410 - i * 3, 235, 410 - i * 3, Math.max(14, 200 - i * 9));
      ctx.lineTo(810, 410 - i * 3);
      ctx.stroke();
    }
  } else if (category === 'Theatre') {
    for (let i = 0; i < 54; i++) {
      const x = i * 15;
      ctx.beginPath();
      ctx.moveTo(x, -10);
      ctx.bezierCurveTo(x - 55, 160, 740 - x, 190, 780 - x, 490);
      ctx.lineWidth = 3.8;
      ctx.stroke();
    }
  } else {
    ctx.translate(390, 230);
    ctx.rotate(0.19);
    for (let j = -5; j < 6; j++)
      for (let i = -8; i < 9; i++) {
        ctx.beginPath();
        ctx.arc(i * 53, j * 53, 25, 0, Math.PI + Math.sin(i * 0.5 + j * 0.8) * 1.6);
        ctx.fill();
      }
  }
  ctx.restore();
  // A deterministic halftone grain keeps posters crisp and fully offline.
  let seed = 37;
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  ctx.fillStyle = 'rgba(0,0,0,.17)';
  for (let i = 0; i < 5100; i++) ctx.fillRect(random() * 800, random() * 460, 1.1, 1.1);
}

export function Poster({ category = 'Concert', variant = false }) {
  const ref = useRef(null);
  useEffect(() => {
    draw(ref.current, category, variant);
  }, [category, variant]);
  return <canvas aria-hidden="true" ref={ref} width="800" height="460" className="poster-art" />;
}

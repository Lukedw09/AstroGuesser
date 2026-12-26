import { useEffect, useRef } from "react";

type Star = {
  x: number;
  y: number;
  z: number;
  r: number;
  twinkle: number;
  speed: number;
};

function makeStars(count: number, width: number, height: number): Star[] {
  const stars: Star[] = [];
  for (let i = 0; i < count; i++) {
    stars.push({
      x: Math.random() * width,
      y: Math.random() * height,
      z: 0.25 + Math.random() * 0.75,
      r: 0.4 + Math.random() * 1.4,
      twinkle: Math.random() * Math.PI * 2,
      speed: 0.4 + Math.random() * 1.1,
    });
  }
  return stars;
}

export function Starfield({ dimmed = false }: { dimmed?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let stars: Star[] = [];
    let raf = 0;
    let alive = true;
    const pointer = { x: 0.5, y: 0.35 };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = makeStars(Math.round((width * height) / 3800), width, height);
    };

    const onMove = (ev: PointerEvent) => {
      pointer.x = ev.clientX / Math.max(1, width);
      pointer.y = ev.clientY / Math.max(1, height);
    };

    const draw = (time: number) => {
      if (!alive) return;
      ctx.clearRect(0, 0, width, height);

      const glow = ctx.createRadialGradient(width * 0.5, height * 1.08, 40, width * 0.5, height * 1.02, height * 0.72);
      glow.addColorStop(0, "rgba(186, 206, 220, 0.22)");
      glow.addColorStop(0.35, "rgba(84, 156, 168, 0.12)");
      glow.addColorStop(1, "rgba(5, 7, 11, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.strokeStyle = "rgba(120, 200, 248, 0.08)";
      ctx.lineWidth = 1;
      const cx = width * 0.5;
      const cy = height * 0.42;
      for (let i = 1; i <= 4; i++) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, width * 0.18 * i, height * 0.12 * i, -0.18, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(248, 240, 144, 0.07)";
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, height);
      ctx.moveTo(0, cy);
      ctx.lineTo(width, cy);
      ctx.stroke();
      ctx.restore();

      const parallaxX = (pointer.x - 0.5) * 18;
      const parallaxY = (pointer.y - 0.5) * 12;
      for (const star of stars) {
        const alpha = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(time / 700 * star.speed + star.twinkle));
        ctx.fillStyle = `rgba(236, 244, 255, ${alpha * star.z})`;
        ctx.beginPath();
        ctx.arc(star.x + parallaxX * star.z, star.y + parallaxY * star.z, star.r * star.z, 0, Math.PI * 2);
        ctx.fill();
      }

      raf = requestAnimationFrame(draw);
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove);
    raf = requestAnimationFrame(draw);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <div className={dimmed ? "starfield dimmed" : "starfield"} aria-hidden="true">
      <canvas ref={canvasRef} />
    </div>
  );
}

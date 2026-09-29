const COLORS = ['#ffcc00', '#ff5a5f', '#4cc9f0', '#7dffa8', '#c77dff'];

// Positions are fixed up front so the pieces do not jump on re-render.
const PIECES = Array.from({ length: 48 }, (_, i) => ({
  left: (i * 37) % 100,
  delay: ((i * 53) % 100) / 60,
  duration: 2.4 + ((i * 29) % 10) / 5,
  color: COLORS[i % COLORS.length],
  rotate: (i * 47) % 360,
}));

export function Confetti() {
  return (
    <div className="confetti" aria-hidden="true">
      {PIECES.map((p, i) => (
        <span
          key={i}
          style={{
            left: `${p.left}%`,
            background: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
            transform: `rotate(${p.rotate}deg)`,
          }}
        />
      ))}
    </div>
  );
}

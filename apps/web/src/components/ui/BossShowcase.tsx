"use client";
import { useEffect, useState } from "react";
const slides = [
  { title: "See the bigger picture.", label: "Business overview", lines: ["Business health", "Today's priorities", "Recent activity"] },
  { title: "Make the everyday easier.", label: "Daily operations", lines: ["Customer follow-ups", "Appointments", "Tasks to review"] },
  { title: "Keep relationships connected.", label: "Business network preview", lines: ["Supplier relationships", "Invitations", "Collaboration"] },
];
export default function BossShowcase() {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setIndex(i => (i + 1) % slides.length), 5500);
    return () => window.clearInterval(timer);
  }, [playing]);
  const slide = slides[index]!;
  return <div className="bw-showcase" role="region" aria-label="Illustrative product carousel" onMouseEnter={() => setPlaying(false)} onFocusCapture={() => setPlaying(false)}>
    <div className="bw-preview" key={index}>
      <span className="bw-kicker">Illustrative preview / 0{index + 1}</span>
      <h3>{slide.title}</h3>
      <div className="bw-window"><strong>{slide.label}</strong>{slide.lines.map((line,i) => <div className="bw-window-row" key={line}><span>{line}</span><span aria-hidden="true">0{i+1} ↗</span></div>)}</div>
    </div>
    <div className="bw-controls"><button onClick={() => setIndex(i => (i + slides.length - 1) % slides.length)} aria-label="Previous slide">←</button><span aria-live={playing ? "off" : "polite"}>{index+1} / {slides.length}</span><button onClick={() => setIndex(i => (i+1)%slides.length)} aria-label="Next slide">→</button><button onClick={() => setPlaying(p => !p)}>{playing ? "Pause" : "Play"}</button></div>
  </div>;
}

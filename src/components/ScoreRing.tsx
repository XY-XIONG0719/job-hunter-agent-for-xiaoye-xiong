'use client';

import React from 'react';

interface ScoreRingProps {
  score?: number;
  size?: number;
}

export function ScoreRing({ score = 0, size = 58 }: ScoreRingProps) {
  const clamped = Math.min(10, Math.max(0, score));
  const strokeWidth = 4.5;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 10) * circumference;

  let strokeColor = '#fb7185'; // rose
  let textColor = 'text-rose-300';
  let glow = 'drop-shadow(0 0 8px rgba(251, 113, 133, 0.35))';

  if (clamped >= 8.5) {
    strokeColor = '#34d399'; // emerald
    textColor = 'text-emerald-300';
    glow = 'drop-shadow(0 0 10px rgba(52, 211, 153, 0.45))';
  } else if (clamped >= 7.0) {
    strokeColor = '#38bdf8'; // cyan
    textColor = 'text-sky-300';
    glow = 'drop-shadow(0 0 10px rgba(56, 189, 248, 0.4))';
  } else if (clamped >= 5.5) {
    strokeColor = '#fbbf24'; // amber
    textColor = 'text-amber-300';
    glow = 'drop-shadow(0 0 8px rgba(251, 191, 36, 0.35))';
  }

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      title={`CV Compatibility Score: ${clamped.toFixed(1)} / 10`}
    >
      <svg
        width={size}
        height={size}
        className="-rotate-90"
        style={{ filter: glow }}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="rgba(255, 255, 255, 0.08)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-500 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className={`text-sm font-bold font-mono ${textColor}`}>
          {score ? clamped.toFixed(1) : '--'}
        </span>
        <span className="text-[9px] text-slate-400 font-medium">/10</span>
      </div>
    </div>
  );
}

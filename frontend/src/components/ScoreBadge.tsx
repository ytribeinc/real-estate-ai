import React from 'react';

interface Props {
  score: number;
  size?: 'sm' | 'md' | 'lg';
}

export function getScoreInfo(score: number) {
  if (score >= 80) return { label: 'S', color: '#ef4444', bg: '#fef2f2', text: '人間対応必須', ring: '#fca5a5' };
  if (score >= 65) return { label: 'A', color: '#f97316', bg: '#fff7ed', text: '優先対応', ring: '#fdba74' };
  if (score >= 45) return { label: 'B', color: '#eab308', bg: '#fefce8', text: 'AI追客', ring: '#fde047' };
  return { label: 'C', color: '#6b7280', bg: '#f9fafb', text: '自動フォロー', ring: '#d1d5db' };
}

export default function ScoreBadge({ score, size = 'md' }: Props) {
  const info = getScoreInfo(score);
  const sizes = { sm: { outer: 36, font: 11, score: 9 }, md: { outer: 48, font: 14, score: 11 }, lg: { outer: 64, font: 18, score: 13 } };
  const s = sizes[size];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
      <div style={{
        width: s.outer, height: s.outer,
        borderRadius: '50%',
        background: info.bg,
        border: `2px solid ${info.ring}`,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        flexShrink: 0,
      }}>
        <span style={{ fontSize: s.font, fontWeight: 700, color: info.color, lineHeight: 1 }}>{info.label}</span>
        <span style={{ fontSize: s.score, color: info.color, lineHeight: 1 }}>{score}</span>
      </div>
      {size === 'lg' && (
        <span style={{ fontSize: 11, color: info.color, fontWeight: 600 }}>{info.text}</span>
      )}
    </div>
  );
}

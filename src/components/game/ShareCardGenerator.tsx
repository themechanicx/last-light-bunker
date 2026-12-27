'use client';

import { useEffect, useRef, useState } from 'react';
import type { MatchSummary } from '@/types/game';
import { Check, Copy, Download, RotateCcw, Home, Volume2, Award } from 'lucide-react';

interface ShareCardGeneratorProps {
  summary: MatchSummary;
  onPlayAgain: () => void;
  onReturnLobby: () => void;
}

export function ShareCardGenerator({
  summary,
  onPlayAgain,
  onReturnLobby,
}: ShareCardGeneratorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [copied, setCopied] = useState(false);

  const isEscaped = summary.outcome === 'escaped';
  const caption =
    summary.mode === 'coop'
      ? `We lasted ${Math.round(summary.survivalTime)}s in LAST LIGHT without making a sound. Can your squad survive?`
      : `I lasted ${Math.round(summary.survivalTime)}s in LAST LIGHT without making a sound. Can your squad survive?`;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1080;
    const H = 1920;
    canvas.width = W;
    canvas.height = H;

    // 1. Deep obsidian bunker gradient
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#040608');
    bg.addColorStop(0.5, isEscaped ? '#061a1e' : '#1a0609');
    bg.addColorStop(1, '#050608');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 2. Architectural blueprint grid
    ctx.strokeStyle = isEscaped ? 'rgba(34,211,238,0.08)' : 'rgba(239,68,68,0.08)';
    ctx.lineWidth = 2;
    for (let x = 0; x < W; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y < H; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // 3. Radial ambient glow behind hero headline
    const glow = ctx.createRadialGradient(W / 2, 560, 40, W / 2, 560, 520);
    glow.addColorStop(0, isEscaped ? 'rgba(34,211,238,0.28)' : 'rgba(239,68,68,0.34)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // 4. Industrial Hazard Stripes Top & Bottom
    const drawHazard = (y: number, h: number) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, y, W, h);
      ctx.clip();
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0, y, W, h);
      ctx.fillStyle = '#09090b';
      for (let x = -60; x < W + 60; x += 56) {
        ctx.beginPath();
        ctx.moveTo(x, y + h);
        ctx.lineTo(x + 28, y + h);
        ctx.lineTo(x + 56, y);
        ctx.lineTo(x + 28, y);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    };
    drawHazard(0, 34);
    drawHazard(H - 34, 34);

    // 5. Brand header badge
    ctx.fillStyle = 'rgba(24,24,27,0.85)';
    ctx.strokeStyle = isEscaped ? '#22d3ee' : '#ef4444';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(140, 120, W - 280, 92, 46);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isEscaped ? '#67e8f9' : '#fca5a5';
    ctx.font = 'bold 34px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('LAST LIGHT // AI BUNKER', W / 2, 178);

    // Metadata tag
    ctx.fillStyle = '#a1a1aa';
    ctx.font = 'bold 26px monospace';
    ctx.fillText(
      `INCIDENT LOG · ${summary.mode === 'coop' ? 'CO-OP SQUAD' : 'SOLO SURVIVAL'}${
        summary.roomCode ? ` · SECTOR ${summary.roomCode}` : ''
      }`,
      W / 2,
      275
    );

    // 6. Massive Outcome Headline
    ctx.fillStyle = isEscaped ? '#34d399' : '#ef4444';
    ctx.font = '900 108px sans-serif';
    if (isEscaped) {
      ctx.fillText('ESCAPED', W / 2, 460);
    } else {
      ctx.font = '900 94px sans-serif';
      ctx.fillText('SILENCED BY', W / 2, 435);
      ctx.fillText('THE LISTENER', W / 2, 540);
    }

    // 7. Metric Cards Row
    const drawMetricCard = (x: number, y: number, w: number, h: number, label: string, val: string, accent: string) => {
      ctx.fillStyle = 'rgba(9,9,11,0.82)';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 24);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#a1a1aa';
      ctx.font = 'bold 26px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(label, x + w / 2, y + 60);

      ctx.fillStyle = '#fafafa';
      ctx.font = '900 78px monospace';
      ctx.fillText(val, x + w / 2, y + 150);
    };

    drawMetricCard(80, 640, 440, 200, 'SURVIVAL TIME', `${Math.round(summary.survivalTime)}s`, '#22d3ee');
    drawMetricCard(560, 640, 440, 200, 'FUSES INSTALLED', `${summary.fusesInstalled} / 3`, '#34d399');

    // 8. Viral Peak Panic Spike dB Callout + Waveform
    ctx.fillStyle = 'rgba(28,8,12,0.88)';
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(80, 895, W - 160, 320, 28);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fca5a5';
    ctx.font = 'bold 28px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('PEAK REAL-LIFE PANIC SPIKE', W / 2, 955);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 88px sans-serif';
    ctx.fillText(`LOUDEST SCREAM: ${summary.peakDb} dB`, W / 2, 1055);

    // Procedural waveform bars
    const barCount = 34;
    const barW = 14;
    const gap = 11;
    const totalW = barCount * (barW + gap) - gap;
    const startX = (W - totalW) / 2;
    for (let i = 0; i < barCount; i++) {
      const norm = 1 - Math.abs(i - barCount / 2) / (barCount / 2);
      const spike = 22 + Math.sin(i * 1.9 + summary.peakDb) * 18 + norm * 65;
      ctx.fillStyle = norm > 0.65 ? '#ef4444' : norm > 0.35 ? '#f59e0b' : '#22c55e';
      ctx.beginPath();
      ctx.roundRect(startX + i * (barW + gap), 1140 - spike / 2, barW, spike, 6);
      ctx.fill();
    }

    // 9. Badges Row: Squad MVP & Loudest Teammate
    const drawBadge = (x: number, y: number, w: number, h: number, title: string, value: string, sub: string, color: string) => {
      ctx.fillStyle = 'rgba(15,23,42,0.86)';
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 24);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.font = 'bold 24px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(title, x + w / 2, y + 54);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '900 44px sans-serif';
      ctx.fillText(value.slice(0, 14), x + w / 2, y + 118);

      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 24px monospace';
      ctx.fillText(sub, x + w / 2, y + 162);
    };

    drawBadge(80, 1265, 440, 200, '★ SQUAD MVP', summary.mvpName, 'OBJECTIVE LEADER', '#22d3ee');
    drawBadge(
      560,
      1265,
      440,
      200,
      '🔊 LOUDEST TEAMMATE',
      summary.loudestName,
      `${summary.loudestDb} dB SPIKE`,
      '#f97316'
    );

    // 10. Bold Challenge Caption
    ctx.fillStyle = '#e4e4e7';
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'center';
    const words = caption.split(' ');
    let line = '';
    let y = 1560;
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > W - 180) {
        ctx.fillText(line, W / 2, y);
        line = word;
        y += 54;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, W / 2, y);

    // 11. Subtle CTA footer
    ctx.fillStyle = '#71717a';
    ctx.font = 'bold 28px monospace';
    ctx.fillText('PLAY FREE IN BROWSER · MIC REQUIRED', W / 2, 1810);

    // CRT scanlines finish
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let sy = 0; sy < H; sy += 6) {
      ctx.fillRect(0, sy, W, 2);
    }
  }, [summary, isEscaped, caption]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `last-light-story-${summary.outcome}.png`;
    a.click();
  };

  const handleCopy = async () => {
    const shareUrl =
      typeof window !== 'undefined' ? window.location.origin : '';
    const text = `${caption} Play: ${shareUrl}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-zinc-950/92 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-2 gap-6 items-center my-auto">
        {/* Live 9:16 Story Card Preview */}
        <div className="flex justify-center">
          <div className="relative rounded-2xl overflow-hidden border border-zinc-700/80 shadow-[0_0_60px_rgba(0,0,0,0.9)] bg-zinc-950 max-h-[82vh]">
            <canvas
              ref={canvasRef}
              className="w-auto h-[72vh] max-h-[700px] block object-contain"
            />
          </div>
        </div>

        {/* Action Panel */}
        <div className="flex flex-col gap-5 bg-zinc-950/90 border border-zinc-800 rounded-2xl p-6 shadow-2xl">
          <div>
            <p className="font-mono text-[11px] tracking-[0.25em] text-zinc-400">
              MISSION DEBRIEF // 9:16 STORY EXPORT
            </p>
            <h2
              className={`text-3xl font-black tracking-wider mt-1 ${
                isEscaped ? 'text-emerald-400' : 'text-red-500'
              }`}
            >
              {isEscaped ? 'EXTRACTION COMPLETE' : 'SILENCED BY THE LISTENER'}
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3 font-mono">
            <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800">
              <div className="text-[10px] text-zinc-400">SURVIVAL TIME</div>
              <div className="text-2xl font-black text-cyan-300">
                {Math.round(summary.survivalTime)}s
              </div>
            </div>
            <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800">
              <div className="text-[10px] text-zinc-400">FUSES INSTALLED</div>
              <div className="text-2xl font-black text-emerald-300">
                {summary.fusesInstalled} / 3
              </div>
            </div>
            <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/40 col-span-2 flex items-center justify-between">
              <div>
                <div className="text-[10px] text-red-300 flex items-center gap-1">
                  <Volume2 className="w-3.5 h-3.5" />
                  LOUDEST REAL-LIFE SCREAM
                </div>
                <div className="text-3xl font-black text-white">
                  {summary.peakDb} dB
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] text-zinc-400 flex items-center justify-end gap-1">
                  <Award className="w-3.5 h-3.5 text-cyan-400" />
                  SQUAD MVP
                </div>
                <div className="text-sm font-bold text-cyan-200">{summary.mvpName}</div>
                <div className="text-[10px] text-orange-300">
                  LOUDEST: {summary.loudestName}
                </div>
              </div>
            </div>
          </div>

          <p className="text-sm text-zinc-300 italic border-l-2 border-cyan-500 pl-3">
            &ldquo;{caption}&rdquo;
          </p>

          <div className="flex flex-col gap-2.5">
            <button
              onClick={handleDownload}
              className="w-full py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-zinc-950 font-mono font-black text-sm tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-all"
            >
              <Download className="w-4 h-4" />
              DOWNLOAD 9:16 STORY PNG (1080×1920)
            </button>

            <button
              onClick={handleCopy}
              className="w-full py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700 font-mono font-bold text-xs tracking-widest flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  COPIED LINK & CHALLENGE!
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  COPY CHALLENGE LINK
                </>
              )}
            </button>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                onClick={onPlayAgain}
                className="py-2.5 rounded-xl border border-cyan-500/50 hover:bg-cyan-500/15 text-cyan-200 font-mono text-xs font-bold tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                PLAY AGAIN
              </button>
              <button
                onClick={onReturnLobby}
                className="py-2.5 rounded-xl border border-zinc-700 hover:bg-zinc-800 text-zinc-300 font-mono text-xs font-bold tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Home className="w-3.5 h-3.5" />
                LOBBY
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDuration } from "@/lib/format";

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

/**
 * Custom player around an <audio> element. The audio is streamed from the
 * protected API route (which supports Range requests, so seeking works).
 */
export function AudioPlayer({ src, knownDuration }) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(knownDuration ?? 0);
  const [speed, setSpeed] = useState(1);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed;
  }, [speed]);
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = volume;
      audioRef.current.muted = muted;
    }
  }, [volume, muted]);

  async function toggle() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      try {
        setLoading(true);
        await audio.play();
      } catch {
        setError("The recording could not be played.");
      } finally {
        setLoading(false);
      }
    } else {
      audio.pause();
    }
  }

  const progress = duration ? Math.min(100, (current / duration) * 100) : 0;

  return (
    <div className="space-y-3 rounded-lg border bg-white p-4">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          if (Number.isFinite(e.currentTarget.duration)) setDuration(e.currentTarget.duration);
        }}
        onWaiting={() => setLoading(true)}
        onPlaying={() => setLoading(false)}
        onError={() => setError("The recording could not be loaded. It may have been deleted.")}
      />
      <div className="flex items-center gap-3">
        <Button type="button" size="icon" className="rounded-full" onClick={toggle} aria-label={playing ? "Pause" : "Play"} disabled={Boolean(error)}>
          {loading ? <Loader2 className="animate-spin" /> : playing ? <Pause /> : <Play className="translate-x-px" />}
        </Button>
        <div className="flex-1 space-y-1">
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={current}
            onChange={(e) => {
              const time = Number(e.target.value);
              if (audioRef.current) audioRef.current.currentTime = time;
              setCurrent(time);
            }}
            aria-label="Seek"
            aria-valuetext={`${formatDuration(current)} of ${formatDuration(duration)}`}
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full accent-primary"
            style={{ background: `linear-gradient(to right, #2563EB ${progress}%, #E2E8F0 ${progress}%)` }}
            disabled={!duration}
          />
          <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
            <span>{formatDuration(current)}</span>
            <span>{duration ? formatDuration(duration) : "--:--"}</span>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1" role="group" aria-label="Playback speed">
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSpeed(s)}
              aria-pressed={speed === s}
              className={`rounded-md px-2 py-1 text-xs font-medium tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none ${
                speed === s ? "bg-primary-soft text-primary" : "text-muted-foreground hover:bg-subtle"
              }`}
            >
              {s}×
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="ghost" size="icon-sm" onClick={() => setMuted((m) => !m)} aria-label={muted ? "Unmute" : "Mute"}>
            {muted || volume === 0 ? <VolumeX /> : <Volume2 />}
          </Button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onChange={(e) => {
              setVolume(Number(e.target.value));
              setMuted(false);
            }}
            aria-label="Volume"
            className="w-24 accent-primary"
          />
        </div>
      </div>
      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}

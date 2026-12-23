import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, PlaneTakeoff, Volume2, VolumeX, Wind } from "lucide-react";
import {
  aviatorAudio,
  type AviatorSoundMode,
  type AviatorSoundState,
} from "../services/aviatorAudio";
import { cn } from "./ui";

interface AviatorSoundButtonProps {
  className?: string;
  showLabel?: boolean;
  variant?: "header" | "landing";
}

const MODES: { id: AviatorSoundMode; label: string }[] = [
  { id: "cruise", label: "Cruise" },
  { id: "afterburner", label: "Afterburner" },
  { id: "flyby", label: "Flyby Only" },
];

export function AviatorSoundButton({
  className,
  showLabel = false,
  variant = "header",
}: AviatorSoundButtonProps) {
  const [state, setState] = useState<AviatorSoundState>(() => aviatorAudio.getState());
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => aviatorAudio.subscribe(setState), []);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open]);

  const isActive = state.playing;
  const isWaitingGesture = state.suspended;

  const buttonTitle = isWaitingGesture
    ? "Click to play aviator sound"
    : isActive
      ? "Aviator sound controls (On)"
      : "Enable aviator sound";

  const handlePrimaryClick = () => {
    if (!state.enabled || state.suspended) {
      aviatorAudio.toggle();
      setOpen(true);
      return;
    }
    setOpen((prev) => !prev);
  };

  return (
    <div ref={rootRef} className="relative">
      {showLabel ? (
        <button
          type="button"
          onClick={handlePrimaryClick}
          aria-expanded={open}
          aria-label={buttonTitle}
          title={buttonTitle}
          className={cn(
            "inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition",
            isActive
              ? "btn-violet-gradient border-white/25 text-white shadow-[0_6px_18px_-6px_rgba(225,48,108,0.8)]"
              : variant === "landing"
                ? "border-[#E1306C]/35 bg-[#190D22]/80 text-[#E8D2E5] hover:border-[#F77737]/60 hover:text-white"
                : "border-[#F0DCE8] bg-[#FBF0F6] text-[#593A5C] hover:border-[#E1306C]/45 hover:text-[#22102B] dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-[#E8D2E5] dark:hover:text-white",
            className,
          )}
        >
          {isActive ? <Volume2 size={14} /> : <VolumeX size={14} />}
          <span>{isWaitingGesture ? "Tap for Sound" : isActive ? "Sound On" : "Sound"}</span>
          <ChevronDown size={13} className={cn("transition-transform", open && "rotate-180")} />
        </button>
      ) : (
        <button
          type="button"
          onClick={handlePrimaryClick}
          aria-expanded={open}
          aria-label={buttonTitle}
          title={buttonTitle}
          className={cn(
            "relative grid h-10 w-10 shrink-0 place-items-center rounded-full border transition duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E1306C]/50",
            isActive
              ? "btn-violet-gradient border-white/25 text-white shadow-[0_6px_18px_-6px_rgba(225,48,108,0.8)]"
              : isWaitingGesture
                ? "border-[#FCAF45]/70 bg-[#FCAF45]/15 text-[#FCAF45] hover:bg-[#FCAF45]/25"
                : variant === "landing"
                  ? "border-[#E1306C]/35 bg-[#190D22]/80 text-[#E8D2E5] hover:border-[#F77737]/60 hover:text-white"
                  : "border-[#F0DCE8] bg-[#FBF0F6] text-[#593A5C] hover:border-[#E1306C]/50 hover:text-[#22102B] dark:border-white/[0.09] dark:bg-white/[0.04] dark:text-[#E8D2E5] dark:hover:border-white/[0.2] dark:hover:text-white",
            className,
          )}
        >
          {isActive ? <Volume2 size={17} /> : <VolumeX size={17} />}
        </button>
      )}

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="absolute right-0 top-full z-50 mt-2 w-64 rounded-2xl border border-[#F0DCE8] bg-white p-3.5 text-left shadow-elevated dark:border-[#341B44] dark:bg-[#150B1C]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#22102B] dark:text-[#FFF7FB]">
                  Aviator Jet Audio
                </p>
                <p className="text-[11px] text-[#825E80] dark:text-[#B492B0]">
                  {isActive ? "Jet engine active" : isWaitingGesture ? "Tap Play to start audio" : "Muted"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => aviatorAudio.setEnabled(!isActive, !isActive)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-[11px] font-semibold transition",
                  isActive
                    ? "bg-[#FCEAF4] text-[#C13584] hover:bg-[#FAD9EC] dark:bg-[#E1306C]/20 dark:text-[#FFD280]"
                    : "btn-violet-gradient text-white",
                )}
              >
                {isActive ? "Mute" : "Play"}
              </button>
            </div>

            <div className="mt-3">
              <div className="flex items-center justify-between text-[11px] text-[#765474] dark:text-[#C9ADC4]">
                <span>Volume</span>
                <span className="font-mono font-semibold tabular-nums">
                  {Math.round(state.volume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(state.volume * 100)}
                onChange={(e) => aviatorAudio.setVolume(Number(e.target.value) / 100)}
                className="mt-1.5 h-1.5 w-full cursor-pointer accent-[#E1306C]"
              />
            </div>

            <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl border border-[#F0DCE8] bg-[#F8ECF3] p-1 dark:border-[#341B44] dark:bg-[#0B050F]">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => aviatorAudio.setMode(m.id)}
                  className={cn(
                    "rounded-lg px-1.5 py-1.5 text-[10px] font-semibold transition",
                    state.mode === m.id
                      ? "btn-violet-gradient text-white"
                      : "text-[#593A5C] hover:text-[#22102B] dark:text-[#C9ADC4] dark:hover:text-white",
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => aviatorAudio.playFlyby(1.0, true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#F0DCE8] bg-[#FBF0F6] px-2.5 py-2 text-[11px] font-semibold text-[#22102B] transition hover:border-[#E1306C]/50 dark:border-[#341B44] dark:bg-[#1E1028] dark:text-[#FFF7FB] dark:hover:border-[#FCAF45]/50"
              >
                <Wind size={13} className="text-[#E1306C] dark:text-[#FCAF45]" />
                <span>Jet Flyby</span>
              </button>
              <button
                type="button"
                onClick={() => aviatorAudio.playTakeoff()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#F0DCE8] bg-[#FBF0F6] px-2.5 py-2 text-[11px] font-semibold text-[#22102B] transition hover:border-[#E1306C]/50 dark:border-[#341B44] dark:bg-[#1E1028] dark:text-[#FFF7FB] dark:hover:border-[#FCAF45]/50"
              >
                <PlaneTakeoff size={13} className="text-[#F77737]" />
                <span>Takeoff Roar</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

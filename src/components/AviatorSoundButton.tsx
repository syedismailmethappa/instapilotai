import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { aviatorAudio } from "../services/aviatorAudio";
import { cn } from "./ui";

interface AviatorSoundButtonProps {
  className?: string;
  showLabel?: boolean;
  variant?: "header" | "landing";
}

export function AviatorSoundButton({
  className,
  showLabel = false,
  variant = "header",
}: AviatorSoundButtonProps) {
  const [enabled, setEnabled] = useState(() => aviatorAudio.isEnabled());

  useEffect(() => {
    return aviatorAudio.subscribe((state) => {
      setEnabled(state.enabled);
    });
  }, []);

  const title = enabled ? "Mute aviator sound" : "Enable aviator sound";

  if (showLabel) {
    return (
      <button
        type="button"
        onClick={() => aviatorAudio.toggle()}
        aria-pressed={enabled}
        aria-label={title}
        title={title}
        className={cn(
          "inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition",
          enabled
            ? "btn-violet-gradient border-white/25 text-white"
            : variant === "landing"
              ? "border-[#E1306C]/35 bg-[#190D22]/80 text-[#E8D2E5] hover:border-[#F77737]/60 hover:text-white"
              : "border-[#F0DCE8] bg-[#FBF0F6] text-[#593A5C] hover:border-[#E1306C]/45 hover:text-[#22102B] dark:border-white/[0.1] dark:bg-white/[0.05] dark:text-[#E8D2E5] dark:hover:text-white",
          className,
        )}
      >
        {enabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
        <span>{enabled ? "Sound On" : "Sound Off"}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => aviatorAudio.toggle()}
      aria-pressed={enabled}
      aria-label={title}
      title={title}
      className={cn(
        "relative grid h-10 w-10 shrink-0 place-items-center rounded-full border transition duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E1306C]/50",
        enabled
          ? "btn-violet-gradient border-white/25 text-white shadow-[0_6px_18px_-6px_rgba(225,48,108,0.8)]"
          : variant === "landing"
            ? "border-[#E1306C]/35 bg-[#190D22]/80 text-[#E8D2E5] hover:border-[#F77737]/60 hover:text-white"
            : "border-[#F0DCE8] bg-[#FBF0F6] text-[#593A5C] hover:border-[#E1306C]/50 hover:text-[#22102B] dark:border-white/[0.09] dark:bg-white/[0.04] dark:text-[#E8D2E5] dark:hover:border-white/[0.2] dark:hover:text-white",
        className,
      )}
    >
      {enabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
    </button>
  );
}

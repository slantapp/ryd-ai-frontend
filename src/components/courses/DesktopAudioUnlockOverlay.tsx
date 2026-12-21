import { Volume2 } from "lucide-react";
import {
  DESKTOP_INSTRUCTOR_AUDIO_HINT,
  MOBILE_INSTRUCTOR_AUDIO_BUTTON,
} from "@/constants/mobileInstructorAudio";

/**
 * Covers the desktop avatar when audio is locked (no click on this page yet).
 * Place inside a `relative` container around the NarratorAvatar.
 */
export function DesktopAudioUnlockOverlay({ onUnlock }: { onUnlock: () => void }) {
  return (
    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-xl bg-black/50 px-4 backdrop-blur-sm">
      <p className="max-w-xs text-center text-xs leading-snug text-white/90">
        {DESKTOP_INSTRUCTOR_AUDIO_HINT}
      </p>
      <button
        type="button"
        onClick={onUnlock}
        className="flex items-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-white shadow-md transition-colors hover:bg-primary/90"
      >
        <Volume2 className="h-5 w-5" aria-hidden />
        <span>{MOBILE_INSTRUCTOR_AUDIO_BUTTON}</span>
      </button>
    </div>
  );
}

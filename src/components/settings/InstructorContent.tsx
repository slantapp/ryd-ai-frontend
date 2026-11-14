import { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback } from "react";
import NarratorAvatar, { type NarratorAvatarRef } from "@thattobi/narrator-avatar";
import {
  useInstructorStore,
  INSTRUCTORS,
  type InstructorType,
} from "@/stores/instructorStore";
import { Card, CardContent } from "@/components/ui/card";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

// Preview text for settings / profile (how they look & sound)
const getPreviewText = (instructor: InstructorType): string => {
  const greetings = {
    woman:
      "Hello! I'm Frank. This is how I will look and sound when teaching you. I'm excited to help you learn and grow!",
    man: "Hello! I'm Frank. This is how I will look and sound when teaching you. I'm excited to help you learn and grow!",
  };

  return greetings[instructor];
};

/** Short platform intro for subscription gate (keep brief for TTS). */
const getGateIntroText = (instructor: InstructorType): string => {
  if (instructor === "woman") {
    return [
      "Hi.",
      "I'm Franca, your AI learning companion.",
      "I know learning something new can sometimes feel confusing, but you don't have to do it alone.",
      "You'll get clear prompts, structured tasks, and instant feedback that will help you improve as you go.",
      "I'm here to help you understand, practice, and get better; one step at a time.",
      "There's no pressure, or rush, just steady progress.",
      "Whenever you're ready to learn, I'm ready to help you.",
      "Let's Get Started!",
    ].join(" ");
  }

  return [
    "Hi there.",
    "I'm Frank, your AI tutor.",
    "I'm here to make your learning experience wholesome.",
    "I'll walk you through each step with clear instructions, helpful prompts, and feedback that keeps you moving forward.",
    "We'll practice together, fix mistakes, and build your confidence as you go.",
    "Learning shouldn't feel frustrating.",
    "It should feel like progress.",
    "Ready to start? Let's get right to it.",
  ].join(" ");
};

interface InstructorContentProps {
  hideHeader?: boolean;
  /** Subscription gate: shorter platform pitch on hover / tap. */
  gateIntroMode?: boolean;
  /** Fires once the user first previews an instructor (hover or pointer). */
  onInstructorEngaged?: () => void;
  /**
   * When false, prevents any new speech and immediately stops current speech.
   * Useful when the gate flow navigates away from the instructors step.
   */
  speechEnabled?: boolean;
}

const InstructorContent = ({
  hideHeader = false,
  gateIntroMode = false,
  onInstructorEngaged,
  speechEnabled = true,
}: InstructorContentProps) => {
  const { selectedInstructor, setSelectedInstructor } = useInstructorStore();
  const [activePreview, setActivePreview] = useState<InstructorType | null>(
    null
  );
  const womanRef = useRef<NarratorAvatarRef | null>(null);
  const manRef = useRef<NarratorAvatarRef | null>(null);
  const engagementReportedRef = useRef(false);

  // Pre-compute avatar configs
  const womanConfig = INSTRUCTORS.woman;
  const manConfig = INSTRUCTORS.man;

  const womanAvatarConfig = useMemo(
    () => ({
      cameraView: "mid" as const,
      avatarUrl: womanConfig.avatarUrl,
      avatarBody: womanConfig.avatarBody,
      ttsService: "deepgram" as const,
      ttsVoice: womanConfig.ttsVoice,
      ttsApiKey:
        import.meta.env?.VITE_DEEPGRAM_API_KEY,
      lipsyncModules: ["en"] as const,
      lipsyncLang: "en",
      speechRate: 0.9,
      accurateLipSync: true,
    }),
    [womanConfig]
  );

  const manAvatarConfig = useMemo(
    () => ({
      cameraView: "mid" as const,
      avatarUrl: manConfig.avatarUrl,
      avatarBody: manConfig.avatarBody,
      ttsService: "deepgram" as const,
      ttsVoice: manConfig.ttsVoice,
      ttsApiKey:
        import.meta.env?.VITE_DEEPGRAM_API_KEY,
      lipsyncModules: ["en"] as const,
      lipsyncLang: "en",
      speechRate: 0.9,
      accurateLipSync: true,
    }),
    [manConfig]
  );

  // Helper function to stop all avatars
  const stopAllAvatars = useCallback(() => {
    if (womanRef.current) {
      try {
        womanRef.current.stopSpeaking();
      } catch (error) {
        console.warn("Error stopping woman avatar:", error);
      }
    }
    if (manRef.current) {
      try {
        manRef.current.stopSpeaking();
      } catch (error) {
        console.warn("Error stopping man avatar:", error);
      }
    }
    // Extra safety: if the underlying library uses Web Speech API, cancel queued utterances.
    try {
      window.speechSynthesis?.cancel?.();
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    return () => {
      // Ensure speech is stopped when this component unmounts (e.g. gate switches views).
      stopAllAvatars();
    };
  }, [stopAllAvatars]);

  useLayoutEffect(() => {
    if (speechEnabled) return;
    stopAllAvatars();
    setActivePreview(null);
  }, [speechEnabled, stopAllAvatars]);

  // Speak on hover; avatar speaks regardless of selection
  useEffect(() => {
    stopAllAvatars();

    if (!speechEnabled || !activePreview) {
      return;
    }

    const ref = activePreview === "woman" ? womanRef : manRef;
    const previewText = gateIntroMode
      ? getGateIntroText(activePreview)
      : getPreviewText(activePreview);

    const timeout = setTimeout(() => {
      if (ref.current && typeof ref.current.speakText === "function") {
        try {
          ref.current.speakText(previewText);
        } catch (error) {
          console.warn(`Error speaking for ${activePreview}:`, error);
        }
      }
    }, 350);

    return () => {
      clearTimeout(timeout);
      stopAllAvatars();
    };
  }, [activePreview, gateIntroMode, speechEnabled, stopAllAvatars]);

  const handleSelectInstructor = (instructor: InstructorType) => {
    setSelectedInstructor(instructor);
  };

  const handlePreviewClick = (instructor: InstructorType) => {
    if (!speechEnabled) return;
    if (activePreview && activePreview !== instructor) {
      stopAllAvatars();
    }
    // On touch devices there is no real hover; use click/tap to trigger speech.
    // Clicking a different instructor stops the previous one (effect cleanup) and starts the new one.
    // Clicking the same instructor again re-triggers the speech.
    if (activePreview === instructor) {
      stopAllAvatars();
      setActivePreview(null);
      setTimeout(() => setActivePreview(instructor), 0);
      return;
    }
    setActivePreview(instructor);
    if (onInstructorEngaged && !engagementReportedRef.current) {
      engagementReportedRef.current = true;
      onInstructorEngaged();
    }
  };

  const handlePreviewHover = (instructor: InstructorType) => {
    if (!speechEnabled) return;
    if (activePreview && activePreview !== instructor) {
      stopAllAvatars();
    }
    setActivePreview(instructor);
    if (onInstructorEngaged && !engagementReportedRef.current) {
      engagementReportedRef.current = true;
      onInstructorEngaged();
    }
  };

  const handlePreviewLeave = () => {
    stopAllAvatars();
    setActivePreview(null);
  };

  const renderInstructorPreview = (
    instructor: InstructorType,
    ref: React.RefObject<NarratorAvatarRef | null>,
    config: (typeof INSTRUCTORS)[InstructorType],
    avatarConfig: typeof womanAvatarConfig
  ) => {
    const isSelected = selectedInstructor === instructor;
    const isActive = activePreview === instructor;

    return (
      <Card
        className={cn(
          "relative cursor-pointer transition-all duration-300 overflow-hidden touch-manipulation",
          isSelected
            ? "ring-2 ring-primary shadow-lg"
            : "hover:shadow-md border-gray-200",
          isActive && "scale-[1.02]"
        )}
        onPointerEnter={() => handlePreviewHover(instructor)}
        onPointerLeave={handlePreviewLeave}
        onClick={() => {
          handleSelectInstructor(instructor);
          handlePreviewClick(instructor);
        }}
      >
        <CardContent className="p-0">
          <div className="relative">
            {/* Preview Container */}
            <div
              className={cn(
                "relative flex w-full items-center justify-center overflow-hidden bg-linear-to-b from-gray-50 to-gray-100",
                gateIntroMode
                  ? "h-[min(240px,40vh)] sm:h-[min(280px,42vh)] md:h-[300px]"
                  : "h-[300px]"
              )}
            >
              <div className="w-full h-full flex items-center justify-center">
                <NarratorAvatar
                  ref={ref}
                  {...avatarConfig}
                  onReady={() => {
                    console.log(`${instructor} avatar is ready`);
                  }}
                  onError={(error: unknown) => {
                    console.error(`${instructor} avatar error:`, error);
                  }}
                  className="w-full h-full"
                />
              </div>
            </div>

            {/* Selection Indicator */}
            {isSelected && (
              <div className="absolute top-4 right-4 bg-primary text-white rounded-full p-2">
                <Check className="h-4 w-4" />
              </div>
            )}

            {/* Instructor Info */}
            <div className="p-4 bg-white">
              <h3 className="font-bold font-solway text-lg text-gray-900">
                {config.name}
              </h3>
              {config.description && (
                <p className="text-sm text-gray-600 mt-1 font-sans-serifbookflf">
                  {config.description}
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-8">
      {!hideHeader && (
        <div>
          <h2 className="mb-2 app-type-section-title">
            Change Instructor
          </h2>
          <p className="text-sm text-gray-600 font-sans-serifbookflf">
            Choose your preferred instructor for your courses. Hover over each
            option to hear them speak.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {renderInstructorPreview(
          "woman",
          womanRef,
          womanConfig,
          womanAvatarConfig
        )}
        {renderInstructorPreview("man", manRef, manConfig, manAvatarConfig)}
      </div>

      {selectedInstructor && (
        <div className="mt-6 p-4 bg-primary/5 rounded-xl border border-primary/20">
          <p className="text-sm text-gray-700 font-sans-serifbookflf">
            <span className="font-semibold">Selected:</span>{" "}
            {INSTRUCTORS[selectedInstructor].name}
          </p>
        </div>
      )}
    </div>
  );
};

export default InstructorContent;

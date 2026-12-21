import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ArrowLeft, CheckCircle2, Lightbulb, ListTodo, Mic, Pause, Play, RotateCcw, SkipForward, Volume2, XCircle } from "lucide-react";
import Split from "react-split";
import MathText from "@/components/courses/math/MathText";
import CodeEditor from "@/components/courses/exercise/CodeEditor";
import ProgramInputPrompt from "@/components/courses/exercise/ProgramInputPrompt";
import FullscreenModal from "@/components/courses/exercise/FullscreenModal";
import WebCodeWorkspace from "@/components/courses/exercise/WebCodeWorkspace";
import TestResults from "@/components/courses/exercise/TestResults";
import { MobileCollapsible } from "@/components/courses/exercise/MobileCollapsible";
import {
  editorConsoleMinSizes,
  editorConsoleSplitSizes,
} from "@/components/courses/exercise/codeWorkspaceLayout";
import MultipleChoiceQuestion from "@/components/courses/exercise/MultipleChoiceQuestion";
import TrueFalseQuestion from "@/components/courses/exercise/TrueFalseQuestion";
import { LessonProgressBar } from "@/components/courses/exercise/LessonProgressBar";
import { PageLoadWaitBanner } from "@/components/courses/exercise/PageLoadWaitBanner";
import {
  MOBILE_INSTRUCTOR_AUDIO_BUTTON,
  MOBILE_INSTRUCTOR_AUDIO_HINT,
} from "@/constants/mobileInstructorAudio";
import { useMediaQueryMinLg } from "@/hooks/useMediaQueryMinLg";
import {
  buildSubmitCodeResultLines,
  gradeSubmissionCodeTest,
  runSubmissionCodeOutput,
  submissionHasContent,
} from "@/utils/codeTestRunner";
import type { CodeTestResult } from "@/utils/codeTestValidation";
import { normalizeRunLanguage } from "@/utils/codeExecution/languages";
import { keepExampleOutput } from "@/utils/codeExecution/runFeedback";
import { isTurtlePythonCode } from "@/utils/codeExecution/turtle";
import { compareFormulaAnswer } from "@/utils/formulaAnswer";
import { describeStoredAnswer } from "@/utils/storedAnswer";
import {
  ANSWER_REVIEW_CONSOLE_HINT,
  ANSWER_REVIEW_SPEECH,
  buildAnswerReview,
  type AnswerReview,
} from "@/utils/answerReview";
import type { AnswerReviewControls } from "@/components/courses/exercise/AnswerReviewActions";
import { stdinForRun } from "@/utils/programInput";
import { collectPageChecks, hasPageChecks } from "@/utils/webPreviewBridge";
import { useProgramInput } from "@/hooks/useProgramInput";
import { formulaProblemOnly, formatFormulaBoardText } from "@/utils/formulaBoard";
import MathAnswerWorkspace from "@/components/courses/math/MathAnswerWorkspace";
import MathDiagram from "@/components/courses/math/MathDiagram";
import MathFormulaBoard from "@/components/courses/math/MathFormulaBoard";
import NumberLinePlaceQuestion from "@/components/courses/math/NumberLinePlaceQuestion";
import { isKidsActivityCourse, isMathematicsPreview } from "../../types";
import type { V2LessonDraft } from "../lessonPersist";
import {
  buildWebCodeFromExample,
  defaultWebEditorTab,
  EMPTY_WEB_CODE,
  exampleUsesAuthoredWebPanes,
  isWebWorkspaceLanguage,
  webCodeForExampleDemoStart,
  webCodeForExamplePractice,
  webCodeForExampleTyping,
  seedWebCodeFromExample,
  type WebCodeExampleLike,
  type WebCodeSources,
} from "@/utils/webCodeWorkspace";
import { pauseMinSeconds, resolveAvatarDefaults } from "../defaults";
import { useTypedText } from "../hooks/useTypedText";
import {
  codeAttemptHint,
  resolveExhaustedWrongTeachingLines,
  resolveQuestionRetry,
} from "../studentFlow";
import {
  prepareSpeechText,
  stripMarkdownForSpeech,
  stripStaffDeveloperNotes,
} from "../speechText";
import {
  normalizeSpeechPart,
  withShow,
  type SpeechPart,
} from "../subtitleShow";
import {
  applyCueAction,
  buildCountAlongCues,
  cueIndicesDueByWordIndex,
  cueIndicesDueInSpoken,
  mapCuesToWordStartIndices,
  initialCueState,
  type MathAvatarCue,
  type MathDiagramCueState,
} from "@/utils/mathCues";
import {
  normalizeAvatarGesture,
  type AvatarGesture,
} from "../avatarGesture";
import {
  createLearningStreakState,
  notifyLearningAnswerOutcome,
  resetLearningAnswerStreak,
} from "../learningSfx";
import type {
  AvatarShowReplacement,
  Beat,
  BridgeBeat,
  CodeDemoBeat,
  CurriculumV2Data,
  DisplayBeat,
  FormulaDemoBeat,
  LessonV2,
  MediaBeat,
  PauseBeat,
  QuestionBeat,
  RecapBeat,
  SpeakBeat,
} from "../types";
import { cn } from "@/lib/utils";
import { ContinueButton } from "./ContinueButton";
import { BeatProgressBar } from "./BeatProgressBar";
import { V2SkipPanel } from "./V2SkipPanel";
import {
  DisplayBeatView,
  MediaBeatView,
  PauseBeatView,
  RecapBeatView,
  SpeakBeatView,
  DemoIntro,
  Panel,
} from "./beats/ContentBeats";
import { BridgeBeatView } from "./beats/BridgeBeatView";

type SpeakFn = (
  text: string,
  options?: {
    show?: AvatarShowReplacement[];
    anchorWords?: number[];
  },
) => void;
type AfterSpeechFn = (fn: () => void) => void;

interface LessonPlayerProps {
  curriculum: CurriculumV2Data;
  lesson: LessonV2;
  lessonOrdinal: number;
  lessonTotal: number;
  speak: SpeakFn;
  stop: () => void;
  scheduleAfterSpeech: AfterSpeechFn;
  clearScheduledAfterSpeech: () => void;
  isSpeaking: boolean;
  /** Whether the instructor is currently paused (mid-sentence). */
  isPaused?: boolean;
  /** Toggle pause/resume of the instructor's speech. */
  onTogglePause?: () => void;
  /** Rewind the current spoken line by 10 seconds. */
  onRewind?: () => void;
  /** Skip the current spoken line and run its follow-up. Does not jump beats by itself. */
  onSkip?: () => void;
  currentSubtitle?: string;
  /**
   * Raw spoken-so-far from the avatar subtitle stream (before show swaps).
   * Fallback for maths diagram cues when word-index sync is unavailable.
   */
  spokenProgress?: string;
  /**
   * Latest global word index from avatar `onWord` (−1 = none).
   * Preferred clock for maths diagram cues.
   */
  spokenWordIndex?: number;
  avatarSlot?: ReactNode;
  onLessonComplete: (lessonId: string) => void;
  onNextLesson: (preferredNextId?: string | null) => void;
  /** Hide teacher skip chips + beat step bar (kids / sneak-peek stage). */
  hideFlowChrome?: boolean;
  /**
   * Kid-first responsive stage: compact avatar strip on small screens,
   * full-width Continue, tighter spacing for phone/tablet.
   */
  kidsStage?: boolean;
  /**
   * Match the real CourseDetails learning shell (left avatar / right board)
   * while keeping the v2 beat flow. Prefer this for sneak peek.
   */
  classicLayout?: boolean;
  /**
   * Mobile WebKit: first speak after avatar ready must run inside a tap.
   * Shown when the 3D avatar is off-screen on small viewports.
   */
  showMobileAudioUnlock?: boolean;
  onMobileAudioUnlock?: () => void;
  /** True while the 3D instructor avatar is still loading (mobile wait banner). */
  /** True while the instructor avatar or speech is delayed (shows patience banner). */
  isInstructorWaiting?: boolean;
  /** @deprecated Use isInstructorWaiting */
  isAvatarLoading?: boolean;
  /** When true, parent renders PageLoadWaitBanner (e.g. sneak peek page chrome). */
  suppressMobileWaitBanner?: boolean;
  /**
   * Sneak-peek cliffhanger: after this lesson, the bridge CTA opens the
   * subscribe flow instead of advancing (parent still handles onNextLesson).
   */
  subscribeGateAfterLesson?: boolean;
  /** Restore mid-lesson progress (beat index). */
  initialBeatIndex?: number;
  /** Restore in-progress practice drafts (code / formula). */
  initialDraft?: V2LessonDraft | null;
  /** Persist beat position and practice drafts (learn + preview). */
  onBeatProgress?: (draft: V2LessonDraft) => void;
}

/** How long the tutor must be quiet before a stuck retry or Continue unlocks by itself. */
const QUIET_UNLOCK_MS = 2500;
export function LessonPlayer({
  curriculum,
  lesson,
  lessonOrdinal,
  lessonTotal,
  speak,
  stop,
  scheduleAfterSpeech,
  clearScheduledAfterSpeech,
  isSpeaking,
  isPaused = false,
  onTogglePause,
  onRewind,
  onSkip,
  currentSubtitle,
  spokenProgress = "",
  spokenWordIndex = -1,
  avatarSlot,
  onLessonComplete,
  onNextLesson,
  hideFlowChrome = false,
  kidsStage = false,
  classicLayout = false,
  showMobileAudioUnlock = false,
  onMobileAudioUnlock,
  isAvatarLoading = false,
  isInstructorWaiting,
  suppressMobileWaitBanner = false,
  subscribeGateAfterLesson = false,
  initialBeatIndex = 0,
  initialDraft = null,
  onBeatProgress,
}: LessonPlayerProps) {
  const isLgUp = useMediaQueryMinLg();
  const showInstructorWait = isInstructorWaiting ?? isAvatarLoading;
  const isMathsCourse = isMathematicsPreview(curriculum);
  // Kids Friendly Activities: web code shows editor + fitted preview, no console.
  const kidsActivity = isKidsActivityCourse(curriculum);
  // Keep the lesson board mounted across the short gap between avatar lines
  // and the "click continue" prompt — otherwise maths clocks/frogs remount and
  // replay their cue animation.
  const isInstructorActive =
    (isSpeaking && !isPaused) || !!showInstructorWait;
  const defaults = useMemo(() => resolveAvatarDefaults(curriculum), [curriculum]);
  const [beatIndex, setBeatIndex] = useState(() =>
    Math.max(0, Math.min(initialBeatIndex, Math.max(0, lesson.flow.length - 1))),
  );
  const [completedBeatIds, setCompletedBeatIds] = useState<Set<string>>(new Set());
  const [canContinue, setCanContinue] = useState(false);
  const [pauseSecondsLeft, setPauseSecondsLeft] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<string | boolean | null>(null);
  const [isAnswerSubmitted, setIsAnswerSubmitted] = useState(false);
  const [formulaAnswer, setFormulaAnswer] = useState("");
  const [code, setCode] = useState("");
  const [webCode, setWebCode] = useState<WebCodeSources>(EMPTY_WEB_CODE);
  const [extraFiles, setExtraFiles] = useState<Record<string, string>>({});
  const [activeFile, setActiveFile] = useState("main");
  const [webStdin, setWebStdin] = useState("");
  const [results, setResults] = useState<string[]>([]);
  const [isExecuting, setIsExecuting] = useState(false);
  const [demoMode, setDemoMode] = useState<"idle" | "demo" | "practice">("idle");
  const [showCelebration, setShowCelebration] = useState(false);
  /** Wrong attempts used on the current question beat (student retry simulation). */
  const [wrongAttempts, setWrongAttempts] = useState(0);
  /** Maths multiple choice: options already tried and wrong (greyed out). */
  const [wrongPicks, setWrongPicks] = useState<Set<string>>(() => new Set());
  /** The editor shows the stored answer and cannot be edited. */
  const [solutionLocked, setSolutionLocked] = useState(false);
  /** After the last wrong try on a code question: the learner's code and the stored answer. */
  const [answerReview, setAnswerReview] = useState<AnswerReview | null>(null);
  /** The tutor has finished explaining, so Continue may move on. */
  const [reviewReady, setReviewReady] = useState(false);
  /** A wrong answer with tries left is waiting for the hint to finish before the next try. */
  const [retryPending, setRetryPending] = useState(false);
  const retryUnlockRef = useRef<(() => void) | null>(null);
  /** Maths-only: progressive diagram state driven by avatar.cues / count_along. */
  const [diagramCueState, setDiagramCueState] =
    useState<MathDiagramCueState | null>(null);
  const diagramCuesRef = useRef<MathAvatarCue[]>([]);
  const diagramCueFiredRef = useRef<Set<number>>(new Set());
  const diagramCueBaseRef = useRef<Record<string, unknown>>({});
  /** Only match cues while the avatar cue-line is speaking (not title/body lead-ins). */
  const diagramCuesListeningRef = useRef(false);
  /** Word-start indices for the active cue line (from mapCuesToWordStartIndices). */
  const diagramCueWordEndsRef = useRef<number[] | null>(null);
  /** Mid-utterance cue timers (counting phrases spoken as one TTS call). */
  const diagramCueTimersRef = useRef<number[]>([]);

  const clearDiagramCueTimers = useCallback(() => {
    for (const id of diagramCueTimersRef.current) {
      window.clearTimeout(id);
    }
    diagramCueTimersRef.current = [];
  }, []);

  // Safety net: the next try (and Continue after "View correct answer") normally unlock when the
  // tutor's last line ends. If that end never arrives (speech failed to start, was skipped, or
  // another line took its place), unlock once the tutor has been quiet for a moment.
  useEffect(() => {
    if (isSpeaking || (!retryPending && !(answerReview && !reviewReady))) return;
    const timer = window.setTimeout(() => {
      retryUnlockRef.current?.();
      if (answerReview) setReviewReady(true);
    }, QUIET_UNLOCK_MS);
    return () => window.clearTimeout(timer);
  }, [isSpeaking, retryPending, answerReview, reviewReady]);
  /** Consecutive correct answers across this lesson (resets on wrong; each beat counts once). */
  const correctStreakRef = useRef(createLearningStreakState());
  /**
   * True when any question in this lesson exhausted retries without a correct
   * answer — used so recap/bridge speech does not celebrate a failed attempt.
   */
  const missedPracticeRef = useRef(false);
  const [fullscreen, setFullscreen] = useState<"editor" | "results" | null>(null);
  const [runLanguage, setRunLanguage] = useState("javascript");
  const [previewRefreshKey, setPreviewRefreshKey] = useState(0);
  const turtleTargetId = `ryd-turtle-${useId().replace(/:/g, "")}`;

  const typed = useTypedText();
  const beatStartedRef = useRef<string | null>(null);
  const goalSpokenRef = useRef(false);
  const resumePracticeRef = useRef(!!initialDraft?.resumePractice);
  const advanceRef = useRef<() => void>(() => { });
  /**
   * A question beat can leave only after a correct answer, or after retries
   * are used up and the stored answer is being given. Skip finishes the
   * current line; it must not walk past a question that is still open.
   */
  const questionSettledRef = useRef(false);
  /** Bumped when a beat is left so a late example run cannot write into the next beat. */
  const exampleRunRef = useRef(0);
  /** Console lines from the example, kept on screen when practice starts. */
  const exampleOutputRef = useRef<string[]>([]);
  const pageChecksRef = useRef<CodeTestResult[] | undefined>(undefined);
  const pageWaiterRef = useRef<((results: CodeTestResult[]) => void) | null>(null);
  const revealTimerRef = useRef<number | null>(null);
  /** Active code example when demo/practice uses a multi-pane web workspace. */
  const webExampleContextRef = useRef<WebCodeExampleLike | null>(null);

  const beat: Beat | undefined = lesson.flow[beatIndex];
  const isLastBeat = beatIndex >= lesson.flow.length - 1;

  const resetInteractive = useCallback(() => {
    exampleRunRef.current += 1;
    exampleOutputRef.current = [];
    if (revealTimerRef.current != null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    setSelectedAnswer(null);
    setIsAnswerSubmitted(false);
    setFormulaAnswer("");
    setCode("");
    setWebCode(EMPTY_WEB_CODE);
    setResults([]);
    setDemoMode("idle");
    setShowCelebration(false);
    setWrongAttempts(0);
    setWrongPicks(new Set());
    setSolutionLocked(false);
    setAnswerReview(null);
    setReviewReady(false);
    retryUnlockRef.current = null;
    setRetryPending(false);
    setFullscreen(null);
    setPreviewRefreshKey(0);
    webExampleContextRef.current = null;
    setDiagramCueState(null);
    diagramCuesRef.current = [];
    diagramCueFiredRef.current = new Set();
    diagramCueBaseRef.current = {};
    diagramCuesListeningRef.current = false;
    diagramCueWordEndsRef.current = null;
    clearDiagramCueTimers();
    typed.reset();
  }, [clearDiagramCueTimers, typed]);

  /** Arm maths picture cues for the current beat (before speaking). */
  const armDiagramCues = useCallback(
    (
      cues: MathAvatarCue[],
      diagram: Record<string, unknown> | null | undefined,
    ) => {
      clearDiagramCueTimers();
      diagramCuesRef.current = cues;
      diagramCueFiredRef.current = new Set();
      diagramCueBaseRef.current = diagram ?? {};
      diagramCuesListeningRef.current = false;
      diagramCueWordEndsRef.current = null;
      if (cues.length > 0) {
        setDiagramCueState(initialCueState(diagram ?? {}, cues));
      } else {
        setDiagramCueState(null);
      }
    },
    [clearDiagramCueTimers],
  );

  const applyRemainingDiagramCues = useCallback(() => {
    clearDiagramCueTimers();
    diagramCuesListeningRef.current = false;
    diagramCueWordEndsRef.current = null;
    const cues = diagramCuesRef.current;
    if (!cues.length) return;
    let hasUnfired = false;
    for (let i = 0; i < cues.length; i++) {
      if (!diagramCueFiredRef.current.has(i)) {
        hasUnfired = true;
        break;
      }
    }
    // Avoid a no-op setState that can remount live diagrams / re-trigger sweeps.
    if (!hasUnfired) return;
    setDiagramCueState((prev) => {
      let state = prev ?? initialCueState(diagramCueBaseRef.current, cues);
      for (let i = 0; i < cues.length; i++) {
        if (diagramCueFiredRef.current.has(i)) continue;
        diagramCueFiredRef.current.add(i);
        state = applyCueAction(state, cues[i]!.do);
      }
      return state;
    });
  }, [clearDiagramCueTimers]);

  const fireDiagramCue = useCallback((cueIndex: number) => {
    const cues = diagramCuesRef.current;
    if (!cues[cueIndex] || diagramCueFiredRef.current.has(cueIndex)) return;
    diagramCueFiredRef.current.add(cueIndex);
    setDiagramCueState((prev) =>
      applyCueAction(
        prev ?? initialCueState(diagramCueBaseRef.current),
        cues[cueIndex]!.do,
      ),
    );
  }, []);

  // Prefer avatar onWord (audio-clock word starts). Caption spoken-progress
  // is only a fallback when onWord never arrives — captions can lead the voice.
  // T5: while paused, freeze so pictures don't race ahead.
  useEffect(() => {
    if (!isMathsCourse || !diagramCuesListeningRef.current || isPaused) return;
    const cues = diagramCuesRef.current;
    if (!cues.length) return;

    const wordStarts = diagramCueWordEndsRef.current;
    if (wordStarts?.length && spokenWordIndex >= 0) {
      const due = cueIndicesDueByWordIndex(
        spokenWordIndex,
        wordStarts,
        diagramCueFiredRef.current,
      );
      if (!due.length) return;
      for (const i of due) fireDiagramCue(i);
      return;
    }

    if (!spokenProgress.trim()) return;
    const due = cueIndicesDueInSpoken(
      spokenProgress,
      cues,
      diagramCueFiredRef.current,
    );
    if (!due.length) return;
    for (const i of due) fireDiagramCue(i);
  }, [
    spokenWordIndex,
    spokenProgress,
    isMathsCourse,
    fireDiagramCue,
    isPaused,
  ]);

  const markBeatDone = useCallback((id: string) => {
    setCompletedBeatIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  const goToBeat = useCallback(
    (index: number) => {
      stop();
      clearScheduledAfterSpeech();
      typed.stop();
      setCanContinue(false);
      setPauseSecondsLeft(0);
      resetInteractive();
      beatStartedRef.current = null;
      setBeatIndex(Math.max(0, Math.min(index, lesson.flow.length - 1)));
    },
    [clearScheduledAfterSpeech, lesson.flow.length, resetInteractive, stop, typed],
  );

  const advance = useCallback(() => {
    if (!beat) return;
    if (beat.type === "question" && !questionSettledRef.current) return;
    markBeatDone(beat.id);
    setCanContinue(false);
    setPauseSecondsLeft(0);
    clearScheduledAfterSpeech();

    if (isLastBeat) {
      onLessonComplete(lesson.id);
      return;
    }

    const nextIndex = beatIndex + 1;
    const nextBeat = lesson.flow[nextIndex];
    const nextWantsKeep =
      nextBeat?.type === "pause" &&
      (nextBeat.keep_previous !== false) &&
      (beat.type === "code_demo" ||
        beat.type === "formula_demo" ||
        (beat.type === "question" &&
          (beat.question.type === "code_test" ||
            beat.question.type === "formula_test")));

    // Keep the demo on screen during pause so kids can look at it
    if (!nextWantsKeep) {
      resetInteractive();
    } else {
      setDemoMode("demo");
      setSelectedAnswer(null);
      setIsAnswerSubmitted(false);
      setShowCelebration(false);
      setWrongAttempts(0);
      setAnswerReview(null);
      setReviewReady(false);
      retryUnlockRef.current = null;
      setRetryPending(false);
    }

    beatStartedRef.current = null;
    setBeatIndex(nextIndex);
  }, [
    beat,
    beatIndex,
    clearScheduledAfterSpeech,
    isLastBeat,
    lesson.flow,
    lesson.id,
    markBeatDone,
    onLessonComplete,
    resetInteractive,
  ]);

  advanceRef.current = advance;

  const speakThen = useCallback(
    (
      text: string | undefined,
      then?: () => void,
      show?: AvatarShowReplacement[],
      gesture?: AvatarGesture | null,
      anchorWords?: number[],
    ) => {
      const trimmed = text?.trim();
      if (!trimmed) {
        then?.();
        return;
      }
      if (then) scheduleAfterSpeech(then);
      const normalized = normalizeAvatarGesture(gesture ?? null);
      speak(trimmed, {
        ...(show?.length ? { show } : {}),
        ...(normalized ? { gesture: normalized } : {}),
        ...(anchorWords?.length ? { anchorWords } : {}),
      });
    },
    [scheduleAfterSpeech, speak],
  );

  /** Speak several learning lines in order (avatar reads almost everything). */
  const speakSequence = useCallback(
    (parts: SpeechPart[], then?: () => void) => {
      const queue = parts
        .map((p) => {
          const u = normalizeSpeechPart(p);
          if (!u) return null;
          return {
            ...u,
            text: prepareSpeechText(u.text, isMathsCourse),
          };
        })
        .filter((u): u is NonNullable<typeof u> => !!u && !!u.text);
      if (queue.length === 0) {
        then?.();
        return;
      }
      const run = (index: number) => {
        if (index >= queue.length) {
          then?.();
          return;
        }
        const item = queue[index];
        speakThen(item.text, () => run(index + 1), item.show, item.gesture);
      };
      run(0);
    },
    [isMathsCourse, speakThen],
  );

  /**
   * Speak the full avatar line once. Picture cues follow avatar onWord
   * (globalWordIndex); caption spoken-progress remains a fallback.
   */
  const speakAvatarWithCues = useCallback(
    (
      rawText: string | undefined | null,
      cues: MathAvatarCue[],
      show: AvatarShowReplacement[] | undefined,
      gesture: AvatarGesture | null | undefined,
      then: () => void,
    ) => {
      const text = rawText?.trim() ?? "";
      if (!text) {
        then();
        return;
      }
      if (!cues.length) {
        speakSequence([withShow(text, show, gesture)], then);
        return;
      }

      clearDiagramCueTimers();
      const prepared = prepareSpeechText(text, isMathsCourse);
      // Match each cue in the same spoken form she says ("$2" → "two dollars").
      diagramCueWordEndsRef.current = mapCuesToWordStartIndices(
        prepared,
        cues.map((cue) => ({
          ...cue,
          say: prepareSpeechText(cue.say, isMathsCourse) || cue.say,
        })),
      );
      diagramCuesListeningRef.current = true;
      // Each cue word starts a separately voiced piece, so it lands exactly.
      const anchorWords = diagramCueWordEndsRef.current.filter((i) => i > 0);

      speakThen(
        prepared,
        () => {
          diagramCuesListeningRef.current = false;
          diagramCueWordEndsRef.current = null;
          applyRemainingDiagramCues();
          then();
        },
        show,
        gesture,
        anchorWords,
      );
    },
    [
      applyRemainingDiagramCues,
      clearDiagramCueTimers,
      isMathsCourse,
      speakSequence,
      speakThen,
    ],
  );

  const enableManualContinue = useCallback(() => {
    setCanContinue(true);
  }, []);

  const finishAutoOrManual = useCallback(
    (current: Beat) => {
      if (current.advance === "auto") {
        setTimeout(() => advanceRef.current(), 450);
        return;
      }
      if (current.advance !== "manual") return;

      // Pause / bridge already include their own "continue" cue in speech.
      if (current.type === "pause" || current.type === "bridge") {
        enableManualContinue();
        return;
      }

      const prompt = defaults.continue_prompt?.trim();
      if (prompt) {
        speakThen(prompt, () => enableManualContinue());
      } else {
        enableManualContinue();
      }
    },
    [defaults.continue_prompt, enableManualContinue, speakThen],
  );

  // Reset when lesson changes (restore beat when parent passes a draft)
  useEffect(() => {
    stop();
    clearScheduledAfterSpeech();
    const startIdx = Math.max(
      0,
      Math.min(initialBeatIndex, Math.max(0, lesson.flow.length - 1)),
    );
    setBeatIndex(startIdx);
    setCompletedBeatIds(new Set(initialDraft?.completedBeatIds ?? []));
    setCanContinue(false);
    setPauseSecondsLeft(0);
    missedPracticeRef.current = false;
    resumePracticeRef.current = !!initialDraft?.resumePractice;
    resetLearningAnswerStreak(correctStreakRef.current);
    resetInteractive();
    if (initialDraft?.code) setCode(initialDraft.code);
    if (initialDraft?.webCode) setWebCode(initialDraft.webCode);
    if (initialDraft?.files) setExtraFiles(initialDraft.files);
    if (initialDraft?.formulaAnswer) setFormulaAnswer(initialDraft.formulaAnswer);
    beatStartedRef.current = null;
    goalSpokenRef.current = startIdx > 0;
  }, [lesson.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Persist beat position whenever it changes
  useEffect(() => {
    onBeatProgress?.({
      beatIndex,
      completedBeatIds: Array.from(completedBeatIds),
      code: demoMode === "practice" ? code : undefined,
      webCode: demoMode === "practice" ? webCode : undefined,
      formulaAnswer: demoMode === "practice" ? formulaAnswer : undefined,
      files: demoMode === "practice" ? extraFiles : undefined,
      resumePractice: demoMode === "practice",
    });
  }, [beatIndex, completedBeatIds]); // eslint-disable-line react-hooks/exhaustive-deps

  // Debounced practice draft persistence
  useEffect(() => {
    if (demoMode !== "practice" || !onBeatProgress) return;
    const t = setTimeout(() => {
      onBeatProgress({
        beatIndex,
        completedBeatIds: Array.from(completedBeatIds),
        code,
        webCode,
        formulaAnswer,
        files: extraFiles,
        resumePractice: true,
      });
    }, 500);
    return () => clearTimeout(t);
  }, [code, webCode, formulaAnswer, extraFiles, demoMode]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Speak the lesson goal at most once, on the first beat of the lesson. */
  const takeGoalLine = useCallback((): string | undefined => {
    if (goalSpokenRef.current) return undefined;
    const goal = lesson.goal?.trim();
    if (!goal) return undefined;
    goalSpokenRef.current = true;
    return `In this lesson, your goal is: ${goal}.`;
  }, [lesson.goal]);

  // Drive each beat
  useEffect(() => {
    if (!beat) return;
    const key = `${lesson.id}:${beat.id}:${beatIndex}`;
    if (beatStartedRef.current === key) return;
    beatStartedRef.current = key;
    questionSettledRef.current = false;

    stop();
    clearScheduledAfterSpeech();
    setCanContinue(false);
    setPauseSecondsLeft(0);

    const goalLine = takeGoalLine();

    switch (beat.type) {
      case "speak": {
        speakSequence(
          [
            goalLine,
            withShow(
              beat.avatar.text,
              beat.avatar.show,
              beat.avatar.gesture,
            ),
          ],
          () => finishAutoOrManual(beat),
        );
        break;
      }
      case "display": {
        const timing = beat.avatar?.timing ?? "with_display";
        const show = beat.avatar?.show;
        const gesture = beat.avatar?.gesture;
        const say = beat.say;
        const titleSpoken = say?.title ?? beat.title;
        // Say the title exactly as authored (no added lead-in phrase).
        const titleLine = titleSpoken?.trim() || undefined;
        const speakBody = beat.speak_body !== false;
        const bodyLine =
          speakBody && beat.body
            ? withShow(stripMarkdownForSpeech(beat.body), show)
            : undefined;

        // Maths synced pictures: arm cues, speak the full line once, and let
        // the live subtitle stream (same as avatar.show) move the picture.
        const avatarText = beat.avatar?.text?.trim() ?? "";
        const countAlong =
          isMathsCourse &&
          (beat.diagram as { count_along?: boolean } | undefined)
            ?.count_along === true;
        const authoredCues =
          isMathsCourse && Array.isArray(beat.avatar?.cues)
            ? beat.avatar!.cues!
            : [];
        const cues: MathAvatarCue[] =
          authoredCues.length > 0
            ? authoredCues
            : countAlong
              ? buildCountAlongCues(
                  avatarText,
                  20,
                  (beat.diagram as { kind?: string } | undefined)?.kind,
                )
              : [];
        armDiagramCues(
          cues,
          (beat.diagram as Record<string, unknown> | undefined) ?? null,
        );

        const speakCuedAvatar = (then: () => void) => {
          speakAvatarWithCues(
            beat.avatar?.text,
            cues,
            show,
            gesture,
            then,
          );
        };

        if (timing === "before_display") {
          speakSequence([goalLine], () =>
            speakCuedAvatar(() =>
              speakSequence([titleLine, bodyLine], () => finishAutoOrManual(beat)),
            ),
          );
        } else {
          speakSequence([goalLine, titleLine, bodyLine], () =>
            speakCuedAvatar(() => finishAutoOrManual(beat)),
          );
        }
        break;
      }
      case "media": {
        speakSequence(
          [
            goalLine,
            withShow(
              beat.avatar?.text,
              beat.avatar?.show,
              beat.avatar?.gesture,
            ),
            beat.media.alt
              ? `Here's a picture: ${beat.media.alt}.`
              : "Take a look at this on the screen.",
          ],
          () => finishAutoOrManual(beat),
        );
        break;
      }
      case "pause": {
        const secs = pauseMinSeconds(curriculum, (beat as PauseBeat).min_seconds);
        setPauseSecondsLeft(secs);
        speakSequence(
          [
            goalLine,
            withShow(beat.avatar?.text, beat.avatar?.show, beat.avatar?.gesture),
            "Take a moment to look at the screen. When you're ready, continue.",
          ],
          () => {
            /* wait for timer / manual */
          },
        );
        break;
      }
      case "recap": {
        const pointLines = beat.points.map(
          (point, i) => `Point ${i + 1}: ${stripMarkdownForSpeech(point)}.`,
        );
        const missed = missedPracticeRef.current;
        const recapLead = missed
          ? "Let's review what this lesson covered."
          : (beat.avatar?.text ?? "Let's recap what you learned.");
        const spokenPoints = missed
          ? pointLines.filter(
            (line) =>
              !/\byou (made|built|did|put|finished|added)\b/i.test(line),
          )
          : pointLines;
        const show = beat.avatar?.show;
        const gesture = beat.avatar?.gesture;
        speakSequence(
          [
            goalLine,
            withShow(recapLead, missed ? undefined : show, missed ? undefined : gesture),
            "Here are the key takeaways.",
            ...(spokenPoints.length > 0 ? spokenPoints : pointLines).map((line) =>
              withShow(line, show),
            ),
          ],
          () => finishAutoOrManual(beat),
        );
        break;
      }
      case "bridge": {
        const missed = missedPracticeRef.current;
        const gated = subscribeGateAfterLesson && !!beat.next;
        const endLine = gated
          ? "When you're ready, tap Subscribe to continue to unlock the next adventure."
          : beat.next
            ? "When you're ready, tap Next lesson to keep going."
            : missed
              ? "You've reached the end of this sneak peek. Keep practicing — subscribe to unlock more courses."
              : "You've reached the end of this course. Amazing work!";
        const bridgeText =
          missed && !gated
            ? beat.next
              ? "Nice effort. We'll keep building on these ideas in the next lesson."
              : beat.avatar?.text
            : beat.avatar?.text;
        speakSequence(
          [
            goalLine,
            withShow(bridgeText, beat.avatar?.show, beat.avatar?.gesture),
            endLine,
          ],
          () => enableManualContinue(),
        );
        break;
      }
      case "code_demo": {
        runCodeDemo(beat, goalLine);
        break;
      }
      case "formula_demo": {
        runFormulaDemo(beat, goalLine);
        break;
      }
      case "question": {
        startQuestion(beat, goalLine);
        break;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat, beatIndex, lesson.id]);

  // Pause countdown
  useEffect(() => {
    if (!beat || beat.type !== "pause") return;
    if (pauseSecondsLeft <= 0) {
      enableManualContinue();
      return;
    }
    const t = setTimeout(() => setPauseSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [beat, pauseSecondsLeft, enableManualContinue]);

  const showExampleResult = async (
    example: {
      code: string;
      language: string;
      stdin?: string;
      files?: Record<string, string>;
      version?: string;
      setupSql?: string;
      runtime?: string;
    },
    questionStdin?: string,
  ) => {
    const token = ++exampleRunRef.current;
    setIsExecuting(true);
    setResults(["Running the example…"]);
    try {
      const out = await runSubmissionCodeOutput(
        {
          code: example.code,
          language: normalizeRunLanguage(example.language),
          files: example.files,
          version: example.version,
          setupSql: example.setupSql,
          runtime: example.runtime,
        },
        undefined,
        {
          turtleTargetId,
          stdin: stdinForRun(example, questionStdin),
          version: example.version,
          files: example.files,
          setupSql: example.setupSql,
        },
      );
      if (token !== exampleRunRef.current || !out) return token;
      const lines = out.lines.length ? out.lines : ["✓ Code ran successfully."];
      exampleOutputRef.current = lines;
      setResults(lines);
    } catch (error) {
      if (token !== exampleRunRef.current) return token;
      const message = error instanceof Error ? error.message : String(error);
      const lines = [`Could not run the example. ${message}`];
      exampleOutputRef.current = lines;
      setResults(lines);
    } finally {
      if (token === exampleRunRef.current) setIsExecuting(false);
    }
    return token;
  };

  const runCodeDemo = (demoBeat: CodeDemoBeat, goalLine?: string) => {
    const example = demoBeat.code_example;
    webExampleContextRef.current = example;
    setDemoMode("demo");
    const isWeb = isWebWorkspaceLanguage(
      example.language,
      undefined,
      example.runtime,
    );
    // Maths-only picture step: skip typing / editor and show the drawing.
    const pictureOnly =
      isMathsCourse && example.view === "output_only";
    if (isWeb) {
      setWebCode(
        pictureOnly
          ? buildWebCodeFromExample(example, "demo")
          : webCodeForExampleDemoStart(example),
      );
      setCode("");
    } else {
      setCode(pictureOnly ? example.code : "");
      setWebCode(EMPTY_WEB_CODE);
    }
    setExtraFiles(example.files ?? {});
    setActiveFile("main");
    // M6: draw immediately — don't leave a blank board while she talks.
    if (pictureOnly) {
      setResults([]);
      setPreviewRefreshKey((key) => key + 1);
      if (isWeb) {
        setWebStdin(stdinForRun(example) ?? "");
      } else {
        void showExampleResult(example).then((token) => {
          if (token !== exampleRunRef.current) return;
          setResults([]);
        });
      }
    }

    const explainAndFinish = () => {
      speakSequence(
        [
          example.explanation,
          pictureOnly
            ? null
            : "Watch how that code works on the screen.",
        ].filter((line): line is string => Boolean(line)),
        () => finishAutoOrManual(demoBeat),
      );
    };

    const runPicture = () => {
      if (isWeb) {
        setWebCode(buildWebCodeFromExample(example, "demo"));
        setWebStdin(stdinForRun(example) ?? "");
        setPreviewRefreshKey((key) => key + 1);
        setResults(pictureOnly ? [] : ["✓ Preview updated."]);
        explainAndFinish();
        return;
      }
      setCode(example.code);
      void showExampleResult(example).then((token) => {
        if (token !== exampleRunRef.current) return;
        if (pictureOnly) setResults([]);
        explainAndFinish();
      });
    };

    speakSequence(
      [
        goalLine,
        withShow(
          demoBeat.avatar?.text,
          demoBeat.avatar?.show,
          demoBeat.avatar?.gesture,
        ),
        pictureOnly
          ? example.description
          : (example.description ?? "Watch carefully as I type this example."),
      ],
      () => {
        if (pictureOnly) {
          explainAndFinish();
          return;
        }
        typed.type(example.code, example.typingSpeed ?? 40, () => {
          runPicture();
        });
      },
    );
  };

  const runFormulaDemo = (demoBeat: FormulaDemoBeat, goalLine?: string) => {
    const example = demoBeat.formula_example;
    setDemoMode("demo");
    speakSequence(
      [
        goalLine,
        withShow(
          demoBeat.avatar?.text,
          demoBeat.avatar?.show,
          demoBeat.avatar?.gesture,
        ),
        example.description ?? "Let's work through this step by step.",
      ],
      () => {
        const finishBoard = () => {
          speakSequence(
            [
              example.explanation,
              "Look at each step on the formula board.",
            ],
            () => finishAutoOrManual(demoBeat),
          );
        };
        // LaTeX can't be drawn half-typed — reveal whole lines instead.
        if (example.notation === "latex") {
          const lines = example.formula.replace(/\r\n/g, "\n").split("\n");
          let shown = "";
          let i = 0;
          const revealNext = () => {
            if (i >= lines.length) {
              finishBoard();
              return;
            }
            shown = shown ? `${shown}\n${lines[i]}` : (lines[i] ?? "");
            i += 1;
            typed.setText(shown);
            window.setTimeout(revealNext, 450);
          };
          revealNext();
          return;
        }
        typed.type(example.formula, example.typingSpeed ?? 40, finishBoard);
      },
    );
  };

  const applyStudentStarter = useCallback(
    (example: WebCodeExampleLike & { files?: Record<string, string> }) => {
      webExampleContextRef.current = example;
      setExtraFiles(example.files ?? {});
      setActiveFile("main");
      const webPractice =
        isWebWorkspaceLanguage(example.language, undefined, example.runtime) ||
        exampleUsesAuthoredWebPanes(example);
      if (webPractice) {
        setWebCode(webCodeForExamplePractice(example));
        setCode("");
      } else {
        setCode(example.starterCode?.trim() ?? "");
        setWebCode(EMPTY_WEB_CODE);
      }
      const kept = keepExampleOutput(exampleOutputRef.current, {
        holdPreview: example.runtime === "web",
      });
      if (kept.length > 0) {
        setResults(kept);
      } else if (webPractice) {
        const hasHtml = !!(example.starterCode?.trim() || example.code?.trim());
        setResults(
          hasHtml
            ? []
            : [
                "Tip: start typing in the editor. Tap Run to try your page, then Submit when ready.",
              ],
        );
      } else if (!example.starterCode?.trim()) {
        setResults([
          "Tip: the editor is empty on purpose. Type your code, tap Run to try it, then Submit.",
        ]);
      } else {
        setResults([]);
      }
    },
    [],
  );

  const startQuestion = (qBeat: QuestionBeat, goalLine?: string) => {
    const q = qBeat.question;
    const avatar = qBeat.avatar;
    const show = avatar?.show;
    const gesture = avatar?.gesture;
    const questionSpoken =
      qBeat.say?.question ?? q.say?.question ?? q.question;

    if (q.type === "code_test" && q.code_example) {
      const example = q.code_example;
      const resumePractice = resumePracticeRef.current;
      resumePracticeRef.current = false;

      if (resumePractice) {
        setDemoMode("practice");
        webExampleContextRef.current = example;
        setExtraFiles(initialDraft?.files ?? example.files ?? {});
        setActiveFile("main");
        if (initialDraft?.code) setCode(initialDraft.code);
        else if (initialDraft?.webCode) setWebCode(initialDraft.webCode);
        else applyStudentStarter(example);
        speakSequence([
          goalLine,
          withShow(avatar?.on_ask ?? questionSpoken, show, gesture),
          "Pick up where you left off in the editor.",
        ]);
        return;
      }

      setDemoMode("demo");
      webExampleContextRef.current = example;
      setExtraFiles(example.files ?? {});
      setActiveFile("main");
      if (isWebWorkspaceLanguage(example.language, undefined, example.runtime)) {
        setWebCode(webCodeForExampleDemoStart(example));
        setCode("");
      }
      speakSequence(
        [
          goalLine,
          withShow(avatar?.before_demo ?? "I'll show you an example first.", show),
          example.description,
        ],
        () => {
          const handoff = () => {
            speakSequence(
              [
                example.explanation,
                withShow(avatar?.handoff ?? defaults.handoff_to_practice, show),
                withShow(avatar?.on_ask ?? questionSpoken, show, gesture),
              ],
              () => {
                applyStudentStarter(example);
                setDemoMode("practice");
              },
            );
          };
          typed.type(example.code, example.typingSpeed ?? 40, () => {
            if (isWebWorkspaceLanguage(example.language, undefined, example.runtime)) {
              setWebCode(buildWebCodeFromExample(example, "demo"));
              setPreviewRefreshKey((key) => key + 1);
              exampleOutputRef.current = ["✓ Preview updated."];
              setResults(["✓ Preview updated."]);
              handoff();
              return;
            }
            setCode(example.code);
            void showExampleResult(example, q.stdin).then((token) => {
              if (token !== exampleRunRef.current) return;
              handoff();
            });
          });
        },
      );
      return;
    }

    if (q.type === "formula_test") {
      const example = q.formula_example;
      const hasWorkedDemo = !!(example?.formula && example.explanation?.trim());
      const resumePractice = resumePracticeRef.current;
      resumePracticeRef.current = false;

      if (resumePractice && initialDraft?.formulaAnswer) {
        setFormulaAnswer(initialDraft.formulaAnswer);
      }

      if (!resumePractice && hasWorkedDemo) {
        setDemoMode("demo");
        speakSequence(
          [
            goalLine,
            withShow(avatar?.before_demo ?? "I'll work through an example first.", show),
            example.description,
          ],
          () => {
            // LaTeX boards reveal line-by-line; plain boards keep character typing.
            const speed =
              example.notation === "latex"
                ? Math.max(example.typingSpeed ?? 40, 80)
                : (example.typingSpeed ?? 40);
            const boardText =
              example.notation === "latex"
                ? example.formula.split(/\n/).join("\n")
                : example.formula;
            typed.type(boardText, speed, () => {
              speakSequence(
                [
                  example.explanation,
                  withShow(avatar?.handoff ?? defaults.handoff_to_practice, show),
                  withShow(avatar?.on_ask ?? questionSpoken, show, gesture),
                ],
                () => {
                  typed.reset();
                  setDemoMode("practice");
                },
              );
            });
          },
        );
        return;
      }
      // Fall through to shared practice ask (supports diagram cues).
    }

    // Maths synced pictures: arm cues on the question diagram / count text.
    const qDiagram =
      (qBeat.diagram as { count_along?: boolean } | undefined) ??
      (q.diagram as { count_along?: boolean } | undefined);
    const cueSourceText =
      avatar?.text?.trim() || avatar?.on_ask?.trim() || "";
    const authoredCues =
      isMathsCourse && Array.isArray(avatar?.cues) ? avatar!.cues! : [];
    const countAlong =
      isMathsCourse && !!qDiagram && qDiagram.count_along === true;
    const cues: MathAvatarCue[] =
      authoredCues.length > 0
        ? authoredCues
        : countAlong
          ? buildCountAlongCues(
              cueSourceText,
              20,
              ((qBeat.diagram ?? q.diagram) as { kind?: string } | undefined)
                ?.kind,
            )
          : [];
    const diagramForCues = qBeat.diagram ?? q.diagram;
    armDiagramCues(
      cues,
      (diagramForCues as Record<string, unknown> | undefined) ?? null,
    );

    const practicePrompt: SpeechPart | undefined =
      q.type === "number_line_place"
        ? "Tap the number line, then check your answer."
        : q.type === "multiple_choice"
          ? "Pick the best answer."
          : q.type === "true_false"
            ? "Is this true or false?"
            : undefined;

    setDemoMode("practice");

    // Speak count/cue text first (cue pieces move the picture), then ask.
    if (cues.length > 0 && avatar?.text?.trim()) {
      speakSequence([goalLine], () => {
        speakAvatarWithCues(avatar.text, cues, show, gesture, () => {
          speakSequence([
            withShow(
              avatar.on_ask && avatar.on_ask !== avatar.text
                ? avatar.on_ask
                : undefined,
              show,
              gesture,
            ),
            withShow(questionSpoken, show),
            practicePrompt,
          ]);
        });
      });
      return;
    }

    speakSequence([
      goalLine,
      withShow(avatar?.on_ask, show, gesture),
      withShow(questionSpoken, show),
      practicePrompt,
    ]);
  };

  /**
   * Student simulation: correct → celebrate + advance;
   * wrong → on_wrong + hint and stay until max wrong attempts, then explanation + advance.
   */
  const handleQuestionOutcome = useCallback(
    (
      correct: boolean,
      opts?: {
        clearSelection?: boolean;
        runLines?: string[];
        failure?: string;
        /** The submitted code, kept for the side-by-side answer comparison. */
        learner?: { code: string; web: WebCodeSources | null };
      },
    ) => {
      if (!beat || beat.type !== "question") return;
      // Prevent double-submit while feedback is showing / avatar is speaking
      if (isAnswerSubmitted || isSpeaking) return;

      const q = beat.question;
      const retry = resolveQuestionRetry(beat, curriculum, {
        maths: isMathsCourse,
      });
      const clearSelection = opts?.clearSelection ?? false;
      // Maths: spoken versions of the hint / explanation (say.*) when authored.
      const sayHint = isMathsCourse
        ? beat.say?.hint ?? q.say?.hint ?? retry.hint
        : undefined;
      const sayExplanation = isMathsCourse
        ? beat.say?.explanation ?? q.say?.explanation
        : undefined;

      setIsAnswerSubmitted(true);
      setShowCelebration(correct);

      if (correct) {
        questionSettledRef.current = true;
        notifyLearningAnswerOutcome(true, correctStreakRef.current, beat.id);
        // Solved it — they understood the task, so don't re-explain it.
        const feedback =
          beat.avatar?.on_correct ?? defaults.correct_feedback;
        speakSequence(
          [
            withShow(
              feedback,
              beat.avatar?.show,
              beat.avatar?.gesture_on_correct ?? beat.avatar?.gesture,
            ),
            sayExplanation || "Let's keep going!",
          ],
          () => {
            setTimeout(() => advanceRef.current(), 600);
          },
        );
        return;
      }

      notifyLearningAnswerOutcome(false, correctStreakRef.current, beat.id);
      const nextWrong = wrongAttempts + 1;
      setWrongAttempts(nextWrong);
      const exhausted = nextWrong >= retry.max;
      const feedback =
        beat.avatar?.on_wrong ?? defaults.incorrect_feedback;
      const wrongGesture =
        beat.avatar?.gesture_on_wrong ?? beat.avatar?.gesture;

      if (exhausted) {
        // Retries are used up, so the reveal may finish and the lesson may move on.
        questionSettledRef.current = true;
        // Do not speak success-phrased question.explanation after a failed attempt.
        missedPracticeRef.current = true;
        const stored = describeStoredAnswer(q);
        // Code questions keep the learner's code in the editor. The answer opens beside it
        // ("View correct answer"), and the lesson waits for Continue.
        let review: AnswerReview | null = null;
        if (q.type === "code_test") {
          // Same language as the editor tabs (html / css / javascript).
          const lang = normalizeRunLanguage(
            q.code_example?.language || runLanguage,
          );
          review = buildAnswerReview(
            q,
            { code: opts?.learner?.code ?? "", web: opts?.learner?.web ?? null },
            {
              web: isWebWorkspaceLanguage(
                lang,
                q.testCriteria,
                q.code_example?.runtime,
              ),
              language: lang,
            },
          );
          setSolutionLocked(true);
          setAnswerReview(review);
          setReviewReady(false);
          if (review) setResults((lines) => [...lines, ANSWER_REVIEW_CONSOLE_HINT]);
        }
        // Keep the child's typed formula visible — never overwrite the input
        // with the expected answer (item 13). Feedback shows both side by side.
        const teachingLines = sayExplanation
          ? [sayExplanation]
          : resolveExhaustedWrongTeachingLines(q, {
              maths: isMathsCourse,
            });
        const reveal = [
          ...teachingLines,
          review ? ANSWER_REVIEW_SPEECH : sayExplanation ? null : stored.spoken,
          review ? null : "Let's move on and keep learning.",
        ].filter((line): line is string => Boolean(line));
        speakThen(
          feedback,
          () => {
            speakSequence(reveal, () => {
              if (review) {
                setReviewReady(true);
                return;
              }
              setTimeout(() => advanceRef.current(), 600);
            });
          },
          beat.avatar?.show,
          wrongGesture,
        );
        return;
      }

      // Wrong with retries left: re-explain the task, then hand back for another try.
      // Maths: on_wrong, then the hint only (the question is still on screen).
      const reAskInstruction =
        !isMathsCourse && (q.type === "code_test" || q.type === "formula_test")
          ? beat.avatar?.on_ask ?? q.question
          : undefined;
      if (isMathsCourse && q.type === "multiple_choice" && typeof selectedAnswer === "string") {
        const picked = selectedAnswer;
        setWrongPicks((prev) => new Set(prev).add(picked));
      }
      // Hand the question back for another try. Normally this runs when the hint has been spoken;
      // the retry safety net (below) runs it if that never happens, so Submit cannot stay locked.
      const unlockRetry = () => {
        if (retryUnlockRef.current !== unlockRetry) return;
        retryUnlockRef.current = null;
        setRetryPending(false);
        setIsAnswerSubmitted(false);
        setShowCelebration(false);
        if (clearSelection) setSelectedAnswer(null);
        // Keep the child's typed formula so they can edit it for the next try.
      };
      retryUnlockRef.current = unlockRetry;
      setRetryPending(true);
      speakThen(
        feedback,
        () => {
          speakSequence(
            [
              withShow(reAskInstruction, beat.avatar?.show),
              codeAttemptHint({
                attempt: nextWrong,
                authoredHint: sayHint ?? retry.hint,
                runLines: opts?.runLines,
                failure: opts?.failure,
              }),
            ],
            unlockRetry,
          );
        },
        beat.avatar?.show,
        wrongGesture,
      );
    },
    [
      beat,
      curriculum,
      defaults.correct_feedback,
      defaults.incorrect_feedback,
      isAnswerSubmitted,
      isMathsCourse,
      isSpeaking,
      runLanguage,
      selectedAnswer,
      speakSequence,
      speakThen,
      wrongAttempts,
    ],
  );

  const handleSubmitMcTf = () => {
    if (!beat || beat.type !== "question" || selectedAnswer === null) return;
    handleQuestionOutcome(selectedAnswer === beat.question.answer, {
      clearSelection: true,
    });
  };

  const handleSubmitFormula = () => {
    if (!beat || beat.type !== "question") return;
    const expected = beat.question.testCriteria?.expectedFormula ?? "";
    const accept = beat.question.testCriteria?.accept;
    handleQuestionOutcome(
      compareFormulaAnswer(formulaAnswer, expected, accept),
    );
  };

  const handleSubmitNumberLine = (value: number) => {
    if (!beat || beat.type !== "question") return;
    if (beat.question.type !== "number_line_place") return;
    handleQuestionOutcome(Number(beat.question.answer) === value);
  };

  const handleSubmitCode = async () => {
    if (!beat || beat.type !== "question") return;
    // The outcome would be dropped while the tutor speaks; the button is disabled then too.
    if (isSpeaking || isAnswerSubmitted) return;
    const q = beat.question;
    const lang = normalizeRunLanguage(q.code_example?.language);
    const useWeb = isWebWorkspaceLanguage(lang, q.testCriteria, q.code_example?.runtime);
    const submission = {
      code,
      webCode: useWeb ? webCode : undefined,
      language: lang,
      runtime: q.code_example?.runtime,
      version: q.code_example?.version,
      files: extraFiles,
      setupSql: q.code_example?.setupSql,
    };
    if (!submissionHasContent(submission, q.testCriteria)) {
      setResults(["⚠️ Write some code first!"]);
      return;
    }
    const stdin = await programInput.collect("Submit answer");
    if (stdin === null) return;
    setIsExecuting(true);
    setResults(["⏳ Checking your code..."]);
    try {
      let pageResults: CodeTestResult[] | undefined;
      if (useWeb) {
        setWebStdin(stdin ?? "");
        pageChecksRef.current = undefined;
        const pending = hasPageChecks(q.testCriteria)
          ? new Promise<CodeTestResult[]>((resolve) => {
              pageWaiterRef.current = resolve;
              window.setTimeout(
                () => resolve(pageChecksRef.current ?? []),
                3500,
              );
            })
          : null;
        setPreviewRefreshKey((key) => key + 1);
        pageResults = pending ? await pending : undefined;
      }
      const outcome = useWeb
        ? { lines: [] as string[], raw: [] as string[] }
        : await runSubmissionCodeOutput(submission, q.testCriteria, {
            turtleTargetId,
            stdin,
            version: submission.version,
            files: submission.files,
            setupSql: submission.setupSql,
            askLine: programInput.askLine,
            onProgress: setResults,
          });
      if (!outcome) return;
      const runOutput = outcome.raw;
      const { passed, testResults } = await gradeSubmissionCodeTest(
        submission,
        q.testCriteria,
        runOutput,
        pageResults,
        outcome.turtle,
      );
      const lines = [
        ...outcome.lines,
        ...buildSubmitCodeResultLines([], passed, testResults),
      ];
      setResults(lines);
      handleQuestionOutcome(passed, {
        runLines: runOutput,
        failure: testResults.find((item) => !item.passed)?.test,
        learner: { code: submission.code, web: submission.webCode ?? null },
      });
    } finally {
      setIsExecuting(false);
    }
  };

  const previousBeat = beatIndex > 0 ? lesson.flow[beatIndex - 1] : undefined;

  const pauseReviewingCode =
    beat?.type === "pause" &&
    (previousBeat?.type === "code_demo" ||
      (previousBeat?.type === "question" &&
        previousBeat.question.type === "code_test"));

  const pauseReviewingFormula =
    beat?.type === "pause" &&
    (previousBeat?.type === "formula_demo" ||
      (previousBeat?.type === "question" &&
        previousBeat.question.type === "formula_test"));

  const showCodePanel =
    !!beat &&
    (beat.type === "code_demo" ||
      (beat.type === "question" && beat.question.type === "code_test") ||
      pauseReviewingCode);

  // B2: formula_test always gets the answer workspace. Only demos / questions
  // that author a formula_example show the worked board (empty board stays hidden).
  const showFormulaPanel =
    !!beat &&
    (beat.type === "formula_demo" ||
      (beat.type === "question" && beat.question.type === "formula_test") ||
      (pauseReviewingFormula &&
        ((previousBeat?.type === "formula_demo" &&
          !!previousBeat.formula_example) ||
          (previousBeat?.type === "question" &&
            !!previousBeat.question.formula_example))));

  const activeCodeExample =
    beat?.type === "code_demo"
      ? beat.code_example
      : beat?.type === "question" && beat.question.code_example
        ? beat.question.code_example
        : pauseReviewingCode && previousBeat?.type === "code_demo"
          ? previousBeat.code_example
          : pauseReviewingCode &&
              previousBeat?.type === "question" &&
              previousBeat.question.code_example
            ? previousBeat.question.code_example
            : undefined;
  const questionStdin =
    beat?.type === "question" ? beat.question.stdin : undefined;
  const programInput = useProgramInput({
    language: runLanguage,
    key:
      beat?.type === "pause"
        ? (previousBeat?.id ?? beat?.id ?? "pause")
        : (beat?.id ?? "none"),
    exampleStdin: activeCodeExample?.stdin,
    questionStdin,
    exampleCode: activeCodeExample?.code,
    editorCode:
      activeCodeExample?.runtime === "web" ||
      isWebWorkspaceLanguage(
        activeCodeExample?.language,
        undefined,
        activeCodeExample?.runtime,
      )
        ? webCode.javascript
        : activeFile === "main"
          ? code
          : (extraFiles[activeFile] ?? ""),
  });

  const codeLang = useMemo(() => {
    if (beat?.type === "code_demo") {
      return normalizeRunLanguage(beat.code_example.language);
    }
    if (beat?.type === "question" && beat.question.code_example) {
      return normalizeRunLanguage(beat.question.code_example.language);
    }
    if (pauseReviewingCode && previousBeat?.type === "code_demo") {
      return normalizeRunLanguage(previousBeat.code_example.language);
    }
    if (
      pauseReviewingCode &&
      previousBeat?.type === "question" &&
      previousBeat.question.code_example
    ) {
      return normalizeRunLanguage(previousBeat.question.code_example.language);
    }
    return "javascript";
  }, [beat, pauseReviewingCode, previousBeat]);

  const authoredCode =
    beat?.type === "code_demo"
      ? beat.code_example.code
      : beat?.type === "question"
        ? beat.question.code_example?.code
        : pauseReviewingCode && previousBeat?.type === "code_demo"
          ? previousBeat.code_example.code
          : pauseReviewingCode && previousBeat?.type === "question"
            ? previousBeat.question.code_example?.code
            : undefined;
  const activeTurtleTargetId = isTurtlePythonCode(
    code || authoredCode || "",
    codeLang,
  )
    ? turtleTargetId
    : undefined;

  useEffect(() => {
    setRunLanguage(codeLang);
  }, [codeLang]);

  const useWeb =
    showCodePanel &&
    (isWebWorkspaceLanguage(
      activeCodeExample?.language || codeLang,
      beat?.type === "question" ? beat.question.testCriteria : undefined,
      activeCodeExample?.runtime,
    ) ||
      (activeCodeExample ? exampleUsesAuthoredWebPanes(activeCodeExample) : false));

  /** Maths courses only: run code and show the drawing, hide editor/console. */
  const mathsOutputOnly =
    isMathsCourse && activeCodeExample?.view === "output_only";

  const webEditorTab = useMemo(
    () =>
      // Raw example language — avoid normalizeRunLanguage("web") → "html".
      defaultWebEditorTab(
        activeCodeExample?.language || codeLang,
        activeCodeExample?.runtime,
      ),
    [activeCodeExample?.language, activeCodeExample?.runtime, codeLang],
  );

  // Keep editor in sync while the instructor types
  useEffect(() => {
    if (demoMode !== "demo" || !typed.text) return;
    if (useWeb) {
      const ctx = webExampleContextRef.current;
      if (ctx && exampleUsesAuthoredWebPanes(ctx)) {
        setWebCode(buildWebCodeFromExample({ ...ctx, code: typed.text }, "demo"));
      } else if (ctx?.supportingCode?.trim()) {
        setWebCode(webCodeForExampleTyping(ctx, typed.text));
      } else {
        setWebCode(seedWebCodeFromExample(typed.text, codeLang));
      }
    } else if (activeFile === "main") {
      setCode(typed.text);
    }
  }, [typed.text, demoMode, useWeb, codeLang]);

  const getCodeSubmission = useCallback(
    () => ({
      code,
      webCode: useWeb ? webCode : undefined,
      language: runLanguage,
      runtime: activeCodeExample?.runtime,
      version: activeCodeExample?.version,
      files: extraFiles,
      setupSql: activeCodeExample?.setupSql,
    }),
    [activeCodeExample, activeFile, code, extraFiles, runLanguage, useWeb, webCode],
  );

  const handleRunCode = useCallback(async () => {
    if (isExecuting) return;
    const submission = getCodeSubmission();
    const language =
      demoMode === "demo" && activeCodeExample
        ? normalizeRunLanguage(activeCodeExample.language)
        : submission.language;
    const runnable = { ...submission, language };
    if (!submissionHasContent(runnable, beat?.type === "question" ? beat.question.testCriteria : undefined)) {
      setResults(["Write some code first!"]);
      return;
    }
    if (useWeb) {
      const stdin = await programInput.collect("Run program");
      if (stdin === null) return;
      setWebStdin(stdin ?? "");
      setPreviewRefreshKey((k) => k + 1);
      setResults([]);
      return;
    }
    const stdin = await programInput.collect("Run program");
    if (stdin === null) return;
    setIsExecuting(true);
    setResults(["⏳ Running…"]);
    try {
      const out = await runSubmissionCodeOutput(
        runnable,
        beat?.type === "question" ? beat.question.testCriteria : undefined,
        {
          turtleTargetId,
          // Run keeps a turtle game going until Stop; Submit and the example end by themselves.
          turtleMode: "live",
          stdin,
          version: runnable.version,
          files: extraFiles,
          setupSql: runnable.setupSql,
          askLine: programInput.askLine,
          onProgress: setResults,
        },
      );
      if (!out) return;
      setResults(out.lines.length ? out.lines : ["✓ Code ran successfully."]);
    } finally {
      setIsExecuting(false);
    }
  }, [activeCodeExample, beat, demoMode, extraFiles, getCodeSubmission, isExecuting, programInput, turtleTargetId, useWeb]);

  const editorLocked = demoMode === "demo" || pauseReviewingCode || solutionLocked;

  const demoIntroTitle = pauseReviewingCode || pauseReviewingFormula
    ? "Look closely"
    : demoMode === "demo"
      ? beat?.type === "formula_demo" || pauseReviewingFormula
        ? "Worked example"
        : "Watch the example"
      : "Your turn";

  const demoIntroDescription = (() => {
    if (beat?.type === "pause") {
      return (
        beat.avatar?.text ??
        "Take a moment to look at the example on the screen."
      );
    }
    if (beat?.type === "code_demo") return beat.code_example.description;
    if (beat?.type === "formula_demo") return beat.formula_example.description;
    if (beat?.type === "question") return beat.question.question;
    return undefined;
  })();

  const formulaBoardText = (() => {
    if (typed.text) return formatFormulaBoardText(typed.text);
    if (beat?.type === "formula_demo") {
      return formatFormulaBoardText(beat.formula_example.formula);
    }
    if (beat?.type === "question" && beat.question.type === "formula_test") {
      // Practice: show the problem only — never the worked answer.
      if (demoMode === "practice") {
        return formatFormulaBoardText(
          formulaProblemOnly(beat.question.formula_example?.formula),
        );
      }
      return formatFormulaBoardText(beat.question.formula_example?.formula);
    }
    if (pauseReviewingFormula && previousBeat?.type === "formula_demo") {
      return formatFormulaBoardText(previousBeat.formula_example.formula);
    }
    if (
      pauseReviewingFormula &&
      previousBeat?.type === "question" &&
      previousBeat.question.formula_example
    ) {
      return formatFormulaBoardText(previousBeat.question.formula_example.formula);
    }
    return "";
  })();

  const reviewControls: AnswerReviewControls | null = answerReview
    ? {
        review: answerReview,
        onContinue: () => advance(),
        canContinue: reviewReady && !isSpeaking,
        continueLabel: isLastBeat ? "Next lesson" : "Continue",
      }
    : null;

  // While the tutor talks, a submitted answer would be ignored (handleQuestionOutcome waits for
  // the speech), so Submit is disabled and says why, as on multiple-choice questions.
  const isCodeQuestionTurn = beat?.type === "question" && demoMode === "practice" && !answerReview;
  const submitWaitReason =
    isCodeQuestionTurn && isSpeaking && !isAnswerSubmitted
      ? "Wait for your instructor to finish, then submit."
      : isCodeQuestionTurn && isAnswerSubmitted && isSpeaking
        ? "Your answer is being checked. Listen to your instructor."
        : null;
  const submitWaitNotice = isCodeQuestionTurn && isSpeaking && !isAnswerSubmitted ? submitWaitReason : null;

  const codeWorkspace = showCodePanel ? (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden">
      {useWeb && programInput.prompt && !mathsOutputOnly ? (
        <ProgramInputPrompt prompt={programInput.prompt} />
      ) : null}
      {useWeb ? (
        <WebCodeWorkspace
          sources={webCode}
          onSourcesChange={(next) => {
            if (editorLocked) return;
            setWebCode(next);
          }}
          onTestCode={
            beat?.type === "question" && demoMode === "practice"
              ? () => void handleSubmitCode()
              : () => void handleRunCode()
          }
          onTryOut={
            beat?.type === "question" && demoMode === "practice"
              ? () => void handleRunCode()
              : undefined
          }
          onToggleFullscreen={() =>
            setFullscreen(fullscreen === "editor" ? null : "editor")
          }
          isFullscreen={fullscreen === "editor"}
          canTest={(demoMode === "demo" || !editorLocked) && !isExecuting}
          canSubmit={
            beat?.type === "question" &&
            demoMode === "practice" &&
            !isAnswerSubmitted &&
            !isSpeaking &&
            submissionHasContent(
              {
                code: "",
                webCode,
                language: runLanguage,
                runtime: activeCodeExample?.runtime,
              },
              beat.question.testCriteria,
            )
          }
          isRunning={isExecuting}
          results={results}
          previewRefreshKey={previewRefreshKey}
          initialTab={webEditorTab}
          compactMobile={kidsStage}
          lockedTabs={activeCodeExample?.lockedTabs}
          livePreview={activeCodeExample?.runtime !== "web"}
          stdin={webStdin}
          mocks={activeCodeExample?.mocks}
          checks={
            beat?.type === "question"
              ? collectPageChecks(beat.question.testCriteria)
              : []
          }
          onChecks={(results) => {
            const mapped = results.map((item) => ({
              test: item.test,
              passed: item.passed,
              plain: true as const,
            }));
            pageChecksRef.current = mapped;
            pageWaiterRef.current?.(mapped);
            pageWaiterRef.current = null;
          }}
          onReset={
            demoMode === "practice" && activeCodeExample && !solutionLocked
              ? () => applyStudentStarter(activeCodeExample)
              : undefined
          }
          answerReview={reviewControls}
          submitDisabledReason={submitWaitReason ?? undefined}
          toolbarNotice={submitWaitNotice}
          outputOnly={mathsOutputOnly}
          kidsActivity={kidsActivity}
        />
      ) : mathsOutputOnly ? (
        <TestResults
          results={results}
          inputLine={null}
          code={code}
          language={runLanguage}
          turtleTargetId={activeTurtleTargetId}
          onToggleFullscreen={() =>
            setFullscreen(fullscreen === "results" ? null : "results")
          }
          isFullscreen={fullscreen === "results"}
          outputOnly
        />
      ) : (
        <Split
          direction="vertical"
          className="flex h-full min-h-0 w-full flex-col"
          sizes={editorConsoleSplitSizes(!isLgUp)}
          minSize={editorConsoleMinSizes(!isLgUp)}
          gutterSize={8}
        >
          <CodeEditor
            code={activeFile === "main" ? code : (extraFiles[activeFile] ?? "")}
            onCodeChange={(value) => {
              if (editorLocked) return;
              if (activeFile === "main") setCode(value);
              else setExtraFiles((prev) => ({ ...prev, [activeFile]: value }));
            }}
            onTestCode={
              beat?.type === "question" && demoMode === "practice"
                ? () => void handleSubmitCode()
                : () => void handleRunCode()
            }
            onTryOut={
              beat?.type === "question" && demoMode === "practice"
                ? () => void handleRunCode()
                : undefined
            }
            language={runLanguage}
            onToggleFullscreen={() =>
              setFullscreen(fullscreen === "editor" ? null : "editor")
            }
            isFullscreen={fullscreen === "editor"}
            canTest={(demoMode === "demo" || !editorLocked) && !isExecuting}
            canSubmit={
              beat?.type === "question" &&
              demoMode === "practice" &&
              !isAnswerSubmitted &&
              !isSpeaking &&
              submissionHasContent(getCodeSubmission(), beat.question.testCriteria)
            }
            submitDisabledReason={submitWaitReason ?? undefined}
            toolbarNotice={submitWaitNotice}
            isRunning={isExecuting}
            showProgramInput={programInput.show && !useWeb}
            programInputHint={programInput.hint}
            programInput={programInput.value}
            onProgramInputChange={programInput.setValue}
            programInputReadOnly={solutionLocked}
            inputPrompt={useWeb ? null : programInput.prompt}
            inputLine={programInput.consoleLine}
            fileNames={Object.keys(extraFiles)}
            activeFileName={activeFile}
            onActiveFileName={setActiveFile}
            onReset={
              demoMode === "practice" && activeCodeExample && !solutionLocked
                ? () => applyStudentStarter(activeCodeExample)
                : undefined
            }
            answerReview={reviewControls}
          />
          <TestResults
            results={results}
            inputLine={programInput.consoleLine}
            code={code}
            language={runLanguage}
            turtleTargetId={activeTurtleTargetId}
            onToggleFullscreen={() =>
              setFullscreen(fullscreen === "results" ? null : "results")
            }
            isFullscreen={fullscreen === "results"}
          />
        </Split>
      )}
    </div>
  ) : null;

  const continueLabel =
    beat?.type === "recap" || isLastBeat ? "Next lesson" : "Continue";

  const continueRow =
    (canContinue &&
      beat &&
      beat.type !== "bridge" &&
      beat.advance === "manual" &&
      !isSpeaking) ||
    (reviewReady && !isSpeaking) ? (
      <div
        className={cn(
          "flex shrink-0 border-t border-gray-200 bg-white",
          kidsStage || classicLayout
            ? "justify-stretch px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:justify-end sm:px-4"
            : "justify-end px-4 py-3 sm:px-5",
        )}
      >
        <ContinueButton
          label={continueLabel}
          onClick={() => advance()}
          className={
            kidsStage || classicLayout
              ? "h-12 w-full text-base sm:h-auto sm:w-auto sm:text-sm"
              : undefined
          }
        />
      </div>
    ) : null;

  const questionRetry =
    beat?.type === "question"
      ? resolveQuestionRetry(beat, curriculum, { maths: isMathsCourse })
      : null;
  /** Maths: hint stays on screen while the child has another try. */
  const visibleRetryHint =
    isMathsCourse &&
    beat?.type === "question" &&
    wrongAttempts > 0 &&
    !showCelebration &&
    questionRetry != null &&
    wrongAttempts < questionRetry.max
      ? questionRetry.hint ?? beat.say?.hint ?? beat.question.say?.hint
      : undefined;
  const triesLeft =
    questionRetry != null
      ? Math.max(0, questionRetry.max - wrongAttempts)
      : 0;

  const tipText =
    beat?.type === "code_demo" || beat?.type === "formula_demo"
      ? beat.avatar?.before_demo ||
      beat.avatar?.text ||
      "Watch carefully — you'll try this next."
      : beat?.type === "question"
        ? questionRetry && questionRetry.max > 0
          ? triesLeft > 0
            ? `You can try again up to ${triesLeft} more time${triesLeft === 1 ? "" : "s"} if this is wrong.`
            : "Last try — after this we'll explain and keep going."
          : "Read the question, then submit your best answer."
        : beat?.type === "recap"
          ? "These are the key takeaways from this lesson."
          : "Listen to your instructor, then continue when you're ready.";

  const taskText = (() => {
    // B1: maths questions already show the prompt on the board — use her
    // caption here instead of duplicating the question text.
    if (beat?.type === "question") {
      if (isMathsCourse) {
        return currentSubtitle?.trim() || null;
      }
      return beat.question.question;
    }
    if (beat?.type === "code_demo") {
      return "Watch the example, then you'll try it yourself.";
    }
    if (beat?.type === "formula_demo") {
      return "Follow the worked example carefully.";
    }
    if (demoMode === "practice") {
      return "Write your solution in the editor below.";
    }
    return lesson.goal;
  })();

  const fillWorkspace = showCodePanel || showFormulaPanel;
  const isCodeTestPractice =
    beat?.type === "question" &&
    beat.question.type === "code_test" &&
    demoMode === "practice";
  const isFormulaTestPractice =
    beat?.type === "question" &&
    beat.question.type === "formula_test" &&
    demoMode === "practice";
  const formulaExpected =
    beat?.type === "question"
      ? beat.question.testCriteria?.expectedFormula ?? ""
      : "";
  const formulaFeedbackCorrect =
    isAnswerSubmitted && showCelebration
      ? true
      : isAnswerSubmitted
        ? false
        : null;
  const showAvatarBelowQuestion =
    (isCodeTestPractice || isFormulaTestPractice) && fillWorkspace;
  /**
   * Kids stage + workspace: on lg+ the instruction card becomes a full-height
   * side rail beside the board instead of a cramped strip above it.
   */
  const sideBySide = kidsStage && fillWorkspace;

  const formulaExampleForBoard = (() => {
    if (beat?.type === "formula_demo") return beat.formula_example;
    if (beat?.type === "question" && beat.question.formula_example) {
      return beat.question.formula_example;
    }
    if (pauseReviewingFormula && previousBeat?.type === "formula_demo") {
      return previousBeat.formula_example;
    }
    if (
      pauseReviewingFormula &&
      previousBeat?.type === "question" &&
      previousBeat.question.formula_example
    ) {
      return previousBeat.question.formula_example;
    }
    return null;
  })();

  const formulaWorkspace = showFormulaPanel ? (
    <div className="flex min-h-0 flex-1 flex-col space-y-3 overflow-y-auto">
      {/* B1: in practice the answer card already shows the question — once. */}
      {(beat?.type === "formula_demo" ||
        (beat?.type === "question" && !isFormulaTestPractice) ||
        pauseReviewingFormula) && (
        <DemoIntro
          title={demoIntroTitle}
          description={demoIntroDescription}
        />
      )}
      <div
        className={cn(
          "overflow-hidden rounded-xl border border-primary/20 bg-white/80 p-4 shadow-sm",
          // Nothing to show yet (question before practice): no empty box.
          beat?.type === "question" &&
            !formulaBoardText &&
            !isFormulaTestPractice &&
            "hidden",
        )}
      >
        {formulaBoardText ? (
          <>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-primary">
              Formula board
            </p>
            {formulaExampleForBoard ? (
              <MathFormulaBoard
                example={{
                  ...formulaExampleForBoard,
                  formula: formulaBoardText,
                  // Hide nested description/explanation — DemoIntro already covers copy.
                  description: undefined,
                  explanation: undefined,
                }}
                compact
              />
            ) : (
              <div className="min-h-[120px] rounded-lg bg-primary/5 p-3 text-base text-gray-900">
                <MathText displayMode mode="plain">
                  {formulaBoardText}
                </MathText>
              </div>
            )}
          </>
        ) : !isFormulaTestPractice && beat?.type !== "question" ? (
          // B2: a question with no worked example never shows an empty board.
          <>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-primary">
              Formula board
            </p>
            <div className="min-h-[120px] rounded-lg bg-primary/5 p-3">
              <p className="text-sm text-gray-500">Your example will appear here.</p>
            </div>
          </>
        ) : null}
        {isFormulaTestPractice && beat?.type === "question" ? (
          <div className={formulaBoardText ? "mt-4" : undefined}>
            {beat.diagram ? (
              <div className="mb-3">
                <MathDiagram
                  diagram={beat.diagram}
                  cueState={diagramCueState}
                  cueDriven={
                    isMathsCourse &&
                    (!!beat.avatar?.cues?.length ||
                      !!(beat.diagram as { count_along?: boolean }).count_along)
                  }
                />
              </div>
            ) : null}
            {beat.question.diagram ? (
              <div className="mb-3">
                <MathDiagram
                  diagram={beat.question.diagram}
                  cueState={diagramCueState}
                  cueDriven={
                    isMathsCourse &&
                    (!!beat.avatar?.cues?.length ||
                      !!(beat.question.diagram as { count_along?: boolean })
                        .count_along)
                  }
                />
              </div>
            ) : null}
            <MathAnswerWorkspace
              question={beat.question.question}
              value={formulaAnswer}
              onChange={setFormulaAnswer}
              onSubmit={handleSubmitFormula}
              canSubmit={
                !!formulaAnswer.trim() && !isAnswerSubmitted && !isSpeaking
              }
              disabled={isAnswerSubmitted}
              isSubmitted={isAnswerSubmitted}
              isCorrect={formulaFeedbackCorrect}
              expectedAnswer={formulaExpected}
              showExpected={
                // F2: never reveal the right answer while retries remain.
                isAnswerSubmitted &&
                !showCelebration &&
                questionRetry != null &&
                wrongAttempts >= questionRetry.max
              }
              triesLeft={triesLeft}
              retryHint={visibleRetryHint}
              speakingWait={isSpeaking && !isAnswerSubmitted}
              compact
              keyboard={
                beat.question.keyboard as
                  | import("@/components/courses/math/MathAnswerKeyboard").MathKeyboardKey[]
                  | undefined
              }
            />
          </div>
        ) : null}
      </div>
    </div>
  ) : null;

  const instructionCard = (
    <div
      className={cn(
        "rounded-2xl border border-gray-100 bg-white shadow-sm",
        kidsStage ? "p-2.5 sm:p-3 md:p-4" : "p-3 sm:p-4",
        sideBySide && "lg:min-h-full",
      )}
    >
      <div
        className={cn(
          "flex flex-col gap-3",
          showAvatarBelowQuestion
            ? "gap-3"
            : kidsStage
              ? sideBySide
                ? "sm:gap-3"
                : "sm:gap-3 lg:flex-row lg:items-stretch lg:gap-4"
              : "gap-4 lg:flex-row lg:items-stretch",
        )}
      >
        {avatarSlot &&
          !showAvatarBelowQuestion &&
          (kidsStage ? (
            <>
              {/*
                One mount only: remounting on breakpoint switches breaks ready state
                and makes the unlock CTA flaky. Off-screen on mobile (opacity, not display:none).
              */}
              <div
                className={
                  isLgUp
                    ? sideBySide
                      ? "mx-auto flex w-36 shrink-0 flex-col items-center xl:w-44"
                      : "mx-0 flex w-52 shrink-0 flex-col items-center xl:w-60"
                    : "pointer-events-none fixed bottom-0 right-0 z-0 h-[280px] w-[320px] translate-x-8 translate-y-12 opacity-0"
                }
                aria-hidden={!isLgUp}
              >
                <div
                  className={
                    isLgUp
                      ? "aspect-square w-full overflow-hidden rounded-2xl border border-primary/15 bg-linear-to-b from-primary/10 to-white shadow-inner"
                      : "h-full w-full"
                  }
                >
                  {avatarSlot}
                </div>
                {isLgUp ? (
                  isInstructorActive ? (
                    <p className="mt-2 line-clamp-3 text-center text-xs text-gray-600">
                      {currentSubtitle || "…"}
                    </p>
                  ) : (
                    <p className="mt-2 text-center text-xs text-gray-400">
                      {isPaused ? "Paused" : "Your instructor"}
                    </p>
                  )
                ) : null}
              </div>

              {/* Mobile / tablet chrome: unlock CTA, loading, or mic + subtitle */}
              {!isLgUp && (
                <div className="flex w-full shrink-0 flex-col gap-2">
                  {!suppressMobileWaitBanner ? (
                    <PageLoadWaitBanner isLoading={showInstructorWait} />
                  ) : null}
                  {showMobileAudioUnlock ? (
                    <div className="rounded-lg border border-primary/20 bg-linear-to-b from-primary/10 to-primary/5 px-3 py-2.5">
                      <p className="mb-2 text-center text-[0.7rem] leading-snug text-gray-600 sm:text-xs">
                        {MOBILE_INSTRUCTOR_AUDIO_HINT}
                      </p>
                      <button
                        type="button"
                        onClick={onMobileAudioUnlock}
                        className="flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-primary/90 active:scale-[0.99]"
                      >
                        <Volume2 className="size-4 shrink-0" aria-hidden />
                        <span>{MOBILE_INSTRUCTOR_AUDIO_BUTTON}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex w-full items-center gap-2.5">
                      <div
                        className="relative flex size-9 shrink-0 items-center justify-center"
                        aria-hidden={!isInstructorActive}
                        aria-label={
                          isInstructorActive ? "Instructor is speaking" : undefined
                        }
                        role={isInstructorActive ? "status" : undefined}
                      >
                        {isInstructorActive ? (
                          <>
                            <span className="absolute inline-flex size-[130%] animate-ping rounded-full bg-primary/35" />
                            <span className="absolute inline-flex size-full rounded-full bg-primary/20" />
                          </>
                        ) : null}
                        <div
                          className={cn(
                            "relative flex size-7 items-center justify-center rounded-lg border-2 bg-white shadow-sm transition-all duration-300",
                            isInstructorActive
                              ? "scale-105 border-primary shadow-md shadow-primary/20"
                              : "border-primary/25",
                          )}
                        >
                          <Mic
                            className={cn(
                              "size-3.5 text-primary",
                              isInstructorActive && "animate-pulse",
                            )}
                            aria-hidden
                          />
                        </div>
                      </div>
                      {isInstructorActive ? (
                        <p className="min-w-0 flex-1 line-clamp-3 text-left text-xs text-gray-600 sm:text-sm">
                          {currentSubtitle || "Speaking…"}
                        </p>
                      ) : (
                        <p className="min-w-0 flex-1 text-left text-xs text-gray-400">
                          {isPaused ? currentSubtitle || "Paused" : "Your instructor"}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="mx-auto flex w-full max-w-[280px] shrink-0 flex-col items-center lg:mx-0 lg:w-60 xl:w-72">
              <div className="aspect-square w-full overflow-hidden rounded-2xl border border-primary/15 bg-linear-to-b from-primary/10 to-white shadow-inner">
                {avatarSlot}
              </div>
              {isInstructorActive ? (
                <p className="mt-2 line-clamp-3 text-center text-xs text-gray-600">
                  {currentSubtitle || "…"}
                </p>
              ) : (
                <p className="mt-2 text-center text-xs text-gray-400">
                  {isPaused ? "Paused" : "Your instructor"}
                </p>
              )}
            </div>
          ))}

        <div className="min-w-0 flex-1">
          {!kidsStage ? (
            <span className="inline-flex rounded-full bg-primary/10 px-2.5 py-0.5 text-[0.7rem] font-semibold text-primary">
              Lesson {lessonOrdinal} of {lessonTotal}
            </span>
          ) : null}
          <h2
            className={cn(
              "font-bold leading-tight text-gray-900",
              kidsStage
                ? "text-base sm:text-lg md:text-xl"
                : "mt-1.5 text-lg sm:text-xl",
            )}
          >
            {lesson.title}
          </h2>
          {lesson.goal && !kidsStage ? (
            <p className="mt-1 text-sm text-gray-600">{lesson.goal}</p>
          ) : null}

          <div className={cn("space-y-3", kidsStage ? "mt-2 sm:mt-3" : "mt-3")}>
            {showCodePanel || showFormulaPanel ? (
              <DemoIntro
                title={demoIntroTitle}
                description={demoIntroDescription}
              />
            ) : (
              <>
                {beat?.type === "speak" && (
                  <SpeakBeatView beat={beat as SpeakBeat} />
                )}
                {beat?.type === "display" && (
                  <DisplayBeatView
                    beat={beat as DisplayBeat}
                    maths={isMathsCourse}
                    cueState={diagramCueState}
                    cueDriven={
                      isMathsCourse &&
                      (!!beat.avatar?.cues?.length ||
                        !!(beat.diagram as { count_along?: boolean } | undefined)
                          ?.count_along)
                    }
                  />
                )}
                {beat?.type === "media" && (
                  <MediaBeatView beat={beat as MediaBeat} />
                )}
                {beat?.type === "pause" && (
                  <PauseBeatView beat={beat} secondsLeft={pauseSecondsLeft} />
                )}
                {beat?.type === "recap" && (
                  <RecapBeatView beat={beat as RecapBeat} />
                )}
                {beat?.type === "bridge" && (
                  <BridgeBeatView
                    beat={beat as BridgeBeat}
                    isCourseEnd={!beat.next}
                    subscribeGate={subscribeGateAfterLesson && !!beat.next}
                    canContinue={canContinue && !isSpeaking}
                    fullWidthCta={kidsStage}
                    onNextLesson={() => {
                      markBeatDone(beat.id);
                      onLessonComplete(lesson.id);
                      onNextLesson(beat.next);
                    }}
                    onFinish={() => {
                      markBeatDone(beat.id);
                      onLessonComplete(lesson.id);
                    }}
                  />
                )}
                {beat?.type === "question" && (
                  <QuestionPanel
                    beat={beat}
                    selectedAnswer={selectedAnswer}
                    onSelectAnswer={setSelectedAnswer}
                    isSubmitted={isAnswerSubmitted}
                    onSubmitMcTf={handleSubmitMcTf}
                    isSpeaking={isSpeaking}
                    showCelebration={showCelebration}
                    wrongAttempts={wrongAttempts}
                    retryMax={questionRetry?.max ?? 0}
                    retryHint={questionRetry?.hint}
                    onSubmitNumberLine={handleSubmitNumberLine}
                    maths={isMathsCourse}
                    diagramCueState={diagramCueState}
                    triedWrong={wrongPicks}
                    visibleHint={visibleRetryHint}
                  />
                )}
              </>
            )}

            {beat?.type === "pause" &&
              (showCodePanel || showFormulaPanel) &&
              pauseSecondsLeft > 0 && (
                <p className="text-sm font-medium text-primary">
                  Continue in {pauseSecondsLeft}s…
                </p>
              )}
          </div>

          {showAvatarBelowQuestion && avatarSlot ? (
            <div className="mx-auto flex w-full max-w-[220px] shrink-0 flex-col items-center sm:max-w-[260px]">
              <div className="aspect-square w-full overflow-hidden rounded-2xl border border-primary/15 bg-linear-to-b from-primary/10 to-white shadow-inner">
                {avatarSlot}
              </div>
              {isInstructorActive ? (
                <p className="mt-2 line-clamp-3 text-center text-xs text-gray-600">
                  {currentSubtitle || "…"}
                </p>
              ) : (
                <p className="mt-2 text-center text-xs text-gray-400">
                  {isPaused ? "Paused" : "Your instructor"}
                </p>
              )}
            </div>
          ) : null}
        </div>

        <div
          className={cn(
            "flex w-full shrink-0 flex-col gap-2.5",
            showAvatarBelowQuestion
              ? "hidden"
              : kidsStage
                ? sideBySide
                  ? "grid grid-cols-1 gap-2 min-[480px]:grid-cols-2 lg:grid-cols-1"
                  : "grid grid-cols-1 gap-2 min-[480px]:grid-cols-2 lg:flex lg:w-48 lg:grid-cols-none xl:w-56"
                : "lg:w-52 xl:w-56",
          )}
        >
          <div
            className={cn(
              "rounded-xl border border-amber-200/80 bg-amber-50",
              kidsStage ? "p-2.5 sm:p-3" : "p-3",
            )}
          >
            <div className="mb-1 flex items-center gap-1.5 text-amber-800">
              <Lightbulb className="size-3.5 shrink-0" aria-hidden />
              <span className="text-[0.7rem] font-bold uppercase tracking-wide">
                Tip
              </span>
            </div>
            <p
              className={cn(
                "leading-snug text-amber-900/90",
                kidsStage
                  ? "line-clamp-3 text-xs sm:line-clamp-4 sm:text-sm"
                  : "text-xs sm:text-sm",
              )}
            >
              {tipText}
            </p>
          </div>
          {taskText && (
            <div
              className={cn(
                "rounded-xl border border-sky-200/80 bg-sky-50",
                kidsStage ? "p-2.5 sm:p-3" : "p-3",
              )}
            >
              <div className="mb-1 flex items-center gap-1.5 text-sky-800">
                <ListTodo className="size-3.5 shrink-0" aria-hidden />
                <span className="text-[0.7rem] font-bold uppercase tracking-wide">
                  Your task
                </span>
              </div>
              <p
                className={cn(
                  "leading-snug text-sky-950/90",
                  kidsStage
                    ? "line-clamp-3 text-xs sm:line-clamp-4 sm:text-sm"
                    : "text-xs sm:text-sm",
                )}
              >
                <MathText>{taskText}</MathText>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const beatBoard = (
    <div className="min-w-0 space-y-3">
      {showCodePanel || showFormulaPanel ? (
        <DemoIntro
          title={demoIntroTitle}
          description={demoIntroDescription}
        />
      ) : (
        <>
          {beat?.type === "speak" && (
            <SpeakBeatView beat={beat as SpeakBeat} />
          )}
          {beat?.type === "display" && (
            <DisplayBeatView
              beat={beat as DisplayBeat}
              maths={isMathsCourse}
              cueState={diagramCueState}
              cueDriven={
                isMathsCourse &&
                (!!beat.avatar?.cues?.length ||
                  !!(beat.diagram as { count_along?: boolean } | undefined)
                    ?.count_along)
              }
            />
          )}
          {beat?.type === "media" && (
            <MediaBeatView beat={beat as MediaBeat} />
          )}
          {beat?.type === "pause" && (
            <PauseBeatView beat={beat} secondsLeft={pauseSecondsLeft} />
          )}
          {beat?.type === "recap" && (
            <RecapBeatView beat={beat as RecapBeat} />
          )}
          {beat?.type === "bridge" && (
            <BridgeBeatView
              beat={beat as BridgeBeat}
              isCourseEnd={!beat.next}
              subscribeGate={subscribeGateAfterLesson && !!beat.next}
              canContinue={canContinue && !isSpeaking}
              fullWidthCta={classicLayout || kidsStage}
              onNextLesson={() => {
                markBeatDone(beat.id);
                onLessonComplete(lesson.id);
                onNextLesson(beat.next);
              }}
              onFinish={() => {
                markBeatDone(beat.id);
                onLessonComplete(lesson.id);
              }}
            />
          )}
          {beat?.type === "question" && (
            <QuestionPanel
              beat={beat}
              selectedAnswer={selectedAnswer}
              onSelectAnswer={setSelectedAnswer}
              isSubmitted={isAnswerSubmitted}
              onSubmitMcTf={handleSubmitMcTf}
              isSpeaking={isSpeaking}
              showCelebration={showCelebration}
              wrongAttempts={wrongAttempts}
              retryMax={questionRetry?.max ?? 0}
              retryHint={questionRetry?.hint}
              onSubmitNumberLine={handleSubmitNumberLine}
              maths={isMathsCourse}
              diagramCueState={diagramCueState}
              triedWrong={wrongPicks}
              visibleHint={visibleRetryHint}
            />
          )}
        </>
      )}
      {beat?.type === "pause" &&
        (showCodePanel || showFormulaPanel) &&
        pauseSecondsLeft > 0 && (
          <p className="text-sm font-medium text-primary">
            Continue in {pauseSecondsLeft}s…
          </p>
        )}
    </div>
  );

  if (classicLayout) {
    const phaseLabel =
      beat?.phase === "practice"
        ? "Practice"
        : beat?.phase === "assess"
          ? "Check understanding"
          : beat?.phase === "reflect"
            ? "Wrap-up"
            : "Lesson in progress";

    const canGoPreviousBeat = beatIndex > 0 && !isSpeaking;
    const canPrimaryContinue =
      (!!canContinue &&
        !!beat &&
        beat.type !== "bridge" &&
        beat.advance === "manual" &&
        !isSpeaking) ||
      (reviewReady && !isSpeaking);

    // Match CourseDetails: show the prompt above the avatar while the learner answers a code test.
    const isCodeTestQuestionActive = isCodeTestPractice;

    const flowLength = Math.max(1, lesson.flow.length);
    const classicProgressPct = Math.min(
      100,
      Math.max(
        0,
        ((lessonOrdinal - 1 + (beatIndex + 1) / flowLength) /
          Math.max(1, lessonTotal)) *
        100,
      ),
    );

    const isCompactMobileBeat =
      !isLgUp && beat != null && !showCodePanel && !showFormulaPanel;

    const classicChrome = (
      <div className="relative z-10 w-full min-w-0 shrink-0">
        <div className="mb-3 shrink-0 rounded-lg border border-primary/10 bg-white/70 p-2 shadow-sm backdrop-blur">
          <div className="mb-2 flex items-center gap-1.5">
            <LessonProgressBar
              value={classicProgressPct}
              label={`Lesson ${lessonOrdinal} of ${lessonTotal}`}
              hidePercent
              className="flex-1"
            />
            {onTogglePause && (isSpeaking || isPaused) && (
              <>
                {onRewind ? (
                  <button
                    type="button"
                    onClick={onRewind}
                    title="Rewind 10 seconds"
                    aria-label="Rewind 10 seconds"
                    className="flex h-7 shrink-0 items-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-1.5 text-[0.65rem] font-semibold text-primary transition-colors hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 sm:text-xs"
                  >
                    <RotateCcw className="size-3" aria-hidden />
                    <span className="hidden min-[420px]:inline">-10s</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={onTogglePause}
                  title={isPaused ? "Resume the lesson" : "Pause the lesson"}
                  aria-label={isPaused ? "Resume the lesson" : "Pause the lesson"}
                  aria-pressed={isPaused}
                  className="flex h-7 shrink-0 items-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-1.5 text-[0.65rem] font-semibold text-primary transition-colors hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 sm:text-xs"
                >
                  {isPaused ? (
                    <Play className="size-3" aria-hidden />
                  ) : (
                    <Pause className="size-3" aria-hidden />
                  )}
                  <span className="hidden min-[360px]:inline">
                    {isPaused ? "Resume" : "Pause"}
                  </span>
                </button>
                {onSkip ? (
                  <button
                    type="button"
                    onClick={onSkip}
                    title="Skip the current narration"
                    aria-label="Skip the current narration"
                    className="flex h-7 shrink-0 items-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-1.5 text-[0.65rem] font-semibold text-primary transition-colors hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 sm:text-xs"
                  >
                    <SkipForward className="size-3" aria-hidden />
                    <span className="hidden min-[360px]:inline">Skip</span>
                  </button>
                ) : null}
              </>
            )}
          </div>
          {!isCompactMobileBeat ? (
            <p className="mb-2 line-clamp-1 text-[0.7rem] text-gray-500 sm:text-xs">
              {isInstructorActive
                ? "Wait for the instructor to finish speaking."
                : isPaused
                  ? "Lesson paused — tap Resume when you're ready."
                  : canPrimaryContinue
                    ? "Ready — continue to the next step."
                    : beat?.type === "question"
                      ? "Answer the question to continue."
                      : "Listen to your instructor."}
            </p>
          ) : null}

          <div className="flex items-stretch gap-2">
            <button
              type="button"
              onClick={() => goToBeat(beatIndex - 1)}
              disabled={!canGoPreviousBeat}
              className={cn(
                "flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 sm:text-sm",
                canGoPreviousBeat
                  ? "border-primary/40 bg-primary/10 text-primary hover:bg-primary/20"
                  : "cursor-not-allowed border-gray-200 bg-gray-50 text-gray-400",
              )}
            >
              <ArrowLeft className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">Previous</span>
            </button>
            <button
              type="button"
              onClick={() => advance()}
              disabled={!canPrimaryContinue}
              className={cn(
                "h-9 min-w-0 flex-[1.4] rounded-lg px-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 sm:text-sm",
                canPrimaryContinue
                  ? "bg-green-500 text-white shadow-sm hover:bg-green-600"
                  : "cursor-not-allowed bg-gray-200 text-gray-500",
              )}
            >
              <span className="truncate">{continueLabel}</span>
            </button>
          </div>
        </div>

        {isCodeTestQuestionActive ? (
          isLgUp ? (
            <div className="min-w-0">
              <h2 className="mb-2 text-base font-bold leading-snug text-gray-900 sm:text-lg lg:text-xl">
                {beat.question.question}
              </h2>
              {avatarSlot ? (
                <div className="mt-3 flex justify-center lg:mt-4 lg:justify-start">
                  <div className="aspect-square h-36 w-36 max-w-full overflow-hidden rounded-2xl border border-primary/15 bg-linear-to-b from-primary/10 to-white shadow-inner sm:h-44 sm:w-44 lg:h-auto lg:min-h-48 lg:w-full">
                    {avatarSlot}
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <>
              {/* Mobile: collapse the prompt so the editor gets full height. */}
              <MobileCollapsible label="question">
                <h2 className="text-base font-bold leading-snug text-gray-900 sm:text-lg">
                  {beat.question.question}
                </h2>
              </MobileCollapsible>
              {/* Keep the instructor mounted (off-screen) so voice still plays on mobile. */}
              {avatarSlot ? (
                <div
                  className="pointer-events-none fixed bottom-0 right-0 z-0 h-[280px] w-[320px] translate-x-8 translate-y-12 opacity-0"
                  aria-hidden
                >
                  {avatarSlot}
                </div>
              ) : null}
            </>
          )
        ) : null}
      </div>
    );

    const classicLessonBoard = (
      <div className="relative min-h-0 w-full min-w-0 flex-1">
        <div className="pointer-events-none absolute inset-0 opacity-5">
          <div className="absolute top-20 right-10 h-32 w-32 rounded-full bg-primary blur-3xl" />
          <div className="absolute bottom-20 left-10 h-40 w-40 rounded-full bg-primary/60 blur-3xl" />
        </div>

        <div className="relative z-10 min-w-0 space-y-4 pb-6 sm:space-y-6 sm:pb-8">
          {!isCompactMobileBeat ? (
            <div className="mb-2">
              <div className="mb-2 flex items-center gap-2">
                <div className="h-2 w-2 animate-pulse rounded-full bg-primary" />
                <span className="text-sm font-medium uppercase tracking-wide text-primary/70">
                  {phaseLabel}
                </span>
              </div>
              <h2 className="mb-3 text-xl font-bold leading-tight text-gray-900 sm:text-2xl lg:text-3xl">
                {lesson.title}
              </h2>
              <div className="h-1 w-24 rounded-full bg-linear-to-r from-primary via-primary/80 to-primary/60" />
            </div>
          ) : beat?.type === "question" ? (
            <p className="text-[0.7rem] font-semibold uppercase tracking-wide text-primary/70">
              {phaseLabel}
            </p>
          ) : null}

          {/*
            Subtitle stage is for teaching beats only. Questions / bridge must
            show their UI immediately (like CourseDetails), even while the
            avatar is still speaking the prompt.
            Maths / with_display: keep the card visible above the speech strip.
          */}
          {(() => {
            const withDisplay =
              isMathsCourse ||
              beat?.avatar?.timing === "with_display";
            const speechOnlyOverlay =
              isInstructorActive &&
              beat?.type !== "question" &&
              beat?.type !== "bridge" &&
              beat?.type !== "recap" &&
              !withDisplay;

            const speechStrip = (
              <div className="mx-auto w-full max-w-2xl px-2 sm:px-4">
                <div className="mb-3 flex items-center justify-center gap-2">
                  <div className="flex items-center gap-1">
                    <div
                      className="h-2 w-2 animate-bounce rounded-full bg-primary"
                      style={{ animationDelay: "0ms" }}
                    />
                    <div
                      className="h-2 w-2 animate-bounce rounded-full bg-primary"
                      style={{ animationDelay: "150ms" }}
                    />
                    <div
                      className="h-2 w-2 animate-bounce rounded-full bg-primary"
                      style={{ animationDelay: "300ms" }}
                    />
                  </div>
                  <span className="text-sm font-medium text-primary/70">
                    Your instructor is speaking...
                  </span>
                </div>
                <div className="rounded-2xl border-2 border-primary/20 bg-white/80 p-4 shadow-xl backdrop-blur-md sm:p-6">
                  <p className="text-center text-base font-medium leading-relaxed text-gray-800 sm:text-xl md:text-2xl">
                    {currentSubtitle || "…"}
                  </p>
                </div>
              </div>
            );

            if (speechOnlyOverlay) {
              return (
                <div className="flex min-h-[200px] flex-1 items-center justify-center sm:min-h-[260px] lg:min-h-[300px]">
                  {speechStrip}
                </div>
              );
            }

            if (
              withDisplay &&
              beat?.type !== "question" &&
              beat?.type !== "bridge" &&
              beat?.type !== "recap"
            ) {
              // Same tree whether or not she is speaking: only the caption
              // strip comes and goes. Swapping the wrapper remounted the board,
              // so live pictures (frog, apples, clock) replayed their motion.
              return (
                <div className="flex min-h-0 flex-col gap-2 sm:gap-3">
                  {/* T3: picture area capped; prefer fitting without scroll. */}
                  <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
                    {beatBoard}
                  </div>
                  {isInstructorActive ? (
                    <div className="max-h-[28vh] shrink-0 overflow-y-auto sm:max-h-[32vh]">
                      {speechStrip}
                    </div>
                  ) : null}
                </div>
              );
            }

            return beatBoard;
          })()}
        </div>
      </div>
    );

    return (
      // A column: the skip bar takes its own height and the lesson fills the rest. (With h-full the
      // lesson was as tall as the whole player, so the bar pushed its bottom edge off screen.)
      <div className="relative flex h-full w-full min-h-0 flex-col overflow-hidden bg-white">
        {!hideFlowChrome ? (
          <V2SkipPanel
            lesson={lesson}
            activeBeatId={beat?.id ?? null}
            onJump={(target) => goToBeat(target.index)}
          />
        ) : null}

        <Split
          className="flex min-h-0 w-full flex-1"
          sizes={isLgUp ? [35, 65] : [0, 100]}
          minSize={isLgUp ? 200 : 0}
          gutterSize={isLgUp ? 8 : 0}
          gutterStyle={(dimension, gutterSize) =>
            dimension === "width" && gutterSize > 0
              ? {
                width: `${gutterSize}px`,
                cursor: "col-resize",
                pointerEvents: "auto",
              }
              : { width: "0px", pointerEvents: "none" }
          }
        >
          <div
            className={cn(
              "relative box-border flex h-full min-h-0 flex-col overflow-y-auto scrollbar-hide",
              isLgUp ? "p-3 sm:p-4" : "min-w-0",
            )}
          >
            {isLgUp ? (
              <>
                {classicChrome}
                {avatarSlot && !isCodeTestQuestionActive ? (
                  <div className="mt-2 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                    <div className="flex h-full min-h-0 min-w-0 w-full items-center justify-center sm:justify-start">
                      {avatarSlot}
                    </div>
                  </div>
                ) : null}
              </>
            ) : avatarSlot && !isCodeTestQuestionActive ? (
              <div
                className="pointer-events-none fixed bottom-0 right-0 z-0 h-[280px] w-[320px] translate-x-8 translate-y-12 opacity-0"
                aria-hidden
              >
                {avatarSlot}
              </div>
            ) : null}
          </div>

          <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            {!isLgUp && (
              <div className="shrink-0 border-b border-primary/10 bg-white/95 shadow-sm backdrop-blur-md supports-backdrop-filter:bg-white/80">
                {!suppressMobileWaitBanner ? (
                  <PageLoadWaitBanner isLoading={showInstructorWait} />
                ) : null}
                <div className="flex items-center gap-2.5 px-3 py-2 sm:px-4">
                  <div className="relative flex size-9 shrink-0 items-center justify-center">
                    {isInstructorActive ? (
                      <>
                        <span className="absolute inline-flex size-[120%] animate-ping rounded-full bg-primary/30" />
                        <span className="absolute inline-flex size-full rounded-full bg-primary/20" />
                      </>
                    ) : null}
                    <div
                      className={cn(
                        "relative flex size-7 items-center justify-center rounded-lg border-2 bg-white shadow-sm transition-all duration-300",
                        isInstructorActive
                          ? "scale-105 border-primary shadow-md shadow-primary/20"
                          : "border-primary/25",
                      )}
                    >
                      <Mic
                        className={cn(
                          "size-3.5 text-primary",
                          isInstructorActive && "animate-pulse",
                        )}
                        aria-hidden
                      />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.65rem] font-semibold uppercase tracking-wide text-primary/80">
                      Instructor audio
                    </p>
                    <p className="truncate text-xs text-gray-600">
                      {isInstructorActive
                        ? currentSubtitle || "Speaking…"
                        : isPaused
                          ? currentSubtitle || "Paused"
                          : "Ready when you are"}
                    </p>
                  </div>
                </div>
                {showMobileAudioUnlock ? (
                  <div className="border-t border-primary/15 bg-linear-to-b from-primary/10 to-primary/5 px-3 py-2.5 sm:px-4">
                    <p className="mb-2 text-center text-[0.7rem] leading-snug text-gray-600 sm:text-xs">
                      {MOBILE_INSTRUCTOR_AUDIO_HINT}
                    </p>
                    <button
                      type="button"
                      onClick={onMobileAudioUnlock}
                      className="flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-primary/90 active:scale-[0.99]"
                    >
                      <Volume2 className="size-4 shrink-0" aria-hidden />
                      <span>{MOBILE_INSTRUCTOR_AUDIO_BUTTON}</span>
                    </button>
                  </div>
                ) : null}
                <div className="px-3 pb-3 sm:px-4">{classicChrome}</div>
              </div>
            )}

            <div
              className={cn(
                "flex min-h-0 min-w-0 flex-1 flex-col border-l-0 border-primary/20 bg-linear-to-br from-[#F3ECFE] via-[#F8F4FF] to-white lg:border-l-2",
                fillWorkspace
                  ? "overflow-hidden"
                  : "overflow-y-auto overflow-x-hidden overscroll-y-contain scrollbar-hide touch-pan-y",
              )}
            >
              <div
                className={cn(
                  "flex min-h-0 w-full min-w-0 flex-1 flex-col",
                  fillWorkspace
                    ? "h-full"
                    : "p-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-6 sm:pb-8",
                )}
              >
              {showCodePanel ? (
                <div className="flex h-full min-h-0 w-full flex-1 flex-col">
                  <div className="shrink-0 border-b border-primary/10 bg-white/80 px-3 py-2.5 sm:px-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                      {demoIntroTitle}
                    </p>
                    {demoIntroDescription ? (
                      <p className="mt-0.5 text-sm font-medium text-gray-800">
                        <MathText>{demoIntroDescription}</MathText>
                      </p>
                    ) : null}
                    {demoMode === "practice" && !editorLocked ? (
                      <p className="mt-1 text-xs text-gray-500">
                        Type in the editor. Tap Run to try, then Submit when ready.
                      </p>
                    ) : (
                      <p className="mt-1 text-xs text-gray-500">
                        Watch the example — you&apos;ll try it next.
                      </p>
                    )}
                  </div>
                  <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                    {codeWorkspace}
                  </div>
                </div>
              ) : showFormulaPanel ? (
                <div className="min-h-0 flex-1 overflow-y-auto border-l-0 border-primary/20 bg-linear-to-br from-[#F3ECFE] via-[#F8F4FF] to-white p-4 sm:p-6 lg:border-l-2">
                  {formulaWorkspace}
                </div>
              ) : (
                classicLessonBoard
              )}
              </div>
            </div>
          </div>
        </Split>

        {fullscreen && showCodePanel && !useWeb && (
          <FullscreenModal
            type={fullscreen}
            code={code}
            results={results}
            language={runLanguage}
            onClose={() => setFullscreen(null)}
            onCodeChange={(value) => {
              if (editorLocked) return;
              setCode(value);
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#f4f6f8]">
      {!hideFlowChrome ? (
        <V2SkipPanel
          lesson={lesson}
          activeBeatId={beat?.id ?? null}
          onJump={(target) => goToBeat(target.index)}
        />
      ) : null}

      {!hideFlowChrome ? (
        <div className="shrink-0 border-b border-gray-100 bg-white px-4 py-2 sm:px-5">
          <BeatProgressBar
            flow={lesson.flow}
            beatIndex={beatIndex}
            completedBeatIds={completedBeatIds}
            onJump={goToBeat}
          />
        </div>
      ) : null}

      <div
        className={cn(
          "min-h-0 min-w-0 flex-1 overflow-x-hidden",
          kidsStage ? "p-2 sm:p-3 md:p-4" : "p-3 sm:p-4 lg:p-5",
          fillWorkspace
            ? "flex flex-col overflow-hidden"
            : "overflow-y-auto overscroll-y-contain scrollbar-hide touch-pan-y",
        )}
      >
        <div
          className={cn(
            "mx-auto flex w-full max-w-7xl flex-col",
            kidsStage ? "gap-2 sm:gap-3" : "gap-3",
            fillWorkspace ? "h-full min-h-0" : "min-h-full",
            sideBySide && "lg:flex-row lg:items-stretch",
          )}
        >
          <div
            className={
              fillWorkspace
                ? kidsStage
                  ? cn(
                    "max-h-[min(45%,17rem)] shrink-0 overflow-y-auto sm:max-h-[min(48%,20rem)] md:max-h-[50%]",
                    "lg:h-full lg:max-h-none lg:w-80 xl:w-96",
                  )
                  : "max-h-[42%] shrink-0 overflow-y-auto"
                : undefined
            }
          >
            {instructionCard}
          </div>

          {showCodePanel && (
            <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
              <div
                className={cn(
                  "min-h-0 flex-1 overflow-hidden",
                  kidsStage ? "p-1.5 sm:p-2 md:p-3" : "p-2 sm:p-3",
                )}
              >
                {codeWorkspace}
              </div>
            </div>
          )}

          {showFormulaPanel && (
            <div
              className={cn(
                "overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm",
                kidsStage ? "p-3 sm:p-4" : "p-4",
                fillWorkspace ? "min-h-0 min-w-0 flex-1 overflow-y-auto" : "",
              )}
            >
              {formulaWorkspace}
            </div>
          )}
        </div>
      </div>

      {continueRow}

      {fullscreen && showCodePanel && !useWeb && (
        <FullscreenModal
          type={fullscreen}
          code={code}
          results={results}
          language={runLanguage}
          onClose={() => setFullscreen(null)}
          onCodeChange={(value) => {
            if (editorLocked) return;
            setCode(value);
          }}
        />
      )}
    </div>
  );
}

function QuestionPanel({
  beat,
  selectedAnswer,
  onSelectAnswer,
  isSubmitted,
  onSubmitMcTf,
  isSpeaking,
  showCelebration,
  wrongAttempts,
  retryMax,
  retryHint,
  onSubmitNumberLine,
  maths = false,
  diagramCueState = null,
  triedWrong,
  visibleHint,
}: {
  beat: QuestionBeat;
  selectedAnswer: string | boolean | null;
  onSelectAnswer: (a: string | boolean) => void;
  isSubmitted: boolean;
  onSubmitMcTf: () => void;
  isSpeaking: boolean;
  showCelebration: boolean;
  wrongAttempts: number;
  retryMax: number;
  retryHint?: string;
  onSubmitNumberLine?: (value: number) => void;
  /** Maths course: staff QA notes are hidden from explanations. */
  maths?: boolean;
  /** Live cue state for the question's picture (maths synced pictures). */
  diagramCueState?: MathDiagramCueState | null;
  /** Maths MC: options already tried and wrong. */
  triedWrong?: ReadonlySet<string>;
  /** Maths: hint on screen while another try remains. */
  visibleHint?: string;
}) {
  const q = beat.question;
  const triesLeft = Math.max(0, retryMax - wrongAttempts);
  const isMcTf =
    q.type === "multiple_choice" || q.type === "true_false";
  const correctTfAnswer =
    typeof q.answer === "boolean" ? q.answer : undefined;
  const revealAnswer =
    isSubmitted && (showCelebration || triesLeft === 0);
  // Maths: staff notes are hidden; fall back to the spoken explanation text.
  const mcExplanation = maths
    ? stripStaffDeveloperNotes(q.explanation ?? "") ||
      beat.say?.explanation ||
      q.say?.explanation ||
      ""
    : q.explanation ?? "";
  const numberLineCorrect =
    isSubmitted && showCelebration
      ? true
      : isSubmitted
        ? false
        : null;

  return (
    <Panel label="Quick check">
      {retryMax > 0 && !showCelebration && q.type !== "number_line_place" && (
        <p className="mb-2 text-[0.7rem] font-medium text-gray-500">
          Tries left: {triesLeft}
          {retryHint ? " · A hint plays after a wrong answer" : ""}
        </p>
      )}
      {showCelebration && q.type !== "number_line_place" && (
        <div className="mb-3 flex items-center gap-2 rounded-lg bg-primary/15 px-2.5 py-1.5 text-xs font-semibold text-primary">
          <CheckCircle2 className="h-4 w-4" />
          Awesome! You got it!
        </div>
      )}
      {isSubmitted && !showCelebration && q.type !== "number_line_place" && (
        <div className="mb-3 flex items-center gap-2 rounded-lg bg-gray-100 px-2.5 py-1.5 text-xs font-semibold text-gray-700">
          <XCircle className="h-4 w-4 text-primary" />
          {triesLeft > 0
            ? "Not yet — try again!"
            : "Let's review the answer and continue."}
        </div>
      )}

      {(beat.diagram || q.diagram) && (
        <div className="mb-3 space-y-2">
          {/* E6/M3: the question's picture follows her counting before she asks. */}
          {beat.diagram ? (
            <MathDiagram
              diagram={beat.diagram}
              cueState={diagramCueState}
              compact={maths}
              cueDriven={
                maths &&
                (!!beat.avatar?.cues?.length ||
                  !!(beat.diagram as { count_along?: boolean }).count_along)
              }
            />
          ) : null}
          {q.diagram ? (
            <MathDiagram
              diagram={q.diagram}
              compact={maths}
              cueState={beat.diagram ? null : diagramCueState}
              cueDriven={
                !beat.diagram &&
                maths &&
                (!!beat.avatar?.cues?.length ||
                  !!(q.diagram as { count_along?: boolean }).count_along)
              }
            />
          ) : null}
        </div>
      )}

      {q.type === "number_line_place" && onSubmitNumberLine ? (
        <NumberLinePlaceQuestion
          question={{
            type: "number_line_place",
            question: q.question,
            min: Number(q.min ?? 0),
            max: Number(q.max ?? 10),
            step: q.step,
            answer: Number(q.answer),
            explanation:
              maths && q.explanation
                ? stripStaffDeveloperNotes(q.explanation)
                : q.explanation,
          }}
          // E6: taps open only after she has counted and asked.
          disabled={isSubmitted || isSpeaking}
          isSubmitted={isSubmitted}
          isCorrect={numberLineCorrect}
          isSpeaking={isSpeaking}
          revealAnswer={showCelebration || triesLeft === 0}
          onSubmit={onSubmitNumberLine}
        />
      ) : null}

      {isMcTf ? (
        <div className="min-w-0">
          <h3 className="mb-2 text-base font-semibold leading-snug text-gray-900 sm:text-lg">
            <MathText mode="marked">{q.question}</MathText>
          </h3>
          <div className="mb-3 h-0.5 w-14 rounded-full bg-linear-to-r from-primary via-primary/80 to-primary/60" />

          {q.type === "multiple_choice" && (
            <MultipleChoiceQuestion
              question={q}
              selectedAnswer={
                typeof selectedAnswer === "string" ? selectedAnswer : null
              }
              onSelect={onSelectAnswer}
              disabled={isSubmitted || isSpeaking}
              isSubmitted={revealAnswer}
              triedWrong={triedWrong}
              compact={maths}
            />
          )}

          {visibleHint && !isSubmitted ? (
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <span className="font-semibold">Hint:</span>{" "}
              <MathText>{visibleHint}</MathText>
            </div>
          ) : null}

          {q.type === "true_false" && (
            <TrueFalseQuestion
              selectedAnswer={
                typeof selectedAnswer === "boolean" ? selectedAnswer : null
              }
              onSelect={onSelectAnswer}
              disabled={isSubmitted || isSpeaking}
              isSubmitted={revealAnswer}
              correctAnswer={correctTfAnswer}
            />
          )}

          <div className="sticky bottom-0 z-10 -mx-3 mt-4 border-t border-primary/10 bg-white/95 px-3 py-3 backdrop-blur-sm supports-backdrop-filter:bg-white/90 sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:py-0">
            <button
              type="button"
              onClick={onSubmitMcTf}
              disabled={
                selectedAnswer === null || isSubmitted || isSpeaking
              }
              className={cn(
                "h-12 w-full rounded-xl px-4 text-base font-semibold transition-all sm:h-auto sm:w-auto sm:py-2.5 sm:text-sm",
                selectedAnswer !== null && !isSubmitted && !isSpeaking
                  ? "bg-primary text-white shadow-md hover:bg-primary/90 active:scale-[0.99]"
                  : "cursor-not-allowed bg-gray-200 text-gray-500",
              )}
            >
              {isSubmitted ? "Answer Submitted" : "Submit Answer"}
            </button>
            {isSpeaking && !isSubmitted ? (
              <p className="mt-1.5 text-center text-xs font-medium text-primary sm:text-left">
                Wait for your instructor…
              </p>
            ) : null}
          </div>

          {revealAnswer && mcExplanation ? (
            <div
              className={cn(
                "mt-4 rounded-lg border-l-4 p-3",
                selectedAnswer === q.answer
                  ? "border-green-500 bg-green-50"
                  : "border-primary/40 bg-primary/5",
              )}
            >
              <p className="text-sm font-semibold text-gray-800">
                {selectedAnswer === q.answer ? "Correct!" : "Here's the idea"}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-gray-700">
                <MathText mode="marked">{mcExplanation}</MathText>
              </p>
            </div>
          ) : null}
        </div>
      ) : null}
    </Panel>
  );
}

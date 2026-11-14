import { forwardRef, useMemo } from "react";
import { CurriculumLearning } from "@sage-rsc/talking-head-react";
import type { Curriculum } from "../../../data/curriculumData";
import { useInstructorStore, INSTRUCTORS } from "../../../stores/instructorStore";

interface CurriculumLearningRef {
  isAvatarReady?: () => boolean;
  resumeAudioContext?: () => Promise<void>;
  startTeaching?: () => void;
  startQuestions?: () => void;
  nextQuestion?: () => void;
  completeLesson?: () => void;
  nextLesson?: () => void;
  handleAnswerSelect?: (answer: string | boolean) => void;
  handleCodeTestResult?: (result: {
    passed: boolean;
    results: Array<{
      test: string;
      passed: boolean;
      actual?: unknown;
      expected?: unknown;
    }>;
    output: string;
    error: string | null;
    testCount: number;
    passedCount: number;
    failedCount: number;
  }) => void;
}

export interface ActionData {
  type: string;
  question?: unknown;
  testResult?: unknown;
  lessonId?: string;
  lesson?: unknown;
  hasQuestions?: boolean;
  questionIndex?: number;
  hasNextQuestion?: boolean;
  hasNextLesson?: boolean;
  hasNextModule?: boolean;
  codeExample?: {
    code: string;
    language: string;
    description?: string;
    autoRun?: boolean;
    typingSpeed?: number;
  };
}

interface AvatarContainerProps {
  onCustomAction: (actionData: ActionData) => void;
  onLessonStart?: (data: unknown) => void;
  onLessonComplete?: (data: unknown) => void;
  onQuestionAnswer?: (data: unknown) => void;
  className?: string;
  curriculum: Curriculum["curriculum"];
}

const animations = {
  correct: "/animations/dance.fbx",
  incorrect: "/animations/Disappointed.fbx",
};

export const AvatarContainer = forwardRef<
  CurriculumLearningRef,
  AvatarContainerProps
>(
  (
    {
      onCustomAction,
      onLessonStart,
      onLessonComplete,
      onQuestionAnswer,
      className = "",
      curriculum,
    },
    ref
  ) => {
    const selectedInstructor = useInstructorStore((s) => s.selectedInstructor);
    const instructorConfig = INSTRUCTORS[selectedInstructor];

    const transformedCurriculumData = useMemo(
      () => ({ curriculum }),
      [curriculum],
    );

    // Build avatar config from selected instructor
    const avatarConfig = useMemo(
      () => ({
        avatarUrl: instructorConfig.avatarUrl,
        avatarBody: instructorConfig.avatarBody,
        ttsService: "deepgram" as const,
        ttsApiKey: import.meta.env.VITE_DEEPGRAM_API_KEY,
        ttsVoice: instructorConfig.ttsVoice,
        ttsLang: "en",
        showFullAvatar: false,
      }),
      [instructorConfig]
    );

    return (
      <div className={`w-full h-full relative ${className}`}>
        <CurriculumLearning
          key={selectedInstructor}
          ref={ref}
          curriculumData={transformedCurriculumData}
          avatarConfig={avatarConfig}
          animations={animations}
          autoStart={false}
          onLessonStart={onLessonStart || (() => { })}
          onLessonComplete={onLessonComplete || (() => { })}
          onQuestionAnswer={onQuestionAnswer || (() => { })}
          onCustomAction={onCustomAction}
        />
      </div>
    );
  }
);

AvatarContainer.displayName = "AvatarContainer";

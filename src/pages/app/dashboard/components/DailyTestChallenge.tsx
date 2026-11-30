import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Clock, Loader2 } from "lucide-react";
import { fetchVisibleLearningPaths, type ApiLearningPath } from "@/api/learningPaths";
import type { DashboardPath, DashboardResume } from "@/api/dashboard";
import { apiErrorMessage, fetchResult, fetchVisibleTests, startAttempt } from "@/features/tests/api";
import { shortTestTitle } from "@/features/tests/board";
import TestAttemptPage from "@/features/tests/pages/TestAttemptPage";
import type { AttemptResult, LearnerTestCard } from "@/features/tests/types";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useAuthStore } from "@/stores/authStore";
import { PRIVATE_PATHS } from "@/utils/routePaths";

type Challenge = {
  test: LearnerTestCard;
  courseTitle: string;
  source: string;
};

function unfinished(test: LearnerTestCard): boolean {
  return !test.best?.passed && test.attemptsLeft !== 0;
}

function byOrder(a: LearnerTestCard, b: LearnerTestCard): number {
  return (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.id - b.id;
}

function pathCourseSlugs(path: ApiLearningPath): string[] {
  const slugs: string[] = [];
  for (const unit of path.units) {
    for (const step of unit.steps) {
      if (step.slug && !slugs.includes(step.slug)) slugs.push(step.slug);
    }
  }
  return slugs;
}

const DAILY_KEY = "ryd.dailyTestChallenge.v1";

type StoredDaily = {
  userId: string;
  testId: number;
  completedOn: string | null;
};

export type DailyPick = {
  challenge: Challenge | null;
  completedToday: boolean;
};

function localDay(date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function readStored(userId: string): StoredDaily | null {
  try {
    const raw = localStorage.getItem(DAILY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredDaily;
    if (!parsed || parsed.userId !== userId || !Number.isFinite(Number(parsed.testId))) return null;
    return { userId, testId: Number(parsed.testId), completedOn: parsed.completedOn || null };
  } catch {
    return null;
  }
}

function writeStored(value: StoredDaily) {
  const current = readStored(value.userId);
  if (current && current.testId === value.testId && current.completedOn === value.completedOn) return;
  localStorage.setItem(DAILY_KEY, JSON.stringify(value));
}

export function markDailyChallengeTaken(userId: string, testId: number) {
  writeStored({ userId, testId, completedOn: localDay() });
}

/**
 * Unfinished tests from the course they are on, then the rest of their learning path.
 */
export function listDailyCandidates(
  tests: LearnerTestCard[],
  learningPaths: ApiLearningPath[],
  dashboardPaths: DashboardPath[],
  resume: DashboardResume[],
  activePathId: number | null,
): Challenge[] {
  const titles = new Map<string, string>();
  for (const item of resume) titles.set(item.slug, item.title);

  const active = dashboardPaths.find((path) => path.id === activePathId) ?? dashboardPaths[0] ?? null;
  const taking: string[] = [];
  const addTaking = (slug: string | null | undefined) => {
    if (slug && !taking.includes(slug)) taking.push(slug);
  };
  addTaking(active?.nextCourse?.slug);
  for (const item of resume) addTaking(item.slug);

  const relevantIds = new Set(
    dashboardPaths.filter((path) => path.started || path.finished || path.id === active?.id).map((path) => path.id),
  );
  const pathSlugs: string[] = [];
  const pathName = new Map<string, string>();
  for (const path of learningPaths) {
    if (relevantIds.size && !relevantIds.has(path.id)) continue;
    for (const slug of pathCourseSlugs(path)) {
      if (!pathSlugs.includes(slug)) pathSlugs.push(slug);
      pathName.set(slug, path.title);
      if (path.id === active?.id) titles.set(slug, titles.get(slug) || path.title);
    }
  }

  const out: Challenge[] = [];
  const seen = new Set<number>();
  const pushSlug = (slug: string, source: string) => {
    const matches = tests.filter((test) => test.courseSlug === slug && unfinished(test)).sort(byOrder);
    for (const test of matches) {
      if (seen.has(test.id)) continue;
      seen.add(test.id);
      out.push({
        test,
        courseTitle: test.courseTitle || titles.get(slug) || "Your course",
        source,
      });
    }
  };

  for (const slug of taking) pushSlug(slug, "From the course you're taking");
  for (const slug of pathSlugs) {
    if (taking.includes(slug)) continue;
    pushSlug(slug, pathName.get(slug) ? `From ${pathName.get(slug)}` : "From your learning path");
  }
  return out;
}

/** First unfinished test on the course they are on, then the rest of the path. */
export function pickDailyChallenge(
  tests: LearnerTestCard[],
  learningPaths: ApiLearningPath[],
  dashboardPaths: DashboardPath[],
  resume: DashboardResume[],
  activePathId: number | null,
): Challenge | null {
  return listDailyCandidates(tests, learningPaths, dashboardPaths, resume, activePathId)[0] ?? null;
}

function challengeFor(test: LearnerTestCard, candidates: Challenge[]): Challenge {
  return (
    candidates.find((item) => item.test.id === test.id) ?? {
      test,
      courseTitle: test.courseTitle || "Your course",
      source: "Today's challenge",
    }
  );
}

/**
 * One test a day. A test that was not submitted stays assigned on the next day.
 * After it is submitted, the next test waits until the following day.
 */
export function resolveDailyChallenge(
  tests: LearnerTestCard[],
  learningPaths: ApiLearningPath[],
  dashboardPaths: DashboardPath[],
  resume: DashboardResume[],
  activePathId: number | null,
  userId: string,
  today = localDay(),
): DailyPick {
  const candidates = listDailyCandidates(tests, learningPaths, dashboardPaths, resume, activePathId);
  const byId = new Map(tests.map((test) => [test.id, test]));
  const stored = readStored(userId);

  const pin = (test: LearnerTestCard, completedOn: string | null, completedToday: boolean): DailyPick => {
    writeStored({ userId, testId: test.id, completedOn });
    const fresh = byId.get(test.id) ?? test;
    return { challenge: challengeFor(fresh, candidates), completedToday };
  };

  if (stored) {
    const pinned = byId.get(stored.testId);
    if (pinned && stored.completedOn === today) return pin(pinned, today, true);
    if (pinned && !stored.completedOn) {
      const blocked = pinned.attemptsLeft === 0 && !pinned.openAttemptId;
      const passedElsewhere = Boolean(pinned.best?.passed) && !pinned.openAttemptId;
      if (!blocked && !passedElsewhere) return pin(pinned, null, false);
    }
    if (!stored.completedOn || stored.completedOn < today) {
      const next = candidates.find((item) => item.test.id !== stored.testId) ?? candidates[0] ?? null;
      if (next) return pin(next.test, null, false);
      return { challenge: null, completedToday: false };
    }
    if (stored.completedOn === today) return { challenge: null, completedToday: true };
  }

  const first = candidates[0] ?? null;
  if (!first) return { challenge: null, completedToday: false };
  return pin(first.test, null, false);
}

export function DailyTestChallenge({
  paths,
  resume,
  activePathId,
}: {
  paths: DashboardPath[];
  resume: DashboardResume[];
  activePathId: number | null;
}) {
  const navigate = useNavigate();
  const userId = String(useAuthStore((state) => state.user?.id ?? state.user?.email ?? "learner"));
  const [daily, setDaily] = useState<DailyPick | undefined>(undefined);
  const [session, setSession] = useState<
    | null
    | { status: "starting" }
    | { status: "attempt"; attemptId: number }
    | { status: "result"; attemptId: number }
    | { status: "error"; message: string }
  >(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchVisibleTests(), fetchVisibleLearningPaths()])
      .then(([tests, pathRes]) => {
        if (cancelled) return;
        const learningPaths = Array.isArray(pathRes.data) ? pathRes.data : [];
        const cards = Array.isArray(tests) ? tests : [];
        setDaily(resolveDailyChallenge(cards, learningPaths, paths, resume, activePathId, userId));
      })
      .catch(() => {
        if (!cancelled) setDaily({ challenge: null, completedToday: false });
      });
    return () => {
      cancelled = true;
    };
  }, [paths, resume, activePathId, userId]);

  const challenge = daily?.challenge;
  const completedToday = daily?.completedToday ?? false;

  const open = async () => {
    if (!challenge || completedToday) return;
    setSession({ status: "starting" });
    try {
      const { attemptId } = await startAttempt(challenge.test.id);
      setDaily((current) =>
        current?.challenge
          ? {
              ...current,
              challenge: {
                ...current.challenge,
                test: { ...current.challenge.test, openAttemptId: attemptId },
              },
            }
          : current,
      );
      setSession({ status: "attempt", attemptId });
    } catch (error) {
      setSession({ status: "error", message: apiErrorMessage(error, "Could not start the test.") });
    }
  };

  const closeSession = () => setSession(null);

  const onSubmitted = (attemptId: string) => {
    if (!challenge) return;
    markDailyChallengeTaken(userId, challenge.test.id);
    setDaily((current) => (current ? { ...current, completedToday: true } : current));
    setSession({ status: "result", attemptId: Number(attemptId) });
  };

  const shell = "relative flex h-full flex-col gap-2.5 overflow-hidden rounded-[22px] border border-[#eadcf4] bg-[linear-gradient(145deg,#fff_4%,#fff7ff_100%)] p-4 shadow-[0_12px_30px_rgba(99,26,138,0.10)]";

  if (challenge === undefined) {
    return (
      <section className={shell}>
        <h2 className="font-solway text-[22px] leading-[1.18] text-[#201b48]">Daily test challenge</h2>
        <p className="text-[13.5px] text-[#6f6a8b]">Picking today’s challenge…</p>
      </section>
    );
  }

  if (!challenge) {
    return (
      <section className={shell}>
        <span className="pointer-events-none absolute -right-20 -top-24 size-[230px] rounded-full bg-[radial-gradient(circle,rgba(223,45,169,0.10),transparent_70%)]" aria-hidden />
        <div className="relative z-[1] flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 items-start gap-[13px]">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[linear-gradient(135deg,#f9e0ff,#eae5ff)] text-lg shadow-[inset_0_0_0_1px_#f0d8fb]" aria-hidden>
              ▮
            </span>
            <div className="min-w-0">
              <h2 className="font-solway text-lg leading-tight text-[#201b48]">Daily test challenge</h2>
              <p className="mt-0.5 text-[13px] leading-snug text-[#6f6a8b]">
                Start a course on your learning path and today’s challenge will come from that course.
              </p>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate(PRIVATE_PATHS.TESTS)}
          className="relative z-[1] mt-auto inline-flex items-center justify-center gap-2 rounded-full bg-[linear-gradient(100deg,#8c16a6,#651183)] px-4 py-2.5 text-sm font-bold text-white"
        >
          Browse tests
          <ArrowRight className="size-4" />
        </button>
      </section>
    );
  }

  const { test } = challenge;
  const action = completedToday
    ? "Done for today"
    : test.openAttemptId
      ? "Resume challenge"
      : "Start challenge";
  const score = test.best ? Math.round(test.best.percent) : null;

  const detail = [test.timeLimitMinutes ? `${test.timeLimitMinutes} min` : null, test.level]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
    <section aria-labelledby="challengeTitle" className={shell}>
      <span className="pointer-events-none absolute -right-20 -top-24 size-[230px] rounded-full bg-[radial-gradient(circle,rgba(223,45,169,0.10),transparent_70%)]" aria-hidden />
      <div className="relative z-[1] flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-start gap-[13px]">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[linear-gradient(135deg,#f9e0ff,#eae5ff)] text-lg shadow-[inset_0_0_0_1px_#f0d8fb]" aria-hidden>
            ▮
          </span>
          <div className="min-w-0">
            <h2 id="challengeTitle" className="font-solway text-lg leading-tight text-[#201b48]">
              Daily test challenge
            </h2>
            <p className="mt-0.5 text-[13px] leading-snug text-[#6f6a8b]">
              {completedToday
                ? "You've taken today's challenge. A new one unlocks tomorrow."
                : challenge.source}
            </p>
          </div>
        </div>
        <div className="shrink-0 text-[32px] leading-none" aria-hidden>
          🏆
        </div>
      </div>

      <div className="relative z-[1] flex items-center gap-2.5 rounded-2xl bg-[linear-gradient(100deg,#f8d9f6,#f5e5fb)] px-3.5 py-2.5">
        <strong className="font-solway text-[28px] font-bold leading-none tracking-[-1px] text-[#a41c9c]">
          {score != null ? `${score}%` : test.questionCount}
        </strong>
        <span className="text-[11px] font-extrabold tracking-[0.4px] text-[#c02ba5]">
          {score != null ? "LAST SCORE" : "QUESTIONS"}
        </span>
      </div>

      <div className="relative z-[1]">
        <p className="truncate text-[11px] font-extrabold uppercase tracking-[0.45px] text-[#c02ba5]">{challenge.courseTitle}</p>
        <h3 className="mt-1 font-solway text-base font-bold leading-snug text-[#201b48]">{shortTestTitle(test.title)}</h3>
        {detail ? (
          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[#6f6a8b]">
            <Clock className="size-3.5" aria-hidden />
            {detail}
          </p>
        ) : null}
      </div>

      <button
        type="button"
        onClick={() => void open()}
        disabled={completedToday}
        className="relative z-[1] mt-auto inline-flex items-center justify-center gap-2 rounded-full bg-[linear-gradient(100deg,#8c16a6,#651183)] px-4 py-2.5 text-sm font-bold text-white transition hover:brightness-110 disabled:cursor-default disabled:opacity-60"
      >
        {action}
        {completedToday ? null : <ArrowRight className="size-4" />}
      </button>
    </section>
    <Dialog open={session != null} onOpenChange={(next) => { if (!next) closeSession(); }}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-[28px] p-4 sm:max-w-3xl">
        <DialogTitle className="sr-only">Daily test challenge</DialogTitle>
        <DialogDescription className="sr-only">Take today's challenge without leaving the homepage.</DialogDescription>
        {session?.status === "starting" ? (
          <div className="flex h-64 items-center justify-center text-primary">
            <Loader2 className="size-6 animate-spin" aria-label="Starting test" />
          </div>
        ) : null}
        {session?.status === "error" ? (
          <div className="px-2 py-8 text-center">
            <p className="text-sm text-[#132050]">{session.message}</p>
            <button type="button" onClick={closeSession} className="mt-4 rounded-full bg-primary px-4 py-2 text-sm font-bold text-white">
              Close
            </button>
          </div>
        ) : null}
        {session?.status === "attempt" ? (
          <TestAttemptPage
            key={session.attemptId}
            testId={String(test.id)}
            attemptId={String(session.attemptId)}
            embedded
            onExit={closeSession}
            onSubmitted={onSubmitted}
          />
        ) : null}
        {session?.status === "result" ? <DailyResult attemptId={session.attemptId} onClose={closeSession} /> : null}
      </DialogContent>
    </Dialog>
    </>
  );
}

function DailyResult({ attemptId, onClose }: { attemptId: number; onClose: () => void }) {
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchResult(attemptId)
      .then((data) => {
        if (!cancelled) setResult(data);
      })
      .catch((err) => {
        if (!cancelled) setError(apiErrorMessage(err, "Could not load your result."));
      });
    return () => {
      cancelled = true;
    };
  }, [attemptId]);

  if (error) {
    return (
      <div className="px-2 py-8 text-center">
        <p className="text-sm text-[#132050]">{error}</p>
        <button type="button" onClick={onClose} className="mt-4 rounded-full bg-primary px-4 py-2 text-sm font-bold text-white">
          Close
        </button>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="flex h-64 items-center justify-center text-primary">
        <Loader2 className="size-6 animate-spin" aria-label="Loading result" />
      </div>
    );
  }

  const percent = Math.round(result.percent ?? 0);
  return (
    <div className="flex flex-col items-center gap-3 px-2 py-6 text-center">
      <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-[#c02ba5]">Today's challenge</p>
      <p className="font-solway text-4xl font-extrabold text-[#201b48]">{percent}%</p>
      <p className="text-sm text-[#4B4458]">
        {result.passed ? "Passed" : "Not passed yet"} · pass mark {result.test.passMark}%
      </p>
      <p className="max-w-sm text-sm text-[#6f6a8b]">That's the one challenge for today. Come back tomorrow for the next one.</p>
      <button type="button" onClick={onClose} className="mt-2 rounded-full bg-[linear-gradient(100deg,#8c16a6,#651183)] px-5 py-2.5 text-sm font-bold text-white">
        Back to home
      </button>
    </div>
  );
}

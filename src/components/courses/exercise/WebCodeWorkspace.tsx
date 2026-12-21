import { useEffect, useRef, useState } from "react";
import { Loader2, Lock, Maximize2, Minimize2, Play, RotateCcw, Send } from "lucide-react";
import Split from "react-split";
import { MonacoEditorLazy } from "./MonacoEditorLazy";
import WebPreviewPane, { type PreviewCheckResult, type PreviewLog } from "./WebPreviewPane";
import { ConsoleLines } from "./ConsoleLines";
import { AnswerReviewActions, type AnswerReviewControls } from "./AnswerReviewActions";
import { ToolbarNotice } from "./ToolbarNotice";
import type { WebCodeSources, WebEditorTab } from "@/utils/webCodeWorkspace";
import { PREVIEW_TIME_LIMIT_MESSAGE, type PageCheck } from "@/utils/webPreviewBridge";

interface WebCodeWorkspaceProps {
  sources: WebCodeSources;
  onSourcesChange: (sources: WebCodeSources) => void;
  onTestCode: () => void;
  onTryOut?: () => void;
  onToggleFullscreen: () => void;
  isFullscreen: boolean;
  canTest: boolean;
  canSubmit?: boolean;
  isRunning?: boolean;
  results: string[];
  previewRefreshKey?: number;
  initialTab?: WebEditorTab;
  /** Stack preview/console vertically below md (phone / small tablet). */
  compactMobile?: boolean;
  lockedTabs?: WebEditorTab[];
  livePreview?: boolean;
  stdin?: string;
  mocks?: Record<string, unknown>;
  checks?: PageCheck[];
  onChecks?: (results: PreviewCheckResult[]) => void;
  onReset?: () => void;
  /** After the last wrong try: "View correct answer" and "Continue" replace Run and Submit. */
  answerReview?: AnswerReviewControls | null;
  /** Tooltip on Submit while it is disabled. */
  submitDisabledReason?: string;
  /** A short line under the toolbar, e.g. why Submit is waiting. */
  toolbarNotice?: string | null;
  /** Maths-only: hide editor/console and show the page preview alone. */
  outputOnly?: boolean;
  /**
   * Kids Friendly Activities: editor above a preview that fits without
   * scrolling. No console; the latest error or result shows in one line.
   */
  kidsActivity?: boolean;
}

/** Last line worth showing a child: a page error first, else the latest result. */
function kidsMessageFor(previewError: string | null, results: string[]) {
  if (previewError) return { text: previewError, tone: "error" as const };
  const last = [...results].reverse().find((line) => line.trim());
  if (!last) return null;
  const tone = /^\s*(✗|❌|⚠️)/.test(last) ? ("error" as const) : ("info" as const);
  return { text: last, tone };
}

function KidsMessage({ text, tone }: { text: string; tone: "error" | "info" }) {
  return (
    <p
      role="status"
      title={text}
      className={`shrink-0 truncate border-b px-3 py-1.5 text-sm font-medium ${
        tone === "error"
          ? "border-red-100 bg-red-50 text-red-700"
          : "border-primary/10 bg-primary/5 text-gray-700"
      }`}
    >
      {text}
    </p>
  );
}

const TAB_CONFIG: Array<{ id: WebEditorTab; label: string; monaco: string }> = [
  { id: "html", label: "HTML", monaco: "html" },
  { id: "css", label: "CSS", monaco: "css" },
  { id: "javascript", label: "JavaScript", monaco: "javascript" },
];

function useMinWidthMd() {
  const [matches, setMatches] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(min-width: 768px)").matches
      : true,
  );

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const onChange = () => setMatches(mq.matches);
    mq.addEventListener("change", onChange);
    onChange();
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return matches;
}

export default function WebCodeWorkspace({
  sources,
  onSourcesChange,
  onTestCode,
  onTryOut,
  onToggleFullscreen,
  isFullscreen,
  canTest,
  canSubmit = true,
  isRunning = false,
  results,
  previewRefreshKey = 0,
  initialTab = "html",
  compactMobile = false,
  lockedTabs = [],
  livePreview = true,
  stdin,
  mocks,
  checks,
  onChecks,
  onReset,
  answerReview = null,
  submitDisabledReason,
  toolbarNotice = null,
  outputOnly = false,
  kidsActivity = false,
}: WebCodeWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<WebEditorTab>(initialTab);
  const [previewLines, setPreviewLines] = useState<string[]>([]);
  /** Latest error from the page (kids layout has no console to show it in). */
  const [previewError, setPreviewError] = useState<string | null>(null);
  const activeTabRef = useRef(activeTab);
  const sourcesRef = useRef(sources);
  const isMdUp = useMinWidthMd();
  const stackPreview = compactMobile && !isMdUp;
  const twoButtonMode = typeof onTryOut === "function";
  const testDisabled = !canTest || isRunning;
  const submitDisabled = !canSubmit || isRunning;
  const locked = new Set(lockedTabs);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    sourcesRef.current = sources;
  }, [sources]);

  useEffect(() => {
    setPreviewLines([]);
    setPreviewError(null);
  }, [previewRefreshKey]);

  const updatePane = (tab: WebEditorTab, value: string) => {
    if (locked.has(tab)) return;
    onSourcesChange({ ...sourcesRef.current, [tab]: value });
  };

  /**
   * Monaco reuses one model when only `value`/`language` change. On tab switch it
   * can fire onChange with the previous pane's text (e.g. JS) after `activeTab`
   * already moved to HTML/CSS — which overwrote those starters. Remount per tab
   * (`key` + `path`) and ignore any change that is not for the visible tab.
   */
  const handleEditorChange = (value: string | undefined) => {
    const tab = activeTabRef.current;
    updatePane(tab, value ?? "");
  };

  const activeConfig =
    TAB_CONFIG.find((tab) => tab.id === activeTab) ?? TAB_CONFIG[0];

  const consoleLines = [...previewLines, ...results];
  const consolePane = (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-md border border-gray-200 bg-gray-950 text-white">
      <div className="shrink-0 border-b border-gray-800 bg-gray-900 px-3 py-2">
        <h3 className="text-sm font-medium text-gray-200">Console</h3>
      </div>
      <div className="flex-1 overflow-auto p-3 font-mono text-sm">
        {consoleLines.length > 0 ? (
          <ConsoleLines lines={consoleLines} />
        ) : (
          <p className="text-gray-500">
            Test results and validation messages appear here.
          </p>
        )}
      </div>
    </div>
  );

  const previewPane = (
    <WebPreviewPane
      html={sources.html}
      css={sources.css}
      javascript={sources.javascript}
      refreshKey={previewRefreshKey}
      livePreview={livePreview}
      stdin={stdin}
      mocks={mocks}
      checks={checks}
      onLog={(entry: PreviewLog) => {
        const text = entry.line ? `${entry.message} (line ${entry.line})` : entry.message;
        setPreviewLines((prev) => [...prev, text]);
        if (entry.level === "error") setPreviewError(text);
      }}
      onChecks={onChecks}
      onHang={() => {
        setPreviewLines([PREVIEW_TIME_LIMIT_MESSAGE]);
        // A real error (e.g. a misspelt command) tells a child more than the time limit.
        setPreviewError((current) => current ?? PREVIEW_TIME_LIMIT_MESSAGE);
      }}
      onReload={() => {
        setPreviewLines([]);
        setPreviewError(null);
      }}
      fitToPane={kidsActivity}
    />
  );
  const kidsMessage = kidsActivity ? kidsMessageFor(previewError, results) : null;

  if (outputOnly) {
    return (
      <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-primary/15 bg-white">
        <div className="min-h-56 flex-1 overflow-hidden sm:min-h-72">
          {previewPane}
        </div>
      </div>
    );
  }

  return (
    <div
      className={
        isFullscreen
          ? "fixed inset-0 z-9999 flex min-h-0 flex-col overflow-hidden border-0 bg-white"
          : "flex h-full min-h-0 flex-col overflow-hidden rounded-md border border-gray-200"
      }
    >
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b bg-gray-50 px-2 py-2 sm:px-3">
        <div className="flex min-w-0 items-center gap-1 overflow-x-auto">
          {TAB_CONFIG.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors sm:px-3 sm:text-sm ${
                activeTab === tab.id
                  ? "bg-primary text-white shadow-sm"
                  : "text-gray-600 hover:bg-gray-200"
              }`}
            >
              <span className="inline-flex items-center gap-1">
                {locked.has(tab.id) ? <Lock size={12} /> : null}
                {tab.label}
              </span>
            </button>
          ))}
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 sm:gap-2">
          {onReset && !answerReview ? (
            <button
              type="button"
              onClick={onReset}
              disabled={isRunning}
              title="Reset to starter code"
              aria-label="Reset to starter code"
              className="flex h-8 items-center gap-1.5 rounded border border-gray-300 bg-white px-2 text-xs text-gray-600 hover:bg-gray-100 disabled:opacity-50"
            >
              <RotateCcw size={14} />
              <span className="hidden sm:inline">Reset</span>
            </button>
          ) : null}
          {answerReview ? (
            <AnswerReviewActions controls={answerReview} compact={!isMdUp} />
          ) : twoButtonMode ? (
            <>
              <button
                type="button"
                onClick={onTryOut}
                disabled={testDisabled}
                className={`flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs text-white sm:gap-2 sm:px-3 sm:text-sm ${
                  testDisabled
                    ? "cursor-not-allowed bg-gray-500"
                    : "bg-gray-600 hover:bg-gray-700"
                }`}
              >
                {isRunning ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Play size={14} />
                )}
                <span className="hidden min-[400px]:inline">
                  {isRunning ? "Running..." : "Run"}
                </span>
                <span className="min-[400px]:hidden">
                  {isRunning ? "…" : "Run"}
                </span>
              </button>
              <button
                type="button"
                onClick={onTestCode}
                disabled={submitDisabled}
                title={submitDisabled ? submitDisabledReason : "Submit your answer"}
                className={`flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs text-white sm:gap-2 sm:px-3 sm:text-sm ${
                  submitDisabled
                    ? "cursor-not-allowed bg-gray-500"
                    : "bg-primary hover:bg-primary/80"
                }`}
              >
                {isRunning ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Send size={14} />
                )}
                <span className="hidden min-[400px]:inline">
                  {isRunning ? "Running..." : "Submit"}
                </span>
                <span className="min-[400px]:hidden">
                  {isRunning ? "…" : "Submit"}
                </span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onTestCode}
              disabled={testDisabled}
              className={`flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs text-white sm:gap-2 sm:px-3 sm:text-sm ${
                testDisabled
                  ? "cursor-not-allowed bg-gray-500"
                  : "bg-primary hover:bg-primary/80"
              }`}
            >
              {isRunning ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Play size={14} />
              )}
              {isRunning ? "Running..." : "Run"}
            </button>
          )}
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="rounded p-1 hover:bg-gray-200"
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          >
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        </div>
      </div>
      {toolbarNotice ? <ToolbarNotice text={toolbarNotice} /> : null}
      {kidsMessage ? <KidsMessage text={kidsMessage.text} tone={kidsMessage.tone} /> : null}

      {kidsActivity ? (
        <Split
          direction="vertical"
          className="flex min-h-0 w-full flex-1 flex-col"
          sizes={isMdUp ? [42, 58] : [36, 64]}
          minSize={[100, 140]}
          gutterSize={8}
        >
          <div className="min-h-0 overflow-hidden">
            <MonacoEditorLazy
              key={activeTab}
              path={`inmemory://ryd-web/${activeTab}`}
              language={activeConfig.monaco}
              value={sources[activeTab]}
              onChange={handleEditorChange}
              height="100%"
              options={{ readOnly: locked.has(activeTab) }}
            />
          </div>
          <div className="min-h-0 overflow-hidden">{previewPane}</div>
        </Split>
      ) : (
      <Split
        direction="vertical"
        className="flex min-h-0 w-full flex-1 flex-col"
        sizes={stackPreview ? [64, 36] : [42, 58]}
        minSize={stackPreview ? [160, 72] : 100}
        gutterSize={8}
      >
        <div className="min-h-0 overflow-hidden">
          <MonacoEditorLazy
            key={activeTab}
            path={`inmemory://ryd-web/${activeTab}`}
            language={activeConfig.monaco}
            value={sources[activeTab]}
            onChange={handleEditorChange}
            height="100%"
            options={{ readOnly: locked.has(activeTab) }}
          />
        </div>

        {stackPreview ? (
          <Split
            direction="vertical"
            className="flex h-full min-h-0 w-full flex-col"
            sizes={[78, 22]}
            minSize={[100, 56]}
            gutterSize={6}
          >
            <div className="min-h-0 overflow-hidden">{previewPane}</div>
            <div className="min-h-0 overflow-hidden">{consolePane}</div>
          </Split>
        ) : (
          <Split
            direction="horizontal"
            className="flex h-full min-h-0 w-full"
            sizes={[62, 38]}
            minSize={120}
            gutterSize={8}
          >
            {previewPane}
            {consolePane}
          </Split>
        )}
      </Split>
      )}
    </div>
  );
}

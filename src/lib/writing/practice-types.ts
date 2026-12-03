import type {
  AssignmentPromptConfig,
  AssignmentStatus,
  SubmissionPracticeState,
  SubmissionStatus,
  SubmissionTelemetry,
} from '@/db/schema';
import type { RubricCode } from '@/lib/grading/rubrics-catalog';

export type WritingPracticeModeId =
  | 'sentence'
  | 'vstep_task1'
  | 'paragraph'
  | 'essay'
  | 'life_pre_hp';

export type PracticeStepKind = 'planning' | 'drafting' | 'review';

export interface PracticeStepConfig {
  id: string;
  order: number;
  kind: PracticeStepKind;
  durationSec: number;
  titleVi: string;
  titleEn: string;
  goalVi: string;
  goalEn: string;
  tipsVi: readonly string[];
  tipsEn: readonly string[];
  starterFrameEn?: string;
  placeholderEn?: string;
}

export interface WritingPracticeModeConfig {
  id: WritingPracticeModeId;
  rubricCode: RubricCode;
  defaultCourseSlug: string;
  titleVi: string;
  titleEn: string;
  subtitleVi: string;
  subtitleEn: string;
  defaultTimeLimitSec: number;
  recommendedMinWords: number;
  recommendedMaxWords: number;
  supportsTitle: boolean;
  defaultPrompt: string;
  defaultInstructionsVi: string;
  defaultInstructionsEn: string;
  steps: readonly PracticeStepConfig[];
}

export interface CanonicalPracticeAssignmentTemplate {
  id: string;
  modeId: WritingPracticeModeId;
  courseSlug: string;
  rubricCode: RubricCode;
  moduleType: WritingPracticeModeId;
  title: string;
  promptConfig: AssignmentPromptConfig;
  timeLimitSec: number;
  allowRevision: boolean;
  maxAttempts: number;
  strictMode: boolean;
  blockPaste: boolean;
  status: 'open';
}

export interface PracticeHubAssignmentItem {
  assignmentId: string;
  classId: string;
  classCode: string;
  className: string;
  courseSlug: string;
  modeId: WritingPracticeModeId;
  moduleType: string;
  title: string;
  rubricTitle: string;
  timeLimitSec: number;
  stepCount: number;
  strictMode: boolean;
  blockPaste: boolean;
  allowRevision: boolean;
  maxAttempts: number;
  draftInProgress: boolean;
  draftUpdatedAt: string | null;
  submittedCount: number;
  latestSubmissionId: string | null;
  latestStatus: SubmissionStatus | null;
  latestIsReleased: boolean;
  latestAttemptNo: number;
  canStartNewAttempt: boolean;
}

export interface PracticeHubModeItem {
  assignmentId: string;
  modeId: WritingPracticeModeId;
  titleVi: string;
  titleEn: string;
  subtitleVi: string;
  subtitleEn: string;
  timeLimitSec: number;
  stepCount: number;
  recommendedMinWords: number;
  recommendedMaxWords: number;
  maxAttempts: number;
  draftInProgress: boolean;
  draftUpdatedAt: string | null;
  submittedCount: number;
  latestSubmissionId: string | null;
  latestAttemptNo: number;
  canStartNewAttempt: boolean;
}

export interface PracticeHubData {
  classAssignments: PracticeHubAssignmentItem[];
  selfPracticeModes: PracticeHubModeItem[];
}

export interface PracticeDraftSnapshot {
  submissionId: string;
  attemptNo: number;
  text: string;
  title: string;
  sections: Record<string, string>;
  practiceState: SubmissionPracticeState;
  wordCount: number;
  durationSec: number;
  telemetry: SubmissionTelemetry;
  isFlagged: boolean;
  updatedAt: string;
}

export interface PracticeSubmittedSnapshot {
  submissionId: string;
  attemptNo: number;
  status: SubmissionStatus;
  wordCount: number;
  durationSec: number;
  submittedAt: string | null;
  isReleased: boolean;
}

export type PracticeWorkspaceState =
  | 'ready'
  | 'submitted_locked'
  | 'pending_review'
  | 'closed';

export interface PracticeWorkspaceAssignmentInfo {
  id: string;
  title: string;
  courseId: string;
  courseSlug: string;
  classId: string | null;
  classCode: string | null;
  className: string | null;
  rubricId: string;
  rubricCode: string;
  rubricTitle: string;
  moduleType: string;
  modeId: WritingPracticeModeId;
  promptConfig: AssignmentPromptConfig;
  timeLimitSec: number;
  allowRevision: boolean;
  maxAttempts: number;
  strictMode: boolean;
  blockPaste: boolean;
  status: AssignmentStatus;
}

export interface PracticeWorkspaceData {
  state: PracticeWorkspaceState;
  viewerId: string;
  readOnlyPreview?: boolean;
  assignment: PracticeWorkspaceAssignmentInfo;
  modeConfig: WritingPracticeModeConfig;
  effectiveSteps: PracticeStepConfig[];
  attemptNo: number;
  draft: PracticeDraftSnapshot | null;
  latestSubmitted: PracticeSubmittedSnapshot | null;
}

export interface SavePracticeDraftResultData {
  submissionId: string;
  attemptNo: number;
  wordCount: number;
  durationSec: number;
  isFlagged: boolean;
  telemetry: SubmissionTelemetry;
  savedAt: string;
}

export interface SubmitPracticeResultData {
  submissionId: string;
  assignmentId: string;
  classId: string | null;
  attemptNo: number;
  wordCount: number;
  durationSec: number;
  isFlagged: boolean;
  telemetry: SubmissionTelemetry;
  status: 'submitted';
  submittedAt: string;
  autoSubmitted: boolean;
}

export interface InterviewSectionPlan {
  index: number;
  name: string;
  planned_questions: number;
  state?: string;
  focus: string;
}

export interface InterviewProgress {
  interview_id: number;
  status: string;
  progress_percent: number;
  current_section_index: number;
  current_section_name: string;
  total_sections: number;
  sections: InterviewSectionPlan[];
  core_questions_asked: number;
  total_core_questions: number;
  elapsed_seconds: number;
  remaining_seconds: number;
  focus_interruptions: number;
}

export interface AIInterviewItem {
  id: number;
  candidate_name: string;
  candidate_email?: string | null;
  interview_type: string;
  target_role: string;
  years_experience: number;
  current_designation: string;
  primary_skills: string[];
  secondary_skills: string[];
  preferred_language: string;
  difficulty: string;
  duration_minutes: number;
  focus_mode: "practice" | "strict";
  status: string;
  resume_filename?: string | null;
  has_resume: boolean;
  job_description: string;
  extracted_resume: Record<string, any>;
  interview_plan: { total_core_questions?: number; sections?: InterviewSectionPlan[] };
  progress: InterviewProgress;
  focus_interruptions: number;
  overall_score: number | null;
  has_report: boolean;
  created_at: string | null;
}

export const INTERVIEW_TYPES = [
  "Technical Interview",
  "HR Interview",
  "Behavioral Interview",
  "Full Stack Interview",
  "Frontend Interview",
  "Backend Interview",
  "DevOps Interview",
  "AI/ML Interview",
  "System Design Interview",
  "Client Communication Interview",
  "Custom Role Interview",
] as const;

export const ROLE_SUGGESTIONS = [
  "Full Stack Developer",
  "Frontend Developer (React / Next.js)",
  "Backend Developer (Python / FastAPI / Node.js)",
  "DevOps / Cloud Engineer",
  "AI / ML Engineer",
  "Software Engineer",
  "Senior Software Engineer",
  "System Architect",
  "Engineering Manager",
  "Solutions Architect",
];

// Holds active screen-share stream across Next.js client route navigation (device-check -> session)
class InterviewMediaBridge {
  verifiedStream: MediaStream | null = null;
  playbackContext: AudioContext | null = null;
  screenStream: MediaStream | null = null;
  selectedMicId = "default";
  selectedSpeakerId = "default";
  selectedCameraId = "default";
  cameraEnabled = false;

  clear(): void {
    this.verifiedStream?.getTracks().forEach(track => track.stop());
    this.verifiedStream = null;
    void this.playbackContext?.close();
    this.playbackContext = null;
    if (this.screenStream) {
      this.screenStream.getTracks().forEach((t) => t.stop());
      this.screenStream = null;
    }
  }
}

export const interviewMediaBridge = new InterviewMediaBridge();

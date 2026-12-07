package com.hsk.exercise.service;

import java.util.List;
import java.util.Map;

/**
 * Port chấm nội dung & ngữ pháp theo lô bằng AI Rubric cho các câu Nói mở HSK 3 (SPEAK_PICTURE_DESC, SPEAK_OPEN_RESPONSE).
 * Chạy hoàn toàn ngoài DB transaction trong Phase 2 của quy trình nộp bài.
 */
public interface HskSpeakingAiGrader {

	Map<Long, SpeakingAiVerdict> gradeBatch(List<SpeakingGradingCandidate> candidates);

	record SpeakingGradingCandidate(
			Long questionId,
			int questionNumber,
			int hskLevel,
			String formatCode,
			String promptText,
			List<String> referenceDescriptions,
			String studentTranscript,
			double pronunciationScore
	) {}

	record SpeakingAiVerdict(
			double contentScore,
			String feedback
	) {
		public SpeakingAiVerdict {
			if (Double.isNaN(contentScore) || Double.isInfinite(contentScore)) {
				contentScore = 0.0;
			}
			contentScore = Math.max(0.0, Math.min(100.0, contentScore));
		}
	}
}

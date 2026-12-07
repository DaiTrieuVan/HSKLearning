package com.hsk.exercise.dto.hsk30;

/**
 * Phản hồi phiên âm và chấm âm học tức thì cho 1 câu Bài Nói HSK 3.0 (không lưu file audio lên server).
 */
public record Hsk30SpeakingTranscribeResponse(
		Long questionId,
		String transcript,
		double overallScore,
		double accuracyScore,
		double fluencyScore,
		double completenessScore,
		String feedbackCode,
		String feedback,
		String verificationToken
) {
}

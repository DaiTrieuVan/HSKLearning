package com.hsk.pronunciation.port;

/**
 * Kết quả chấm điểm trung gian (provider-neutral) từ dịch vụ nhận dạng giọng nói.
 *
 * @param overallScore Điểm tổng thể (thang điểm 0 - 100).
 * @param accuracyScore Điểm độ chính xác phát âm (thang điểm 0 - 100).
 * @param fluencyScore Điểm độ trôi chảy (thang điểm 0 - 100).
 * @param completenessScore Điểm độ hoàn thiện nội dung (thang điểm 0 - 100).
 * @param feedbackCode Mã phản hồi tiêu chuẩn hóa (ví dụ: EXCELLENT, GOOD, NEEDS_PRACTICE, WRONG_LANGUAGE, MISMATCH).
 * @param feedbackMessage Nhận xét bằng tiếng Việt hiển thị cho học sinh.
 * @param recognizedText Nội dung thực tế nhận dạng được từ giọng nói của học sinh (nếu có).
 */
public record PronunciationAssessmentResult(
		double overallScore,
		double accuracyScore,
		double fluencyScore,
		double completenessScore,
		String feedbackCode,
		String feedbackMessage,
		String recognizedText
) {
	public PronunciationAssessmentResult(
			double overallScore,
			double accuracyScore,
			double fluencyScore,
			double completenessScore,
			String feedbackCode,
			String feedbackMessage
	) {
		this(overallScore, accuracyScore, fluencyScore, completenessScore, feedbackCode, feedbackMessage, null);
	}
}

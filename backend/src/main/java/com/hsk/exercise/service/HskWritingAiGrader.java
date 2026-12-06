package com.hsk.exercise.service;

import java.util.List;
import java.util.Map;

/**
 * Port chấm ngữ cảnh bằng AI cho các câu hỏi Viết HSK 3.0 chưa khớp trực tiếp danh sách đáp án mẫu (Tầng 2).
 */
public interface HskWritingAiGrader {

	/**
	 * Chấm theo lô (1 lần gọi duy nhất) các câu Viết cần đánh giá ngữ cảnh.
	 * Phải an toàn (graceful degradation): nếu AI không khả dụng hoặc lỗi mạng thì trả về map rỗng thay vì ném lỗi.
	 */
	Map<Long, WritingAiVerdict> gradeBatch(List<WritingGradingCandidate> candidates);

	record WritingGradingCandidate(
			Long questionId,
			int questionNumber,
			int hskLevel,
			String formatCode,
			String content,
			String pinyin,
			List<String> referenceAnswers,
			String studentAnswer
	) {}

	record WritingAiVerdict(
			boolean accepted,
			String feedback
	) {}
}


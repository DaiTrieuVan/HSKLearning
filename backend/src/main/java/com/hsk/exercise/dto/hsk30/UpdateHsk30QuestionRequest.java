package com.hsk.exercise.dto.hsk30;

import java.math.BigDecimal;
import java.util.List;

/**
 * Payload cập nhật một câu hỏi trong Trình biên tập đề thi HSK 3.0.
 */
public record UpdateHsk30QuestionRequest(
		Long questionId,
		String content,
		String pinyin,
		String audioUrl,
		String correctKey,
		String explanation,
		BigDecimal points,
		List<UpdateHsk30OptionRequest> options,
		String correctText,
		List<String> acceptedAnswers
) {
	public UpdateHsk30QuestionRequest(
			Long questionId,
			String content,
			String pinyin,
			String audioUrl,
			String correctKey,
			String explanation,
			BigDecimal points,
			List<UpdateHsk30OptionRequest> options
	) {
		this(questionId, content, pinyin, audioUrl, correctKey, explanation, points, options, null, null);
	}
}

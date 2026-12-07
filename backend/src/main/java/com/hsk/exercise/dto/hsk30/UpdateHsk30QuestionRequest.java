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
		List<String> acceptedAnswers,
		Boolean aiFlexibleGrading,
		String imageUrl,
		Integer prepSeconds,
		Integer speakSeconds,
		Integer minChars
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
		this(questionId, content, pinyin, audioUrl, correctKey, explanation, points, options, null, null, null, null, null, null, null);
	}

	public UpdateHsk30QuestionRequest(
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
		this(questionId, content, pinyin, audioUrl, correctKey, explanation, points, options, correctText, acceptedAnswers, null, null, null, null, null);
	}

	public UpdateHsk30QuestionRequest(
			Long questionId,
			String content,
			String pinyin,
			String audioUrl,
			String correctKey,
			String explanation,
			BigDecimal points,
			List<UpdateHsk30OptionRequest> options,
			String correctText,
			List<String> acceptedAnswers,
			Boolean aiFlexibleGrading
	) {
		this(questionId, content, pinyin, audioUrl, correctKey, explanation, points, options, correctText, acceptedAnswers, aiFlexibleGrading, null, null, null, null);
	}

	public UpdateHsk30QuestionRequest(
			Long questionId,
			String content,
			String pinyin,
			String audioUrl,
			String correctKey,
			String explanation,
			BigDecimal points,
			List<UpdateHsk30OptionRequest> options,
			String correctText,
			List<String> acceptedAnswers,
			Boolean aiFlexibleGrading,
			String imageUrl,
			Integer prepSeconds,
			Integer speakSeconds
	) {
		this(questionId, content, pinyin, audioUrl, correctKey, explanation, points, options, correctText, acceptedAnswers, aiFlexibleGrading, imageUrl, prepSeconds, speakSeconds, null);
	}
}

package com.hsk.exercise.dto.hsk30;

import java.math.BigDecimal;
import java.util.List;

public record Hsk30QuestionItemDto(
		Long questionId,
		int questionNumber,
		String content,
		String audioUrl,
		String imageUrl,
		String pinyin,
		Integer prepSeconds,
		Integer speakSeconds,
		Integer minChars,
		BigDecimal points,
		List<Hsk30QuestionOptionDto> options,
		// Các trường đáp án & cấu hình chấm (chỉ trả về khi biên tập)
		String correctKey,
		Long correctOptionId,
		String correctText,
		List<String> acceptedAnswers,
		Boolean aiFlexibleGrading,
		String explanation
) {
	public Hsk30QuestionItemDto(
			Long questionId,
			int questionNumber,
			String content,
			String audioUrl,
			String imageUrl,
			String pinyin,
			Integer prepSeconds,
			Integer speakSeconds,
			BigDecimal points,
			List<Hsk30QuestionOptionDto> options,
			String correctKey,
			Long correctOptionId,
			String correctText,
			List<String> acceptedAnswers,
			Boolean aiFlexibleGrading,
			String explanation
	) {
		this(
				questionId, questionNumber, content, audioUrl, imageUrl, pinyin,
				prepSeconds, speakSeconds, null, points, options,
				correctKey, correctOptionId, correctText, acceptedAnswers, aiFlexibleGrading, explanation
		);
	}

	// Constructor ẩn đáp án dùng cho thí sinh làm bài (/take)
	public static Hsk30QuestionItemDto forTake(
			Long questionId,
			int questionNumber,
			String content,
			String audioUrl,
			String imageUrl,
			String pinyin,
			Integer prepSeconds,
			Integer speakSeconds,
			Integer minChars,
			BigDecimal points,
			List<Hsk30QuestionOptionDto> options
	) {
		return new Hsk30QuestionItemDto(
				questionId,
				questionNumber,
				content,
				audioUrl,
				imageUrl,
				pinyin,
				prepSeconds,
				speakSeconds,
				minChars,
				points,
				options,
				null,
				null,
				null,
				null,
				null,
				null
		);
	}

	public static Hsk30QuestionItemDto forTake(
			Long questionId,
			int questionNumber,
			String content,
			String audioUrl,
			String imageUrl,
			String pinyin,
			Integer prepSeconds,
			Integer speakSeconds,
			BigDecimal points,
			List<Hsk30QuestionOptionDto> options
	) {
		return forTake(questionId, questionNumber, content, audioUrl, imageUrl, pinyin, prepSeconds, speakSeconds, null, points, options);
	}

	public static Hsk30QuestionItemDto forTake(
			Long questionId,
			int questionNumber,
			String content,
			String audioUrl,
			String pinyin,
			BigDecimal points,
			List<Hsk30QuestionOptionDto> options
	) {
		return forTake(questionId, questionNumber, content, audioUrl, null, pinyin, null, null, null, points, options);
	}
}

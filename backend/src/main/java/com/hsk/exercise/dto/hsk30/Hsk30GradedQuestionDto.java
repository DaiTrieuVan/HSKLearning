package com.hsk.exercise.dto.hsk30;

import java.math.BigDecimal;
import java.util.List;

public record Hsk30GradedQuestionDto(
		Long questionId,
		int questionNumber,
		String content,
		String audioUrl,
		String imageUrl,
		String pinyin,
		String selectedKey,
		String correctKey,
		Long selectedOptionId,
		Long correctOptionId,
		String textAnswer,
		String correctText,
		List<String> acceptedAnswers,
		String gradedBy,
		String aiFeedback,
		Double pronunciationScore,
		Double accuracyScore,
		Double fluencyScore,
		Double completenessScore,
		boolean correct,
		BigDecimal earnedPoints,
		BigDecimal maxPoints,
		String explanation
) {
}

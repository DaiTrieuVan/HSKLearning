package com.hsk.exercise.dto.hsk30;

public record Hsk30StudentAnswerDto(
		Long questionId,
		Long selectedOptionId,
		String selectedKey,
		String textAnswer
) {
	public Hsk30StudentAnswerDto(Long questionId, Long selectedOptionId, String selectedKey) {
		this(questionId, selectedOptionId, selectedKey, null);
	}
}

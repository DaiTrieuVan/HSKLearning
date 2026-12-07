package com.hsk.exercise.dto.hsk30;

public record Hsk30StudentAnswerDto(
		Long questionId,
		Long selectedOptionId,
		String selectedKey,
		String textAnswer,
		String speakingTranscript,
		Double speakingPronunciationScore,
		Double speakingAccuracyScore,
		Double speakingFluencyScore,
		Double speakingCompletenessScore,
		String speakingFeedback,
		String speakingVerificationToken
) {
	public Hsk30StudentAnswerDto(Long questionId, Long selectedOptionId, String selectedKey) {
		this(questionId, selectedOptionId, selectedKey, null, null, null, null, null, null, null, null);
	}

	public Hsk30StudentAnswerDto(Long questionId, Long selectedOptionId, String selectedKey, String textAnswer) {
		this(questionId, selectedOptionId, selectedKey, textAnswer, null, null, null, null, null, null, null);
	}
}

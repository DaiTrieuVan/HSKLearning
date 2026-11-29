package com.hsk.assignment.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * Chi tiết kết quả của một câu hỏi sau khi nộp bài (kèm đáp án đúng và lời giải) (HTT-09-CN-003).
 */
public record DetailedQuestionResultDto(
		Long questionId,
		String type,
		String content,
		String explanation,
		BigDecimal maxPoints,
		BigDecimal pointsEarned,
		Boolean isCorrect,
		Long selectedOptionId,
		String studentTextAnswer,
		String payload,
		List<AssignmentSnapshotOptionDto> options,
		Long sectionId,
		String sectionName,
		String audioUrl,
		String imageUrl
) {
	public DetailedQuestionResultDto(
			Long questionId,
			String type,
			String content,
			String explanation,
			BigDecimal maxPoints,
			BigDecimal pointsEarned,
			Boolean isCorrect,
			Long selectedOptionId,
			String studentTextAnswer,
			String payload,
			List<AssignmentSnapshotOptionDto> options,
			Long sectionId,
			String sectionName
	) {
		this(questionId, type, content, explanation, maxPoints, pointsEarned, isCorrect, selectedOptionId, studentTextAnswer, payload, options, sectionId, sectionName, null, null);
	}

	public DetailedQuestionResultDto(
			Long questionId,
			String type,
			String content,
			String explanation,
			BigDecimal maxPoints,
			BigDecimal pointsEarned,
			Boolean isCorrect,
			Long selectedOptionId,
			String studentTextAnswer,
			String payload,
			List<AssignmentSnapshotOptionDto> options
	) {
		this(questionId, type, content, explanation, maxPoints, pointsEarned, isCorrect, selectedOptionId, studentTextAnswer, payload, options, null, null, null, null);
	}

	public DetailedQuestionResultDto(
			Long questionId,
			String type,
			String content,
			String explanation,
			BigDecimal maxPoints,
			BigDecimal pointsEarned,
			Boolean isCorrect,
			Long selectedOptionId,
			List<AssignmentSnapshotOptionDto> options
	) {
		this(questionId, type, content, explanation, maxPoints, pointsEarned, isCorrect, selectedOptionId, null, null, options, null, null, null, null);
	}
}

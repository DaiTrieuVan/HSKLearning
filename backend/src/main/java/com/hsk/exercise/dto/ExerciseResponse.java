package com.hsk.exercise.dto;

import com.hsk.exercise.domain.ExamDifficultyLevel;
import com.hsk.exercise.domain.ExerciseStatus;
import com.hsk.exercise.domain.ExerciseType;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * Phản hồi thông tin bài tập / đề thi hoàn chỉnh (HTT-05-CN-006).
 */
public record ExerciseResponse(
		Long id,
		Long ownerId,
		String title,
		String description,
		ExerciseStatus status,
		BigDecimal totalPoints,
		int questionCount,
		List<ExerciseQuestionResponse> questions,
		Instant createdAt,
		Instant updatedAt,
		ExerciseType exerciseType,
		String hskStandard,
		Integer hskLevel,
		Integer timeLimitMinutes,
		BigDecimal passingScore,
		ExamDifficultyLevel difficultyLevel
) {
	public ExerciseResponse(
			Long id,
			Long ownerId,
			String title,
			String description,
			ExerciseStatus status,
			BigDecimal totalPoints,
			int questionCount,
			List<ExerciseQuestionResponse> questions,
			Instant createdAt,
			Instant updatedAt
	) {
		this(id, ownerId, title, description, status, totalPoints, questionCount, questions,
				createdAt, updatedAt, ExerciseType.REGULAR, null, null, null, null, ExamDifficultyLevel.STANDARD);
	}

	public ExerciseResponse(
			Long id,
			Long ownerId,
			String title,
			String description,
			ExerciseStatus status,
			BigDecimal totalPoints,
			int questionCount,
			List<ExerciseQuestionResponse> questions,
			Instant createdAt,
			Instant updatedAt,
			ExerciseType exerciseType,
			String hskStandard,
			Integer hskLevel,
			Integer timeLimitMinutes,
			BigDecimal passingScore
	) {
		this(id, ownerId, title, description, status, totalPoints, questionCount, questions,
				createdAt, updatedAt, exerciseType, hskStandard, hskLevel, timeLimitMinutes, passingScore, ExamDifficultyLevel.STANDARD);
	}
}

package com.hsk.exercise.dto.hsk30;

import com.hsk.exercise.domain.ExamDifficultyLevel;
import com.hsk.exercise.domain.ExerciseStatus;
import java.math.BigDecimal;
import java.time.Instant;

public record Hsk30ExamListItemDto(
		Long id,
		String title,
		String description,
		Integer hskLevel,
		String hskStandard,
		ExamDifficultyLevel difficultyLevel,
		ExerciseStatus status,
		Long ownerId,
		Integer timeLimitMinutes,
		BigDecimal totalPoints,
		BigDecimal passingScore,
		int totalQuestions,
		Instant createdAt
) {
}

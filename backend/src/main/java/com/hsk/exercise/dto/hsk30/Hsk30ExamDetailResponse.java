package com.hsk.exercise.dto.hsk30;

import com.hsk.exercise.domain.ExerciseStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record Hsk30ExamDetailResponse(
		Long id,
		String title,
		String description,
		Integer hskLevel,
		String hskStandard,
		ExerciseStatus status,
		Long ownerId,
		Integer timeLimitMinutes,
		BigDecimal totalPoints,
		BigDecimal passingScore,
		int totalQuestions,
		List<Hsk30SectionItemDto> sections,
		Instant createdAt
) {
}

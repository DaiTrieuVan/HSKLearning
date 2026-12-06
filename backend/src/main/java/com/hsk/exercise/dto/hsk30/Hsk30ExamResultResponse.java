package com.hsk.exercise.dto.hsk30;

import com.hsk.exercise.domain.ExamDifficultyLevel;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record Hsk30ExamResultResponse(
		Long examId,
		String examTitle,
		Integer hskLevel,
		String hskStandard,
		ExamDifficultyLevel difficultyLevel,
		BigDecimal totalScore,
		BigDecimal maxScore,
		BigDecimal passingScore,
		boolean passed,
		BigDecimal listeningScore,
		BigDecimal readingScore,
		BigDecimal writingScore,
		BigDecimal speakingScore,
		BigDecimal speakingMaxScore,
		BigDecimal speakingPassingScore,
		Boolean speakingPassed,
		BigDecimal writtenTotalScore,
		BigDecimal writtenMaxScore,
		Boolean writtenPassed,
		int totalCorrect,
		int totalQuestions,
		Integer timeSpentSeconds,
		List<Hsk30GradedSectionDto> sections,
		Instant submittedAt,
		Long attemptId
) {
}

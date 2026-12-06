package com.hsk.exercise.dto.hsk30;

import java.math.BigDecimal;
import java.util.List;

/**
 * Thông tin tóm tắt một khung mẫu đề thi chuẩn HSK (dùng cho màn hình khởi tạo đề thi).
 */
public record Hsk30TemplateSummaryDto(
		int hskLevel,
		String hskStandard,
		String label,
		String description,
		int timeLimitMinutes,
		BigDecimal totalPoints,
		BigDecimal passingScore,
		int totalQuestions,
		boolean hasSampleContent,
		List<TemplateSectionSummary> sections
) {
	public record TemplateSectionSummary(
			String name,
			int questionCount,
			int recommendedMinutes,
			List<TemplatePartSummary> parts
	) {}

	public record TemplatePartSummary(
			int partNumber,
			String title,
			String formatCode,
			String questionRange,
			String description
	) {}
}

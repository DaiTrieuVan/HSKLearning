package com.hsk.exercise.dto.hsk30;

import com.hsk.exercise.domain.ExamDifficultyLevel;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/**
 * Yêu cầu khởi tạo một đề thi mới theo mẫu chuẩn HSK (ví dụ HSK 1/2 bản 3.0).
 */
public record CreateHsk30ExamFromTemplateRequest(
		@NotNull(message = "Vui lòng chọn cấp độ HSK")
		@Min(value = 1, message = "Cấp độ HSK tối thiểu là 1")
		@Max(value = 6, message = "Cấp độ HSK tối đa là 6")
		Integer hskLevel,

		@NotBlank(message = "Tên đề thi không được để trống")
		@Size(max = 200, message = "Tên đề thi tối đa 200 ký tự")
		String title,

		@Size(max = 1000, message = "Mô tả tối đa 1000 ký tự")
		String description,

		@Min(value = 5, message = "Thời gian làm bài tối thiểu 5 phút")
		@Max(value = 240, message = "Thời gian làm bài tối đa 240 phút")
		Integer timeLimitMinutes,

		BigDecimal passingScore,

		boolean prefillSampleContent,

		ExamDifficultyLevel difficultyLevel,

		Boolean includeSpeaking
) {
	public CreateHsk30ExamFromTemplateRequest(
			Integer hskLevel,
			String title,
			String description,
			Integer timeLimitMinutes,
			BigDecimal passingScore,
			boolean prefillSampleContent
	) {
		this(hskLevel, title, description, timeLimitMinutes, passingScore, prefillSampleContent, ExamDifficultyLevel.STANDARD, null);
	}

	public CreateHsk30ExamFromTemplateRequest(
			Integer hskLevel,
			String title,
			String description,
			Integer timeLimitMinutes,
			BigDecimal passingScore,
			boolean prefillSampleContent,
			ExamDifficultyLevel difficultyLevel
	) {
		this(hskLevel, title, description, timeLimitMinutes, passingScore, prefillSampleContent, difficultyLevel, null);
	}
}

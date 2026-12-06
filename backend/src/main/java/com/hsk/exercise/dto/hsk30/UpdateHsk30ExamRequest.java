package com.hsk.exercise.dto.hsk30;

import com.hsk.exercise.domain.ExamDifficultyLevel;
import com.hsk.exercise.domain.ExerciseStatus;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;

/**
 * Payload lưu nháp hoặc xuất bản đề thi chuẩn HSK 3.0 từ Trình biên tập đề thi.
 */
public record UpdateHsk30ExamRequest(
		@NotBlank(message = "Tên đề thi không được để trống")
		@Size(max = 200, message = "Tên đề thi tối đa 200 ký tự")
		String title,

		@Size(max = 1000, message = "Mô tả tối đa 1000 ký tự")
		String description,

		@Min(value = 5, message = "Thời gian làm bài tối thiểu 5 phút")
		@Max(value = 240, message = "Thời gian làm bài tối đa 240 phút")
		Integer timeLimitMinutes,

		BigDecimal passingScore,

		ExerciseStatus status,

		List<UpdateHsk30PartRequest> parts,

		ExamDifficultyLevel difficultyLevel
) {
	public UpdateHsk30ExamRequest(
			String title,
			String description,
			Integer timeLimitMinutes,
			BigDecimal passingScore,
			ExerciseStatus status,
			List<UpdateHsk30PartRequest> parts
	) {
		this(title, description, timeLimitMinutes, passingScore, status, parts, null);
	}
}

package com.hsk.content.dto;

import jakarta.validation.constraints.NotEmpty;
import java.util.List;

public record ReorderLessonsRequest(
		@NotEmpty(message = "Danh sách bài học cần sắp xếp không được để trống")
		List<Long> orderedLessonIds
) {
}

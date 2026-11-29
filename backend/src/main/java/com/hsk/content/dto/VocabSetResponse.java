package com.hsk.content.dto;

import com.hsk.content.domain.VocabSetEntity;
import java.time.Instant;
import java.util.List;

public record VocabSetResponse(
	Long id,
	Long teacherId,
	String title,
	String description,
	String color,
	int itemCount,
	Instant createdAt,
	Instant updatedAt,
	List<AssignedClassSummary> assignedClasses
) {
	public record AssignedClassSummary(
		Long classId,
		String classTitle,
		String joinCode
	) {
	}

	public static VocabSetResponse fromEntity(VocabSetEntity entity, int itemCount) {
		return fromEntity(entity, itemCount, List.of());
	}

	public static VocabSetResponse fromEntity(
			VocabSetEntity entity,
			int itemCount,
			List<AssignedClassSummary> assignedClasses) {
		return new VocabSetResponse(
			entity.getId(),
			entity.getTeacherId(),
			entity.getTitle(),
			entity.getDescription(),
			entity.getColor(),
			itemCount,
			entity.getCreatedAt(),
			entity.getUpdatedAt(),
			assignedClasses != null ? assignedClasses : List.of()
		);
	}
}

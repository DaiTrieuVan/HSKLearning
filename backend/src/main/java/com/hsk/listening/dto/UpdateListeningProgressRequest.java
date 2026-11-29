package com.hsk.listening.dto;

import jakarta.validation.constraints.Min;

public record UpdateListeningProgressRequest(
		Long completedCueId,

		@Min(value = 0, message = "Chỉ mục câu không hợp lệ")
		Integer lastCueIndex,

		Boolean reset
) {}


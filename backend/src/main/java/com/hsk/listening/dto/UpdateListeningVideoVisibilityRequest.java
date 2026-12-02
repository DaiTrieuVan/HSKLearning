package com.hsk.listening.dto;

import jakarta.validation.constraints.NotBlank;

public record UpdateListeningVideoVisibilityRequest(
		@NotBlank(message = "Vui lòng chọn trạng thái hiển thị (PUBLIC hoặc PRIVATE)")
		String visibility
) {}


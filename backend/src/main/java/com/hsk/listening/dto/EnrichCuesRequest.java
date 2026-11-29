package com.hsk.listening.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.util.List;

public record EnrichCuesRequest(
		@Size(max = 30000, message = "Nội dung phụ đề SRT/VTT tối đa 30.000 ký tự")
		String srtText,

		@Size(max = 200, message = "Tối đa 200 câu lời thoại")
		@Valid
		List<CreateListeningVideoRequest.CueInput> cues,

		Boolean enrichWithAi
) {}


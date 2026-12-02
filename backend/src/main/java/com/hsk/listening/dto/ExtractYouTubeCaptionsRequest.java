package com.hsk.listening.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ExtractYouTubeCaptionsRequest(
		@NotBlank(message = "Vui lòng nhập đường dẫn video YouTube")
		@Size(max = 500, message = "Đường dẫn YouTube tối đa 500 ký tự")
		String youtubeUrl,

		@Size(max = 20, message = "Mã ngôn ngữ tối đa 20 ký tự")
		String preferredLang,

		Boolean enrichWithAi
) {}


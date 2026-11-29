package com.hsk.listening.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record PreviewYouTubeRequest(
		@NotBlank(message = "Vui lòng nhập đường dẫn video YouTube")
		@Size(max = 500, message = "Đường dẫn tối đa 500 ký tự")
		String youtubeUrl
) {}


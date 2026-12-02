package com.hsk.content.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;

public record UpdateGrammarPointRequest(
		@NotBlank(message = "Tiêu đề điểm ngữ pháp không được để trống")
		@Size(max = 200, message = "Tiêu đề tối đa 200 ký tự")
		String title,

		@Size(max = 300, message = "Cấu trúc tối đa 300 ký tự")
		String structure,

		@NotBlank(message = "Giải thích ngữ pháp không được để trống")
		String explanation,

		Integer sortOrder,

		@Valid
		List<CreateGrammarExampleRequest> examples
) {
}

package com.hsk.content.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CreateHskLevelRequest(
		@NotBlank(message = "Mã cấp độ không được để trống")
		@Size(max = 50, message = "Mã cấp độ tối đa 50 ký tự")
		String code,

		@NotBlank(message = "Tên cấp độ không được để trống")
		@Size(max = 100, message = "Tên cấp độ tối đa 100 ký tự")
		String title,

		@NotNull(message = "Thứ tự cấp độ không được để trống")
		@Min(value = 1, message = "Thứ tự cấp độ phải lớn hơn 0")
		@Max(value = 99, message = "Thứ tự cấp độ tối đa 99")
		Integer levelNumber,

		@Size(max = 500, message = "Mô tả tối đa 500 ký tự")
		String description,

		@Min(value = 0, message = "Mục tiêu từ vựng không được âm")
		@Max(value = 50000, message = "Mục tiêu từ vựng tối đa 50000")
		Integer targetVocabCount
) {
}

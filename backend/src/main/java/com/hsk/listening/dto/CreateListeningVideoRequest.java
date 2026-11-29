package com.hsk.listening.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public record CreateListeningVideoRequest(
		@NotBlank(message = "Vui lòng nhập đường dẫn hoặc mã video YouTube")
		@Size(max = 500, message = "Đường dẫn YouTube tối đa 500 ký tự")
		String youtubeUrl,

		@NotBlank(message = "Vui lòng nhập tiêu đề bài luyện nghe")
		@Size(max = 255, message = "Tiêu đề tối đa 255 ký tự")
		String title,

		@Size(max = 2000, message = "Mô tả tối đa 2000 ký tự")
		String description,

		@Min(value = 1, message = "Cấp độ HSK phải từ 1 đến 6")
		@Max(value = 6, message = "Cấp độ HSK phải từ 1 đến 6")
		Integer hskLevel,

		String category,

		String visibility,

		@Min(value = 0, message = "Thời lượng không được âm")
		Integer durationSeconds,

		@NotEmpty(message = "Bài nghe cần ít nhất 1 câu lời thoại")
		@Size(max = 200, message = "Mỗi bài nghe hỗ trợ tối đa 200 câu lời thoại")
		@Valid
		List<CueInput> cues
) {
	public record CueInput(
			@NotNull(message = "Thiếu mốc thời gian bắt đầu")
			@Min(value = 0, message = "Thời gian bắt đầu không được âm")
			Integer startMs,

			@NotNull(message = "Thiếu mốc thời gian kết thúc")
			@Min(value = 100, message = "Thời gian kết thúc phải lớn hơn 0")
			Integer endMs,

			@NotBlank(message = "Nội dung chữ Hán không được để trống")
			@Size(max = 500, message = "Mỗi câu tối đa 500 ký tự")
			String hanzi,

			@Size(max = 500, message = "Pinyin tối đa 500 ký tự")
			String pinyin,

			@Size(max = 500, message = "Bản dịch tiếng Việt tối đa 500 ký tự")
			String translationVi
	) {}
}


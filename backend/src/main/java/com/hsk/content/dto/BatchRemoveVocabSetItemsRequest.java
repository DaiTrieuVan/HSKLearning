package com.hsk.content.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import java.util.List;

public record BatchRemoveVocabSetItemsRequest(
	@NotEmpty(message = "Danh sách ID từ vựng không được rỗng")
	@Size(max = 500, message = "Chỉ có thể gỡ tối đa 500 từ vựng mỗi lần")
	List<Long> vocabularyIds
) {
}

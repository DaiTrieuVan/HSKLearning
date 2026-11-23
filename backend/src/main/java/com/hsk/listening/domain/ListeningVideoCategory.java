package com.hsk.listening.domain;

/**
 * Danh mục chủ đề bài luyện nghe YouTube.
 */
public enum ListeningVideoCategory {
	HSK_2_0("Giáo trình chuẩn HSK 2.0"),
	HSK_3_0("Giáo trình chuẩn HSK 3.0"),
	DAILY_CONVERSATION("Giao tiếp thực tế"),
	ANIMATION("Hoạt hình tiếng Trung"),
	BOYA("Bài khóa Boya"),
	CUSTOM("Video của tôi");

	private final String displayName;

	ListeningVideoCategory(String displayName) {
		this.displayName = displayName;
	}

	public String getDisplayName() {
		return displayName;
	}
}


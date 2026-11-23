package com.hsk.listening.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Thực thể lưu từng câu lời thoại có mốc thời gian (timestamp) đồng bộ với video YouTube.
 */
@Entity
@Table(name = "listening_video_cues")
public class ListeningVideoCueEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "video_id", nullable = false)
	private Long videoId;

	@Column(name = "sort_order", nullable = false)
	private Integer sortOrder;

	@Column(name = "start_ms", nullable = false)
	private Integer startMs;

	@Column(name = "end_ms", nullable = false)
	private Integer endMs;

	@Column(name = "hanzi", nullable = false, length = 500)
	private String hanzi;

	@Column(name = "pinyin", length = 500)
	private String pinyin;

	@Column(name = "translation_vi", length = 500)
	private String translationVi;

	protected ListeningVideoCueEntity() {
	}

	public ListeningVideoCueEntity(
			Long videoId,
			Integer sortOrder,
			Integer startMs,
			Integer endMs,
			String hanzi,
			String pinyin,
			String translationVi
	) {
		this.videoId = videoId;
		this.sortOrder = sortOrder;
		this.startMs = startMs;
		this.endMs = endMs;
		this.hanzi = hanzi;
		this.pinyin = pinyin;
		this.translationVi = translationVi;
	}

	public Long getId() {
		return id;
	}

	public Long getVideoId() {
		return videoId;
	}

	public Integer getSortOrder() {
		return sortOrder;
	}

	public Integer getStartMs() {
		return startMs;
	}

	public Integer getEndMs() {
		return endMs;
	}

	public String getHanzi() {
		return hanzi;
	}

	public String getPinyin() {
		return pinyin;
	}

	public String getTranslationVi() {
		return translationVi;
	}
}


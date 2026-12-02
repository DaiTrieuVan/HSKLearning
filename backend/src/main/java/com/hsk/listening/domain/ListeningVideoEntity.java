package com.hsk.listening.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * Thực thể lưu trữ thông tin bài luyện nghe YouTube tương tác.
 */
@Entity
@Table(name = "listening_videos")
public class ListeningVideoEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "owner_id", nullable = false)
	private Long ownerId;

	@Column(name = "youtube_video_id", nullable = false, length = 32)
	private String youtubeVideoId;

	@Column(name = "title", nullable = false, length = 255)
	private String title;

	@Column(name = "description", columnDefinition = "TEXT")
	private String description;

	@Column(name = "thumbnail_url", length = 500)
	private String thumbnailUrl;

	@Column(name = "hsk_level", nullable = false)
	private Integer hskLevel = 1;

	@Enumerated(EnumType.STRING)
	@Column(name = "category", nullable = false, length = 60)
	private ListeningVideoCategory category = ListeningVideoCategory.HSK_3_0;

	@Column(name = "duration_seconds", nullable = false)
	private Integer durationSeconds = 0;

	@Enumerated(EnumType.STRING)
	@Column(name = "visibility", nullable = false, length = 20)
	private ListeningVideoVisibility visibility = ListeningVideoVisibility.PUBLIC;

	@Column(name = "play_count", nullable = false)
	private Long playCount = 0L;

	@Column(name = "created_at", nullable = false, updatable = false)
	private Instant createdAt;

	@Column(name = "updated_at", nullable = false)
	private Instant updatedAt;

	protected ListeningVideoEntity() {
	}

	public ListeningVideoEntity(
			Long ownerId,
			String youtubeVideoId,
			String title,
			String description,
			String thumbnailUrl,
			Integer hskLevel,
			ListeningVideoCategory category,
			Integer durationSeconds,
			ListeningVideoVisibility visibility
	) {
		this.ownerId = ownerId;
		this.youtubeVideoId = youtubeVideoId;
		this.title = title;
		this.description = description;
		this.thumbnailUrl = thumbnailUrl;
		this.hskLevel = hskLevel != null ? hskLevel : 1;
		this.category = category != null ? category : ListeningVideoCategory.HSK_3_0;
		this.durationSeconds = durationSeconds != null ? Math.max(0, durationSeconds) : 0;
		this.visibility = visibility != null ? visibility : ListeningVideoVisibility.PRIVATE;
		this.playCount = 0L;
		Instant now = Instant.now();
		this.createdAt = now;
		this.updatedAt = now;
	}

	public Long getId() {
		return id;
	}

	public Long getOwnerId() {
		return ownerId;
	}

	public String getYoutubeVideoId() {
		return youtubeVideoId;
	}

	public String getTitle() {
		return title;
	}

	public String getDescription() {
		return description;
	}

	public String getThumbnailUrl() {
		return thumbnailUrl;
	}

	public Integer getHskLevel() {
		return hskLevel;
	}

	public ListeningVideoCategory getCategory() {
		return category;
	}

	public Integer getDurationSeconds() {
		return durationSeconds;
	}

	public ListeningVideoVisibility getVisibility() {
		return visibility;
	}

	public Long getPlayCount() {
		return playCount;
	}

	public Instant getCreatedAt() {
		return createdAt;
	}

	public Instant getUpdatedAt() {
		return updatedAt;
	}

	public void incrementPlayCount() {
		this.playCount = (this.playCount != null ? this.playCount : 0L) + 1L;
		this.updatedAt = Instant.now();
	}

	public void updateDetails(
			String youtubeVideoId,
			String title,
			String description,
			String thumbnailUrl,
			Integer hskLevel,
			ListeningVideoCategory category,
			Integer durationSeconds,
			ListeningVideoVisibility visibility
	) {
		this.youtubeVideoId = youtubeVideoId;
		this.title = title;
		this.description = description;
		this.thumbnailUrl = thumbnailUrl;
		if (hskLevel != null) {
			this.hskLevel = hskLevel;
		}
		if (category != null) {
			this.category = category;
		}
		if (durationSeconds != null) {
			this.durationSeconds = Math.max(0, durationSeconds);
		}
		if (visibility != null) {
			this.visibility = visibility;
		}
		this.updatedAt = Instant.now();
	}

	public void updateVisibility(ListeningVideoVisibility visibility) {
		if (visibility != null) {
			this.visibility = visibility;
			this.updatedAt = Instant.now();
		}
	}
}


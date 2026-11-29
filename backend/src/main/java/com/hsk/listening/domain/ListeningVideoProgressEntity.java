package com.hsk.listening.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * Thực thể theo dõi tiến độ nghe chép chính tả từng câu theo từng học viên và video.
 */
@Entity
@Table(name = "listening_video_progress")
public class ListeningVideoProgressEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "user_id", nullable = false)
	private Long userId;

	@Column(name = "video_id", nullable = false)
	private Long videoId;

	@Column(name = "completed_cue_ids_json", nullable = false, columnDefinition = "TEXT")
	private String completedCueIdsJson = "[]";

	@Column(name = "completed_count", nullable = false)
	private Integer completedCount = 0;

	@Column(name = "total_cues", nullable = false)
	private Integer totalCues = 0;

	@Column(name = "last_cue_index", nullable = false)
	private Integer lastCueIndex = 0;

	@Column(name = "is_completed", nullable = false)
	private Boolean completed = false;

	@Column(name = "updated_at", nullable = false)
	private Instant updatedAt;

	protected ListeningVideoProgressEntity() {
	}

	public ListeningVideoProgressEntity(Long userId, Long videoId, int totalCues) {
		this.userId = userId;
		this.videoId = videoId;
		this.completedCueIdsJson = "[]";
		this.completedCount = 0;
		this.totalCues = Math.max(0, totalCues);
		this.lastCueIndex = 0;
		this.completed = false;
		this.updatedAt = Instant.now();
	}

	public Long getId() {
		return id;
	}

	public Long getUserId() {
		return userId;
	}

	public Long getVideoId() {
		return videoId;
	}

	public String getCompletedCueIdsJson() {
		return completedCueIdsJson;
	}

	public Integer getCompletedCount() {
		return completedCount;
	}

	public Integer getTotalCues() {
		return totalCues;
	}

	public Integer getLastCueIndex() {
		return lastCueIndex;
	}

	public Boolean getCompleted() {
		return completed;
	}

	public Instant getUpdatedAt() {
		return updatedAt;
	}

	public void updateProgress(String completedCueIdsJson, int completedCount, int totalCues, int lastCueIndex) {
		this.completedCueIdsJson = completedCueIdsJson != null ? completedCueIdsJson : "[]";
		this.completedCount = Math.max(0, completedCount);
		this.totalCues = Math.max(0, totalCues);
		this.lastCueIndex = Math.max(0, lastCueIndex);
		this.completed = this.totalCues > 0 && this.completedCount >= this.totalCues;
		this.updatedAt = Instant.now();
	}
}


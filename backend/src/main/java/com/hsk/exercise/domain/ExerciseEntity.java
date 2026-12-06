package com.hsk.exercise.domain;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

/**
 * Thực thể Bài tập do giáo viên tạo ra (HTT-05-CN-006).
 * Đóng gói câu hỏi thành bài tập hoàn chỉnh, sẵn sàng giao cho lớp (QTN-09, QTN-19).
 */
@Entity
@Table(name = "exercises")
public class ExerciseEntity {

	@Id
	@GeneratedValue(strategy = GenerationType.IDENTITY)
	private Long id;

	@Column(name = "owner_id", nullable = false)
	private Long ownerId;

	@Column(name = "title", nullable = false)
	private String title;

	@Column(name = "description", columnDefinition = "TEXT")
	private String description;

	@Enumerated(EnumType.STRING)
	@Column(name = "status", nullable = false, length = 50)
	private ExerciseStatus status = ExerciseStatus.DRAFT;

	@Column(name = "total_points", nullable = false, precision = 6, scale = 2)
	private BigDecimal totalPoints = BigDecimal.ZERO;

	@Enumerated(EnumType.STRING)
	@Column(name = "exercise_type", nullable = false, length = 50)
	private ExerciseType exerciseType = ExerciseType.REGULAR;

	@Column(name = "hsk_level")
	private Integer hskLevel;

	@Column(name = "time_limit_minutes")
	private Integer timeLimitMinutes;

	@Column(name = "passing_score", precision = 6, scale = 2)
	private BigDecimal passingScore;

	@Column(name = "hsk_standard", length = 20)
	private String hskStandard;

	@Enumerated(EnumType.STRING)
	@Column(name = "difficulty_level", nullable = false, length = 20)
	private ExamDifficultyLevel difficultyLevel = ExamDifficultyLevel.STANDARD;

	@OneToMany(mappedBy = "exercise", cascade = CascadeType.ALL, orphanRemoval = true)
	@OrderBy("sortOrder ASC")
	private List<ExerciseSectionEntity> sections = new ArrayList<>();

	@OneToMany(mappedBy = "exercise", cascade = CascadeType.ALL, orphanRemoval = true)
	@OrderBy("sortOrder ASC")
	private List<ExerciseQuestionEntity> questions = new ArrayList<>();

	@CreationTimestamp
	@Column(name = "created_at", nullable = false, updatable = false)
	private Instant createdAt;

	@UpdateTimestamp
	@Column(name = "updated_at", nullable = false)
	private Instant updatedAt;

	public ExerciseEntity() {
	}

	public ExerciseEntity(Long ownerId, String title, String description, ExerciseStatus status) {
		this.ownerId = ownerId;
		this.title = title;
		this.description = description;
		this.status = status != null ? status : ExerciseStatus.DRAFT;
		this.totalPoints = BigDecimal.ZERO;
	}

	public void addQuestion(ExerciseQuestionEntity eq) {
		this.questions.add(eq);
		eq.setExercise(this);
	}

	public void removeQuestion(ExerciseQuestionEntity eq) {
		this.questions.remove(eq);
		eq.setExercise(null);
	}

	public Long getId() {
		return id;
	}

	public Long getOwnerId() {
		return ownerId;
	}

	public void setOwnerId(Long ownerId) {
		this.ownerId = ownerId;
	}

	public String getTitle() {
		return title;
	}

	public void setTitle(String title) {
		this.title = title;
	}

	public String getDescription() {
		return description;
	}

	public void setDescription(String description) {
		this.description = description;
	}

	public ExerciseStatus getStatus() {
		return status;
	}

	public void setStatus(ExerciseStatus status) {
		this.status = status;
	}

	public BigDecimal getTotalPoints() {
		return totalPoints;
	}

	public void setTotalPoints(BigDecimal totalPoints) {
		this.totalPoints = totalPoints;
	}

	public List<ExerciseQuestionEntity> getQuestions() {
		return questions;
	}

	public void setQuestions(List<ExerciseQuestionEntity> questions) {
		this.questions = questions;
	}

	public void addSection(ExerciseSectionEntity section) {
		this.sections.add(section);
		section.setExercise(this);
	}

	public void removeSection(ExerciseSectionEntity section) {
		this.sections.remove(section);
		section.setExercise(null);
	}

	public ExerciseType getExerciseType() {
		return exerciseType;
	}

	public void setExerciseType(ExerciseType exerciseType) {
		this.exerciseType = exerciseType;
	}

	public Integer getHskLevel() {
		return hskLevel;
	}

	public void setHskLevel(Integer hskLevel) {
		this.hskLevel = hskLevel;
	}

	public Integer getTimeLimitMinutes() {
		return timeLimitMinutes;
	}

	public void setTimeLimitMinutes(Integer timeLimitMinutes) {
		this.timeLimitMinutes = timeLimitMinutes;
	}

	public BigDecimal getPassingScore() {
		return passingScore;
	}

	public void setPassingScore(BigDecimal passingScore) {
		this.passingScore = passingScore;
	}

	public String getHskStandard() {
		return hskStandard;
	}

	public void setHskStandard(String hskStandard) {
		this.hskStandard = hskStandard;
	}

	public ExamDifficultyLevel getDifficultyLevel() {
		return difficultyLevel != null ? difficultyLevel : ExamDifficultyLevel.STANDARD;
	}

	public void setDifficultyLevel(ExamDifficultyLevel difficultyLevel) {
		this.difficultyLevel = difficultyLevel != null ? difficultyLevel : ExamDifficultyLevel.STANDARD;
	}

	public List<ExerciseSectionEntity> getSections() {
		return sections;
	}

	public void setSections(List<ExerciseSectionEntity> sections) {
		this.sections = sections;
	}

	public Instant getCreatedAt() {
		return createdAt;
	}

	public Instant getUpdatedAt() {
		return updatedAt;
	}
}

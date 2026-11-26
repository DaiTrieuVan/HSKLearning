package com.hsk.exercise.repository;

import com.hsk.exercise.domain.ExerciseEntity;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

/**
 * Repository cho ExerciseEntity (HTT-05-CN-006).
 */
@Repository
public interface ExerciseRepository extends JpaRepository<ExerciseEntity, Long> {

	/**
	 * Lấy toàn bộ bài tập của giáo viên sở hữu (QTN-19).
	 */
	List<ExerciseEntity> findByOwnerIdOrderByCreatedAtDesc(Long ownerId);

	/**
	 * Lấy danh sách bài tập hoặc đề thi thử theo loại của giáo viên sở hữu (QTN-19, HTT-09-CN-001).
	 */
	List<ExerciseEntity> findByOwnerIdAndExerciseTypeOrderByCreatedAtDesc(Long ownerId, com.hsk.exercise.domain.ExerciseType exerciseType);

	/**
	 * Lấy danh sách đề thi thử tự do (CUSTOM) của giáo viên sở hữu, loại trừ các đề chuẩn HSK_3_0 để tránh trùng lặp.
	 */
	@Query("""
		SELECT e FROM ExerciseEntity e
		WHERE e.ownerId = :ownerId
		  AND e.exerciseType = com.hsk.exercise.domain.ExerciseType.MOCK_EXAM
		  AND (e.hskStandard IS NULL OR e.hskStandard <> 'HSK_3_0')
		ORDER BY e.createdAt DESC
	""")
	List<ExerciseEntity> findCustomMockExamsByOwnerId(@Param("ownerId") Long ownerId);

	/**
	 * Nạp bài tập kèm danh sách câu hỏi liên kết để tránh N+1 Lazy Loading.
	 */
	@Query("SELECT e FROM ExerciseEntity e LEFT JOIN FETCH e.questions eq LEFT JOIN FETCH eq.question q WHERE e.id = :id")
	Optional<ExerciseEntity> findWithQuestionsById(@Param("id") Long id);

	boolean existsByOwnerIdAndId(Long ownerId, Long id);

	/**
	 * Lấy danh sách bài tập loại LISTENING kèm danh sách câu hỏi (HTT-10-CN-001 / Senior Backend Mode: tránh N+1).
	 */
	@Query("""
		SELECT DISTINCT e FROM ExerciseEntity e
		LEFT JOIN FETCH e.questions eq
		LEFT JOIN FETCH eq.question q
		WHERE e.exerciseType = com.hsk.exercise.domain.ExerciseType.LISTENING
		  AND (:hskLevel IS NULL OR e.hskLevel = :hskLevel)
		ORDER BY e.createdAt DESC
	""")
	List<ExerciseEntity> findListeningExercisesWithQuestions(@Param("hskLevel") Integer hskLevel);

	/**
	 * Lấy danh sách đề thi theo chuẩn HSK (ví dụ: HSK_3_0) kèm bộ lọc cấp độ.
	 */
	@Query("""
		SELECT DISTINCT e FROM ExerciseEntity e
		WHERE e.hskStandard = :hskStandard
		  AND (:hskLevel IS NULL OR e.hskLevel = :hskLevel)
		ORDER BY e.createdAt DESC
	""")
	List<ExerciseEntity> findHskExams(@Param("hskStandard") String hskStandard, @Param("hskLevel") Integer hskLevel);

	/**
	 * Lấy danh sách đề thi HSK theo trạng thái (học sinh chỉ thấy đề READY).
	 */
	@Query("""
		SELECT DISTINCT e FROM ExerciseEntity e
		WHERE e.hskStandard = :hskStandard
		  AND e.status = :status
		  AND (:hskLevel IS NULL OR e.hskLevel = :hskLevel)
		ORDER BY e.createdAt DESC
	""")
	List<ExerciseEntity> findHskExamsByStatus(
			@Param("hskStandard") String hskStandard,
			@Param("hskLevel") Integer hskLevel,
			@Param("status") com.hsk.exercise.domain.ExerciseStatus status
	);

	/**
	 * Lấy danh sách đề thi HSK cho giáo viên: gồm tất cả đề READY và các đề DRAFT do chính giáo viên sở hữu.
	 */
	@Query("""
		SELECT DISTINCT e FROM ExerciseEntity e
		WHERE e.hskStandard = :hskStandard
		  AND (:hskLevel IS NULL OR e.hskLevel = :hskLevel)
		  AND (e.status = com.hsk.exercise.domain.ExerciseStatus.READY OR e.ownerId = :teacherId)
		ORDER BY e.createdAt DESC
	""")
	List<ExerciseEntity> findHskExamsForTeacher(
			@Param("hskStandard") String hskStandard,
			@Param("hskLevel") Integer hskLevel,
			@Param("teacherId") Long teacherId
	);
}

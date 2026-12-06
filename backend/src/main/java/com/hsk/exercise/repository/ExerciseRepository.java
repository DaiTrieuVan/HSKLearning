package com.hsk.exercise.repository;

import com.hsk.exercise.domain.ExamDifficultyLevel;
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
	 * Lấy danh sách thống nhất bài tập & đề thi (REGULAR + MOCK_EXAM) do giáo viên sở hữu.
	 */
	List<ExerciseEntity> findByOwnerIdAndExerciseTypeInOrderByCreatedAtDesc(
			Long ownerId,
			List<com.hsk.exercise.domain.ExerciseType> exerciseTypes
	);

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
	 * Lấy danh sách bài tập loại LISTENING công khai do ADMIN quản lý (HTT-10-CN-001 / tránh N+1).
	 */
	@Query("""
		SELECT DISTINCT e FROM ExerciseEntity e
		LEFT JOIN FETCH e.questions eq
		LEFT JOIN FETCH eq.question q
		WHERE e.exerciseType = com.hsk.exercise.domain.ExerciseType.LISTENING
		  AND (:hskLevel IS NULL OR e.hskLevel = :hskLevel)
		  AND EXISTS (
		      SELECT 1 FROM UserRoleEntity ur
		      WHERE ur.user.id = e.ownerId
		        AND ur.role.code = com.hsk.account.domain.RoleCode.ADMIN
		  )
		ORDER BY e.createdAt DESC
	""")
	List<ExerciseEntity> findListeningExercisesWithQuestions(@Param("hskLevel") Integer hskLevel);

	/**
	 * Kho đề thi chuẩn HSK hệ thống do ADMIN tạo & quản lý (cả DRAFT và READY).
	 */
	@Query("""
		SELECT DISTINCT e FROM ExerciseEntity e
		WHERE e.hskStandard = :hskStandard
		  AND (:hskLevel IS NULL OR e.hskLevel = :hskLevel)
		  AND (:difficultyLevel IS NULL OR e.difficultyLevel = :difficultyLevel)
		  AND EXISTS (
		      SELECT 1 FROM UserRoleEntity ur
		      WHERE ur.user.id = e.ownerId
		        AND ur.role.code = com.hsk.account.domain.RoleCode.ADMIN
		  )
		ORDER BY e.createdAt DESC
	""")
	List<ExerciseEntity> findAdminHskExams(
			@Param("hskStandard") String hskStandard,
			@Param("hskLevel") Integer hskLevel,
			@Param("difficultyLevel") ExamDifficultyLevel difficultyLevel
	);

	/**
	 * Kho đề thi chuẩn HSK công khai toàn hệ thống cho Học sinh: CHỈ lấy đề READY do ADMIN sở hữu.
	 */
	@Query("""
		SELECT DISTINCT e FROM ExerciseEntity e
		WHERE e.hskStandard = :hskStandard
		  AND e.status = com.hsk.exercise.domain.ExerciseStatus.READY
		  AND (:hskLevel IS NULL OR e.hskLevel = :hskLevel)
		  AND (:difficultyLevel IS NULL OR e.difficultyLevel = :difficultyLevel)
		  AND EXISTS (
		      SELECT 1 FROM UserRoleEntity ur
		      WHERE ur.user.id = e.ownerId
		        AND ur.role.code = com.hsk.account.domain.RoleCode.ADMIN
		  )
		ORDER BY e.createdAt DESC
	""")
	List<ExerciseEntity> findSystemPublicHskExams(
			@Param("hskStandard") String hskStandard,
			@Param("hskLevel") Integer hskLevel,
			@Param("difficultyLevel") ExamDifficultyLevel difficultyLevel
	);

	/**
	 * Danh sách đề thi chuẩn HSK thuộc sở hữu riêng của từng Giáo viên (cô lập hoàn toàn giữa các GV).
	 */
	@Query("""
		SELECT DISTINCT e FROM ExerciseEntity e
		WHERE e.hskStandard = :hskStandard
		  AND e.ownerId = :teacherId
		  AND (:hskLevel IS NULL OR e.hskLevel = :hskLevel)
		  AND (:difficultyLevel IS NULL OR e.difficultyLevel = :difficultyLevel)
		ORDER BY e.createdAt DESC
	""")
	List<ExerciseEntity> findTeacherOwnHskExams(
			@Param("hskStandard") String hskStandard,
			@Param("hskLevel") Integer hskLevel,
			@Param("teacherId") Long teacherId,
			@Param("difficultyLevel") ExamDifficultyLevel difficultyLevel
	);
}

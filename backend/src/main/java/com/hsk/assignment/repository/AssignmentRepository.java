package com.hsk.assignment.repository;

import com.hsk.assignment.domain.AssignmentEntity;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

/**
 * Repository cho AssignmentEntity (HTT-06-CN-001).
 */
@Repository
public interface AssignmentRepository extends JpaRepository<AssignmentEntity, Long> {

	List<AssignmentEntity> findByClassroom_IdOrderByCreatedAtDesc(Long classId);
	List<AssignmentEntity> findByClassroom_IdAndStatusNotOrderByCreatedAtAsc(Long classId, com.hsk.assignment.domain.AssignmentStatus status);

	List<AssignmentEntity> findByTeacher_IdOrderByCreatedAtDesc(Long teacherId);

	boolean existsByExercise_Id(Long exerciseId);

	java.util.Optional<AssignmentEntity> findFirstByExercise_Id(Long exerciseId);

	/**
	 * Kiểm tra học sinh có đang là thành viên ACTIVE của ít nhất 1 lớp được giao bài/đề thi này hay không (QTN-01, QTN-18).
	 */
	@Query("""
		SELECT CASE WHEN COUNT(a.id) > 0 THEN true ELSE false END
		FROM AssignmentEntity a
		JOIN ClassMemberEntity cm ON cm.classroom.id = a.classroom.id
		WHERE a.exercise.id = :exerciseId
		  AND a.status <> com.hsk.assignment.domain.AssignmentStatus.CANCELLED
		  AND a.status <> com.hsk.assignment.domain.AssignmentStatus.ARCHIVED
		  AND cm.student.id = :studentId
		  AND cm.status = com.hsk.classroom.domain.ClassMemberStatus.ACTIVE
	""")
	boolean existsActiveAssignmentAccessForStudent(
			@Param("studentId") Long studentId,
			@Param("exerciseId") Long exerciseId
	);
}

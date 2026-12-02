package com.hsk.content.repository;

import com.hsk.content.domain.GrammarPointEntity;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface GrammarPointRepository extends JpaRepository<GrammarPointEntity, Long> {

	List<GrammarPointEntity> findAllByLessonIdOrderBySortOrderAsc(Long lessonId);

	@Query("""
		SELECT gp.lesson.id, COUNT(gp)
		FROM GrammarPointEntity gp
		WHERE gp.lesson.id IN :lessonIds
		GROUP BY gp.lesson.id
	""")
	List<Object[]> countByLessonIds(@Param("lessonIds") Collection<Long> lessonIds);
}

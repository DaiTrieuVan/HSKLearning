package com.hsk.content.repository;

import com.hsk.content.domain.LessonVocabularyEntity;
import com.hsk.content.domain.LessonVocabularyId;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface LessonVocabularyRepository extends JpaRepository<LessonVocabularyEntity, LessonVocabularyId> {

	List<LessonVocabularyEntity> findAllByLessonIdOrderBySortOrderAsc(Long lessonId);

	@Query("""
		SELECT lv.lesson.id, COUNT(lv)
		FROM LessonVocabularyEntity lv
		WHERE lv.lesson.id IN :lessonIds
		GROUP BY lv.lesson.id
	""")
	List<Object[]> countByLessonIds(@Param("lessonIds") Collection<Long> lessonIds);

	List<LessonVocabularyEntity> findAllByVocabularyId(Long vocabularyId);

	List<LessonVocabularyEntity> findAllByVocabularyIdIn(Collection<Long> vocabularyIds);

	boolean existsByVocabularyId(Long vocabularyId);

	void deleteByLessonIdAndVocabularyId(Long lessonId, Long vocabularyId);
}

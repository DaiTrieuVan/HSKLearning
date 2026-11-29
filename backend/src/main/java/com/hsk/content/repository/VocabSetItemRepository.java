package com.hsk.content.repository;

import com.hsk.content.domain.VocabSetItemEntity;
import com.hsk.content.domain.VocabSetItemId;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface VocabSetItemRepository extends JpaRepository<VocabSetItemEntity, VocabSetItemId> {

	List<VocabSetItemEntity> findAllByVocabSetIdOrderBySortOrderAsc(Long vocabSetId);

	long countByVocabSetId(Long vocabSetId);

	boolean existsByVocabularyId(Long vocabularyId);

	boolean existsByVocabSetIdAndVocabularyId(Long vocabSetId, Long vocabularyId);

	void deleteByVocabSetIdAndVocabularyId(Long vocabSetId, Long vocabularyId);

	@Modifying(clearAutomatically = true, flushAutomatically = true)
	@Query("DELETE FROM VocabSetItemEntity vsi WHERE vsi.vocabSet.id = :vocabSetId AND vsi.vocabulary.id IN :vocabularyIds")
	int deleteByVocabSetIdAndVocabularyIdIn(
			@Param("vocabSetId") Long vocabSetId,
			@Param("vocabularyIds") Collection<Long> vocabularyIds
	);

	void deleteByVocabSetId(Long vocabSetId);

	@Query("SELECT vsi.vocabSet.id, COUNT(vsi) FROM VocabSetItemEntity vsi WHERE vsi.vocabSet.id IN :vocabSetIds GROUP BY vsi.vocabSet.id")
	List<Object[]> countItemsGroupedByVocabSetIdIn(@Param("vocabSetIds") Collection<Long> vocabSetIds);

	@Query("SELECT vsi.vocabulary.id FROM VocabSetItemEntity vsi WHERE vsi.vocabSet.id = :vocabSetId")
	List<Long> findVocabularyIdsByVocabSetId(@Param("vocabSetId") Long vocabSetId);

	@Query("SELECT DISTINCT vsi.vocabulary.id FROM VocabSetItemEntity vsi WHERE vsi.vocabSet.id IN :vocabSetIds")
	List<Long> findDistinctVocabularyIdsByVocabSetIdIn(@Param("vocabSetIds") Collection<Long> vocabSetIds);

	@Query("SELECT vsi.vocabSet.id, vsi.vocabulary.id FROM VocabSetItemEntity vsi WHERE vsi.vocabSet.id IN :vocabSetIds")
	List<Object[]> findSetAndVocabularyIdsByVocabSetIdIn(@Param("vocabSetIds") Collection<Long> vocabSetIds);
}

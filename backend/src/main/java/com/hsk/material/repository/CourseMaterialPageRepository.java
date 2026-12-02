package com.hsk.material.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import com.hsk.material.domain.CourseMaterialPageEntity;

public interface CourseMaterialPageRepository extends JpaRepository<CourseMaterialPageEntity, Long> {

	List<CourseMaterialPageEntity> findByMaterial_IdOrderByPageNumberAsc(Long materialId);

	Optional<CourseMaterialPageEntity> findByMaterial_IdAndPageNumber(Long materialId, int pageNumber);

	void deleteByMaterial_Id(Long materialId);

	@Query("""
		SELECT DISTINCT p.material.id
		FROM CourseMaterialPageEntity p
		WHERE p.material.fileType = com.hsk.material.domain.MaterialFileType.PPTX
		  AND p.material.status = com.hsk.material.domain.MaterialStatus.READY
		  AND LOWER(p.imageStoragePath) LIKE '%.png'
	""")
	List<Long> findReadyPptxMaterialIdsWithLegacyPngSlides();
}

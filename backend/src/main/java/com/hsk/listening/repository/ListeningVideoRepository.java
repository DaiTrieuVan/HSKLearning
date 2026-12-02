package com.hsk.listening.repository;

import com.hsk.listening.domain.ListeningVideoCategory;
import com.hsk.listening.domain.ListeningVideoEntity;
import com.hsk.listening.domain.ListeningVideoVisibility;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ListeningVideoRepository extends JpaRepository<ListeningVideoEntity, Long> {

	@Query("""
			SELECT v FROM ListeningVideoEntity v
			WHERE (v.visibility = com.hsk.listening.domain.ListeningVideoVisibility.PUBLIC OR v.ownerId = :userId)
			  AND (:hskLevel IS NULL OR v.hskLevel = :hskLevel)
			  AND (:category IS NULL OR v.category = :category)
			  AND (:visibility IS NULL OR v.visibility = :visibility)
			  AND (:query IS NULL OR LOWER(v.title) LIKE LOWER(CONCAT('%', :query, '%')))
			ORDER BY v.hskLevel ASC, v.createdAt ASC, v.id ASC
			""")
	List<ListeningVideoEntity> findAccessibleVideos(
			@Param("userId") Long userId,
			@Param("hskLevel") Integer hskLevel,
			@Param("category") ListeningVideoCategory category,
			@Param("visibility") ListeningVideoVisibility visibility,
			@Param("query") String query
	);

	@Query("""
			SELECT v FROM ListeningVideoEntity v
			WHERE (:hskLevel IS NULL OR v.hskLevel = :hskLevel)
			  AND (:category IS NULL OR v.category = :category)
			  AND (:visibility IS NULL OR v.visibility = :visibility)
			  AND (:query IS NULL OR LOWER(v.title) LIKE LOWER(CONCAT('%', :query, '%')))
			ORDER BY v.hskLevel ASC, v.createdAt ASC, v.id ASC
			""")
	List<ListeningVideoEntity> findAllForAdmin(
			@Param("hskLevel") Integer hskLevel,
			@Param("category") ListeningVideoCategory category,
			@Param("visibility") ListeningVideoVisibility visibility,
			@Param("query") String query
	);

	@Modifying
	@Query("UPDATE ListeningVideoEntity v SET v.playCount = v.playCount + 1 WHERE v.id = :videoId")
	void incrementPlayCount(@Param("videoId") Long videoId);
}


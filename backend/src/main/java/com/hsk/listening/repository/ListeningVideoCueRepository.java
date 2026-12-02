package com.hsk.listening.repository;

import com.hsk.listening.domain.ListeningVideoCueEntity;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ListeningVideoCueRepository extends JpaRepository<ListeningVideoCueEntity, Long> {

	List<ListeningVideoCueEntity> findByVideoIdOrderBySortOrderAsc(Long videoId);

	long countByVideoId(Long videoId);

	@Query("SELECT c.videoId, COUNT(c) FROM ListeningVideoCueEntity c WHERE c.videoId IN :videoIds GROUP BY c.videoId")
	List<Object[]> countByVideoIdIn(@Param("videoIds") Collection<Long> videoIds);

	void deleteByVideoId(Long videoId);
}


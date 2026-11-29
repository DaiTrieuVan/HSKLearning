package com.hsk.listening.repository;

import com.hsk.listening.domain.ListeningVideoProgressEntity;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ListeningVideoProgressRepository extends JpaRepository<ListeningVideoProgressEntity, Long> {

	Optional<ListeningVideoProgressEntity> findByUserIdAndVideoId(Long userId, Long videoId);

	List<ListeningVideoProgressEntity> findByUserIdAndVideoIdIn(Long userId, Collection<Long> videoIds);
}


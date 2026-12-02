package com.hsk.listening.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.hsk.account.domain.RoleCode;
import com.hsk.account.domain.UserEntity;
import com.hsk.account.repository.UserRoleRepository;
import com.hsk.common.api.ApiErrorCode;
import com.hsk.common.api.ApiException;
import com.hsk.learning.service.StreakService;
import com.hsk.learning.service.XpLevelService;
import com.hsk.listening.domain.ListeningVideoCategory;
import com.hsk.listening.domain.ListeningVideoCueEntity;
import com.hsk.listening.domain.ListeningVideoEntity;
import com.hsk.listening.domain.ListeningVideoProgressEntity;
import com.hsk.listening.domain.ListeningVideoVisibility;
import com.hsk.listening.dto.CreateListeningVideoRequest;
import com.hsk.listening.dto.ListeningVideoCueDto;
import com.hsk.listening.dto.ListeningVideoDetailResponse;
import com.hsk.listening.dto.ListeningVideoItemDto;
import com.hsk.listening.dto.UpdateListeningProgressRequest;
import com.hsk.listening.dto.UpdateListeningProgressResponse;
import com.hsk.listening.dto.UpdateListeningVideoRequest;
import com.hsk.listening.repository.ListeningVideoCueRepository;
import com.hsk.listening.repository.ListeningVideoProgressRepository;
import com.hsk.listening.repository.ListeningVideoRepository;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Service nghiệp vụ Luyện nghe chép chính tả tương tác qua Video YouTube.
 * Tối ưu hiệu năng Zero N+1 bằng batch-loading và cộng XP idempotent khi hoàn thành 100% bài nghe.
 */
@Service
public class ListeningVideoService {

	private static final Logger log = LoggerFactory.getLogger(ListeningVideoService.class);
	private static final int COMPLETION_XP_REWARD = 20;

	private final ListeningVideoRepository videoRepository;
	private final ListeningVideoCueRepository cueRepository;
	private final ListeningVideoProgressRepository progressRepository;
	private final UserRoleRepository userRoleRepository;
	private final YouTubeMetadataService youtubeMetadataService;
	private final XpLevelService xpLevelService;
	private final StreakService streakService;
	private final ObjectMapper objectMapper;

	public ListeningVideoService(
			ListeningVideoRepository videoRepository,
			ListeningVideoCueRepository cueRepository,
			ListeningVideoProgressRepository progressRepository,
			UserRoleRepository userRoleRepository,
			YouTubeMetadataService youtubeMetadataService,
			XpLevelService xpLevelService,
			StreakService streakService
	) {
		this.videoRepository = videoRepository;
		this.cueRepository = cueRepository;
		this.progressRepository = progressRepository;
		this.userRoleRepository = userRoleRepository;
		this.youtubeMetadataService = youtubeMetadataService;
		this.xpLevelService = xpLevelService;
		this.streakService = streakService;
		this.objectMapper = new ObjectMapper();
	}

	@Transactional(readOnly = true)
	public List<ListeningVideoItemDto> listVideos(
			UserEntity currentUser,
			Integer hskLevel,
			String categoryParam,
			String visibilityParam,
			String searchQuery
	) {
		if (hskLevel != null && (hskLevel < 1 || hskLevel > 6)) {
			throw new ApiException(ApiErrorCode.VALIDATION_FAILED, "hskLevel", "Cấp độ HSK phải từ 1 đến 6");
		}

		ListeningVideoCategory category = parseCategoryOrNull(categoryParam);
		ListeningVideoVisibility visibility = parseVisibilityOrNull(visibilityParam);
		String normalizedQuery = (searchQuery != null && !searchQuery.isBlank()) ? searchQuery.trim() : null;
		boolean isAdmin = hasRole(currentUser.getId(), RoleCode.ADMIN);

		List<ListeningVideoEntity> videos = isAdmin
				? videoRepository.findAllForAdmin(hskLevel, category, visibility, normalizedQuery)
				: videoRepository.findAccessibleVideos(
						currentUser.getId(),
						hskLevel,
						category,
						visibility,
						normalizedQuery
				);
		if (videos.isEmpty()) {
			return Collections.emptyList();
		}

		List<Long> videoIds = videos.stream().map(ListeningVideoEntity::getId).toList();

		// Batch load số lượng câu cho toàn bộ danh sách video (Zero N+1)
		Map<Long, Integer> cueCountMap = new HashMap<>();
		for (Object[] row : cueRepository.countByVideoIdIn(videoIds)) {
			Long vid = ((Number) row[0]).longValue();
			Integer count = ((Number) row[1]).intValue();
			cueCountMap.put(vid, count);
		}

		// Batch load tiến độ của user hiện tại (Zero N+1)
		Map<Long, ListeningVideoProgressEntity> progressMap = new HashMap<>();
		for (ListeningVideoProgressEntity prog : progressRepository.findByUserIdAndVideoIdIn(currentUser.getId(), videoIds)) {
			progressMap.put(prog.getVideoId(), prog);
		}

		List<ListeningVideoItemDto> items = new ArrayList<>(videos.size());
		for (ListeningVideoEntity v : videos) {
			int cueCount = cueCountMap.getOrDefault(v.getId(), 0);
			ListeningVideoProgressEntity prog = progressMap.get(v.getId());
			int completedCount = prog != null ? Math.min(prog.getCompletedCount(), cueCount) : 0;
			int progressPercent = cueCount > 0 ? Math.min(100, (int) Math.round((completedCount * 100.0) / cueCount)) : 0;

			items.add(new ListeningVideoItemDto(
					v.getId(),
					v.getYoutubeVideoId(),
					v.getTitle(),
					v.getDescription(),
					resolveThumbnail(v),
					v.getHskLevel(),
					v.getCategory().name(),
					v.getCategory().getDisplayName(),
					v.getDurationSeconds(),
					v.getVisibility().name(),
					v.getPlayCount(),
					cueCount,
					completedCount,
					progressPercent,
					v.getOwnerId().equals(currentUser.getId()) || isAdmin,
					v.getCreatedAt()
			));
		}

		return items;
	}

	@Transactional
	public ListeningVideoDetailResponse getVideoDetail(UserEntity currentUser, Long videoId) {
		ListeningVideoEntity video = videoRepository.findById(videoId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.RESOURCE_NOT_FOUND, "Không tìm thấy bài luyện nghe YouTube"));

		boolean isOwner = video.getOwnerId().equals(currentUser.getId());
		boolean isAdmin = hasRole(currentUser.getId(), RoleCode.ADMIN);

		if (video.getVisibility() == ListeningVideoVisibility.PRIVATE && !isOwner && !isAdmin) {
			throw new ApiException(ApiErrorCode.FORBIDDEN, "Bạn không có quyền truy cập bài luyện nghe riêng tư này");
		}

		videoRepository.incrementPlayCount(video.getId());
		long updatedPlayCount = (video.getPlayCount() != null ? video.getPlayCount() : 0L) + 1L;

		List<ListeningVideoCueEntity> cueEntities = cueRepository.findByVideoIdOrderBySortOrderAsc(video.getId());
		List<ListeningVideoCueDto> cueDtos = cueEntities.stream()
				.map(c -> new ListeningVideoCueDto(
						c.getId(),
						c.getSortOrder(),
						c.getStartMs(),
						c.getEndMs(),
						c.getHanzi(),
						c.getPinyin(),
						c.getTranslationVi()
				))
				.toList();

		ListeningVideoProgressEntity progress = progressRepository.findByUserIdAndVideoId(currentUser.getId(), video.getId())
				.orElse(null);
		List<Long> completedCueIds = progress != null ? parseCompletedCueIds(progress.getCompletedCueIdsJson()) : List.of();
		int lastCueIndex = progress != null ? Math.min(progress.getLastCueIndex(), Math.max(0, cueDtos.size() - 1)) : 0;
		boolean isCompleted = progress != null && Boolean.TRUE.equals(progress.getCompleted());

		return new ListeningVideoDetailResponse(
				video.getId(),
				video.getYoutubeVideoId(),
				video.getTitle(),
				video.getDescription(),
				resolveThumbnail(video),
				video.getHskLevel(),
				video.getCategory().name(),
				video.getCategory().getDisplayName(),
				video.getDurationSeconds(),
				video.getVisibility().name(),
				updatedPlayCount,
				isOwner || isAdmin,
				completedCueIds,
				lastCueIndex,
				isCompleted,
				cueDtos
		);
	}

	@Transactional
	public ListeningVideoDetailResponse createVideo(UserEntity currentUser, CreateListeningVideoRequest request) {
		String videoId = youtubeMetadataService.extractVideoId(request.youtubeUrl());
		List<CreateListeningVideoRequest.CueInput> inputCues = request.cues();
		int maxEndMs = validateCuesAndGetMaxEndMs(inputCues);

		boolean canPublishPublic = hasRole(currentUser.getId(), RoleCode.ADMIN);
		ListeningVideoVisibility requestedVis = parseVisibilityOrDefault(request.visibility(), canPublishPublic);
		// Chỉ ADMIN được phép xuất bản video PUBLIC chung toàn hệ thống; Giáo viên và Học sinh tạo ở chế độ PRIVATE
		ListeningVideoVisibility finalVisibility = canPublishPublic ? requestedVis : ListeningVideoVisibility.PRIVATE;

		ListeningVideoCategory category = parseCategoryOrNull(request.category());
		if (category == null) {
			category = canPublishPublic ? ListeningVideoCategory.HSK_3_0 : ListeningVideoCategory.CUSTOM;
		}

		int durationSeconds = (request.durationSeconds() != null && request.durationSeconds() > 0)
				? request.durationSeconds()
				: Math.max(1, (int) Math.ceil(maxEndMs / 1000.0));

		ListeningVideoEntity savedVideo = videoRepository.save(new ListeningVideoEntity(
				currentUser.getId(),
				videoId,
				request.title().trim(),
				request.description() != null ? request.description().trim() : null,
				youtubeMetadataService.buildDefaultThumbnailUrl(videoId),
				request.hskLevel() != null ? request.hskLevel() : 1,
				category,
				durationSeconds,
				finalVisibility
		));

		List<ListeningVideoCueEntity> savedCues = saveCueEntities(savedVideo.getId(), inputCues);

		log.info("Tạo bài nghe YouTube thành công: id={}, youtubeVideoId={}, cues={}, visibility={}, ownerId={}",
				savedVideo.getId(), videoId, savedCues.size(), finalVisibility, currentUser.getId());

		return new ListeningVideoDetailResponse(
				savedVideo.getId(),
				savedVideo.getYoutubeVideoId(),
				savedVideo.getTitle(),
				savedVideo.getDescription(),
				resolveThumbnail(savedVideo),
				savedVideo.getHskLevel(),
				savedVideo.getCategory().name(),
				savedVideo.getCategory().getDisplayName(),
				savedVideo.getDurationSeconds(),
				savedVideo.getVisibility().name(),
				0L,
				true,
				List.of(),
				0,
				false,
				toCueDtos(savedCues)
		);
	}

	@Transactional
	public ListeningVideoDetailResponse updateVideo(
			UserEntity currentUser,
			Long videoId,
			UpdateListeningVideoRequest request
	) {
		ListeningVideoEntity video = videoRepository.findById(videoId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.RESOURCE_NOT_FOUND, "Không tìm thấy bài luyện nghe"));

		boolean isOwner = video.getOwnerId().equals(currentUser.getId());
		boolean isAdmin = hasRole(currentUser.getId(), RoleCode.ADMIN);
		if (!isOwner && !isAdmin) {
			throw new ApiException(ApiErrorCode.FORBIDDEN, "Chỉ người tạo hoặc quản trị viên mới có quyền chỉnh sửa bài nghe này");
		}

		String youtubeVideoId = youtubeMetadataService.extractVideoId(request.youtubeUrl());
		List<CreateListeningVideoRequest.CueInput> inputCues = request.cues();
		int maxEndMs = validateCuesAndGetMaxEndMs(inputCues);

		ListeningVideoVisibility requestedVis = parseVisibilityOrNull(request.visibility());
		ListeningVideoVisibility finalVisibility = isAdmin
				? (requestedVis != null ? requestedVis : video.getVisibility())
				: ListeningVideoVisibility.PRIVATE;

		ListeningVideoCategory parsedCategory = parseCategoryOrNull(request.category());
		ListeningVideoCategory finalCategory = parsedCategory != null ? parsedCategory : video.getCategory();

		int durationSeconds = (request.durationSeconds() != null && request.durationSeconds() > 0)
				? request.durationSeconds()
				: Math.max(1, (int) Math.ceil(maxEndMs / 1000.0));

		video.updateDetails(
				youtubeVideoId,
				request.title().trim(),
				request.description() != null ? request.description().trim() : null,
				youtubeMetadataService.buildDefaultThumbnailUrl(youtubeVideoId),
				request.hskLevel() != null ? request.hskLevel() : video.getHskLevel(),
				finalCategory,
				durationSeconds,
				finalVisibility
		);
		ListeningVideoEntity savedVideo = videoRepository.save(video);

		// Xóa cues cũ và flush trước khi insert mới để tránh xung đột unique constraint (video_id, sort_order)
		cueRepository.deleteByVideoId(savedVideo.getId());
		cueRepository.flush();
		List<ListeningVideoCueEntity> savedCues = saveCueEntities(savedVideo.getId(), inputCues);

		log.info("Cập nhật bài nghe YouTube thành công: id={}, youtubeVideoId={}, cues={}, visibility={}, actorId={}",
				savedVideo.getId(), youtubeVideoId, savedCues.size(), finalVisibility, currentUser.getId());

		List<ListeningVideoCueDto> cueDtos = toCueDtos(savedCues);
		ListeningVideoProgressEntity progress = progressRepository.findByUserIdAndVideoId(currentUser.getId(), savedVideo.getId())
				.orElse(null);
		int lastCueIndex = progress != null ? Math.min(progress.getLastCueIndex(), Math.max(0, cueDtos.size() - 1)) : 0;
		boolean isCompleted = progress != null && Boolean.TRUE.equals(progress.getCompleted());

		return new ListeningVideoDetailResponse(
				savedVideo.getId(),
				savedVideo.getYoutubeVideoId(),
				savedVideo.getTitle(),
				savedVideo.getDescription(),
				resolveThumbnail(savedVideo),
				savedVideo.getHskLevel(),
				savedVideo.getCategory().name(),
				savedVideo.getCategory().getDisplayName(),
				savedVideo.getDurationSeconds(),
				savedVideo.getVisibility().name(),
				savedVideo.getPlayCount() != null ? savedVideo.getPlayCount() : 0L,
				true,
				List.of(),
				lastCueIndex,
				isCompleted,
				cueDtos
		);
	}

	@Transactional
	public ListeningVideoItemDto updateVisibility(
			UserEntity currentUser,
			Long videoId,
			String visibilityParam
	) {
		if (!hasRole(currentUser.getId(), RoleCode.ADMIN)) {
			throw new ApiException(ApiErrorCode.FORBIDDEN, "Chỉ quản trị viên mới có quyền thay đổi trạng thái công khai của bài nghe");
		}

		ListeningVideoVisibility targetVisibility = parseVisibilityOrNull(visibilityParam);
		if (targetVisibility == null) {
			throw new ApiException(ApiErrorCode.VALIDATION_FAILED, "visibility", "Trạng thái hiển thị phải là PUBLIC hoặc PRIVATE");
		}

		ListeningVideoEntity video = videoRepository.findById(videoId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.RESOURCE_NOT_FOUND, "Không tìm thấy bài luyện nghe"));

		video.updateVisibility(targetVisibility);
		ListeningVideoEntity saved = videoRepository.save(video);

		log.info("Cập nhật trạng thái hiển thị bài nghe: id={}, visibility={}, adminId={}",
				saved.getId(), targetVisibility, currentUser.getId());

		int cueCount = (int) cueRepository.countByVideoId(saved.getId());
		ListeningVideoProgressEntity prog = progressRepository.findByUserIdAndVideoId(currentUser.getId(), saved.getId())
				.orElse(null);
		int completedCount = prog != null ? Math.min(prog.getCompletedCount(), cueCount) : 0;
		int progressPercent = cueCount > 0 ? Math.min(100, (int) Math.round((completedCount * 100.0) / cueCount)) : 0;

		return new ListeningVideoItemDto(
				saved.getId(),
				saved.getYoutubeVideoId(),
				saved.getTitle(),
				saved.getDescription(),
				resolveThumbnail(saved),
				saved.getHskLevel(),
				saved.getCategory().name(),
				saved.getCategory().getDisplayName(),
				saved.getDurationSeconds(),
				saved.getVisibility().name(),
				saved.getPlayCount(),
				cueCount,
				completedCount,
				progressPercent,
				true,
				saved.getCreatedAt()
		);
	}

	@Transactional
	public void deleteVideo(UserEntity currentUser, Long videoId) {
		ListeningVideoEntity video = videoRepository.findById(videoId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.RESOURCE_NOT_FOUND, "Không tìm thấy bài luyện nghe"));

		boolean isOwner = video.getOwnerId().equals(currentUser.getId());
		boolean isAdmin = hasRole(currentUser.getId(), RoleCode.ADMIN);
		if (!isOwner && !isAdmin) {
			throw new ApiException(ApiErrorCode.FORBIDDEN, "Chỉ người tạo hoặc quản trị viên mới có quyền xóa bài nghe này");
		}

		videoRepository.delete(video);
	}

	@Transactional
	public UpdateListeningProgressResponse updateProgress(
			UserEntity currentUser,
			Long videoId,
			UpdateListeningProgressRequest request
	) {
		ListeningVideoEntity video = videoRepository.findById(videoId)
				.orElseThrow(() -> new ApiException(ApiErrorCode.RESOURCE_NOT_FOUND, "Không tìm thấy bài luyện nghe"));

		boolean isOwner = video.getOwnerId().equals(currentUser.getId());
		boolean isAdmin = hasRole(currentUser.getId(), RoleCode.ADMIN);
		if (video.getVisibility() == ListeningVideoVisibility.PRIVATE && !isOwner && !isAdmin) {
			throw new ApiException(ApiErrorCode.FORBIDDEN);
		}

		List<ListeningVideoCueEntity> cues = cueRepository.findByVideoIdOrderBySortOrderAsc(videoId);
		int totalCues = cues.size();
		Set<Long> validCueIds = new LinkedHashSet<>();
		for (ListeningVideoCueEntity c : cues) {
			validCueIds.add(c.getId());
		}

		ListeningVideoProgressEntity progress = progressRepository.findByUserIdAndVideoId(currentUser.getId(), videoId)
				.orElseGet(() -> new ListeningVideoProgressEntity(currentUser.getId(), videoId, totalCues));

		Set<Long> completedSet = new LinkedHashSet<>();
		if (Boolean.TRUE.equals(request.reset())) {
			completedSet.clear();
		} else {
			for (Long existingId : parseCompletedCueIds(progress.getCompletedCueIdsJson())) {
				if (validCueIds.contains(existingId)) {
					completedSet.add(existingId);
				}
			}
			if (request.completedCueId() != null) {
				if (!validCueIds.contains(request.completedCueId())) {
					throw new ApiException(ApiErrorCode.VALIDATION_FAILED, "completedCueId", "Câu lời thoại không thuộc bài nghe này");
				}
				completedSet.add(request.completedCueId());
			}
		}

		int lastCueIndex = request.lastCueIndex() != null
				? Math.min(Math.max(0, request.lastCueIndex()), Math.max(0, totalCues - 1))
				: (Boolean.TRUE.equals(request.reset()) ? 0 : progress.getLastCueIndex());

		List<Long> completedList = new ArrayList<>(completedSet);
		progress.updateProgress(serializeCompletedCueIds(completedList), completedList.size(), totalCues, lastCueIndex);
		progressRepository.save(progress);

		int xpAwarded = 0;
		if (Boolean.TRUE.equals(progress.getCompleted()) && totalCues > 0) {
			boolean awarded = xpLevelService.awardXp(
					currentUser,
					COMPLETION_XP_REWARD,
					"LISTENING_VIDEO_COMPLETION",
					"listening-video-" + videoId,
					"Hoàn thành luyện nghe chép chính tả: " + video.getTitle()
			);
			if (awarded) {
				xpAwarded = COMPLETION_XP_REWARD;
				streakService.recordDailyGoalCompletion(currentUser, LocalDate.now(StreakService.VN_ZONE));
			}
		}

		int progressPercent = totalCues > 0 ? Math.min(100, (int) Math.round((completedList.size() * 100.0) / totalCues)) : 0;

		return new UpdateListeningProgressResponse(
				completedList,
				completedList.size(),
				totalCues,
				progressPercent,
				Boolean.TRUE.equals(progress.getCompleted()),
				xpAwarded
		);
	}

	private boolean hasRole(Long userId, RoleCode code) {
		return userRoleRepository.existsByUser_IdAndRole_Code(userId, code);
	}

	private ListeningVideoCategory parseCategoryOrNull(String value) {
		if (value == null || value.isBlank() || "ALL".equalsIgnoreCase(value.trim())) {
			return null;
		}
		try {
			return ListeningVideoCategory.valueOf(value.trim().toUpperCase(Locale.ROOT));
		} catch (IllegalArgumentException ex) {
			throw new ApiException(ApiErrorCode.VALIDATION_FAILED, "category", "Danh mục bài nghe không hợp lệ: " + value);
		}
	}

	private int validateCuesAndGetMaxEndMs(List<CreateListeningVideoRequest.CueInput> inputCues) {
		int maxEndMs = 0;
		for (int i = 0; i < inputCues.size(); i++) {
			CreateListeningVideoRequest.CueInput c = inputCues.get(i);
			if (c.endMs() <= c.startMs()) {
				throw new ApiException(
						ApiErrorCode.VALIDATION_FAILED,
						"cues",
						String.format("Câu số %d có thời gian kết thúc phải lớn hơn thời gian bắt đầu", i + 1)
				);
			}
			if (c.endMs() > maxEndMs) {
				maxEndMs = c.endMs();
			}
		}
		return maxEndMs;
	}

	private List<ListeningVideoCueEntity> saveCueEntities(Long videoId, List<CreateListeningVideoRequest.CueInput> inputCues) {
		List<ListeningVideoCueEntity> cueEntities = new ArrayList<>(inputCues.size());
		for (int i = 0; i < inputCues.size(); i++) {
			CreateListeningVideoRequest.CueInput c = inputCues.get(i);
			cueEntities.add(new ListeningVideoCueEntity(
					videoId,
					i + 1,
					c.startMs(),
					c.endMs(),
					c.hanzi().trim(),
					c.pinyin() != null ? c.pinyin().trim() : "",
					c.translationVi() != null ? c.translationVi().trim() : ""
			));
		}
		return cueRepository.saveAll(cueEntities);
	}

	private List<ListeningVideoCueDto> toCueDtos(List<ListeningVideoCueEntity> cues) {
		return cues.stream()
				.map(c -> new ListeningVideoCueDto(
						c.getId(),
						c.getSortOrder(),
						c.getStartMs(),
						c.getEndMs(),
						c.getHanzi(),
						c.getPinyin(),
						c.getTranslationVi()
				))
				.toList();
	}

	private ListeningVideoVisibility parseVisibilityOrNull(String value) {
		if (value == null || value.isBlank() || "ALL".equalsIgnoreCase(value.trim())) {
			return null;
		}
		try {
			return ListeningVideoVisibility.valueOf(value.trim().toUpperCase(Locale.ROOT));
		} catch (IllegalArgumentException ex) {
			throw new ApiException(ApiErrorCode.VALIDATION_FAILED, "visibility", "Trạng thái hiển thị không hợp lệ: " + value);
		}
	}

	private ListeningVideoVisibility parseVisibilityOrDefault(String value, boolean canPublishPublic) {
		if (value == null || value.isBlank()) {
			return canPublishPublic ? ListeningVideoVisibility.PUBLIC : ListeningVideoVisibility.PRIVATE;
		}
		try {
			return ListeningVideoVisibility.valueOf(value.trim().toUpperCase(Locale.ROOT));
		} catch (IllegalArgumentException ex) {
			return ListeningVideoVisibility.PRIVATE;
		}
	}

	private String resolveThumbnail(ListeningVideoEntity v) {
		if (v.getThumbnailUrl() != null && !v.getThumbnailUrl().isBlank()) {
			return v.getThumbnailUrl();
		}
		return youtubeMetadataService.buildDefaultThumbnailUrl(v.getYoutubeVideoId());
	}

	private List<Long> parseCompletedCueIds(String json) {
		if (json == null || json.isBlank()) {
			return List.of();
		}
		try {
			return objectMapper.readValue(json, new TypeReference<List<Long>>() {});
		} catch (Exception ex) {
			return List.of();
		}
	}

	private String serializeCompletedCueIds(List<Long> ids) {
		try {
			return objectMapper.writeValueAsString(ids);
		} catch (Exception ex) {
			return "[]";
		}
	}
}

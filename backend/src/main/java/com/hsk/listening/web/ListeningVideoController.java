package com.hsk.listening.web;

import com.hsk.account.domain.UserEntity;
import com.hsk.account.repository.UserRepository;
import com.hsk.common.api.ApiErrorCode;
import com.hsk.common.api.ApiException;
import com.hsk.listening.dto.CreateListeningVideoRequest;
import com.hsk.listening.dto.EnrichCuesRequest;
import com.hsk.listening.dto.EnrichCuesResponse;
import com.hsk.listening.dto.ExtractCuesResponse;
import com.hsk.listening.dto.ExtractYouTubeCaptionsRequest;
import com.hsk.listening.dto.ListeningVideoDetailResponse;
import com.hsk.listening.dto.ListeningVideoItemDto;
import com.hsk.listening.dto.PreviewYouTubeRequest;
import com.hsk.listening.dto.PreviewYouTubeResponse;
import com.hsk.listening.dto.UpdateListeningProgressRequest;
import com.hsk.listening.dto.UpdateListeningProgressResponse;
import com.hsk.listening.dto.UpdateListeningVideoRequest;
import com.hsk.listening.dto.UpdateListeningVideoVisibilityRequest;
import com.hsk.listening.service.ListeningAutoExtractService;
import com.hsk.listening.service.ListeningVideoService;
import com.hsk.listening.service.YouTubeMetadataService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.io.IOException;
import java.security.Principal;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * REST Controller cho hệ thống Luyện nghe chép chính tả tương tác qua Video YouTube.
 */
@Validated
@RestController
@RequestMapping("/api/v1/listening-videos")
public class ListeningVideoController {

	private final ListeningVideoService listeningVideoService;
	private final YouTubeMetadataService youtubeMetadataService;
	private final ListeningAutoExtractService listeningAutoExtractService;
	private final UserRepository userRepository;

	public ListeningVideoController(
			ListeningVideoService listeningVideoService,
			YouTubeMetadataService youtubeMetadataService,
			ListeningAutoExtractService listeningAutoExtractService,
			UserRepository userRepository
	) {
		this.listeningVideoService = listeningVideoService;
		this.youtubeMetadataService = youtubeMetadataService;
		this.listeningAutoExtractService = listeningAutoExtractService;
		this.userRepository = userRepository;
	}

	private UserEntity requireUser(Principal principal) {
		if (principal == null) {
			throw new ApiException(ApiErrorCode.UNAUTHORIZED);
		}
		return userRepository.findByEmail(principal.getName())
				.orElseThrow(() -> new ApiException(ApiErrorCode.UNAUTHORIZED));
	}

	@GetMapping
	public ResponseEntity<List<ListeningVideoItemDto>> listVideos(
			@RequestParam(required = false) @Min(1) @Max(6) Integer hskLevel,
			@RequestParam(required = false) String category,
			@RequestParam(required = false) String visibility,
			@RequestParam(required = false) String q,
			Principal principal
	) {
		UserEntity user = requireUser(principal);
		return ResponseEntity.ok(listeningVideoService.listVideos(user, hskLevel, category, visibility, q));
	}

	@GetMapping("/{id}")
	public ResponseEntity<ListeningVideoDetailResponse> getVideoDetail(
			@PathVariable("id") Long id,
			Principal principal
	) {
		UserEntity user = requireUser(principal);
		return ResponseEntity.ok(listeningVideoService.getVideoDetail(user, id));
	}

	@PostMapping("/preview-youtube")
	public ResponseEntity<PreviewYouTubeResponse> previewYouTube(
			@Valid @RequestBody PreviewYouTubeRequest request,
			Principal principal
	) {
		requireUser(principal);
		return ResponseEntity.ok(youtubeMetadataService.previewYouTube(request.youtubeUrl()));
	}

	@PostMapping("/enrich-cues")
	public ResponseEntity<EnrichCuesResponse> enrichCues(
			@Valid @RequestBody EnrichCuesRequest request,
			Principal principal
	) {
		requireUser(principal);
		List<CreateListeningVideoRequest.CueInput> cues = (request.srtText() != null && !request.srtText().isBlank())
				? youtubeMetadataService.parseSrtOrVtt(request.srtText())
				: (request.cues() != null ? request.cues() : List.of());

		if (cues.isEmpty()) {
			throw new ApiException(
					ApiErrorCode.VALIDATION_FAILED,
					"srtText",
					"Không tìm thấy câu lời thoại hợp lệ. Vui lòng kiểm tra định dạng mốc thời gian (00:00:01,000 --> 00:00:04,000)."
			);
		}

		if (Boolean.TRUE.equals(request.enrichWithAi())) {
			YouTubeMetadataService.EnrichResult enriched = youtubeMetadataService.enrichCuesWithAi(cues);
			return ResponseEntity.ok(new EnrichCuesResponse(enriched.cues(), enriched.aiEnriched()));
		}

		return ResponseEntity.ok(new EnrichCuesResponse(cues, false));
	}

	@PostMapping("/extract-youtube-captions")
	public ResponseEntity<ExtractCuesResponse> extractYouTubeCaptions(
			@Valid @RequestBody ExtractYouTubeCaptionsRequest request,
			Principal principal
	) {
		requireUser(principal);
		boolean enrich = request.enrichWithAi() == null || Boolean.TRUE.equals(request.enrichWithAi());
		return ResponseEntity.ok(
				listeningAutoExtractService.extractFromYouTube(request.youtubeUrl(), request.preferredLang(), enrich)
		);
	}

	@PostMapping(value = "/transcribe-audio", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	public ResponseEntity<ExtractCuesResponse> transcribeAudio(
			@RequestParam("file") MultipartFile file,
			@RequestParam(value = "enrichWithAi", defaultValue = "true") boolean enrichWithAi,
			Principal principal
	) throws IOException {
		requireUser(principal);
		if (file == null || file.isEmpty()) {
			throw new ApiException(ApiErrorCode.VALIDATION_FAILED, "file", "Vui lòng chọn tệp âm thanh để bóc tách");
		}
		return ResponseEntity.ok(
				listeningAutoExtractService.transcribeAudio(
						file.getBytes(),
						file.getOriginalFilename(),
						file.getContentType(),
						enrichWithAi
				)
		);
	}

	@PostMapping
	public ResponseEntity<ListeningVideoDetailResponse> createVideo(
			@Valid @RequestBody CreateListeningVideoRequest request,
			Principal principal
	) {
		UserEntity user = requireUser(principal);
		ListeningVideoDetailResponse created = listeningVideoService.createVideo(user, request);
		return ResponseEntity.status(HttpStatus.CREATED).body(created);
	}

	@PutMapping("/{id}")
	public ResponseEntity<ListeningVideoDetailResponse> updateVideo(
			@PathVariable("id") Long id,
			@Valid @RequestBody UpdateListeningVideoRequest request,
			Principal principal
	) {
		UserEntity user = requireUser(principal);
		return ResponseEntity.ok(listeningVideoService.updateVideo(user, id, request));
	}

	@PatchMapping("/{id}/visibility")
	@PreAuthorize("hasRole('ADMIN')")
	public ResponseEntity<ListeningVideoItemDto> updateVisibility(
			@PathVariable("id") Long id,
			@Valid @RequestBody UpdateListeningVideoVisibilityRequest request,
			Principal principal
	) {
		UserEntity user = requireUser(principal);
		return ResponseEntity.ok(listeningVideoService.updateVisibility(user, id, request.visibility()));
	}

	@DeleteMapping("/{id}")
	public ResponseEntity<Void> deleteVideo(
			@PathVariable("id") Long id,
			Principal principal
	) {
		UserEntity user = requireUser(principal);
		listeningVideoService.deleteVideo(user, id);
		return ResponseEntity.noContent().build();
	}

	@PostMapping("/{id}/progress")
	public ResponseEntity<UpdateListeningProgressResponse> updateProgress(
			@PathVariable("id") Long id,
			@Valid @RequestBody UpdateListeningProgressRequest request,
			Principal principal
	) {
		UserEntity user = requireUser(principal);
		return ResponseEntity.ok(listeningVideoService.updateProgress(user, id, request));
	}
}


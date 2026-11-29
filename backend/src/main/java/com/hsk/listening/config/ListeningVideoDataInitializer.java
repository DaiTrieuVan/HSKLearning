package com.hsk.listening.config;

import com.hsk.account.domain.UserEntity;
import com.hsk.account.repository.UserRepository;
import com.hsk.listening.domain.ListeningVideoCategory;
import com.hsk.listening.domain.ListeningVideoCueEntity;
import com.hsk.listening.domain.ListeningVideoEntity;
import com.hsk.listening.domain.ListeningVideoVisibility;
import com.hsk.listening.repository.ListeningVideoCueRepository;
import com.hsk.listening.repository.ListeningVideoRepository;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Khởi tạo dữ liệu mẫu bài luyện nghe chép chính tả YouTube chuẩn HSK 1-3 (idempotent).
 * Chạy sau DataInitializer để đảm bảo tài khoản giáo viên mặc định đã tồn tại.
 */
@Component
@Order(20)
@Profile("!test & !test-h2")
public class ListeningVideoDataInitializer implements ApplicationRunner {

	private static final Logger log = LoggerFactory.getLogger(ListeningVideoDataInitializer.class);

	private final ListeningVideoRepository videoRepository;
	private final ListeningVideoCueRepository cueRepository;
	private final UserRepository userRepository;

	public ListeningVideoDataInitializer(
			ListeningVideoRepository videoRepository,
			ListeningVideoCueRepository cueRepository,
			UserRepository userRepository
	) {
		this.videoRepository = videoRepository;
		this.cueRepository = cueRepository;
		this.userRepository = userRepository;
	}

	@Override
	@Transactional
	public void run(ApplicationArguments args) {
		if (videoRepository.count() > 0) {
			return;
		}

		UserEntity owner = userRepository.findByEmailIgnoreCase("teacher1@hsk.com")
				.or(() -> userRepository.findByEmailIgnoreCase("admin@hsk.com"))
				.orElseGet(() -> userRepository.findAll().stream().findFirst().orElse(null));

		if (owner == null) {
			log.info("==> [ListeningVideoDataInitializer] Bỏ qua seed vì chưa có tài khoản người dùng.");
			return;
		}

		log.info("==> [ListeningVideoDataInitializer] Đang khởi tạo 6 bài luyện nghe YouTube mẫu (HSK 1 - HSK 3)...");

		seedVideo(
				owner.getId(),
				"9H4m1oG8G1A",
				"HSK 1 (3.0) - Bài 1: Xin chào! (你好)",
				"Luyện nghe chào hỏi cơ bản, thanh điệu thanh 3 biến điệu và hội thoại làm quen đầu tiên trong giáo trình HSK 1.",
				1,
				ListeningVideoCategory.HSK_3_0,
				54,
				List.of(
						cue(1, 0, 4000, "第一课", "Dì yī kè", "Bài 1"),
						cue(2, 4000, 7500, "你好", "Nǐ hǎo", "Xin chào"),
						cue(3, 7500, 11500, "您好", "Nín hǎo", "Chào ngài (trang trọng)"),
						cue(4, 11500, 16000, "你们好", "Nǐmen hǎo", "Chào các bạn"),
						cue(5, 16000, 21000, "对不起", "Duìbuqǐ", "Xin lỗi"),
						cue(6, 21000, 26000, "没关系", "Méi guānxi", "Không có gì / Không sao đâu"),
						cue(7, 26000, 32000, "老师好", "Lǎoshī hǎo", "Em chào thầy/cô ạ"),
						cue(8, 32000, 38000, "同学们好", "Tóngxuémen hǎo", "Chào các em học sinh")
				)
		);

		seedVideo(
				owner.getId(),
				"p3S8E7d0n0w",
				"HSK 1 (3.0) - Bài 2: Cảm ơn bạn (谢谢你)",
				"Thực hành mẫu câu cảm ơn, đáp lại lời cảm ơn và chào tạm biệt tự nhiên như người bản xứ.",
				1,
				ListeningVideoCategory.HSK_3_0,
				58,
				List.of(
						cue(1, 0, 4000, "第二课", "Dì èr kè", "Bài 2"),
						cue(2, 4000, 8500, "谢谢你", "Xièxie nǐ", "Cảm ơn bạn"),
						cue(3, 8500, 13000, "不客气", "Bú kèqi", "Đừng khách sáo"),
						cue(4, 13000, 18500, "谢谢老师", "Xièxie lǎoshī", "Cảm ơn thầy/cô"),
						cue(5, 18500, 23500, "不谢", "Bú xiè", "Không có gì"),
						cue(6, 23500, 28500, "再见", "Zàijiàn", "Tạm biệt"),
						cue(7, 28500, 34000, "明天见", "Míngtiān jiàn", "Hẹn gặp lại ngày mai")
				)
		);

		seedVideo(
				owner.getId(),
				"R2x3pL8nK9Q",
				"HSK 1 - Bài 3: Bạn tên là gì? (你叫什么名字)",
				"Hội thoại hỏi tên, giới thiệu quốc tịch và nghề nghiệp quen thuộc trong bài khóa HSK 1.",
				1,
				ListeningVideoCategory.HSK_2_0,
				68,
				List.of(
						cue(1, 0, 5000, "你叫什么名字", "Nǐ jiào shénme míngzi", "Bạn tên là gì?"),
						cue(2, 5000, 10500, "我叫李月", "Wǒ jiào Lǐ Yuè", "Tôi tên là Lý Nguyệt"),
						cue(3, 10500, 16500, "你是老师吗", "Nǐ shì lǎoshī ma", "Bạn có phải là giáo viên không?"),
						cue(4, 16500, 23000, "我不是老师，我是学生", "Wǒ bú shì lǎoshī, wǒ shì xuésheng", "Tôi không phải giáo viên, tôi là học sinh"),
						cue(5, 23000, 29500, "你是中国人吗", "Nǐ shì Zhōngguórén ma", "Bạn là người Trung Quốc phải không?"),
						cue(6, 29500, 36500, "我不是中国人，我是越南人", "Wǒ bú shì Zhōngguórén, wǒ shì Yuènánrén", "Tôi không phải người Trung Quốc, tôi là người Việt Nam")
				)
		);

		seedVideo(
				owner.getId(),
				"K5v7J2mN4wE",
				"HSK 2 (3.0) - Bài 1: Tháng 9 đi Bắc Kinh du lịch là tốt nhất",
				"Luyện nghe câu so sánh, nói về thời tiết bốn mùa và kế hoạch du lịch Trung Quốc.",
				2,
				ListeningVideoCategory.HSK_3_0,
				76,
				List.of(
						cue(1, 0, 6000, "你要去北京旅游吗", "Nǐ yào qù Běijīng lǚyóu ma", "Bạn sắp đi Bắc Kinh du lịch à?"),
						cue(2, 6000, 13000, "九月去北京旅游最好", "Jiǔyuè qù Běijīng lǚyóu zuì hǎo", "Tháng 9 đi Bắc Kinh du lịch là tốt nhất"),
						cue(3, 13000, 19500, "为什么呢", "Wèishénme ne", "Tại sao thế?"),
						cue(4, 19500, 27500, "九月的北京天气不冷也不热", "Jiǔyuè de Běijīng tiānqì bù lěng yě bú rè", "Thời tiết Bắc Kinh tháng 9 không lạnh cũng không nóng"),
						cue(5, 27500, 35000, "你喜欢什么运动", "Nǐ xǐhuan shénme yùndòng", "Bạn thích môn thể thao nào?"),
						cue(6, 35000, 42500, "我最喜欢踢足球", "Wǒ zuì xǐhuan tī zúqiú", "Tôi thích đá bóng nhất")
				)
		);

		seedVideo(
				owner.getId(),
				"L8n4T6qP2mB",
				"Giao tiếp thực tế: Gọi đồ uống tại quán trà sữa",
				"Đoạn hội thoại giao tiếp đời sống cực thực tế khi đi mua trà sữa, chọn mức đường và mức đá.",
				2,
				ListeningVideoCategory.DAILY_CONVERSATION,
				65,
				List.of(
						cue(1, 0, 5500, "欢迎光临，请问您要喝点儿什么", "Huānyíng guānglín, qǐngwèn nín yào hē diǎnr shénme", "Hoan nghênh quý khách, xin hỏi bạn muốn uống gì?"),
						cue(2, 5500, 12000, "我要一杯珍珠奶茶", "Wǒ yào yì bēi zhēnzhū nǎichá", "Cho tôi một ly trà sữa trân châu"),
						cue(3, 12000, 18000, "要大杯还是中杯", "Yào dàbēi háishi zhōngbēi", "Bạn lấy ly lớn hay ly vừa?"),
						cue(4, 18000, 24500, "中杯，少冰，半糖", "Zhōngbēi, shǎo bīng, bàn táng", "Ly vừa, ít đá, nửa đường"),
						cue(5, 24500, 31000, "一共十八块钱", "Yígòng shíbā kuài qián", "Tổng cộng 18 tệ ạ"),
						cue(6, 31000, 37000, "好的，我用微信支付", "Hǎo de, wǒ yòng Wēixìn zhīfù", "Được rồi, tôi thanh toán bằng WeChat")
				)
		);

		seedVideo(
				owner.getId(),
				"M4c9W1xR7sK",
				"HSK 3 (3.0) - Bài 1: Cuối tuần bạn có dự định gì không?",
				"Nâng cao khả năng nghe hiểu câu phức và cách diễn đạt dự định, rủ rê bạn bè cuối tuần.",
				3,
				ListeningVideoCategory.HSK_3_0,
				82,
				List.of(
						cue(1, 0, 6500, "周末你有什么打算", "Zhōumò nǐ yǒu shénme dǎsuàn", "Cuối tuần bạn có dự định gì không?"),
						cue(2, 6500, 14500, "我早就想好了，请你吃饭看电影", "Wǒ zǎojiù xiǎnghǎo le, qǐng nǐ chīfàn kàn diànyǐng", "Tôi nghĩ xong từ sớm rồi, mời bạn đi ăn và xem phim"),
						cue(3, 14500, 22000, "喝咖啡怎么样", "Hē kāfēi zěnmeyàng", "Đi uống cà phê thì sao?"),
						cue(4, 22000, 30500, "我已经把作业写完了", "Wǒ yǐjīng bǎ zuòyè xiěwán le", "Tôi đã làm xong bài tập về nhà rồi"),
						cue(5, 30500, 39000, "那我们星期六上午九点见吧", "Nà wǒmen Xīngqīliù shàngwǔ jiǔ diǎn jiàn ba", "Vậy chúng ta hẹn 9 giờ sáng thứ Bảy gặp nhau nhé")
				)
		);

		log.info("==> [ListeningVideoDataInitializer] Hoàn tất seed 6 bài luyện nghe YouTube mẫu!");
	}

	private void seedVideo(
			Long ownerId,
			String youtubeVideoId,
			String title,
			String description,
			int hskLevel,
			ListeningVideoCategory category,
			int durationSeconds,
			List<CueSeed> cueSeeds
	) {
		ListeningVideoEntity saved = videoRepository.save(new ListeningVideoEntity(
				ownerId,
				youtubeVideoId,
				title,
				description,
				"https://i.ytimg.com/vi/" + youtubeVideoId + "/hqdefault.jpg",
				hskLevel,
				category,
				durationSeconds,
				ListeningVideoVisibility.PUBLIC
		));

		List<ListeningVideoCueEntity> cues = cueSeeds.stream()
				.map(s -> new ListeningVideoCueEntity(
						saved.getId(),
						s.sortOrder(),
						s.startMs(),
						s.endMs(),
						s.hanzi(),
						s.pinyin(),
						s.translationVi()
				))
				.toList();
		cueRepository.saveAll(cues);
	}

	private CueSeed cue(int sortOrder, int startMs, int endMs, String hanzi, String pinyin, String translationVi) {
		return new CueSeed(sortOrder, startMs, endMs, hanzi, pinyin, translationVi);
	}

	private record CueSeed(int sortOrder, int startMs, int endMs, String hanzi, String pinyin, String translationVi) {}
}


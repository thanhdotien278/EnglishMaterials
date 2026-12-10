export type Locale = 'vi' | 'en';

export const DEFAULT_LOCALE: Locale = 'vi';
export const LOCALE_STORAGE_KEY = 'em_locale';

const vi = {
  'brand.name': 'EnglishMaterials',
  'brand.subtitle': 'Cổng học tập Tiếng Anh',
  'brand.badge': 'Học thuật',

  'nav.group.public': 'Khám phá',
  'nav.group.student': 'Học viên',
  'nav.group.teacher': 'Giảng viên',
  'nav.group.admin': 'Quản trị',
  'nav.group.account': 'Tài khoản',

  'nav.home': 'Trang chủ',
  'nav.courses': 'Kho khóa học',
  'nav.writingGuides': 'Lý thuyết viết',
  'nav.myResults': 'Kết quả của tôi',
  'nav.writingPractice': 'Phòng luyện viết',
  'nav.teacherClasses': 'Quản lý lớp học',
  'nav.teacherGrading': 'Chấm bài',
  'nav.teacherReports': 'Báo cáo lớp',
  'nav.adminOverview': 'Quản trị hệ thống',
  'nav.adminAccounts': 'Quản lý tài khoản',
  'nav.adminLessons': 'Quản lý bài giảng',
  'nav.adminSettings': 'Cài đặt hệ thống',
  'nav.profile': 'Hồ sơ cá nhân',

  'shell.skipToContent': 'Chuyển tới nội dung chính',
  'shell.openMenu': 'Mở menu điều hướng',
  'shell.closeMenu': 'Đóng menu điều hướng',
  'shell.collapseSidebar': 'Thu gọn thanh bên',
  'shell.expandSidebar': 'Mở rộng thanh bên',
  'shell.guestBadge': 'Khách',
  'shell.signIn': 'Đăng nhập',
  'shell.signOut': 'Đăng xuất',
  'shell.signOutError': 'Đăng xuất thất bại. Vui lòng thử lại.',
  'shell.mustChangePasswordBadge': 'Đổi mật khẩu',
  'shell.langToggleLabel': 'Chuyển ngôn ngữ giao diện',
  'shell.themeToDark': 'Chuyển sang giao diện tối',
  'shell.themeToLight': 'Chuyển sang giao diện sáng',
  'shell.themeLight': 'Sáng',
  'shell.themeDark': 'Tối',
  'shell.maintenance.badge': 'Đang bảo trì',
  'shell.maintenance.adminNotice':
    'Chế độ bảo trì đang bật cho học viên và giảng viên.',
  'shell.maintenance.manageLink': 'Quản lý trong Cài đặt',
  'shell.maintenance.supportPrefix': 'Hỗ trợ:',
  'shell.announcement.badge': 'Thông báo hệ thống',

  'auth.backHome': 'Về trang chủ',
  'auth.loginTitle': 'Đăng nhập tài khoản',
  'auth.loginSubtitle':
    'Đăng nhập bằng Google, Email hoặc Tên đăng nhập (mã học viên) của bạn.',
  'auth.registerTitle': 'Tạo tài khoản mới',
  'auth.registerSubtitle':
    'Lưu tiến độ học tập, điểm Rubric và bài luyện viết vào hồ sơ cá nhân.',
  'auth.continueWithGoogle': 'Tiếp tục với Google',
  'auth.orDivider': 'hoặc',
  'auth.identifierLabel': 'Email hoặc Tên đăng nhập',
  'auth.identifierPlaceholder': 'name@example.com hoặc ck1_51_hv07',
  'auth.nameLabel': 'Họ và tên',
  'auth.namePlaceholder': 'Nguyễn Văn A',
  'auth.emailLabel': 'Email',
  'auth.emailPlaceholder': 'name@example.com',
  'auth.usernameOptionalLabel': 'Tên đăng nhập (tùy chọn)',
  'auth.usernamePlaceholder': 'vd: ck1_51_hv07',
  'auth.usernameHint':
    '3–30 ký tự gồm chữ cái, số, dấu gạch dưới (_), chấm (.) hoặc gạch ngang (-).',
  'auth.passwordLabel': 'Mật khẩu',
  'auth.passwordPlaceholder': '••••••••',
  'auth.confirmPasswordLabel': 'Xác nhận mật khẩu',
  'auth.loginSubmit': 'Đăng nhập',
  'auth.loginSubmitting': 'Đang đăng nhập...',
  'auth.registerSubmit': 'Đăng ký',
  'auth.registerSubmitting': 'Đang tạo tài khoản...',
  'auth.noAccountPrompt': 'Chưa có tài khoản?',
  'auth.goToRegister': 'Đăng ký ngay',
  'auth.hasAccountPrompt': 'Đã có tài khoản?',
  'auth.goToLogin': 'Đăng nhập',
  'auth.error.invalidCredentials':
    'Thông tin đăng nhập hoặc mật khẩu không chính xác.',
  'auth.error.emailTaken': 'Email này đã được sử dụng cho một tài khoản khác.',
  'auth.error.usernameTaken': 'Tên đăng nhập này đã có người sử dụng.',
  'auth.error.invalidUsername':
    'Tên đăng nhập không hợp lệ (3–30 ký tự: chữ, số, _, ., -).',
  'auth.error.invalidEmail': 'Địa chỉ email không hợp lệ.',
  'auth.error.invalidName': 'Họ và tên phải từ 2 đến 100 ký tự.',
  'auth.error.passwordTooShort': 'Mật khẩu phải có ít nhất 8 ký tự.',
  'auth.error.passwordTooLong': 'Mật khẩu không được vượt quá 128 ký tự.',
  'auth.error.passwordUnchanged': 'Mật khẩu mới phải khác mật khẩu hiện tại.',
  'auth.error.passwordMismatch': 'Mật khẩu xác nhận không khớp.',
  'auth.error.invalidCurrentPassword': 'Mật khẩu hiện tại không đúng.',
  'auth.error.studentCodeTooLong': 'Mã học viên tối đa 32 ký tự.',
  'auth.error.oauthFailed': 'Đăng nhập Google không thành công hoặc đã bị hủy.',
  'auth.error.googleNotConfigured':
    'Đăng nhập Google chưa được cấu hình trên môi trường này.',
  'auth.error.requiredField': 'Vui lòng điền đầy đủ thông tin bắt buộc.',
  'auth.error.generic': 'Không thể xử lý yêu cầu. Vui lòng thử lại.',
  'auth.error.accountInactive':
    'Tài khoản của bạn đã bị khóa. Vui lòng liên hệ giáo viên hoặc quản trị viên để được hỗ trợ.',
  'auth.inactive.title': 'Tài khoản đang bị khóa',
  'auth.inactive.description':
    'Tài khoản này đã bị tạm khóa bởi quản trị viên. Toàn bộ dữ liệu học tập và điểm số của bạn vẫn được giữ nguyên. Vui lòng liên hệ giáo viên hoặc quản trị viên để mở lại quyền truy cập.',
  'auth.inactive.signOut': 'Đăng xuất',
  'auth.inactive.signingOut': 'Đang đăng xuất...',
  'auth.inactive.backToLogin': 'Quay lại trang đăng nhập',
  'auth.registrationClosed.title': 'Đăng ký tự do đã đóng',
  'auth.registrationClosed.description':
    'Hệ thống vận hành theo mô hình lớp học nội bộ. Tài khoản học viên và giảng viên được cấp bởi giáo viên hoặc quản trị viên.',
  'auth.internalAccountNotice':
    'Hệ thống nội bộ: vui lòng sử dụng tài khoản được cấp bởi giáo viên hoặc quản trị viên.',
  'auth.forgotPasswordLink': 'Quên mật khẩu?',
  'auth.forgot.title': 'Quên mật khẩu',
  'auth.forgot.subtitle':
    'Nhập email tài khoản để nhận liên kết đặt lại mật khẩu.',
  'auth.forgot.submit': 'Gửi liên kết đặt lại',
  'auth.forgot.submitting': 'Đang gửi yêu cầu...',
  'auth.forgot.sentTitle': 'Đã ghi nhận yêu cầu',
  'auth.forgot.sentDescription':
    'Nếu email này tồn tại và đang hoạt động trong hệ thống, liên kết đặt lại mật khẩu đã được gửi.',
  'auth.reset.title': 'Đặt lại mật khẩu mới',
  'auth.reset.subtitle': 'Nhập mật khẩu mới tối thiểu 8 ký tự.',
  'auth.reset.newPasswordLabel': 'Mật khẩu mới',
  'auth.reset.submit': 'Cập nhật mật khẩu',
  'auth.reset.submitting': 'Đang cập nhật...',
  'auth.reset.invalidToken':
    'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.',
  'auth.reset.requestNewLink': 'Yêu cầu liên kết mới',
  'auth.reset.successNotice':
    'Mật khẩu đã được đặt lại thành công. Bạn có thể đăng nhập bằng mật khẩu mới.',

  'profile.title': 'Hồ sơ cá nhân',
  'profile.subtitle':
    'Quản lý thông tin tài khoản, ngôn ngữ ưu tiên và bảo mật mật khẩu.',
  'profile.mustChangeBannerTitle': 'Yêu cầu đổi mật khẩu tạm',
  'profile.mustChangeBannerDesc':
    'Tài khoản của bạn đang dùng mật khẩu tạm. Vui lòng cập nhật mật khẩu mới bên dưới để hoàn tất bảo mật.',
  'profile.accountInfoTitle': 'Thông tin tài khoản',
  'profile.accountInfoDesc':
    'Cập nhật tên hiển thị, mã học viên và ngôn ngữ mặc định cho tài khoản của bạn.',
  'profile.roleLabel': 'Vai trò',
  'profile.emailLabel': 'Email tài khoản',
  'profile.usernameLabel': 'Tên đăng nhập',
  'profile.usernameEmpty': 'Chưa thiết lập',
  'profile.studentCodeLabel': 'Mã học viên',
  'profile.studentCodePlaceholder': 'vd: HV07',
  'profile.preferredLangLabel': 'Ngôn ngữ giao diện ưa thích',
  'profile.langOptionVi': 'Tiếng Việt (vi)',
  'profile.langOptionEn': 'English (en)',
  'profile.saveButton': 'Lưu thay đổi',
  'profile.savingButton': 'Đang lưu...',
  'profile.saveSuccess': 'Đã cập nhật hồ sơ cá nhân thành công.',
  'profile.passwordSectionTitle': 'Đổi mật khẩu',
  'profile.passwordSectionDesc':
    'Sử dụng mật khẩu tối thiểu 8 ký tự để bảo vệ tài khoản học tập của bạn.',
  'profile.currentPasswordLabel': 'Mật khẩu hiện tại',
  'profile.newPasswordLabel': 'Mật khẩu mới',
  'profile.confirmNewPasswordLabel': 'Xác nhận mật khẩu mới',
  'profile.changePasswordButton': 'Cập nhật mật khẩu',
  'profile.changingPasswordButton': 'Đang cập nhật...',
  'profile.changePasswordSuccess': 'Đổi mật khẩu thành công.',
  'profile.oauthOnlyNotice':
    'Tài khoản này đăng nhập qua Google nên không sử dụng mật khẩu cục bộ.',
  'profile.joinClassTitle': 'Tham gia lớp học bằng Join Code',
  'profile.joinClassDesc':
    'Nhập Join Code do giảng viên cung cấp cùng mã học viên của bạn trong lớp (vd: HV07) để mở khóa bài tập và kết quả.',
  'profile.joinCodeLabel': 'Mã tham gia lớp (Join Code)',
  'profile.joinCodePlaceholder': 'vd: ABCD-2345',
  'profile.joinCodeHint':
    '4–24 ký tự gồm chữ in hoa, số hoặc dấu gạch ngang (-).',
  'profile.joinStudentCodeLabel': 'Mã học viên trong lớp',
  'profile.joinStudentCodePlaceholder': 'vd: HV07',
  'profile.joinStudentCodeHint':
    '1–32 ký tự chữ, số, dấu gạch dưới (_), chấm (.) hoặc gạch ngang (-).',
  'profile.joinSubmitButton': 'Tham gia lớp',
  'profile.joiningButton': 'Đang ghi danh...',
  'profile.joinSuccess': 'Bạn đã tham gia lớp học thành công.',
  'profile.myClassesTitle': 'Lớp học của tôi',
  'profile.myClassesCountSuffix': 'lớp đã ghi danh',
  'profile.myClassesEmptyTitle': 'Bạn chưa tham gia lớp học nào',
  'profile.myClassesEmptyDesc':
    'Nhập Join Code từ giảng viên ở biểu mẫu bên cạnh để ghi danh vào lớp của bạn.',
  'profile.enrolledStudentCodePrefix': 'Mã HV',
  'profile.enrolledCourseLink': 'Mở tài nguyên khóa học',
  'profile.joinError.joinCodeRequired': 'Vui lòng nhập Join Code của lớp.',
  'profile.joinError.invalidJoinCode':
    'Join Code không hợp lệ (4–24 ký tự A–Z, 0–9 hoặc -).',
  'profile.joinError.studentCodeRequired':
    'Vui lòng nhập mã học viên trong lớp.',
  'profile.joinError.invalidStudentCode':
    'Mã học viên không hợp lệ (tối đa 32 ký tự chữ, số, _, ., -).',
  'profile.joinError.notFound':
    'Không tìm thấy lớp học khớp với Join Code này.',
  'profile.joinError.classInactive': 'Lớp học này hiện đã đóng ghi danh.',
  'profile.joinError.alreadyEnrolled':
    'Bạn đã ghi danh vào lớp học này trước đó rồi.',
  'profile.joinError.alreadyEnrolledInCourse':
    'Bạn đã tham gia một lớp đang hoạt động thuộc khóa học này rồi. Mỗi học viên chỉ được tham gia tối đa 1 lớp cho mỗi khóa học.',
  'profile.joinError.validation':
    'Thông tin tham gia lớp không hợp lệ. Vui lòng kiểm tra lại.',
  'profile.joinError.generic':
    'Không thể tham gia lớp học lúc này. Vui lòng thử lại.',

  'state.loadingTitle': 'Đang tải dữ liệu',
  'state.loadingDesc': 'Vui lòng chờ trong giây lát...',
  'state.emptyTitle': 'Chưa có dữ liệu',
  'state.emptyDesc': 'Nội dung sẽ hiển thị tại đây khi sẵn sàng.',
  'state.errorTitle': 'Không thể tải dữ liệu',
  'state.errorDesc': 'Đã xảy ra sự cố kết nối. Vui lòng thử lại.',
  'state.retry': 'Thử lại',

  'home.eyebrow': 'Cổng học tập thống nhất · EnglishMaterials',
  'home.heroTitle':
    'Không gian học Tiếng Anh, kiểm tra và theo dõi kết quả trên một cổng duy nhất',
  'home.heroDesc':
    'Khám phá ngay sổ tay, kho IELTS và cẩm nang viết mở công khai, hoặc đăng nhập bằng tài khoản cá nhân để mở khóa học liệu theo lớp và bảng điểm Rubric.',
  'home.ctaExploreCourses': 'Mở Kho khóa học',
  'home.ctaSignIn': 'Đăng nhập tài khoản',
  'home.ctaRegister': 'Đăng ký học viên',
  'home.statsCoursesLabel': 'Chương trình đào tạo',
  'home.statsPublicLabel': 'Tài liệu mở công khai',
  'home.statsTotalLabel': 'Tổng tài nguyên kết nối',
  'home.programsTitle': '6 Chương trình Đào tạo Cốt lõi',
  'home.programsSubtitle':
    'Mỗi chương trình hiển thị rõ phạm vi công khai cho khách và học liệu yêu cầu đăng nhập theo lớp.',
  'home.programViewResources': 'Xem tài nguyên',
  'home.programLevelLabel': 'Trình độ',
  'home.featuredTitle': 'Học liệu Mở Tiêu biểu',
  'home.featuredSubtitle':
    'Khách chưa đăng nhập có thể mở trực tiếp các tài liệu công khai dưới đây ở tab mới; nội dung học thuật tiếng Anh giữ nguyên tiếng Anh.',
  'home.featuredSubtitleAuthenticated':
    'Truy cập nhanh các học liệu mở công khai tiêu biểu ở tab mới; nội dung học thuật tiếng Anh luôn được giữ nguyên bản tiếng Anh.',
  'home.featuredViewAll': 'Xem toàn bộ trên Kho khóa học',
  'home.dashboardEyebrow': 'Bảng điều khiển cá nhân',
  'home.dashboardGreeting': 'Xin chào',
  'home.dashboardStudentDesc':
    'Truy cập nhanh khóa học đang theo, kết quả chấm điểm Rubric, phòng luyện viết và hồ sơ cá nhân của bạn.',
  'home.dashboardTeacherDesc':
    'Điều phối lớp học phụ trách, xử lý hàng đợi chấm bài viết, theo dõi báo cáo lớp và mở tài nguyên giảng dạy.',
  'home.dashboardAdminDesc':
    'Quản trị lớp học, phân công đa giảng viên, theo dõi chấm chữa và vận hành toàn bộ hệ sinh thái khóa học.',
  'home.mustChangePasswordTitle': 'Bạn đang sử dụng mật khẩu tạm thời',
  'home.mustChangePasswordDesc':
    'Vui lòng vào Hồ sơ cá nhân để cập nhật mật khẩu mới bảo vệ tài khoản của bạn.',
  'home.mustChangePasswordCta': 'Đổi mật khẩu ngay',
  'home.quickActionsTitle': 'Lối tắt theo vai trò',
  'home.quickAction.coursesTitle': 'Kho khóa học (Course Hub)',
  'home.quickAction.coursesDesc':
    'Tìm kiếm, lọc và mở toàn bộ 6 chương trình cùng liên kết tài nguyên cũ ở tab mới.',
  'home.quickAction.myResultsTitle': 'Kết quả của tôi',
  'home.quickAction.myResultsDesc':
    'Xem điểm từng tiêu chí Rubric, lỗi sai highlight và bài viết mẫu đã công bố.',
  'home.quickAction.writingTitle': 'Phòng luyện viết',
  'home.quickAction.writingDesc':
    'Luyện viết bấm giờ theo khung câu, đoạn văn, VSTEP Task 1 và bài luận.',
  'home.quickAction.profileTitle': 'Hồ sơ & Tham gia lớp',
  'home.quickAction.profileDesc':
    'Cập nhật thông tin cá nhân, đổi mật khẩu và thiết lập ngôn ngữ ưa thích.',
  'home.quickAction.teacherHubTitle': 'Cổng Giảng viên',
  'home.quickAction.teacherHubDesc':
    'Trang tổng quan điều hướng nhanh toàn bộ không gian giảng dạy và vận hành lớp.',
  'home.quickAction.teacherGradingTitle': 'Hàng đợi chấm bài',
  'home.quickAction.teacherGradingDesc':
    'Chấm chữa bài nộp, gắn mã lỗi inline và công bố điểm cho học viên.',
  'home.quickAction.teacherClassesTitle': 'Quản lý lớp học',
  'home.quickAction.teacherClassesDesc':
    'Theo dõi danh sách lớp, Join Code và ghi danh học viên theo lớp.',
  'home.quickAction.teacherReportsTitle': 'Báo cáo & Lỗi phổ biến',
  'home.quickAction.teacherReportsDesc':
    'Xem phân bố điểm, tỷ lệ hoàn thành và Top lỗi sai phổ biến của lớp.',
  'home.quickAction.adminTitle': 'Quản trị hệ thống',
  'home.quickAction.adminDesc':
    'Quản lý cấu hình chương trình, tài khoản và phân quyền giảng viên.',
  'home.myClassesTitle': 'Lớp học của tôi',
  'home.myClassesSubtitle':
    'Các lớp bạn đã ghi danh để làm bài viết và theo dõi bảng điểm Rubric.',
  'home.myClassesJoinCta': 'Tham gia lớp mới',
  'home.myClassesEmptyTitle': 'Bạn chưa tham gia lớp học nào',
  'home.myClassesEmptyDesc':
    'Nhập Join Code và mã học viên trong Hồ sơ cá nhân để mở khóa học liệu lớp.',
  'home.myClassesEmptyCta': 'Tham gia lớp bằng Join Code',
  'home.myClassesStudentCodeLabel': 'Mã HV',
  'home.myClassesOpenCourse': 'Xem tài nguyên khóa',

  'courses.title': 'Kho Khóa học & Cầu nối Tài nguyên',
  'courses.subtitle':
    'Tìm kiếm và lọc toàn bộ sổ tay, bài giảng, bài kiểm tra, hướng dẫn viết và ngân hàng nói trên một cổng thống nhất.',
  'courses.guestBannerTitle': 'Bạn đang duyệt ở chế độ Khách',
  'courses.guestBannerDesc':
    'Các tài liệu gắn nhãn Mở công khai có thể mở ngay ở tab mới. Học liệu theo lớp cần đăng nhập tài khoản cá nhân để mở khóa.',
  'courses.guestBannerCta': 'Đăng nhập để mở khóa',
  'courses.allCourses': 'Tất cả khóa học',
  'courses.searchLabel': 'Tìm kiếm tài nguyên',
  'courses.searchPlaceholder':
    'Tìm theo tên bài học, Unit, trình độ hoặc từ khóa (vd: VSTEP, Sport, IELTS)...',
  'courses.publicOnlyLabel': 'Chỉ tài liệu mở công khai',
  'courses.typeFilterLabel': 'Lọc theo loại tài nguyên',
  'courses.type.all': 'Tất cả loại',
  'courses.type.handbook': 'Sổ tay',
  'courses.type.lesson': 'Bài giảng',
  'courses.type.review-test': 'Kiểm tra bài cũ',
  'courses.type.mock-test': 'Thi thử',
  'courses.type.guide': 'Hướng dẫn viết',
  'courses.type.practice': 'Luyện viết',
  'courses.type.speaking': 'Ngân hàng nói',
  'courses.type.library': 'Kho tài liệu',
  'courses.badgePublic': 'Mở công khai',
  'courses.badgeLoginRequired': 'Yêu cầu đăng nhập',
  'courses.badgeClassAccess': 'Học liệu lớp',
  'courses.badgeClassRequired': 'Cần tham gia lớp',
  'courses.openCountShort': 'mở',
  'courses.openNewTab': 'Mở tài nguyên',
  'courses.openNewTabAria': 'Mở tài nguyên trong tab mới',
  'courses.signInToUnlock': 'Đăng nhập để mở',
  'courses.joinClassToUnlock': 'Vào lớp để mở khóa',
  'courses.teacherClassRequiredCta': 'Xem lớp được phân công',
  'courses.resourceCountLabel': 'tài nguyên',
  'courses.resultsSummaryPrefix': 'Đang hiển thị',
  'courses.clearFilters': 'Xóa bộ lọc',
  'courses.emptyTitle': 'Không tìm thấy tài nguyên phù hợp',
  'courses.emptyDesc':
    'Hãy thử từ khóa khác hoặc xóa bộ lọc khóa học / loại tài nguyên để xem đầy đủ danh mục.',
  'courses.manageLessonsLink': 'Quản lý bài giảng & URL',

  'rbac.forbiddenCode': '403 Forbidden',
  'rbac.forbiddenTitle': 'Bạn không có quyền truy cập trang này',
  'rbac.forbiddenDesc':
    'Tài khoản hiện tại không đủ quyền hạn để xem khu vực này. Vui lòng quay về trang chủ hoặc kiểm tra vai trò trong hồ sơ cá nhân.',
  'rbac.backHome': 'Về trang chủ',
  'rbac.goProfile': 'Xem hồ sơ cá nhân',

  'workspace.comingSoonBadge': 'Đang hoàn thiện tính năng',
  'workspace.writingPracticeDesc':
    'Phòng luyện viết bấm giờ đa chế độ có lưu nháp tự động đang được xây dựng cho giai đoạn tiếp theo.',
  'workspace.teacherOverviewDesc':
    'Khu vực điều phối lớp học, chấm bài và theo dõi báo cáo tiến độ dành cho giảng viên.',
  'workspace.teacherGradingDesc':
    'Hàng đợi chấm bài tập trung và màn hình chấm 2 cột có gắn lỗi inline đang được hoàn thiện.',
  'workspace.adminOverviewDesc':
    'Trung tâm quản trị toàn hệ thống, cấu hình vai trò và giám sát lớp học dành cho quản trị viên.',

  'classes.title': 'Quản lý Lớp học & Giảng viên',
  'classes.subtitle':
    'Tạo lớp theo khóa học, quản lý Join Code, hạn mức AI hàng ngày và phân công giảng viên phụ trách từng lớp.',
  'classes.teacherSubtitle':
    'Theo dõi danh sách các lớp bạn được phân công phụ trách, trạng thái lớp, hạn mức AI và Join Code.',
  'classes.scopeAdminBadge': 'Toàn quyền quản trị',
  'classes.scopeTeacherBadge': 'Chỉ lớp được phân công',
  'classes.teacherScopeNotice':
    'Bạn đang xem các lớp được phân công phụ trách và có thể sao chép Join Code để chia sẻ cho học viên. Việc tạo, chỉnh sửa lớp và phân công giảng viên thuộc quyền quản trị viên.',
  'classes.statsTotal': 'Tổng số lớp',
  'classes.statsActive': 'Lớp đang mở',
  'classes.createButton': 'Tạo lớp mới',
  'classes.cancelButton': 'Hủy',
  'classes.formCreateTitle': 'Tạo lớp học mới',
  'classes.formEditTitle': 'Chỉnh sửa thông tin lớp học',
  'classes.formDesc':
    'Thiết lập khóa học, mã lớp duy nhất, hạn mức AI ngày và trạng thái hoạt động.',
  'classes.fieldCourse': 'Khóa học',
  'classes.fieldCode': 'Mã lớp',
  'classes.fieldCodePlaceholder': 'vd: CK1-51',
  'classes.fieldCodeHint':
    '2–32 ký tự chữ in hoa, số, gạch ngang (-) hoặc gạch dưới (_); phải bắt đầu bằng chữ hoặc số.',
  'classes.fieldName': 'Tên lớp học',
  'classes.fieldNamePlaceholder': 'vd: Tiếng Anh Cơ bản 1 - K51',
  'classes.fieldTerm': 'Học kỳ / Đợt',
  'classes.fieldTermPlaceholder': 'vd: HK1 2026-2027',
  'classes.fieldQuota': 'Hạn mức AI / ngày',
  'classes.fieldQuotaHint':
    'Số lượt AI tối đa mỗi học viên/ngày (0–100, mặc định 5).',
  'classes.fieldJoinCode': 'Join Code (tùy chọn)',
  'classes.fieldJoinCodePlaceholder': 'Để trống để tự động sinh mã',
  'classes.fieldJoinCodeEdit': 'Join Code',
  'classes.fieldJoinCodeEditPlaceholder':
    'Để trống để giữ nguyên Join Code hiện tại',
  'classes.fieldJoinCodeHint':
    '4–24 ký tự A–Z, 0–9 hoặc dấu gạch ngang (-); bắt đầu và kết thúc bằng chữ hoặc số.',
  'classes.fieldIsActive': 'Mở lớp cho học viên ghi danh',
  'classes.fieldTeachers': 'Phân công giảng viên ban đầu',
  'classes.submitCreate': 'Tạo lớp học',
  'classes.submitUpdate': 'Lưu thay đổi',
  'classes.saving': 'Đang lưu...',
  'classes.searchLabel': 'Tìm kiếm lớp học',
  'classes.searchPlaceholder':
    'Tìm theo mã lớp, tên lớp, học kỳ, Join Code hoặc giảng viên...',
  'classes.filterCourseAll': 'Tất cả khóa học',
  'classes.filterStatusLabel': 'Lọc theo trạng thái lớp',
  'classes.filterStatusAll': 'Tất cả trạng thái',
  'classes.filterStatusActive': 'Đang mở',
  'classes.filterStatusInactive': 'Đã đóng',
  'classes.statusActive': 'Đang mở',
  'classes.statusInactive': 'Đã đóng',
  'classes.joinCodeLabel': 'Join Code',
  'classes.copyJoinCode': 'Sao chép',
  'classes.copiedJoinCode': 'Đã sao chép',
  'classes.rotateJoinCode': 'Xoay mã',
  'classes.rotatingJoinCode': 'Đang xoay...',
  'classes.quotaLabel': 'Quota AI ngày',
  'classes.quotaUnit': 'lượt/ngày',
  'classes.termEmpty': 'Chưa ghi học kỳ',
  'classes.teachersLabel': 'Giảng viên phụ trách',
  'classes.noTeachersAssigned': 'Chưa phân công giảng viên nào.',
  'classes.assignTeacherPlaceholder': 'Chọn giảng viên để phân công...',
  'classes.assignTeacherButton': 'Phân công',
  'classes.removeTeacherAria': 'Gỡ giảng viên khỏi lớp',
  'classes.editButton': 'Chỉnh sửa',
  'classes.activateButton': 'Mở lại lớp',
  'classes.deactivateButton': 'Đóng lớp',
  'classes.emptyAdminTitle': 'Chưa có lớp học nào',
  'classes.emptyAdminDesc':
    'Tạo lớp học đầu tiên để mở Join Code và phân công giảng viên phụ trách.',
  'classes.emptyTeacherTitle': 'Bạn chưa được phân công lớp nào',
  'classes.emptyTeacherDesc':
    'Khi quản trị viên phân công bạn vào một lớp học, lớp đó sẽ xuất hiện tại đây.',
  'classes.emptyFilterTitle': 'Không có lớp học khớp bộ lọc',
  'classes.emptyFilterDesc':
    'Thử đổi từ khóa tìm kiếm, khóa học hoặc trạng thái lớp.',
  'classes.clearFilters': 'Xóa bộ lọc',
  'classes.dismissFeedbackAria': 'Đóng thông báo',
  'classes.successCreated': 'Đã tạo lớp học mới thành công.',
  'classes.successUpdated': 'Đã cập nhật thông tin lớp học.',
  'classes.successRotated': 'Đã tạo Join Code mới cho lớp.',
  'classes.successTeacherAssigned': 'Đã phân công giảng viên vào lớp.',
  'classes.successTeacherRemoved': 'Đã gỡ giảng viên khỏi lớp.',
  'classes.error.classCodeTaken':
    'Mã lớp này đã tồn tại. Vui lòng chọn mã lớp khác.',
  'classes.error.joinCodeTaken':
    'Join Code này đã được sử dụng cho một lớp khác.',
  'classes.error.courseNotFound':
    'Khóa học được chọn không hợp lệ hoặc không tồn tại.',
  'classes.error.invalidTeacher':
    'Tài khoản giảng viên được chọn không hợp lệ.',
  'classes.error.classNotFound': 'Không tìm thấy lớp học.',
  'classes.error.courseRequired': 'Vui lòng chọn khóa học cho lớp.',
  'classes.error.invalidClassCode':
    'Mã lớp phải dài 2–32 ký tự (A–Z, 0–9, -, _) và bắt đầu bằng chữ hoặc số.',
  'classes.error.invalidClassName': 'Tên lớp học phải từ 2 đến 120 ký tự.',
  'classes.error.invalidTerm': 'Học kỳ / Đợt không được vượt quá 60 ký tự.',
  'classes.error.invalidQuota':
    'Hạn mức AI / ngày phải là số nguyên từ 0 đến 100.',
  'classes.error.invalidJoinCode':
    'Join Code phải dài 4–24 ký tự (A–Z, 0–9, -), bắt đầu và kết thúc bằng chữ hoặc số.',
  'classes.error.copyFailed':
    'Không thể sao chép Join Code vào bộ nhớ tạm. Vui lòng sao chép thủ công.',
  'classes.error.validation':
    'Dữ liệu lớp học không hợp lệ. Vui lòng kiểm tra lại các trường bắt buộc.',
  'classes.error.generic':
    'Không thể xử lý thao tác lớp học. Vui lòng thử lại.',
  'classes.roster.openButton': 'Import CSV',
  'classes.roster.dialogTitle': 'Import danh sách lớp từ CSV',
  'classes.roster.dialogDesc':
    'Tải lên file CSV chứa cột full_name, student_code, username (và email tùy chọn) để tự động tạo tài khoản tạm và ghi danh học viên.',
  'classes.roster.closeButton': 'Đóng',
  'classes.roster.closeAria': 'Đóng hộp thoại import CSV',
  'classes.roster.templateButton': 'Tải file CSV mẫu',
  'classes.roster.fileLabel': 'Chọn file CSV danh sách lớp',
  'classes.roster.fileHint':
    'Hỗ trợ UTF-8 CSV (dấu phẩy hoặc chấm phẩy từ Excel), tối đa 500 học viên / 1 MB.',
  'classes.roster.selectedFilePrefix': 'Đã chọn:',
  'classes.roster.previewSummaryTitle': 'Xem trước dữ liệu trước khi nhập',
  'classes.roster.statsTotal': 'Tổng dòng',
  'classes.roster.statsValid': 'Hợp lệ',
  'classes.roster.statsInvalid': 'Lỗi',
  'classes.roster.colRow': 'Dòng',
  'classes.roster.colFullName': 'Họ và tên',
  'classes.roster.colStudentCode': 'Mã HV',
  'classes.roster.colUsername': 'Username',
  'classes.roster.colEmail': 'Email',
  'classes.roster.colStatus': 'Trạng thái',
  'classes.roster.colTempPassword': 'Mật khẩu tạm',
  'classes.roster.rowValid': 'Hợp lệ',
  'classes.roster.confirmButton': 'Xác nhận import danh sách',
  'classes.roster.importing': 'Đang import...',
  'classes.roster.resetButton': 'Chọn file khác',
  'classes.roster.successToast':
    'Đã import danh sách học viên vào lớp thành công.',
  'classes.roster.resultTitle': 'Hoàn tất import danh sách lớp',
  'classes.roster.createdCountLabel': 'Tài khoản mới',
  'classes.roster.linkedCountLabel': 'Liên kết vào lớp',
  'classes.roster.alreadyEnrolledCountLabel': 'Đã có trong lớp',
  'classes.roster.oneTimeWarning':
    'Mật khẩu tạm chỉ hiển thị và xuất một lần duy nhất ngay lúc này (không lưu plain-text trong hệ thống). Vui lòng tải phiếu tài khoản CSV trước khi đóng hộp thoại.',
  'classes.roster.closeConfirmWarning':
    'Bạn chưa tải phiếu tài khoản CSV. Nếu đóng hoặc chọn file khác bây giờ, các mật khẩu tạm vừa tạo sẽ mất vĩnh viễn.',
  'classes.roster.closeConfirmProceed': 'Vẫn đóng & bỏ mật khẩu tạm',
  'classes.roster.closeConfirmStay': 'Quay lại tải phiếu CSV',
  'classes.roster.downloadCredentialsButton':
    'Tải phiếu tài khoản CSV (Excel UTF-8)',
  'classes.roster.outcome.created': 'Tạo mới',
  'classes.roster.outcome.linked': 'Đã liên kết',
  'classes.roster.outcome.already_enrolled': 'Đã trong lớp',
  'classes.roster.existingPasswordDash': '— (giữ mật khẩu cũ)',
  'classes.roster.headerError.EMPTY_CSV':
    'File CSV đang trống hoặc không có nội dung.',
  'classes.roster.headerError.ENCODING_ERROR':
    'File CSV bị lỗi mã hóa ký tự (UTF-8). Vui lòng lưu lại file dưới dạng CSV UTF-8 rồi thử lại.',
  'classes.roster.headerError.MALFORMED_CSV':
    'Định dạng CSV không hợp lệ (kiểm tra dấu ngoặc kép chưa đóng hoặc ký tự thừa).',
  'classes.roster.headerError.MISSING_COLUMNS': 'Thiếu cột bắt buộc:',
  'classes.roster.headerError.DUPLICATE_HEADER':
    'File CSV có tiêu đề cột bị trùng lặp.',
  'classes.roster.headerError.NO_DATA_ROWS':
    'File CSV chỉ có dòng tiêu đề, chưa có dữ liệu học viên.',
  'classes.roster.headerError.TOO_MANY_ROWS':
    'File CSV vượt quá giới hạn tối đa 500 học viên mỗi lần import.',
  'classes.roster.headerError.CSV_TOO_LARGE':
    'Kích thước file CSV vượt quá giới hạn 1 MB.',
  'classes.roster.rowError.MISSING_FULL_NAME': 'Thiếu họ tên',
  'classes.roster.rowError.INVALID_FULL_NAME':
    'Họ tên phải từ 2–100 ký tự hợp lệ',
  'classes.roster.rowError.MISSING_STUDENT_CODE': 'Thiếu mã HV',
  'classes.roster.rowError.INVALID_STUDENT_CODE': 'Mã HV không hợp lệ',
  'classes.roster.rowError.DUPLICATE_STUDENT_CODE': 'Trùng mã HV trong file',
  'classes.roster.rowError.MISSING_USERNAME': 'Thiếu username',
  'classes.roster.rowError.INVALID_USERNAME':
    'Username dài 3–30 ký tự (a-z, 0-9, _, ., -)',
  'classes.roster.rowError.DUPLICATE_USERNAME': 'Trùng username trong file',
  'classes.roster.rowError.INVALID_EMAIL': 'Email không đúng định dạng',
  'classes.roster.rowError.DUPLICATE_EMAIL': 'Trùng email trong file',
  'classes.roster.rowError.COLUMN_COUNT_MISMATCH':
    'Thừa cột (kiểm tra dấu phẩy chưa bọc ngoặc kép)',
  'classes.roster.apiError.UNAUTHORIZED':
    'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại và thử lại.',
  'classes.roster.apiError.USER_ROLE_CONFLICT':
    'Có tài khoản trong CSV trùng với giảng viên/quản trị viên hiện có nên giao dịch đã được hoàn tác.',
  'classes.roster.apiError.EMAIL_USERNAME_MISMATCH':
    'Username và email trong CSV trỏ tới hai tài khoản khác nhau trong hệ thống.',
  'classes.roster.apiError.COURSE_ENROLLMENT_CONFLICT':
    'Có học viên trong CSV đang hoạt động ở một lớp khác thuộc cùng khóa học nên giao dịch đã được hoàn tác.',
  'classes.roster.apiError.CSV_TOO_LARGE':
    'Kích thước file CSV vượt quá giới hạn 1 MB.',
  'classes.roster.apiError.CLASS_NOT_FOUND':
    'Không tìm thấy lớp học để import.',
  'classes.roster.apiError.FORBIDDEN':
    'Bạn không có quyền import danh sách cho lớp học này.',
  'classes.roster.apiError.CONFLICT':
    'Dữ liệu xung đột với bản ghi hiện có. Vui lòng kiểm tra lại.',
  'classes.roster.apiError.DATABASE_UNAVAILABLE':
    'Cơ sở dữ liệu tạm thời không khả dụng. Vui lòng thử lại.',
  'classes.roster.apiError.generic':
    'Không thể import danh sách lớp. Vui lòng kiểm tra lại file CSV và thử lại.',

  'results.title': 'Kết quả Học tập của Tôi',
  'results.subtitle':
    'Theo dõi toàn bộ bài đã nộp, điểm từng tiêu chí Rubric, lỗi sai highlight trực tiếp và bản viết lại mẫu trên một cổng duy nhất.',
  'results.statCompletedLabel': 'Bài đã công bố',
  'results.statCompletedSub': 'bài đã có điểm Rubric',
  'results.statAverageLabel': 'Điểm trung bình',
  'results.statAverageEmpty': 'Chưa có điểm',
  'results.statAverageSub': 'trên các bài đã công bố',
  'results.statRecentLabel': 'Bài mới công bố',
  'results.statRecentSub': 'trong 7 ngày gần nhất',
  'results.statRecentLatestPrefix': 'Mới nhất:',
  'results.statRecentNone': 'Chưa có bài công bố mới',
  'results.searchLabel': 'Tìm kiếm theo tiêu đề bài tập',
  'results.searchPlaceholder': 'Tìm theo tên bài tập, lớp hoặc khóa học...',
  'results.filtersBarLabel': 'Bộ lọc và tìm kiếm kết quả học tập',
  'results.filterClassLabel': 'Lọc theo lớp học',
  'results.filterClassAll': 'Tất cả lớp học',
  'results.filterModuleLabel': 'Lọc theo loại bài',
  'results.filterModuleAll': 'Tất cả loại bài',
  'results.filterStatusLabel': 'Lọc theo trạng thái chấm',
  'results.filterStatusAll': 'Tất cả trạng thái',
  'results.statusReleased': 'Đã công bố',
  'results.statusPending': 'Đang chờ chấm',
  'results.clearFilters': 'Xóa bộ lọc',
  'results.resultsCountPrefix': 'Đang hiển thị',
  'results.resultsCountUnit': 'bài nộp',
  'results.module.sentence': 'Nâng cấp câu (Sentence Upgrade)',
  'results.module.paragraph': 'Đoạn văn (Paragraph)',
  'results.module.paragraph_analytic_5': 'Đoạn văn · Rubric 5 tiêu chí (0–25)',
  'results.module.vstep_task1': 'VSTEP Writing Task 1',
  'results.module.essay': 'Bài luận (Essay)',
  'results.module.life_pre_hp': 'Đoạn văn Life Pre-Int (HP1–HP4)',
  'results.attemptPrefix': 'Lần nộp',
  'results.wordsUnit': 'từ',
  'results.annotationsCountSuffix': 'lỗi được chú giải',
  'results.submittedAtLabel': 'Nộp lúc',
  'results.releasedAtLabel': 'Công bố lúc',
  'results.viewDetail': 'Xem chi tiết',
  'results.viewSubmission': 'Xem bài đã nộp',
  'results.pendingScoreLabel': 'Chờ công bố',
  'results.emptyTitle': 'Chưa có bài chấm nào được công bố',
  'results.emptyDesc':
    'Hãy tham gia lớp học bằng Join Code trong Hồ sơ cá nhân hoặc mở Kho khóa học để bắt đầu học tập. Khi giảng viên công bố điểm, kết quả của bạn sẽ hiển thị tại đây.',
  'results.emptyCtaProfile': 'Mở Hồ sơ & Tham gia lớp',
  'results.emptyCtaCourses': 'Khám phá Kho khóa học',
  'results.emptyFilterTitle': 'Không có bài nộp nào khớp bộ lọc',
  'results.emptyFilterDesc':
    'Thử thay đổi lớp học, loại bài, trạng thái hoặc xóa bộ lọc để xem toàn bộ danh sách.',
  'results.dbErrorTitle': 'Không thể tải danh sách kết quả',
  'results.dbErrorDesc':
    'Hệ thống tạm thời không kết nối được cơ sở dữ liệu. Vui lòng thử tải lại trang sau giây lát.',
  'results.detailBack': 'Quay lại danh sách kết quả',
  'results.detailPrintButton': 'In / Lưu PDF',
  'results.detailPrintHeaderSubtitle':
    'Phiếu Kết quả Chấm bài Rubric · EnglishMaterials',
  'results.detailStudentLabel': 'Học viên',
  'results.detailStudentCodeLabel': 'Mã HV',
  'results.detailClassLabel': 'Lớp học',
  'results.detailCourseLabel': 'Khóa học',
  'results.detailRubricLabel': 'Thang điểm Rubric',
  'results.detailTotalScoreLabel': 'Tổng điểm',
  'results.detailGraderTeacher': 'Giảng viên chấm',
  'results.detailGraderAi': 'Chấm tự động AI',
  'results.detailPendingTitle': 'Bài nộp đang chờ chấm & công bố điểm',
  'results.detailPendingDesc':
    'Bài viết của bạn đã được ghi nhận thành công. Điểm chi tiết Rubric, nhận xét lỗi và bài viết mẫu sẽ hiển thị ngay khi giảng viên công bố kết quả.',
  'results.detailSubmittedEssayTitle': 'Bài viết đã nộp',
  'results.detailEmptyEssay': 'Không có nội dung văn bản cho bài nộp này.',
  'results.detailPromptTitle': 'Yêu cầu đề bài',
  'results.detailRubricSectionTitle': 'Bảng điểm theo từng tiêu chí Rubric',
  'results.detailRubricEmpty':
    'Chưa có chi tiết điểm từng tiêu chí cho bài chấm này.',
  'results.detailFeedbackTitle': 'Nhận xét tổng của giảng viên',
  'results.detailFeedbackEmpty': 'Giảng viên chưa để lại nhận xét tổng quát.',
  'results.detailModelRewriteTitle': 'Bản viết lại mẫu (Model Rewrite)',
  'results.detailModelRewriteDesc':
    'Tham khảo cách diễn đạt, cấu trúc câu và từ vựng học thuật được chuẩn hóa từ bài viết của bạn.',
  'results.detailModelRewriteEmpty': 'Chưa có bản viết lại mẫu cho bài này.',
  'results.detailDbErrorTitle': 'Không thể tải chi tiết bài làm',
  'results.detailDbErrorDesc':
    'Không thể truy xuất dữ liệu bài nộp từ cơ sở dữ liệu lúc này. Vui lòng thử lại sau.',
  'results.attemptSwitcherLabel': 'Chuyển đổi giữa các lần nộp',
  'results.attemptHistoryTitle': 'Lịch sử các lần nộp',
  'results.attemptTabPrefix': 'Attempt',
  'results.progressionVsPrefix': 'so với',
  'results.progressionLabel': 'Tiến bộ điểm',
  'results.progressionPreviousScore': 'Lần trước',
  'results.revisionOpenButton': 'Nộp bản sửa',
  'results.revisionWorkspaceTitle': 'Không gian Sửa bài',
  'results.revisionWorkspaceDesc':
    'Đối chiếu trực tiếp nhận xét lỗi của lần trước ở bên trái và hoàn thiện bản sửa mới ở bên phải.',
  'results.revisionReferenceHeading': 'Bài cũ & Lỗi cần khắc phục',
  'results.revisionChecklistTitle': 'Danh sách lỗi cần sửa',
  'results.revisionNoErrorsToFix':
    'Không có lỗi inline nào được đánh dấu ở lần trước. Hãy tham khảo nhận xét tổng để nâng cấp bài viết.',
  'results.revisionEditorHeading': 'Soạn thảo bản sửa mới',
  'results.revisionCopyOriginal': 'Sao chép bài cũ',
  'results.revisionTitleLabel': 'Tiêu đề bài viết (tùy chọn)',
  'results.revisionTitlePlaceholder':
    'Nhập tiêu đề bài viết tiếng Anh (nếu có)...',
  'results.revisionTextLabel': 'Nội dung bài viết bản sửa',
  'results.revisionTextPlaceholder':
    'Viết hoặc chỉnh sửa bài viết tiếng Anh của bạn tại đây...',
  'results.revisionTargetWordsPrefix': 'Mục tiêu:',
  'results.revisionSubmitButton': 'Gửi bản sửa',
  'results.revisionSubmittingButton': 'Đang nộp bản sửa...',
  'results.revisionCancelButton': 'Đóng',
  'results.revisionSubmitSuccess':
    'Đã nộp bản sửa thành công! Đang chuyển tới bài nộp mới...',
  'results.revisionDismissToast': 'Đóng thông báo',
  'results.revisionErrorTextRequired':
    'Vui lòng nhập nội dung bài viết trước khi nộp bản sửa.',
  'results.revisionErrorTextTooLong':
    'Nội dung bài viết vượt quá giới hạn tối đa 50.000 ký tự.',
  'results.revisionErrorTitleTooLong':
    'Tiêu đề bài viết không được vượt quá 200 ký tự.',
  'results.revisionErrorValidation':
    'Dữ liệu bản sửa không hợp lệ. Vui lòng kiểm tra lại nội dung.',
  'results.revisionErrorUnauthorized':
    'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  'results.revisionErrorForbidden':
    'Bạn không có quyền nộp bản sửa cho bài viết này.',
  'results.revisionErrorNotFound': 'Không tìm thấy bài nộp gốc để tạo bản sửa.',
  'results.revisionErrorNotAllowed': 'Bài tập này không cho phép nộp bản sửa.',
  'results.revisionErrorAssignmentUnavailable':
    'Bài tập hiện đang ở trạng thái nháp và chưa mở nhận bản sửa.',
  'results.revisionErrorMaxAttempts':
    'Bạn đã đạt số lần nộp tối đa cho bài tập này.',
  'results.revisionErrorNotReleased':
    'Bài nộp gốc chưa được công bố điểm nên chưa thể tạo bản sửa.',
  'results.revisionErrorPendingExists':
    'Bạn đang có một bản sửa chờ chấm điểm cho bài tập này.',
  'results.revisionErrorConflict':
    'Bản sửa vừa được gửi đồng thời. Vui lòng tải lại trang để kiểm tra.',
  'results.revisionErrorDatabase':
    'Không thể kết nối cơ sở dữ liệu lúc này. Vui lòng thử lại sau.',
  'results.revisionErrorGeneric':
    'Không thể nộp bản sửa lúc này. Vui lòng thử lại.',

  'annotator.sectionTitle': 'Bài viết & Đánh dấu lỗi trực tiếp',
  'annotator.instruction':
    'Bấm vào cụm từ được tô màu (hoặc dùng Tab + Enter/Space) để xem Mã lỗi, giải thích và gợi ý sửa. Nhấn Escape để đóng.',
  'annotator.legendTitle': 'Chú giải nhóm mã lỗi',
  'annotator.noAnnotations':
    'Không có lỗi inline nào được đánh dấu trên bài viết này.',
  'annotator.errorCodeLabel': 'Mã lỗi',
  'annotator.quoteLabel': 'Cụm từ gốc',
  'annotator.commentLabel': 'Giải thích',
  'annotator.noComment': 'Không có ghi chú giải thích bổ sung.',
  'annotator.suggestionLabel': 'Gợi ý sửa',
  'annotator.noSuggestion':
    'Xem giải thích bên trên để điều chỉnh lại diễn đạt.',
  'annotator.closePanel': 'Đóng chi tiết lỗi',
  'annotator.panelTitle': 'Chi tiết lỗi được chọn',
  'annotator.overlapNotice': 'Cụm từ này có nhiều nhận xét lỗi chồng lấn:',
  'annotator.unplacedTitle': 'Nhận xét bổ sung ngoài đoạn văn bản',
  'annotator.printListTitle': 'Bảng tổng hợp chú giải lỗi chi tiết',
  'annotator.openAnnotationPrefix': 'Xem lỗi',
  'annotator.countBadge': 'lỗi inline',

  'grading.badge': 'Trung tâm Chấm bài',
  'grading.subtitle':
    'Quản lý bài tập theo lớp và xử lý hàng đợi bài nộp tập trung với bộ lọc trạng thái và cờ cảnh báo.',
  'grading.statPending': 'Chờ chấm',
  'grading.statReviewed': 'Đã chấm nháp',
  'grading.statReleased': 'Đã công bố',
  'grading.statFlagged': 'Có cờ cảnh báo',
  'grading.gradeNext': 'Chấm bài tiếp theo',
  'grading.gradeNextEmpty': 'Đã chấm hết bài chờ',
  'grading.createAssignment': 'Tạo bài tập',

  'grading.assignmentsTitle': 'Bài tập theo lớp',
  'grading.assignmentsSubtitle':
    'Tạo mới, chỉnh sửa cấu hình Rubric, vòng sửa bài, strict mode và mở/đóng bài tập cho từng lớp.',
  'grading.assignmentStatusDraft': 'Nháp',
  'grading.assignmentStatusOpen': 'Đang mở',
  'grading.assignmentStatusClosed': 'Đã đóng',
  'grading.openAssignment': 'Mở bài',
  'grading.closeAssignment': 'Đóng bài',
  'grading.editAssignment': 'Sửa',
  'grading.filterByAssignment': 'Xem bài nộp',
  'grading.noAssignmentsTitle': 'Chưa có bài tập nào',
  'grading.noAssignmentsDesc':
    'Tạo bài tập đầu tiên cho lớp để bắt đầu thu bài và chấm điểm theo Rubric.',
  'grading.badgeRevision': 'Cho phép sửa bài',
  'grading.badgeMaxAttempts': 'Tối đa {count} lần',
  'grading.badgeStrictMode': 'Strict Mode',
  'grading.badgeBlockPaste': 'Chặn dán (Paste)',
  'grading.badgeTimeLimit': 'Giới hạn {minutes} phút',
  'grading.badgeSubmissionsCount': 'bài nộp',
  'grading.badgePendingCount': 'chờ chấm',
  'grading.badgeFlaggedCount': 'cảnh báo',

  'grading.formCreateTitle': 'Tạo bài tập mới',
  'grading.formEditTitle': 'Chỉnh sửa bài tập',
  'grading.fieldClass': 'Lớp học',
  'grading.fieldRubric': 'Bộ Rubric chấm điểm',
  'grading.fieldTitle': 'Tiêu đề bài tập',
  'grading.fieldTitlePlaceholder': 'VD: Academic Paragraph - Week 5',
  'grading.fieldPrompt': 'Đề bài (Prompt tiếng Anh)',
  'grading.fieldPromptPlaceholder': 'Nhập đề bài tiếng Anh cho học viên...',
  'grading.fieldInstructions': 'Hướng dẫn bổ sung (tùy chọn)',
  'grading.fieldInstructionsPlaceholder':
    'Ghi chú yêu cầu định dạng, độ dài hoặc lưu ý cho học viên...',
  'grading.fieldTimeLimitMinutes':
    'Thời gian làm bài (phút, để trống nếu không bấm giờ)',
  'grading.fieldStatus': 'Trạng thái bài tập',
  'grading.fieldAllowRevision': 'Cho phép học viên nộp bản sửa (Attempt 2+)',
  'grading.fieldMaxAttempts': 'Số lần nộp tối đa (2–10)',
  'grading.fieldStrictMode':
    'Bật Strict Mode (theo dõi chuyển tab & dán văn bản)',
  'grading.fieldBlockPaste':
    'Chặn thao tác dán (chỉ áp dụng khi bật Strict Mode)',
  'grading.saveCreate': 'Lưu & Tạo bài tập',
  'grading.saveEdit': 'Lưu thay đổi',
  'grading.saving': 'Đang lưu...',
  'grading.cancel': 'Hủy',
  'grading.dismissToast': 'Đóng thông báo',

  'grading.queueTitle': 'Hàng đợi chấm bài',
  'grading.queueSubtitle':
    'Sắp xếp ưu tiên các bài chờ chấm trước; bấm vào từng bài để mở không gian chấm chữa.',
  'grading.filterClass': 'Lọc theo lớp',
  'grading.filterClassAll': 'Tất cả lớp phụ trách',
  'grading.filterAssignment': 'Lọc theo bài tập',
  'grading.filterAssignmentAll': 'Tất cả bài tập',
  'grading.filterStatus': 'Trạng thái',
  'grading.filterStatusAll': 'Tất cả',
  'grading.filterFlaggedOnly': 'Chỉ bài có cờ cảnh báo',
  'grading.resetFilters': 'Đặt lại bộ lọc',

  'grading.statusSubmitted': 'Chờ chấm',
  'grading.statusAiGraded': 'AI đã chấm',
  'grading.statusTeacherReviewed': 'Đã chấm nháp',
  'grading.statusReleased': 'Đã công bố',

  'grading.colStudent': 'Học viên',
  'grading.colAssignment': 'Lớp & Bài tập',
  'grading.colAttempt': 'Lần nộp',
  'grading.colWords': 'Số từ',
  'grading.colSubmittedAt': 'Thời gian nộp',
  'grading.colStatus': 'Trạng thái',
  'grading.colFlags': 'Cảnh báo',
  'grading.colAction': 'Thao tác',
  'grading.actionGrade': 'Chấm bài',
  'grading.actionReview': 'Xem lại',
  'grading.flaggedBadge': 'Cảnh báo',
  'grading.telemetryTabs': 'chuyển tab',
  'grading.telemetryPastes': 'lần dán',
  'grading.noFlag': 'Bình thường',
  'grading.wordsUnit': 'từ',
  'grading.noStudentCode': 'Chưa có mã HV',

  'grading.emptyQueueTitle': 'Không có bài nộp nào trong hàng đợi',
  'grading.emptyQueueDesc':
    'Chưa có bài nộp phù hợp với bộ lọc hiện tại. Hãy đổi bộ lọc hoặc chờ học viên nộp bài.',
  'grading.emptyNoClassesTitle': 'Bạn chưa được phân công lớp học nào',
  'grading.emptyNoClassesDesc':
    'Liên hệ quản trị viên để được gán vào lớp học trước khi quản lý bài tập và chấm bài.',
  'grading.goToClasses': 'Tới Quản lý lớp học',
  'grading.dbErrorTitle': 'Không thể tải hàng đợi chấm bài',
  'grading.dbErrorDesc':
    'Không thể kết nối cơ sở dữ liệu lúc này. Vui lòng thử lại sau.',

  'grading.toastCreated': 'Đã tạo bài tập mới thành công.',
  'grading.toastUpdated': 'Đã cập nhật cấu hình bài tập.',
  'grading.toastOpened': 'Đã mở bài tập cho lớp.',
  'grading.toastClosed': 'Đã đóng bài tập.',

  'grading.error.classNotFound': 'Lớp học được chọn không tồn tại.',
  'grading.error.rubricNotFound': 'Bộ Rubric được chọn không hợp lệ.',
  'grading.error.assignmentNotFound': 'Không tìm thấy bài tập cần cập nhật.',
  'grading.error.invalidTitle': 'Tiêu đề bài tập cần từ 2 đến 160 ký tự.',
  'grading.error.invalidTimeLimit': 'Thời gian làm bài phải từ 1 đến 240 phút.',
  'grading.error.invalidMaxAttempts':
    'Số lần nộp tối đa phải từ 2 đến 10 khi bật cho phép sửa bài.',
  'grading.error.blockPasteRequiresStrict':
    'Chỉ có thể bật chặn dán khi đã bật Strict Mode.',
  'grading.error.invalidWordRange':
    'Giới hạn số từ tối thiểu/tối đa không hợp lệ.',
  'grading.error.forbidden': 'Bạn không có quyền thao tác trên lớp học này.',
  'grading.error.unauthorized':
    'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  'grading.error.validation':
    'Dữ liệu bài tập chưa hợp lệ. Vui lòng kiểm tra lại.',
  'grading.error.database':
    'Cơ sở dữ liệu tạm thời gián đoạn. Vui lòng thử lại.',
  'grading.error.generic':
    'Không thể hoàn tất thao tác lúc này. Vui lòng thử lại.',

  'grading.batchReleaseButton': 'Công bố hàng loạt',
  'grading.batchReleaseSelectScope':
    'Hãy chọn một lớp hoặc bài tập cụ thể để công bố hàng loạt.',
  'grading.batchReleaseConfirmPrompt':
    'Công bố {count} bài đã chấm nháp cho học viên?',
  'grading.batchReleaseConfirmAction': 'Xác nhận công bố',
  'grading.batchReleaseSuccess': 'Đã công bố thành công {count} bài chấm.',
  'grading.batchReleaseEmpty':
    'Không có bài chấm nháp nào đủ điều kiện công bố trong phạm vi này.',
  'grading.batchReleaseErrorScope':
    'Vui lòng chọn phạm vi lớp hoặc bài tập hợp lệ để công bố.',

  'grading.annotator.title': 'Chú thích lỗi trực tiếp trên bài viết',
  'grading.annotator.instruction':
    'Bôi đen cụm từ cần nhận xét để gắn mã lỗi mới, hoặc bấm vào vùng tô màu để chỉnh sửa/xóa.',
  'grading.annotator.captureSelection': 'Gắn lỗi cho đoạn đang chọn',
  'grading.annotator.createTitle': 'Thêm chú thích lỗi mới',
  'grading.annotator.editTitle': 'Chỉnh sửa chú thích lỗi',
  'grading.annotator.commentPlaceholder':
    'Giải thích ngắn gọn lý do sai và hướng dẫn sửa...',
  'grading.annotator.suggestionPlaceholder':
    'Nhập cụm từ hoặc câu sửa gợi ý (tiếng Anh)...',
  'grading.annotator.commentRequired':
    'Vui lòng nhập nội dung giải thích cho chú thích này.',
  'grading.annotator.addButton': 'Lưu chú thích',
  'grading.annotator.updateButton': 'Cập nhật chú thích',
  'grading.annotator.deleteButton': 'Xóa',
  'grading.annotator.listTitle': 'Danh sách chú thích đã gắn',
  'grading.annotator.emptyList':
    'Chưa có chú thích inline nào. Hãy bôi đen văn bản phía trên để bắt đầu gắn lỗi.',

  'grading.workspace.backToQueue': 'Quay lại Hàng đợi chấm bài',
  'grading.workspace.notFoundTitle': 'Không tìm thấy bài nộp',
  'grading.workspace.notFoundDesc':
    'Bài nộp không tồn tại hoặc đang ở trạng thái nháp của học viên.',
  'grading.workspace.telemetryTitle':
    'Cảnh báo tính liêm chính bài làm (Strict Mode)',
  'grading.workspace.telemetryDesc':
    'Hệ thống ghi nhận thao tác bất thường trong quá trình làm bài:',
  'grading.workspace.telemetryTabSwitches': 'Số lần rời tab',
  'grading.workspace.telemetryPasteEvents': 'Số lần dán nội dung',
  'grading.workspace.telemetryBlockedPastes': 'Số lần dán bị chặn',
  'grading.workspace.rubricPanelTitle': 'Chấm điểm Rubric & Nhận xét',
  'grading.workspace.aiSeedNotice':
    'Đang điền sẵn gợi ý từ AI — hãy rà soát và lưu để xác nhận điểm giảng viên.',
  'grading.workspace.resetToAi': 'Khôi phục gợi ý AI',
  'grading.workspace.criterionCommentLabel': 'nhận xét tiêu chí',
  'grading.workspace.criterionCommentPlaceholder':
    'Nhận xét ngắn cho tiêu chí này (tùy chọn)...',
  'grading.workspace.modelRewritePlaceholder':
    'Viết bản mẫu chuẩn học thuật để học viên tham khảo...',
  'grading.workspace.overallFeedbackPlaceholder':
    'Nhập nhận xét tổng quan và hướng dẫn cải thiện cho học viên...',
  'grading.workspace.saveDraft': 'Lưu nháp',
  'grading.workspace.releaseGrade': 'Công bố điểm',
  'grading.workspace.updateReleased': 'Cập nhật & giữ công bố',
  'grading.workspace.confirmUnreleasePrompt':
    'Bài này đang công bố cho học viên. Lưu nháp sẽ tạm ẩn điểm khỏi cổng học viên — bạn có chắc muốn tiếp tục?',
  'grading.workspace.confirmUnreleaseAction': 'Xác nhận chuyển về nháp',
  'grading.workspace.toastDraftSaved':
    'Đã lưu nháp bài chấm (học viên chưa nhìn thấy).',
  'grading.workspace.toastReleased':
    'Đã công bố điểm tới cổng kết quả của học viên.',
  'grading.workspace.errorNotFound': 'Không tìm thấy bài nộp cần chấm.',
  'grading.workspace.errorValidation':
    'Điểm tiêu chí hoặc chú thích lỗi không hợp lệ. Vui lòng kiểm tra lại.',
  'grading.workspace.aiPregrade': 'Tiền chấm AI',
  'grading.workspace.aiPregrading': 'Đang tiền chấm AI...',
  'grading.workspace.aiActiveModelLabel': 'Model AI đang dùng',
  'grading.workspace.aiPickerProviderLabel': 'Nhà cung cấp AI',
  'grading.workspace.aiPickerModelLabel': 'Model chấm thử (Admin)',
  'grading.workspace.aiRunMetaLabel': 'Chấm bởi',
  'grading.workspace.scaledTenLabel': 'Quy đổi thang 10',
  'grading.workspace.toastAiPregraded':
    'Đã tiền chấm AI xong — vui lòng rà soát điểm, lỗi inline và nhận xét.',
  'grading.workspace.aiPregradeError':
    'Không thể tiền chấm AI lúc này. Vui lòng kiểm tra cấu hình nhà cung cấp AI hoặc thử lại.',

  'reports.badge': 'Báo cáo & Phân tích lớp',
  'reports.subtitle':
    'Theo dõi tỷ lệ hoàn thành, phân bố điểm Rubric, xếp hạng lần nộp đầu tiên, các lỗi sai phổ biến của lớp và xuất bảng điểm CSV.',
  'reports.filterClass': 'Chọn lớp học',
  'reports.filterAssignment': 'Chọn bài tập',
  'reports.exportCsv': 'Xuất CSV',
  'reports.exportingCsv': 'Đang xuất CSV...',
  'reports.openGradingQueue': 'Mở hàng đợi chấm bài',
  'reports.loadingReport': 'Đang cập nhật báo cáo...',
  'reports.dbErrorTitle': 'Không thể tải dữ liệu báo cáo',
  'reports.dbErrorDesc':
    'Cơ sở dữ liệu hiện không phản hồi. Vui lòng thử lại sau.',
  'reports.loadError': 'Không thể tải báo cáo lớp lúc này. Vui lòng thử lại.',
  'reports.exportSuccess': 'Đã tải xuống bảng điểm CSV thành công.',
  'reports.exportError': 'Không thể xuất file CSV. Vui lòng thử lại.',
  'reports.emptyClassesTitle': 'Chưa có lớp học nào',
  'reports.emptyClassesDesc':
    'Bạn chưa được phân công lớp học nào để xem báo cáo.',
  'reports.emptyAssignmentsTitle': 'Lớp chưa có bài tập nào',
  'reports.emptyAssignmentsDesc':
    'Hãy tạo bài tập tại mục Chấm bài để bắt đầu thu thập dữ liệu phân tích.',
  'reports.emptyAssignmentsAction': 'Đi tới Chấm bài',
  'reports.kpi.completionRate': 'Tỷ lệ nộp bài',
  'reports.kpi.completionDetail':
    '{submitted}/{enrolled} học viên ghi danh đã nộp',
  'reports.kpi.nonEnrolledNote': '+ {count} bài nộp ngoài danh sách ghi danh',
  'reports.kpi.averageScore': 'Điểm trung bình lớp',
  'reports.kpi.averageDetail':
    'Trên {graded} học viên đã có điểm (thấp nhất {min} – cao nhất {max})',
  'reports.kpi.noGradedYet': 'Chưa có bài nào được chấm',
  'reports.kpi.releasedCount': 'Bài đã công bố điểm',
  'reports.kpi.releasedDetail':
    '{released}/{submitted} học viên đã nộp được công bố',
  'reports.kpi.totalAnnotations': 'Tổng chú thích lỗi inline',
  'reports.kpi.annotationsDetail': '{count} loại lỗi khác nhau được ghi nhận',
  'reports.distribution.title': 'Phân bố điểm theo thang Rubric',
  'reports.distribution.subtitle':
    'Thống kê trên điểm hiệu lực mới nhất của từng học viên ({count} học viên đã chấm).',
  'reports.distribution.studentsUnit': 'HV',
  'reports.distribution.empty':
    'Chưa có bài chấm nào để vẽ biểu đồ phân bố điểm.',
  'reports.criteria.title': 'Điểm trung bình theo tiêu chí Rubric',
  'reports.criteria.subtitle':
    'Nhận diện kỹ năng mạnh/yếu của cả lớp theo từng tiêu chí chấm.',
  'reports.criteria.empty': 'Chưa có dữ liệu điểm tiêu chí cho bài tập này.',
  'reports.leaderboard.title': 'Bảng xếp hạng lần nộp đầu tiên (Attempt 1)',
  'reports.leaderboard.subtitle':
    'Xếp hạng công bằng theo điểm lần nộp đầu tiên; bài nộp lại (Attempt 2+) không làm thay đổi thứ hạng lần 1.',
  'reports.leaderboard.pendingNote': 'Còn {count} bài Attempt 1 đang chờ chấm',
  'reports.leaderboard.colRank': 'Hạng',
  'reports.leaderboard.colStudent': 'Học viên',
  'reports.leaderboard.colScore': 'Điểm lần 1',
  'reports.leaderboard.colAttempts': 'Số lần nộp',
  'reports.leaderboard.colStatus': 'Trạng thái',
  'reports.leaderboard.colAction': 'Thao tác',
  'reports.leaderboard.latestScoreNote': 'Mới nhất: {score}',
  'reports.leaderboard.statusReleased': 'Đã công bố',
  'reports.leaderboard.statusDraft': 'Chưa công bố',
  'reports.leaderboard.openSubmission': 'Xem bài chấm',
  'reports.leaderboard.empty':
    'Chưa có bài nộp lần 1 nào được chấm trong bài tập này.',
  'reports.mistakes.title': 'Top lỗi sai phổ biến (Common Mistakes)',
  'reports.mistakes.subtitle':
    'Xếp hạng theo tần suất mã lỗi từ inline_annotations kèm ví dụ thực tế để giảng viên chữa bài trên lớp.',
  'reports.mistakes.occurrences': '{count} lượt',
  'reports.mistakes.affectedStudents': '{count} học viên mắc lỗi',
  'reports.mistakes.share': '{percent}% tổng số lỗi',
  'reports.mistakes.examplesLabel': 'Ví dụ trích từ lớp',
  'reports.mistakes.suggestionPrefix': 'Gợi ý:',
  'reports.mistakes.empty':
    'Chưa có chú thích lỗi inline nào được gắn cho bài tập này.',

  'writing.guides.badge': 'Writing Studio · Trung tâm Lý thuyết',
  'writing.guides.title': 'Trung tâm Lý thuyết Viết Học thuật & VSTEP',
  'writing.guides.subtitle':
    'Học toàn bộ khung câu, khung đoạn 8 phần, 9 dạng đoạn văn, 6 dạng Essay và mẫu Email VSTEP trong một trình đọc thống nhất có bật/tắt tô màu mệnh đề.',
  'writing.guides.statsTotalLabel': 'Chuyên đề',
  'writing.guides.statsPublicLabel': 'Mở công khai',
  'writing.guides.statsClassLabel': 'Theo lớp',
  'writing.guides.openPracticeCta': 'Tới Phòng luyện viết',
  'writing.guides.guestBannerTitle': 'Tài liệu công khai mở cho mọi người học',
  'writing.guides.guestBannerDesc':
    '5 chuyên đề lý thuyết cốt lõi mở tự do không cần đăng nhập. Đăng nhập tài khoản lớp học để mở khóa thêm chuyên đề luyện thi theo lớp.',
  'writing.guides.guestBannerCta': 'Đăng nhập mở khóa',
  'writing.guides.searchLabel': 'Tìm chuyên đề lý thuyết viết',
  'writing.guides.searchPlaceholder':
    'Tìm theo tên chuyên đề, dạng bài (8-slot, VSTEP, Essay)...',
  'writing.guides.publicOnlyLabel': 'Chỉ tài liệu công khai',
  'writing.guides.categoryFilterLabel': 'Lọc theo nhóm chuyên đề',
  'writing.guides.category.all': 'Tất cả',
  'writing.guides.category.vstep': 'VSTEP',
  'writing.guides.category.academic': 'Học thuật',
  'writing.guides.category.paragraph': 'Đoạn văn',
  'writing.guides.category.essay': 'Bài luận (Essay)',
  'writing.guides.resultsSummaryPrefix': 'Hiển thị',
  'writing.guides.guideCountUnit': 'chuyên đề',
  'writing.guides.clearFilters': 'Xóa bộ lọc',
  'writing.guides.emptyTitle': 'Không tìm thấy chuyên đề phù hợp',
  'writing.guides.emptyDesc':
    'Thử đổi từ khóa tìm kiếm hoặc bỏ lọc danh mục để xem toàn bộ tài liệu viết.',
  'writing.guides.badgePublic': 'Công khai',
  'writing.guides.badgeClassAccess': 'Mở theo lớp',
  'writing.guides.badgeClassRequired': 'Theo lớp',
  'writing.guides.stepsUnit': 'bước',
  'writing.guides.modelsUnit': 'bài mẫu',
  'writing.guides.minutesUnit': 'phút đọc',
  'writing.guides.openGuide': 'Đọc chuyên đề',
  'writing.guides.signInToUnlock': 'Đăng nhập để mở',
  'writing.guides.joinClassToUnlock': 'Vào lớp để mở khóa',
  'writing.guides.teacherClassRequiredCta': 'Xem lớp được phân công',
  'writing.guides.backToHub': 'Về Trung tâm Lý thuyết',
  'writing.guides.tocTitle': 'Mục lục từng bước',
  'writing.guides.stepLabel': 'Bước',
  'writing.guides.keyPointsTitle': 'Điểm trọng tâm',
  'writing.guides.formulaLabel': 'Công thức / Khung',
  'writing.guides.exampleLabel': 'Ví dụ mẫu',
  'writing.guides.promptLabel': 'Đề bài mẫu',
  'writing.guides.wordCountUnit': 'từ',
  'writing.guides.globalHighlightOn': 'Đang bật tô màu mệnh đề',
  'writing.guides.globalHighlightOff': 'Đã tắt tô màu mệnh đề',
  'writing.guides.prevGuide': 'Chuyên đề trước',
  'writing.guides.nextGuide': 'Chuyên đề tiếp theo',
  'writing.guides.lockedTitle': 'Chuyên đề dành riêng cho học viên trong lớp',
  'writing.guides.lockedDesc':
    'Bạn cần tham gia một trong các khóa học được phân quyền để xem nội dung chuyên đề này.',
  'writing.guides.lockedTeacherDesc':
    'Tài khoản giảng viên của bạn chưa được phân công lớp thuộc chuyên đề này. Vui lòng liên hệ quản trị viên để cập nhật phân công lớp.',
  'writing.guides.lockedCoursesLabel': 'Khóa học áp dụng',
  'writing.guides.lockedClassesLabel': 'Mã lớp áp dụng',
  'writing.guides.lockedJoinAction': 'Nhập Join Code tại Hồ sơ',

  'writing.clause.toggleOn': 'Đang bật màu',
  'writing.clause.toggleOff': 'Đã tắt màu',
  'writing.clause.legendTitle': 'Chú giải màu mệnh đề & chức năng',
  'writing.clause.allRoles': 'Hiện tất cả',
  'writing.clause.instruction':
    'Bấm vào một cụm tô màu để xem giải thích chức năng câu, hoặc bấm chip chú giải để lọc nhấn mạnh.',
  'writing.clause.detailTitle': 'Phân tích đoạn được chọn',
  'writing.clause.closeDetail': 'Đóng phân tích',
  'writing.clause.role.topic_sentence': 'Topic Sentence (Câu chủ đề)',
  'writing.clause.role.supporting_idea': 'Supporting Idea (Ý hỗ trợ)',
  'writing.clause.role.example': 'Example (Ví dụ minh họa)',
  'writing.clause.role.complex_clause': 'Complex Clause (Mệnh đề phức)',
  'writing.clause.role.linking_device': 'Linking Device (Từ nối liên kết)',

  'writing.practice.badge': 'Writing Studio · Luyện viết bấm giờ',
  'writing.practice.hubTitle': 'Phòng Luyện Viết Bấm giờ 5 Chế độ',
  'writing.practice.hubSubtitle':
    'Làm bài tập của lớp hoặc tự luyện theo khung từng bước với bộ đếm giờ, tự động lưu nháp và tự động nộp khi hết giờ.',
  'writing.practice.openGuidesCta': 'Xem Lý thuyết Viết',
  'writing.practice.openResultsCta': 'Kết quả của tôi',
  'writing.practice.classSectionTitle': 'Bài tập theo Lớp của bạn',
  'writing.practice.classSectionSubtitle':
    'Các bài luyện viết đang mở trong những lớp bạn đã ghi danh hoặc phụ trách.',
  'writing.practice.classEmptyTitle':
    'Hiện chưa có bài tập viết nào đang mở trong lớp',
  'writing.practice.classEmptyDesc':
    'Bạn có thể vào Hồ sơ để nhập Join Code tham gia lớp mới, hoặc chọn một trong 5 chế độ tự luyện bấm giờ bên dưới.',
  'writing.practice.classEmptyProfileCta': 'Mở Hồ sơ & Nhập Join Code',
  'writing.practice.classEmptyStaffDesc':
    'Hiện chưa có bài luyện viết đang mở trong các lớp bạn phụ trách. Bạn có thể tạo hoặc mở bài tập trong mục Quản lý & Chấm bài, hoặc dùng thử 5 chế độ tự luyện bấm giờ bên dưới.',
  'writing.practice.classEmptyStaffCta': 'Mở Quản lý Bài tập & Chấm bài',
  'writing.practice.modesSectionTitle': '5 Chế độ Tự luyện Bấm giờ',
  'writing.practice.modesSectionSubtitle':
    'Chọn một chế độ để bắt đầu ngay trên cùng một không gian viết chuẩn hóa theo Rubric.',
  'writing.practice.stepsCountUnit': 'bước',
  'writing.practice.minutesUnit': 'phút',
  'writing.practice.wordsTargetLabel': 'Mục tiêu',
  'writing.practice.statusDraftInProgress': 'Đang làm nháp',
  'writing.practice.statusSubmitted': 'Đã nộp',
  'writing.practice.statusReleased': 'Đã công bố điểm',
  'writing.practice.statusNew': 'Chưa làm',
  'writing.practice.strictModeBadge': 'Chế độ kiểm tra (strict_mode)',
  'writing.practice.blockPasteBadge': 'Chặn dán văn bản',
  'writing.practice.actionStart': 'Bắt đầu làm bài',
  'writing.practice.actionResume': 'Tiếp tục bản nháp',
  'writing.practice.actionNewAttempt': 'Làm lần mới (Attempt {attempt})',
  'writing.practice.actionViewResult': 'Xem kết quả',
  'writing.practice.actionViewSubmission': 'Xem trạng thái bài nộp',
  'writing.practice.actionPreview': 'Xem trước bài tập',
  'writing.practice.backToHub': 'Quay lại Phòng luyện viết',
  'writing.practice.attemptBadge': 'Lần làm bài {attempt}/{max}',
  'writing.practice.selfPracticeBadge': 'Tự luyện',
  'writing.practice.timerTotalLabel': 'Tổng thời gian còn lại',
  'writing.practice.timerStepLabel': 'Thời gian bước hiện tại',
  'writing.practice.wordCountLabel': 'Số từ',
  'writing.practice.wordCountOutOfRange': 'Gợi ý: {min}–{max} từ',
  'writing.practice.wordCountInRange': 'Đạt mục tiêu ({min}–{max} từ)',
  'writing.practice.stepNotesCountHint': 'Ghi chú các bước: {words} từ',
  'writing.practice.autosaveSavedAt': 'Đã lưu lúc {time}',
  'writing.practice.autosaveSaving': 'Đang lưu nháp...',
  'writing.practice.autosaveIdle': 'Sẵn sàng tự động lưu nháp',
  'writing.practice.autosaveUnsaved': 'Chưa lưu thay đổi',
  'writing.practice.autosaveError': 'Lưu nháp tạm lỗi — sẽ thử lại',
  'writing.practice.saveDraftNow': 'Lưu nháp ngay',
  'writing.practice.teacherPreviewTitle':
    'Chế độ xem trước dành cho Giảng viên / Quản trị viên',
  'writing.practice.teacherPreviewDesc':
    'Bạn đang xem đề bài và khung từng bước ở chế độ chỉ đọc. Đồng hồ, tự động lưu và nộp bài được tắt để không tạo bài nộp thử trong hàng đợi chấm.',
  'writing.practice.strictBannerTitle':
    'Bài tập đang bật chế độ kiểm tra minh bạch (strict_mode)',
  'writing.practice.strictBannerDesc':
    'Hệ thống ghi nhận số lần chuyển tab và thao tác dán văn bản vào báo cáo cho giảng viên chấm bài.',
  'writing.practice.strictBannerBlockPaste':
    'Thao tác dán (Ctrl/Cmd+V) từ bên ngoài bị khóa trên bài tập này.',
  'writing.practice.strictTabSwitchesLabel': 'Rời tab',
  'writing.practice.strictPasteEventsLabel': 'Lần dán',
  'writing.practice.pasteBlockedNotice':
    'Chế độ kiểm tra không cho phép dán văn bản từ bên ngoài.',
  'writing.practice.stepperHeading': 'Tiến trình từng bước',
  'writing.practice.stepLabel': 'Bước',
  'writing.practice.stepCompleted': 'Hoàn tất thời gian bước',
  'writing.practice.stepPrev': 'Bước trước',
  'writing.practice.stepNext': 'Bước tiếp theo',
  'writing.practice.stepGoalLabel': 'Mục tiêu bước này',
  'writing.practice.stepTipsLabel': 'Gợi ý triển khai',
  'writing.practice.stepStarterFrameLabel': 'Khung mẫu tham khảo',
  'writing.practice.stepNotesLabel': 'Ghi chú / Dàn ý bước {step} (tùy chọn)',
  'writing.practice.stepNotesPlaceholder':
    'Ghi nhanh ý chính, từ khóa hoặc cấu trúc cho bước này...',
  'writing.practice.promptCardTitle': 'Đề bài & Yêu cầu',
  'writing.practice.instructionsLabel': 'Hướng dẫn',
  'writing.practice.titleFieldLabel':
    'Tiêu đề bài viết / Chủ đề thư (tùy chọn)',
  'writing.practice.titleFieldPlaceholder': 'Nhập tiêu đề hoặc dòng Subject...',
  'writing.practice.editorLabel': 'Bài viết của bạn',
  'writing.practice.editorPlaceholder':
    'Nhập bài viết tiếng Anh của bạn tại đây. Bản nháp sẽ tự động lưu định kỳ...',
  'writing.practice.submitButton': 'Nộp bài',
  'writing.practice.submitConfirmPrompt':
    'Xác nhận nộp bài ngay? Sau khi nộp bạn không thể sửa lần làm bài này.',
  'writing.practice.submitConfirmAction': 'Xác nhận nộp bài',
  'writing.practice.submitCancelAction': 'Tiếp tục viết',
  'writing.practice.submitting': 'Đang nộp bài...',
  'writing.practice.timeoutSubmitting':
    'Đã hết giờ — hệ thống đang tự động nộp bài...',
  'writing.practice.retryAutoSubmit': 'Thử nộp lại ngay',
  'writing.practice.submittedSuccessTitle': 'Đã nộp bài thành công!',
  'writing.practice.submittedAutoTitle':
    'Đã hết giờ — Bài viết đã được tự động nộp!',
  'writing.practice.submittedSuccessDesc':
    'Bài làm của bạn đã được ghi nhận và chuyển vào hàng đợi chấm bài của giảng viên.',
  'writing.practice.submittedWordCount': 'Số từ đã nộp',
  'writing.practice.submittedDuration': 'Thời gian làm bài',
  'writing.practice.submittedAttempt': 'Lần nộp',
  'writing.practice.submittedFlaggedNotice':
    'Phiên làm bài có ghi nhận cảnh báo strict_mode để giảng viên kiểm tra.',
  'writing.practice.viewSubmissionResults': 'Xem trong Kết quả của tôi',
  'writing.practice.closedTitle': 'Bài tập đã đóng',
  'writing.practice.closedDesc':
    'Giảng viên đã đóng bài tập này nên không thể tiếp tục làm hoặc nộp mới.',
  'writing.practice.lockedTitle': 'Bạn đã hoàn thành tối đa số lần nộp',
  'writing.practice.lockedDesc':
    'Bạn đã nộp đủ số lần cho phép của bài tập này. Hãy mở Kết quả của tôi để theo dõi điểm và nhận xét.',
  'writing.practice.pendingReviewTitle':
    'Bài nộp trước đang chờ chấm & công bố',
  'writing.practice.pendingReviewDesc':
    'Hãy chờ giảng viên chấm và công bố kết quả lần trước trước khi làm bản sửa tiếp theo.',
  'writing.practice.notFoundTitle': 'Không tìm thấy bài luyện viết',
  'writing.practice.notFoundDesc': 'Bài tập không tồn tại hoặc đã bị gỡ bỏ.',
  'writing.practice.loadErrorTitle': 'Không thể tải phòng luyện viết',
  'writing.practice.loadErrorDesc':
    'Kết nối cơ sở dữ liệu tạm thời gián đoạn. Vui lòng thử lại.',
  'writing.practice.error.textRequired':
    'Vui lòng nhập nội dung bài viết trước khi nộp.',
  'writing.practice.error.textTooLong':
    'Nội dung bài viết vượt quá giới hạn ký tự cho phép.',
  'writing.practice.error.assignmentNotOpen':
    'Bài tập hiện không ở trạng thái mở để nộp bài.',
  'writing.practice.error.alreadySubmitted':
    'Lần làm bài này đã được nộp trước đó.',
  'writing.practice.error.maxAttempts':
    'Bạn đã đạt giới hạn số lần nộp cho bài tập này.',
  'writing.practice.error.pendingRevision':
    'Bài nộp trước của bạn đang chờ chấm trước khi làm lần mới.',
  'writing.practice.error.forbidden':
    'Bạn không có quyền truy cập bài tập của lớp này.',
  'writing.practice.error.unauthorized':
    'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  'writing.practice.error.database':
    'Không thể lưu dữ liệu do lỗi kết nối cơ sở dữ liệu.',
  'writing.practice.error.generic':
    'Đã có lỗi xảy ra khi xử lý bài viết. Vui lòng thử lại.',

  'teacher.overview.openAction': 'Mở khu vực',
  'admin.overview.openAction': 'Mở khu vực',
  'admin.preview.badge': 'Chế độ xem trước',
  'admin.preview.title': 'Chế độ xem trước theo vai trò (Admin Preview)',
  'admin.preview.desc':
    'Mô phỏng nhanh giao diện, thanh điều hướng và quyền hiển thị tài liệu dưới góc nhìn Khách, Học viên hoặc Giảng viên mà không cần đăng xuất.',
  'admin.preview.activeNotice': 'Đang xem trước với vai trò',
  'admin.preview.switchRole': 'Chuyển vai trò xem trước',
  'admin.preview.exit': 'Thoát xem trước',
  'admin.preview.backToAdmin': 'Về trang Quản trị',
  'admin.preview.error':
    'Không thể cập nhật chế độ xem trước. Vui lòng thử lại.',
  'admin.preview.roleGuest': 'Khách (Guest)',
  'admin.preview.roleStudent': 'Học viên (Student)',
  'admin.preview.roleTeacher': 'Giảng viên (Teacher)',
  'admin.accounts.cardTitle': 'Quản lý tài khoản',
  'admin.accounts.cardDesc':
    'Tạo tài khoản mới, đổi vai trò, khóa/mở khóa quyền truy cập và cấp lại mật khẩu tạm.',
  'admin.accounts.title': 'Quản lý tài khoản',
  'admin.accounts.subtitle':
    'Quản trị vòng đời tài khoản, trạng thái hoạt động, phân quyền và cấp lại mật khẩu một lần.',
  'admin.accounts.createButton': 'Tạo tài khoản',
  'admin.accounts.createTitle': 'Tạo tài khoản mới',
  'admin.accounts.kpiTotal': 'Tổng tài khoản',
  'admin.accounts.kpiActive': 'Đang hoạt động',
  'admin.accounts.kpiInactive': 'Đã khóa',
  'admin.accounts.kpiRoles': 'Phân bổ vai trò',
  'admin.accounts.searchPlaceholder':
    'Tìm theo tên, email, username hoặc mã HV...',
  'admin.accounts.searchAction': 'Tìm kiếm',
  'admin.accounts.filterRoleLabel': 'Lọc vai trò',
  'admin.accounts.filterRoleAll': 'Tất cả vai trò',
  'admin.accounts.filterStatusLabel': 'Lọc trạng thái',
  'admin.accounts.filterStatusAll': 'Tất cả trạng thái',
  'admin.accounts.roleAdmin': 'Quản trị viên',
  'admin.accounts.roleTeacher': 'Giảng viên',
  'admin.accounts.roleStudent': 'Học viên',
  'admin.accounts.statusActive': 'Hoạt động',
  'admin.accounts.statusInactive': 'Đã khóa',
  'admin.accounts.mustChangeBadge': 'Đổi mật khẩu lần sau',
  'admin.accounts.colUser': 'Người dùng',
  'admin.accounts.colRole': 'Vai trò',
  'admin.accounts.colStatus': 'Trạng thái',
  'admin.accounts.colClasses': 'Lớp học',
  'admin.accounts.colActions': 'Thao tác',
  'admin.accounts.youBadge': 'Bạn',
  'admin.accounts.teachingCount': '{count} lớp phụ trách',
  'admin.accounts.enrolledCount': '{count} lớp tham gia',
  'admin.accounts.actionView': 'Chi tiết',
  'admin.accounts.actionRole': 'Vai trò',
  'admin.accounts.actionLock': 'Khóa',
  'admin.accounts.actionUnlock': 'Mở khóa',
  'admin.accounts.actionReset': 'Đặt lại MK',
  'admin.accounts.prevPage': 'Trước',
  'admin.accounts.nextPage': 'Sau',
  'admin.accounts.emptyTitle': 'Không tìm thấy tài khoản phù hợp',
  'admin.accounts.emptyDesc': 'Thử thay đổi bộ lọc hoặc tạo tài khoản mới.',
  'admin.accounts.loadError': 'Không thể tải danh sách tài khoản.',
  'admin.accounts.usernameLabel': 'Tên đăng nhập',
  'admin.accounts.usernameOptional': 'Tên đăng nhập (tùy chọn)',
  'admin.accounts.studentCodeOptional': 'Mã học viên (tùy chọn)',
  'admin.accounts.createdAtLabel': 'Ngày tạo',
  'admin.accounts.cancelAction': 'Hủy',
  'admin.accounts.confirmAction': 'Xác nhận',
  'admin.accounts.savingAction': 'Đang lưu...',
  'admin.accounts.closeAction': 'Đóng',
  'admin.accounts.copyAction': 'Sao chép',
  'admin.accounts.copiedPassword': 'Đã sao chép mật khẩu tạm.',
  'admin.accounts.roleDialogTitle': 'Đổi vai trò tài khoản',
  'admin.accounts.lockDialogTitle': 'Khóa tài khoản',
  'admin.accounts.unlockDialogTitle': 'Mở khóa tài khoản',
  'admin.accounts.lockDialogDesc':
    'Người dùng sẽ bị đăng xuất ngay lập tức và không thể đăng nhập cho tới khi mở khóa:',
  'admin.accounts.unlockDialogDesc': 'Khôi phục quyền đăng nhập cho tài khoản:',
  'admin.accounts.resetDialogTitle': 'Đặt lại mật khẩu tạm',
  'admin.accounts.resetDialogDesc':
    'Tạo mật khẩu tạm một lần, buộc đổi mật khẩu khi đăng nhập lại và hủy phiên hiện tại của:',
  'admin.accounts.secretCreateTitle': 'Tạo tài khoản thành công',
  'admin.accounts.secretCreateDesc':
    'Mật khẩu tạm chỉ hiển thị một lần. Hãy sao chép và gửi qua kênh an toàn cho người dùng.',
  'admin.accounts.secretResetTitle': 'Đã đặt lại mật khẩu tạm',
  'admin.accounts.secretResetDesc':
    'Hãy sao chép mật khẩu tạm một lần này và gửi cho người dùng.',
  'admin.accounts.createSuccess': 'Đã tạo tài khoản mới.',
  'admin.accounts.roleUpdateSuccess': 'Đã cập nhật vai trò.',
  'admin.accounts.lockSuccess': 'Đã khóa tài khoản và thu hồi phiên.',
  'admin.accounts.unlockSuccess': 'Đã mở khóa tài khoản.',
  'admin.accounts.resetSuccess': 'Đã cấp mật khẩu tạm mới.',
  'admin.accounts.errorSelfDeactivate':
    'Không thể tự khóa chính tài khoản của bạn.',
  'admin.accounts.errorSelfRoleChange':
    'Không thể tự hạ vai trò quản trị của bạn.',
  'admin.accounts.errorLastAdmin':
    'Không thể khóa hoặc hạ quyền quản trị viên hoạt động cuối cùng.',
  'admin.accounts.errorNotFound': 'Không tìm thấy tài khoản.',

  'admin.lessons.cardTitle': 'Quản lý bài giảng & URL',
  'admin.lessons.cardDesc':
    'Quản trị danh mục bài giảng trong PostgreSQL, cấp quyền theo lớp/học viên và nhập hàng loạt URL.',
  'admin.lessons.title': 'Quản lý Bài giảng, Link & Phân quyền',
  'admin.lessons.subtitle':
    'Thay thế danh mục hardcode bằng bảng lessons trong PostgreSQL, kiểm soát quyền truy cập theo lớp/học viên và nhập nhanh hàng loạt URL.',
  'admin.lessons.statsTotal': 'Tổng bài giảng',
  'admin.lessons.statsPublic': 'Mở công khai',
  'admin.lessons.statsCourse': 'Theo khóa học',
  'admin.lessons.statsRestricted': 'Giới hạn lớp / HV',
  'admin.lessons.statsPlaceholder': 'Link placeholder',
  'admin.lessons.placeholderAlertTitle':
    'Còn liên kết mẫu placeholder cần thay thế',
  'admin.lessons.placeholderAlertDesc':
    'Các bài giảng vẫn trỏ về domain giả resources.example.com. Bạn có thể sửa từng bài hoặc dùng Nhập hàng loạt URL để cập nhật đồng loạt theo slug.',
  'admin.lessons.filterPlaceholderOnly': 'Chỉ link placeholder',
  'admin.lessons.openCoursesHub': 'Xem Kho khóa học',
  'admin.lessons.createButton': 'Thêm bài giảng',
  'admin.lessons.bulkImportButton': 'Nhập hàng loạt URL',
  'admin.lessons.searchPlaceholder': 'Tìm theo tiêu đề, slug, unit hoặc URL...',
  'admin.lessons.allCourses': 'Tất cả khóa học',
  'admin.lessons.allTypes': 'Tất cả loại',
  'admin.lessons.allScopes': 'Tất cả quyền',
  'admin.lessons.allStatuses': 'Tất cả trạng thái',
  'admin.lessons.statusActive': 'Đang bật',
  'admin.lessons.statusInactive': 'Đang ẩn',
  'admin.lessons.statusPlaceholder': 'Link placeholder',
  'admin.lessons.scope.public': 'Công khai',
  'admin.lessons.scope.course': 'Theo khóa học',
  'admin.lessons.scope.restricted': 'Giới hạn lớp / HV',
  'admin.lessons.urlKind.internal': 'Nội bộ',
  'admin.lessons.urlKind.external': 'Liên kết ngoài',
  'admin.lessons.urlKind.placeholder': 'Placeholder',
  'admin.lessons.countClasses': 'lớp',
  'admin.lessons.countStudents': 'học viên',
  'admin.lessons.emptyTitle': 'Không có bài giảng phù hợp',
  'admin.lessons.emptyDesc': 'Hãy thay đổi bộ lọc hoặc tạo bài giảng mới.',
  'admin.lessons.clearFilters': 'Xóa bộ lọc',
  'admin.lessons.formCreateTitle': 'Thêm bài giảng mới',
  'admin.lessons.formEditTitle': 'Chỉnh sửa bài giảng & Phân quyền',
  'admin.lessons.fieldCourse': 'Khóa học',
  'admin.lessons.fieldType': 'Loại tài nguyên',
  'admin.lessons.fieldTitle': 'Tiêu đề bài giảng',
  'admin.lessons.fieldSlug': 'Slug (định danh duy nhất)',
  'admin.lessons.fieldUnit': 'Unit / Nhóm bài',
  'admin.lessons.fieldUrl': 'Đường dẫn URL (https://... hoặc /...)',
  'admin.lessons.fieldSortOrder': 'Thứ tự hiển thị',
  'admin.lessons.fieldDescription': 'Mô tả ngắn',
  'admin.lessons.fieldActive': 'Hiển thị trên Kho khóa học',
  'admin.lessons.fieldAccessScope': 'Phạm vi phân quyền',
  'admin.lessons.scopeHint.public':
    'Khách chưa đăng nhập cũng có thể mở trực tiếp bài giảng này.',
  'admin.lessons.scopeHint.course':
    'Mở cho học viên/giảng viên thuộc khóa học (hoặc lớp/học viên được cấp quyền thêm bên dưới).',
  'admin.lessons.scopeHint.restricted':
    'Chỉ mở cho các lớp học và học viên được đánh dấu cụ thể bên dưới (Admin luôn mở được).',
  'admin.lessons.fieldAllowedCourses': 'Mở kèm theo các khóa học liên kết',
  'admin.lessons.fieldAllowedClasses': 'Lớp học được phép truy cập',
  'admin.lessons.fieldAllowedStudents': 'Học viên được phép truy cập trực tiếp',
  'admin.lessons.filterClassesPlaceholder': 'Lọc nhanh mã lớp hoặc tên lớp...',
  'admin.lessons.filterStudentsPlaceholder':
    'Lọc nhanh tên, username hoặc mã HV...',
  'admin.lessons.noClassesOption': 'Chưa có lớp học nào.',
  'admin.lessons.noStudentsOption': 'Chưa có tài khoản học viên nào.',
  'admin.lessons.saveCreate': 'Lưu bài giảng',
  'admin.lessons.saveUpdate': 'Cập nhật bài giảng',
  'admin.lessons.saving': 'Đang lưu...',
  'admin.lessons.cancel': 'Hủy',
  'admin.lessons.editAction': 'Sửa & Phân quyền',
  'admin.lessons.hideAction': 'Ẩn',
  'admin.lessons.showAction': 'Bật',
  'admin.lessons.deleteAction': 'Xóa',
  'admin.lessons.deleteConfirmPrompt':
    'Xác nhận xóa bài giảng này khỏi database?',
  'admin.lessons.deleteConfirmButton': 'Xóa vĩnh viễn',
  'admin.lessons.createSuccess': 'Đã tạo bài giảng mới.',
  'admin.lessons.updateSuccess': 'Đã cập nhật bài giảng và phân quyền.',
  'admin.lessons.deleteSuccess': 'Đã xóa bài giảng.',
  'admin.lessons.toggleSuccess': 'Đã cập nhật trạng thái hiển thị.',
  'admin.lessons.bulk.dialogTitle': 'Nhập hàng loạt URL bài giảng',
  'admin.lessons.bulk.dialogDesc':
    'Dán danh sách URL mỗi dòng một bài (hỗ trợ bare URL, "Tiêu đề | URL | Unit" hoặc CSV) hoặc nạp từ file .txt/.csv.',
  'admin.lessons.bulk.defaultCourse': 'Khóa học mặc định',
  'admin.lessons.bulk.defaultType': 'Loại mặc định',
  'admin.lessons.bulk.defaultScope': 'Phạm vi quyền mặc định',
  'admin.lessons.bulk.defaultUnit': 'Unit mặc định (tùy chọn)',
  'admin.lessons.bulk.modeLabel': 'Chế độ khi trùng slug',
  'admin.lessons.bulk.modeUpsert': 'Cập nhật URL & tiêu đề nếu đã có (Upsert)',
  'admin.lessons.bulk.modeCreateOnly': 'Chỉ thêm mới, bỏ qua bài đã có',
  'admin.lessons.bulk.loadFile': 'Nạp file .txt / .csv',
  'admin.lessons.bulk.insertSample': 'Chèn mẫu ví dụ',
  'admin.lessons.bulk.inputLabel': 'Danh sách URL / CSV (tối đa 200 dòng)',
  'admin.lessons.bulk.inputPlaceholder':
    'https://docs.example.com/unit-1\nUnit 2 Lesson | https://docs.example.com/unit-2 | Unit 2\n/writing/guides/vstep-writing',
  'admin.lessons.bulk.previewTitle': 'Xem trước phân tích dữ liệu',
  'admin.lessons.bulk.statsTotal': 'Tổng dòng',
  'admin.lessons.bulk.statsValid': 'Hợp lệ',
  'admin.lessons.bulk.statsInvalid': 'Lỗi',
  'admin.lessons.bulk.colRow': 'Dòng',
  'admin.lessons.bulk.colTitle': 'Tiêu đề',
  'admin.lessons.bulk.colSlug': 'Slug',
  'admin.lessons.bulk.colUrl': 'URL',
  'admin.lessons.bulk.colScope': 'Quyền',
  'admin.lessons.bulk.colStatus': 'Trạng thái',
  'admin.lessons.bulk.rowValid': 'Hợp lệ',
  'admin.lessons.bulk.confirmButton': 'Nhập vào Database',
  'admin.lessons.bulk.importing': 'Đang nhập...',
  'admin.lessons.bulk.closeButton': 'Đóng',
  'admin.lessons.bulk.resultTitle': 'Đã nhập hàng loạt bài giảng thành công',
  'admin.lessons.bulk.createdCount': 'Tạo mới',
  'admin.lessons.bulk.updatedCount': 'Cập nhật',
  'admin.lessons.bulk.skippedCount': 'Bỏ qua',
  'admin.lessons.bulk.importMore': 'Nhập thêm đợt khác',
  'admin.lessons.bulk.headerError.EMPTY_INPUT':
    'Vui lòng nhập ít nhất 1 dòng URL hợp lệ.',
  'admin.lessons.bulk.headerError.TOO_MANY_ROWS':
    'Vượt quá giới hạn tối đa 200 dòng mỗi lần nhập.',
  'admin.lessons.bulk.rowError.INVALID_URL':
    'URL không hợp lệ (chỉ chấp nhận http(s):// hoặc /đường-dẫn-nội-bộ).',
  'admin.lessons.bulk.rowError.INVALID_TITLE':
    'Tiêu đề phải từ 2 đến 200 ký tự.',
  'admin.lessons.bulk.rowError.INVALID_SLUG':
    'Không tạo được slug hợp lệ từ URL.',
  'admin.lessons.bulk.rowError.INVALID_COURSE': 'Mã khóa học không hợp lệ.',
  'admin.lessons.bulk.rowError.INVALID_TYPE': 'Loại tài nguyên không hợp lệ.',
  'admin.lessons.bulk.rowError.INVALID_ACCESS_SCOPE':
    'Phạm vi quyền không hợp lệ (public/course/restricted).',
  'admin.lessons.bulk.rowError.DUPLICATE_IN_BATCH':
    'Trùng slug với một dòng khác trong danh sách.',
  'admin.lessons.error.unauthorized':
    'Bạn cần đăng nhập để thực hiện thao tác này.',
  'admin.lessons.error.forbidden':
    'Chỉ quản trị viên mới có quyền quản lý bài giảng.',
  'admin.lessons.error.slugExists':
    'Slug bài giảng này đã tồn tại trong cơ sở dữ liệu.',
  'admin.lessons.error.courseNotFound': 'Không tìm thấy khóa học đã chọn.',
  'admin.lessons.error.lessonNotFound': 'Không tìm thấy bài giảng.',
  'admin.lessons.error.invalidUrl':
    'URL không hợp lệ (chỉ chấp nhận https://, http:// hoặc đường dẫn nội bộ bắt đầu bằng /).',
  'admin.lessons.error.invalidTitle':
    'Tiêu đề bài giảng phải từ 2 đến 200 ký tự.',
  'admin.lessons.error.invalidSlug':
    'Slug không hợp lệ (chỉ dùng chữ thường, số, gạch ngang và gạch dưới).',
  'admin.lessons.error.invalidBulkRows':
    'Danh sách nhập có dòng lỗi hoặc rỗng. Vui lòng kiểm tra lại.',
  'admin.lessons.error.invalidAccessTarget':
    'Lớp học hoặc học viên được chọn không tồn tại. Vui lòng tải lại danh sách và thử lại.',
  'admin.lessons.error.invalidType': 'Loại tài nguyên không hợp lệ.',
  'admin.lessons.error.invalidDescription':
    'Mô tả bài giảng không được vượt quá 1000 ký tự.',
  'admin.lessons.error.invalidUnit':
    'Tên Unit / chương không được vượt quá 120 ký tự.',
  'admin.lessons.error.invalidAccessScope':
    'Phạm vi truy cập không hợp lệ (public / course / restricted).',
  'admin.lessons.error.invalidSortOrder':
    'Thứ tự hiển thị phải là số nguyên từ 0 đến 10000.',
  'admin.lessons.error.emptyUpdate': 'Không có thay đổi nào để lưu.',
  'admin.lessons.error.databaseUnavailable':
    'Cơ sở dữ liệu hiện không khả dụng.',
  'admin.lessons.error.generic': 'Không thể xử lý yêu cầu. Vui lòng thử lại.',

  'admin.settings.badge': 'Cấu hình vận hành',
  'admin.settings.title': 'Cài đặt hệ thống',
  'admin.settings.subtitle':
    'Chỉnh sửa thông tin hiển thị, thông báo bảo trì và chính sách vận hành trực tiếp trong cơ sở dữ liệu mà không cần deploy lại.',
  'admin.settings.cardTitle': 'Cài đặt hệ thống',
  'admin.settings.cardDesc':
    'Chỉnh tên hiển thị, email hỗ trợ, thông báo bảo trì và định mức hệ thống ngay lập tức.',
  'admin.settings.tabs.all': 'Tất cả',
  'admin.settings.tabs.site': 'Thông tin trang',
  'admin.settings.tabs.maintenance': 'Bảo trì',
  'admin.settings.tabs.policy': 'Chính sách',
  'admin.settings.tabs.ai': 'AI & Chấm bài',
  'admin.settings.status.default': 'Mặc định',
  'admin.settings.status.custom': 'Đang tùy chỉnh',
  'admin.settings.defaultLabel': 'Giá trị mặc định',
  'admin.settings.updatedAt': 'Cập nhật lúc',
  'admin.settings.updatedBy': 'bởi',
  'admin.settings.booleanOn': 'Đang bật',
  'admin.settings.booleanOff': 'Đang tắt',
  'admin.settings.saveButton': 'Lưu cấu hình',
  'admin.settings.savingButton': 'Đang lưu...',
  'admin.settings.resetButton': 'Khôi phục mặc định',
  'admin.settings.savedSuccess': 'Đã lưu cấu hình hệ thống.',
  'admin.settings.resetSuccess': 'Đã khôi phục giá trị mặc định.',
  'admin.settings.key.siteDisplayName.label': 'Tên hiển thị hệ thống',
  'admin.settings.key.siteDisplayName.desc':
    'Tên thương hiệu hiển thị trên thanh tiêu đề cổng học tập.',
  'admin.settings.key.siteSupportEmail.label': 'Email hỗ trợ học viên',
  'admin.settings.key.siteSupportEmail.desc':
    'Địa chỉ email liên hệ hiển thị trong thông báo bảo trì và hỗ trợ.',
  'admin.settings.key.siteAnnouncement.label': 'Thông báo toàn hệ thống',
  'admin.settings.key.siteAnnouncement.desc':
    'Biểu ngữ thông báo ngắn hiển thị ở đầu cổng học tập khi không bật bảo trì (để trống để ẩn).',
  'admin.settings.key.maintenanceEnabled.label': 'Bật chế độ bảo trì',
  'admin.settings.key.maintenanceEnabled.desc':
    'Hiển thị biểu ngữ bảo trì cho học viên và giảng viên; quản trị viên vẫn thao tác bình thường.',
  'admin.settings.key.maintenanceMessage.label': 'Nội dung thông báo bảo trì',
  'admin.settings.key.maintenanceMessage.desc':
    'Thông điệp giải thích hiển thị khi chế độ bảo trì đang bật.',
  'admin.settings.key.defaultAiDailyQuota.label':
    'Hạn mức AI mặc định mỗi ngày',
  'admin.settings.key.defaultAiDailyQuota.desc':
    'Số lượt chấm bài AI mỗi ngày mặc định tham chiếu khi tạo lớp học mới (0–100).',
  'admin.settings.key.defaultReviewSlaHours.label':
    'Thời hạn chấm bài mặc định (giờ)',
  'admin.settings.key.defaultReviewSlaHours.desc':
    'Số giờ mục tiêu cho mỗi lượt phản hồi bài viết (1–720).',
  'admin.settings.key.aiActiveProvider.label':
    'Nhà cung cấp AI chấm bài mặc định',
  'admin.settings.key.aiActiveProvider.desc':
    'Chọn nhà cung cấp AI chính (Gemini, ChatGPT hoặc Claude) dùng khi giảng viên hoặc học viên bấm Tiền chấm AI.',
  'admin.settings.key.aiGeminiModel.label': 'Model Google Gemini',
  'admin.settings.key.aiGeminiModel.desc':
    'Tên model Gemini dùng để chấm bài viết (ví dụ: gemini-2.5-flash, gemini-2.5-pro).',
  'admin.settings.key.aiOpenaiModel.label': 'Model OpenAI ChatGPT',
  'admin.settings.key.aiOpenaiModel.desc':
    'Tên model OpenAI dùng để chấm bài viết (ví dụ: gpt-4o, gpt-4o-mini, gpt-4.1).',
  'admin.settings.key.aiAnthropicModel.label': 'Model Anthropic Claude',
  'admin.settings.key.aiAnthropicModel.desc':
    'Tên model Claude dùng để chấm bài viết (ví dụ: claude-sonnet-4-6, claude-opus-4-6).',
  'admin.settings.key.aiGeminiApiKey.label': 'API Key Google Gemini',
  'admin.settings.key.aiGeminiApiKey.desc':
    'Khóa API Gemini (lưu mã hóa AES-256-GCM trong DB, không bao giờ gửi về trình duyệt).',
  'admin.settings.key.aiOpenaiApiKey.label': 'API Key OpenAI (ChatGPT)',
  'admin.settings.key.aiOpenaiApiKey.desc':
    'Khóa API OpenAI (lưu mã hóa AES-256-GCM trong DB, không bao giờ gửi về trình duyệt).',
  'admin.settings.key.aiAnthropicApiKey.label': 'API Key Anthropic (Claude)',
  'admin.settings.key.aiAnthropicApiKey.desc':
    'Khóa API Anthropic Claude (lưu mã hóa AES-256-GCM trong DB, không bao giờ gửi về trình duyệt).',
  'admin.settings.ai.sectionTitle': 'Nhà cung cấp AI & Model chấm bài',
  'admin.settings.ai.sectionDesc':
    'Thiết lập API key mã hóa phía server, chọn nhà cung cấp mặc định và model chấm bài cho Claude, ChatGPT và Gemini.',
  'admin.settings.ai.provider.gemini': 'Google Gemini',
  'admin.settings.ai.provider.openai': 'OpenAI ChatGPT',
  'admin.settings.ai.provider.anthropic': 'Anthropic Claude',
  'admin.settings.ai.sourceDb': 'Đã lưu trong DB',
  'admin.settings.ai.sourceEnv': 'Đang dùng .env',
  'admin.settings.ai.sourceNone': 'Chưa cấu hình',
  'admin.settings.ai.keyCorrupted': 'Khóa DB lỗi — cần nhập lại hoặc xóa',
  'admin.settings.ai.modelLabel': 'Model chấm bài',
  'admin.settings.ai.recommendedGroup': 'Model gợi ý',
  'admin.settings.ai.customModelOption': 'Model tùy chỉnh...',
  'admin.settings.ai.customModelPlaceholder': 'Nhập mã model (vd: gpt-4o-mini)',
  'admin.settings.ai.apiKeyLabel': 'API Key',
  'admin.settings.ai.apiKeyPlaceholder': 'Nhập API key mới (tối thiểu 8 ký tự)',
  'admin.settings.ai.saveApiKey': 'Lưu khóa API',
  'admin.settings.ai.clearDbKey': 'Xóa khóa DB',
  'admin.settings.ai.showKey': 'Hiện khóa đang nhập',
  'admin.settings.ai.hideKey': 'Ẩn khóa đang nhập',
  'admin.settings.ai.testConnection': 'Kiểm tra kết nối',
  'admin.settings.ai.testingConnection': 'Đang kiểm tra...',
  'admin.settings.ai.testSuccess': 'Kết nối thành công',
  'admin.settings.ai.testFailed': 'Kiểm tra kết nối thất bại.',
  'admin.settings.ai.activeBadge': 'Đang chọn mặc định',
  'admin.settings.error.unauthorized': 'Bạn cần đăng nhập để thay đổi cài đặt.',
  'admin.settings.error.forbidden':
    'Chỉ quản trị viên mới có quyền chỉnh sửa cài đặt hệ thống.',
  'admin.settings.error.unknownKey': 'Khóa cài đặt không hợp lệ.',
  'admin.settings.error.invalidEmail': 'Địa chỉ email hỗ trợ không hợp lệ.',
  'admin.settings.error.invalidModel':
    'Tên model AI không hợp lệ (chỉ gồm chữ, số, ., _, :, /, -).',
  'admin.settings.error.secretEncryptionUnconfigured':
    'Thiếu khóa mã hóa cấu hình (SETTINGS_ENCRYPTION_KEY hoặc BETTER_AUTH_SECRET).',
  'admin.settings.error.tooShort': 'Giá trị không được để trống hoặc quá ngắn.',
  'admin.settings.error.tooLong': 'Giá trị vượt quá độ dài cho phép.',
  'admin.settings.error.outOfRange': 'Giá trị số nằm ngoài phạm vi cho phép.',
  'admin.settings.error.invalidValue': 'Giá trị cấu hình không hợp lệ.',
  'admin.settings.error.databaseUnavailable':
    'Cơ sở dữ liệu hiện không khả dụng.',
  'admin.settings.error.generic':
    'Không thể cập nhật cài đặt. Vui lòng thử lại.',

  'notFound.code': '404 Not Found',
  'notFound.title': 'Không tìm thấy trang bạn yêu cầu',
  'notFound.desc':
    'Đường dẫn có thể đã thay đổi, bị gỡ bỏ hoặc không tồn tại trên hệ thống EnglishMaterials.',
  'notFound.backHome': 'Về trang chủ',
  'notFound.goCourses': 'Mở Kho khóa học',

  'errorBoundary.code': 'Lỗi hệ thống',
  'errorBoundary.title': 'Đã xảy ra sự cố ngoài ý muốn',
  'errorBoundary.desc':
    'Hệ thống gặp lỗi tạm thời khi xử lý trang này. Bạn có thể thử tải lại hoặc quay về trang chủ.',
  'errorBoundary.retry': 'Thử lại',
  'errorBoundary.backHome': 'Về trang chủ',
} as const;

export type MessageKey = keyof typeof vi;

const en: Record<MessageKey, string> = {
  'brand.name': 'EnglishMaterials',
  'brand.subtitle': 'English Learning Portal',
  'brand.badge': 'Academic',

  'nav.group.public': 'Explore',
  'nav.group.student': 'Student',
  'nav.group.teacher': 'Teacher',
  'nav.group.admin': 'Administration',
  'nav.group.account': 'Account',

  'nav.home': 'Home',
  'nav.courses': 'Course Hub',
  'nav.writingGuides': 'Writing Guides',
  'nav.myResults': 'My Results',
  'nav.writingPractice': 'Writing Studio',
  'nav.teacherClasses': 'Classes',
  'nav.teacherGrading': 'Grading',
  'nav.teacherReports': 'Reports',
  'nav.adminOverview': 'System Admin',
  'nav.adminAccounts': 'Account Management',
  'nav.adminLessons': 'Lesson Management',
  'nav.adminSettings': 'System Settings',
  'nav.profile': 'Profile',

  'shell.skipToContent': 'Skip to main content',
  'shell.openMenu': 'Open navigation menu',
  'shell.closeMenu': 'Close navigation menu',
  'shell.collapseSidebar': 'Collapse sidebar',
  'shell.expandSidebar': 'Expand sidebar',
  'shell.guestBadge': 'Guest',
  'shell.signIn': 'Sign in',
  'shell.signOut': 'Sign out',
  'shell.signOutError': 'Sign out failed. Please try again.',
  'shell.mustChangePasswordBadge': 'Change password',
  'shell.langToggleLabel': 'Switch interface language',
  'shell.themeToDark': 'Switch to dark mode',
  'shell.themeToLight': 'Switch to light mode',
  'shell.themeLight': 'Light',
  'shell.themeDark': 'Dark',
  'shell.maintenance.badge': 'Maintenance',
  'shell.maintenance.adminNotice':
    'Maintenance mode is currently active for students and teachers.',
  'shell.maintenance.manageLink': 'Manage in Settings',
  'shell.maintenance.supportPrefix': 'Support:',
  'shell.announcement.badge': 'Announcement',

  'auth.backHome': 'Back to home',
  'auth.loginTitle': 'Sign in to your account',
  'auth.loginSubtitle':
    'Sign in with Google, Email, or your Username (student code).',
  'auth.registerTitle': 'Create an account',
  'auth.registerSubtitle':
    'Save your learning progress, Rubric scores, and writing drafts to your personal profile.',
  'auth.continueWithGoogle': 'Continue with Google',
  'auth.orDivider': 'or',
  'auth.identifierLabel': 'Email or Username',
  'auth.identifierPlaceholder': 'name@example.com or ck1_51_hv07',
  'auth.nameLabel': 'Full name',
  'auth.namePlaceholder': 'Alex Nguyen',
  'auth.emailLabel': 'Email',
  'auth.emailPlaceholder': 'name@example.com',
  'auth.usernameOptionalLabel': 'Username (optional)',
  'auth.usernamePlaceholder': 'e.g. ck1_51_hv07',
  'auth.usernameHint':
    '3–30 characters using letters, numbers, underscore (_), dot (.), or hyphen (-).',
  'auth.passwordLabel': 'Password',
  'auth.passwordPlaceholder': '••••••••',
  'auth.confirmPasswordLabel': 'Confirm password',
  'auth.loginSubmit': 'Sign in',
  'auth.loginSubmitting': 'Signing in...',
  'auth.registerSubmit': 'Create account',
  'auth.registerSubmitting': 'Creating account...',
  'auth.noAccountPrompt': "Don't have an account?",
  'auth.goToRegister': 'Register now',
  'auth.hasAccountPrompt': 'Already have an account?',
  'auth.goToLogin': 'Sign in',
  'auth.error.invalidCredentials': 'Invalid credentials or password.',
  'auth.error.emailTaken': 'This email address is already registered.',
  'auth.error.usernameTaken': 'This username is already taken.',
  'auth.error.invalidUsername':
    'Invalid username (3–30 chars: letters, numbers, _, ., -).',
  'auth.error.invalidEmail': 'Please enter a valid email address.',
  'auth.error.invalidName': 'Full name must be between 2 and 100 characters.',
  'auth.error.passwordTooShort': 'Password must be at least 8 characters.',
  'auth.error.passwordTooLong': 'Password must not exceed 128 characters.',
  'auth.error.passwordUnchanged':
    'New password must be different from your current password.',
  'auth.error.passwordMismatch': 'Password confirmation does not match.',
  'auth.error.invalidCurrentPassword': 'Current password is incorrect.',
  'auth.error.studentCodeTooLong':
    'Student code must be at most 32 characters.',
  'auth.error.oauthFailed': 'Google sign-in failed or was cancelled.',
  'auth.error.googleNotConfigured':
    'Google sign-in is not configured in this environment.',
  'auth.error.requiredField': 'Please fill in all required fields.',
  'auth.error.generic': 'Unable to process your request. Please try again.',
  'auth.error.accountInactive':
    'Your account has been deactivated. Please contact your teacher or administrator for assistance.',
  'auth.inactive.title': 'Account Deactivated',
  'auth.inactive.description':
    'This account has been deactivated by an administrator. All your coursework and grading records remain preserved. Please contact your teacher or administrator to restore access.',
  'auth.inactive.signOut': 'Sign out',
  'auth.inactive.signingOut': 'Signing out...',
  'auth.inactive.backToLogin': 'Back to sign in',
  'auth.registrationClosed.title': 'Public Registration Closed',
  'auth.registrationClosed.description':
    'This platform operates for internal classes only. Student and teacher accounts are provisioned by a teacher or administrator.',
  'auth.internalAccountNotice':
    'Internal portal: please sign in with an account issued by your teacher or administrator.',
  'auth.forgotPasswordLink': 'Forgot password?',
  'auth.forgot.title': 'Forgot password',
  'auth.forgot.subtitle':
    'Enter your account email to receive a password reset link.',
  'auth.forgot.submit': 'Send reset link',
  'auth.forgot.submitting': 'Sending request...',
  'auth.forgot.sentTitle': 'Request received',
  'auth.forgot.sentDescription':
    'If this email exists and is active in the system, a password reset link has been sent.',
  'auth.reset.title': 'Set a new password',
  'auth.reset.subtitle': 'Enter a new password of at least 8 characters.',
  'auth.reset.newPasswordLabel': 'New password',
  'auth.reset.submit': 'Update password',
  'auth.reset.submitting': 'Updating...',
  'auth.reset.invalidToken':
    'This password reset link is invalid or has expired.',
  'auth.reset.requestNewLink': 'Request a new link',
  'auth.reset.successNotice':
    'Your password has been reset successfully. You can now sign in with your new password.',

  'profile.title': 'Personal Profile',
  'profile.subtitle':
    'Manage your account details, preferred language, and password security.',
  'profile.mustChangeBannerTitle': 'Password change required',
  'profile.mustChangeBannerDesc':
    'Your account is using a temporary password. Please set a new password below to secure your account.',
  'profile.accountInfoTitle': 'Account Information',
  'profile.accountInfoDesc':
    'Update your display name, student code, and default interface language.',
  'profile.roleLabel': 'Role',
  'profile.emailLabel': 'Account email',
  'profile.usernameLabel': 'Username',
  'profile.usernameEmpty': 'Not set',
  'profile.studentCodeLabel': 'Student code',
  'profile.studentCodePlaceholder': 'e.g. HV07',
  'profile.preferredLangLabel': 'Preferred interface language',
  'profile.langOptionVi': 'Tiếng Việt (vi)',
  'profile.langOptionEn': 'English (en)',
  'profile.saveButton': 'Save changes',
  'profile.savingButton': 'Saving...',
  'profile.saveSuccess': 'Profile updated successfully.',
  'profile.passwordSectionTitle': 'Change Password',
  'profile.passwordSectionDesc':
    'Use at least 8 characters to protect your learning account.',
  'profile.currentPasswordLabel': 'Current password',
  'profile.newPasswordLabel': 'New password',
  'profile.confirmNewPasswordLabel': 'Confirm new password',
  'profile.changePasswordButton': 'Update password',
  'profile.changingPasswordButton': 'Updating...',
  'profile.changePasswordSuccess': 'Password updated successfully.',
  'profile.oauthOnlyNotice':
    'This account signs in via Google and does not use a local password.',
  'profile.joinClassTitle': 'Join a Class with Join Code',
  'profile.joinClassDesc':
    'Enter the Join Code provided by your teacher along with your in-class student code (e.g. HV07) to unlock class assignments and results.',
  'profile.joinCodeLabel': 'Class Join Code',
  'profile.joinCodePlaceholder': 'e.g. ABCD-2345',
  'profile.joinCodeHint':
    '4–24 characters using uppercase letters, digits, or hyphen (-).',
  'profile.joinStudentCodeLabel': 'In-class student code',
  'profile.joinStudentCodePlaceholder': 'e.g. HV07',
  'profile.joinStudentCodeHint':
    '1–32 characters using letters, digits, underscore (_), dot (.), or hyphen (-).',
  'profile.joinSubmitButton': 'Join class',
  'profile.joiningButton': 'Enrolling...',
  'profile.joinSuccess': 'You have successfully joined the class.',
  'profile.myClassesTitle': 'My Classes',
  'profile.myClassesCountSuffix': 'enrolled',
  'profile.myClassesEmptyTitle': 'No enrolled classes yet',
  'profile.myClassesEmptyDesc':
    'Enter your teacher-provided Join Code in the form to enroll in your class.',
  'profile.enrolledStudentCodePrefix': 'Student code',
  'profile.enrolledCourseLink': 'Open course materials',
  'profile.joinError.joinCodeRequired': 'Please enter the class Join Code.',
  'profile.joinError.invalidJoinCode':
    'Invalid Join Code format (4–24 characters A–Z, 0–9, or -).',
  'profile.joinError.studentCodeRequired':
    'Please enter your in-class student code.',
  'profile.joinError.invalidStudentCode':
    'Invalid student code (max 32 characters: letters, digits, _, ., -).',
  'profile.joinError.notFound': 'No class matches this Join Code.',
  'profile.joinError.classInactive':
    'This class is currently closed for enrollment.',
  'profile.joinError.alreadyEnrolled':
    'You are already enrolled in this class.',
  'profile.joinError.alreadyEnrolledInCourse':
    'You are already enrolled in an active class for this course. Each student can join at most one active class per course.',
  'profile.joinError.validation':
    'Invalid enrollment details. Please check your inputs.',
  'profile.joinError.generic':
    'Unable to join the class right now. Please try again.',

  'state.loadingTitle': 'Loading data',
  'state.loadingDesc': 'Please wait a moment...',
  'state.emptyTitle': 'No data available',
  'state.emptyDesc': 'Content will appear here once ready.',
  'state.errorTitle': 'Unable to load data',
  'state.errorDesc': 'A connection issue occurred. Please try again.',
  'state.retry': 'Try again',

  'home.eyebrow': 'Unified Learning Portal · EnglishMaterials',
  'home.heroTitle':
    'Learn English, take assessments, and track your Rubric progress in one unified portal',
  'home.heroDesc':
    'Browse open handbooks, the IELTS resource library, and writing guides immediately, or sign in with your personal account to unlock class-gated units and results.',
  'home.ctaExploreCourses': 'Explore Course Hub',
  'home.ctaSignIn': 'Sign in',
  'home.ctaRegister': 'Register account',
  'home.statsCoursesLabel': 'Core programmes',
  'home.statsPublicLabel': 'Open public materials',
  'home.statsTotalLabel': 'Connected resources',
  'home.programsTitle': '6 Core Learning Programmes',
  'home.programsSubtitle':
    'Each programme clearly indicates open guest access versus class-gated materials requiring sign-in.',
  'home.programViewResources': 'View resources',
  'home.programLevelLabel': 'Level',
  'home.featuredTitle': 'Featured Public Materials',
  'home.featuredSubtitle':
    'Guests can open the public materials below directly in a new tab; English learning content always stays in English.',
  'home.featuredSubtitleAuthenticated':
    'Quickly launch featured open-access materials in a new tab; English learning content always stays in English.',
  'home.featuredViewAll': 'Browse all in Course Hub',
  'home.dashboardEyebrow': 'Personal Workspace',
  'home.dashboardGreeting': 'Welcome back',
  'home.dashboardStudentDesc':
    'Jump straight into your course materials, released Rubric results, timed writing practice, and personal profile.',
  'home.dashboardTeacherDesc':
    'Manage assigned classes, review the grading queue, monitor class analytics, and access teaching materials.',
  'home.dashboardAdminDesc':
    'Administer courses, multi-teacher class assignments, grading operations, and system configuration.',
  'home.mustChangePasswordTitle': 'Temporary password active',
  'home.mustChangePasswordDesc':
    'Please visit your Personal Profile to set a new password and secure your account.',
  'home.mustChangePasswordCta': 'Update password',
  'home.quickActionsTitle': 'Role-based shortcuts',
  'home.quickAction.coursesTitle': 'Course Hub',
  'home.quickAction.coursesDesc':
    'Search, filter, and launch all 6 programmes and existing legacy portals in a new tab.',
  'home.quickAction.myResultsTitle': 'My Results',
  'home.quickAction.myResultsDesc':
    'Inspect criterion Rubric scores, inline error highlights, and released model rewrites.',
  'home.quickAction.writingTitle': 'Writing Studio',
  'home.quickAction.writingDesc':
    'Complete timed writing tasks across sentences, paragraphs, VSTEP Task 1, and essays.',
  'home.quickAction.profileTitle': 'Profile & Class Settings',
  'home.quickAction.profileDesc':
    'Manage your display details, password security, and preferred interface language.',
  'home.quickAction.teacherHubTitle': 'Teacher Portal',
  'home.quickAction.teacherHubDesc':
    'Central overview connecting your classes, grading queue, and class analytics.',
  'home.quickAction.teacherGradingTitle': 'Grading Queue',
  'home.quickAction.teacherGradingDesc':
    'Review student submissions, attach inline error annotations, and release grades.',
  'home.quickAction.teacherClassesTitle': 'Class Management',
  'home.quickAction.teacherClassesDesc':
    'Organize class cohorts, Join Codes, and student enrollments.',
  'home.quickAction.teacherReportsTitle': 'Class Reports & Common Mistakes',
  'home.quickAction.teacherReportsDesc':
    'Track score distributions, completion rates, and recurring class error patterns.',
  'home.quickAction.adminTitle': 'System Administration',
  'home.quickAction.adminDesc':
    'Oversee programme structure, user roles, and teacher class assignments.',
  'home.myClassesTitle': 'My Classes',
  'home.myClassesSubtitle':
    'Classes you have joined for writing tasks and Rubric grade tracking.',
  'home.myClassesJoinCta': 'Join another class',
  'home.myClassesEmptyTitle': 'You have not joined any classes yet',
  'home.myClassesEmptyDesc':
    'Enter a Join Code and your student code in Personal Profile to unlock class materials.',
  'home.myClassesEmptyCta': 'Join class with Join Code',
  'home.myClassesStudentCodeLabel': 'Student code',
  'home.myClassesOpenCourse': 'Open course resources',

  'courses.title': 'Course Hub & Legacy Resource Bridge',
  'courses.subtitle':
    'Search and filter handbooks, unit lessons, review tests, mock exams, writing guides, and speaking banks from one place.',
  'courses.guestBannerTitle': 'Browsing as Guest',
  'courses.guestBannerDesc':
    'Resources labeled Public Access open immediately in a new tab. Class-gated materials require signing in with your personal account.',
  'courses.guestBannerCta': 'Sign in to unlock',
  'courses.allCourses': 'All courses',
  'courses.searchLabel': 'Search resources',
  'courses.searchPlaceholder':
    'Search by title, unit, level, or keyword (e.g. VSTEP, Sport, IELTS)...',
  'courses.publicOnlyLabel': 'Public resources only',
  'courses.typeFilterLabel': 'Filter by resource type',
  'courses.type.all': 'All types',
  'courses.type.handbook': 'Handbook',
  'courses.type.lesson': 'Lesson',
  'courses.type.review-test': 'Review test',
  'courses.type.mock-test': 'Mock test',
  'courses.type.guide': 'Writing guide',
  'courses.type.practice': 'Practice',
  'courses.type.speaking': 'Speaking bank',
  'courses.type.library': 'Library',
  'courses.badgePublic': 'Public Access',
  'courses.badgeLoginRequired': 'Login Required',
  'courses.badgeClassAccess': 'Class Material',
  'courses.badgeClassRequired': 'Class Required',
  'courses.openCountShort': 'open',
  'courses.openNewTab': 'Open resource',
  'courses.openNewTabAria': 'Open resource in new tab',
  'courses.signInToUnlock': 'Sign in to open',
  'courses.joinClassToUnlock': 'Join Class to Unlock',
  'courses.teacherClassRequiredCta': 'View Assigned Classes',
  'courses.resourceCountLabel': 'resources',
  'courses.resultsSummaryPrefix': 'Showing',
  'courses.clearFilters': 'Clear filters',
  'courses.emptyTitle': 'No matching resources found',
  'courses.emptyDesc':
    'Try a different keyword or reset the course and resource type filters to see the full catalog.',
  'courses.manageLessonsLink': 'Manage Lessons & URLs',

  'rbac.forbiddenCode': '403 Forbidden',
  'rbac.forbiddenTitle': 'You do not have permission to access this page',
  'rbac.forbiddenDesc':
    'Your current account does not have sufficient privileges for this area. Return to the home page or check your role in your personal profile.',
  'rbac.backHome': 'Back to home',
  'rbac.goProfile': 'Open profile',

  'workspace.comingSoonBadge': 'Feature in progress',
  'workspace.writingPracticeDesc':
    'The multi-mode timed writing studio with autosave is being built for the upcoming phase.',
  'workspace.teacherOverviewDesc':
    'Teacher workspace for managing assigned classes, grading submissions, and reviewing class progress.',
  'workspace.teacherGradingDesc':
    'The centralized grading queue and split-view inline annotation editor are under construction.',
  'workspace.adminOverviewDesc':
    'System-wide administration hub for roles, classes, and platform oversight.',

  'classes.title': 'Class & Teacher Management',
  'classes.subtitle':
    'Create course cohorts, manage Join Codes, configure daily AI quotas, and assign class teachers.',
  'classes.teacherSubtitle':
    'View your assigned classes, active status, daily AI quotas, and Join Codes.',
  'classes.scopeAdminBadge': 'Full Admin Scope',
  'classes.scopeTeacherBadge': 'Assigned Classes Only',
  'classes.teacherScopeNotice':
    'You are viewing classes assigned to you and can copy Join Codes to share with students. Creating/editing classes and managing teacher assignments require administrator permissions.',
  'classes.statsTotal': 'Total classes',
  'classes.statsActive': 'Active classes',
  'classes.createButton': 'New class',
  'classes.cancelButton': 'Cancel',
  'classes.formCreateTitle': 'Create a new class',
  'classes.formEditTitle': 'Edit class details',
  'classes.formDesc':
    'Configure the parent course, unique class code, daily AI quota, and active status.',
  'classes.fieldCourse': 'Course',
  'classes.fieldCode': 'Class code',
  'classes.fieldCodePlaceholder': 'e.g. CK1-51',
  'classes.fieldCodeHint':
    '2–32 uppercase letters, digits, hyphens (-), or underscores (_); must start with a letter or digit.',
  'classes.fieldName': 'Class name',
  'classes.fieldNamePlaceholder': 'e.g. General English 1 - Cohort 51',
  'classes.fieldTerm': 'Term / Cohort',
  'classes.fieldTermPlaceholder': 'e.g. Fall 2026',
  'classes.fieldQuota': 'Daily AI quota',
  'classes.fieldQuotaHint':
    'Max daily AI checks per student (0–100, default 5).',
  'classes.fieldJoinCode': 'Join Code (optional)',
  'classes.fieldJoinCodePlaceholder': 'Leave blank to auto-generate',
  'classes.fieldJoinCodeEdit': 'Join Code',
  'classes.fieldJoinCodeEditPlaceholder':
    'Leave blank to keep the current Join Code',
  'classes.fieldJoinCodeHint':
    '4–24 characters using A–Z, 0–9, or hyphen (-); must start and end with a letter or digit.',
  'classes.fieldIsActive': 'Class is active for enrollment',
  'classes.fieldTeachers': 'Initial assigned teachers',
  'classes.submitCreate': 'Create class',
  'classes.submitUpdate': 'Save changes',
  'classes.saving': 'Saving...',
  'classes.searchLabel': 'Search classes',
  'classes.searchPlaceholder':
    'Search by class code, name, term, Join Code, or teacher...',
  'classes.filterCourseAll': 'All courses',
  'classes.filterStatusLabel': 'Filter by class status',
  'classes.filterStatusAll': 'All statuses',
  'classes.filterStatusActive': 'Active',
  'classes.filterStatusInactive': 'Inactive',
  'classes.statusActive': 'Active',
  'classes.statusInactive': 'Inactive',
  'classes.joinCodeLabel': 'Join Code',
  'classes.copyJoinCode': 'Copy',
  'classes.copiedJoinCode': 'Copied',
  'classes.rotateJoinCode': 'Rotate',
  'classes.rotatingJoinCode': 'Rotating...',
  'classes.quotaLabel': 'Daily AI quota',
  'classes.quotaUnit': 'uses/day',
  'classes.termEmpty': 'No term set',
  'classes.teachersLabel': 'Assigned teachers',
  'classes.noTeachersAssigned': 'No teachers assigned yet.',
  'classes.assignTeacherPlaceholder': 'Select a teacher to assign...',
  'classes.assignTeacherButton': 'Assign',
  'classes.removeTeacherAria': 'Remove teacher from class',
  'classes.editButton': 'Edit',
  'classes.activateButton': 'Activate',
  'classes.deactivateButton': 'Deactivate',
  'classes.emptyAdminTitle': 'No classes created yet',
  'classes.emptyAdminDesc':
    'Create your first class to generate a Join Code and assign teachers.',
  'classes.emptyTeacherTitle': 'No classes assigned to you',
  'classes.emptyTeacherDesc':
    'Once an administrator assigns you to a class, it will appear here.',
  'classes.emptyFilterTitle': 'No classes match your filters',
  'classes.emptyFilterDesc':
    'Try adjusting the search keyword, course filter, or status filter.',
  'classes.clearFilters': 'Clear filters',
  'classes.dismissFeedbackAria': 'Dismiss notification',
  'classes.successCreated': 'Class created successfully.',
  'classes.successUpdated': 'Class updated successfully.',
  'classes.successRotated': 'Join Code rotated successfully.',
  'classes.successTeacherAssigned': 'Teacher assigned to class.',
  'classes.successTeacherRemoved': 'Teacher removed from class.',
  'classes.error.classCodeTaken':
    'This class code already exists. Please use a different code.',
  'classes.error.joinCodeTaken':
    'This Join Code is already used by another class.',
  'classes.error.courseNotFound': 'The selected course was not found.',
  'classes.error.invalidTeacher': 'The selected teacher account is invalid.',
  'classes.error.classNotFound': 'Class not found.',
  'classes.error.courseRequired': 'Please select a course for the class.',
  'classes.error.invalidClassCode':
    'Class code must be 2–32 characters (A–Z, 0–9, -, _) and start with a letter or digit.',
  'classes.error.invalidClassName':
    'Class name must be between 2 and 120 characters.',
  'classes.error.invalidTerm': 'Term / Cohort must be at most 60 characters.',
  'classes.error.invalidQuota':
    'Daily AI quota must be an integer from 0 to 100.',
  'classes.error.invalidJoinCode':
    'Join Code must be 4–24 characters (A–Z, 0–9, -), starting and ending with a letter or digit.',
  'classes.error.copyFailed':
    'Unable to copy Join Code to clipboard. Please copy it manually.',
  'classes.error.validation':
    'Invalid class details. Please check the required fields.',
  'classes.error.generic': 'Unable to complete class action. Please try again.',
  'classes.roster.openButton': 'Import CSV',
  'classes.roster.dialogTitle': 'Bulk Import Class Roster from CSV',
  'classes.roster.dialogDesc':
    'Upload a CSV file with full_name, student_code, username (and optional email) columns to provision temporary student accounts and enroll the class in one step.',
  'classes.roster.closeButton': 'Close',
  'classes.roster.closeAria': 'Close CSV import dialog',
  'classes.roster.templateButton': 'Download CSV template',
  'classes.roster.fileLabel': 'Select class roster CSV file',
  'classes.roster.fileHint':
    'Supports UTF-8 CSV (comma or Excel semicolon separated), up to 500 students / 1 MB.',
  'classes.roster.selectedFilePrefix': 'Selected:',
  'classes.roster.previewSummaryTitle': 'Preview before importing',
  'classes.roster.statsTotal': 'Total rows',
  'classes.roster.statsValid': 'Valid',
  'classes.roster.statsInvalid': 'Errors',
  'classes.roster.colRow': 'Row',
  'classes.roster.colFullName': 'Full name',
  'classes.roster.colStudentCode': 'Student code',
  'classes.roster.colUsername': 'Username',
  'classes.roster.colEmail': 'Email',
  'classes.roster.colStatus': 'Status',
  'classes.roster.colTempPassword': 'Temp password',
  'classes.roster.rowValid': 'Valid',
  'classes.roster.confirmButton': 'Confirm roster import',
  'classes.roster.importing': 'Importing...',
  'classes.roster.resetButton': 'Choose another file',
  'classes.roster.successToast': 'Class student roster imported successfully.',
  'classes.roster.resultTitle': 'Roster import completed',
  'classes.roster.createdCountLabel': 'New accounts',
  'classes.roster.linkedCountLabel': 'Linked to class',
  'classes.roster.alreadyEnrolledCountLabel': 'Already enrolled',
  'classes.roster.oneTimeWarning':
    'Temporary passwords are shown and exported once only (never stored in plain text). Please download the CSV credential sheet before closing this dialog.',
  'classes.roster.closeConfirmWarning':
    'You have not downloaded the credentials CSV yet. Closing or resetting now will permanently discard the generated temporary passwords.',
  'classes.roster.closeConfirmProceed': 'Discard & close anyway',
  'classes.roster.closeConfirmStay': 'Stay & download CSV',
  'classes.roster.downloadCredentialsButton':
    'Download credentials CSV (Excel UTF-8)',
  'classes.roster.outcome.created': 'Created',
  'classes.roster.outcome.linked': 'Linked',
  'classes.roster.outcome.already_enrolled': 'Already enrolled',
  'classes.roster.existingPasswordDash': '— (existing password)',
  'classes.roster.headerError.EMPTY_CSV': 'The selected CSV file is empty.',
  'classes.roster.headerError.ENCODING_ERROR':
    'The CSV file contains invalid UTF-8 characters. Please save it as CSV UTF-8 and try again.',
  'classes.roster.headerError.MALFORMED_CSV':
    'Malformed CSV syntax (check unclosed quotes or stray characters).',
  'classes.roster.headerError.MISSING_COLUMNS': 'Missing required columns:',
  'classes.roster.headerError.DUPLICATE_HEADER':
    'The CSV file contains duplicate column headers.',
  'classes.roster.headerError.NO_DATA_ROWS':
    'The CSV file contains headers only and no student rows.',
  'classes.roster.headerError.TOO_MANY_ROWS':
    'The CSV file exceeds the maximum limit of 500 students per import.',
  'classes.roster.headerError.CSV_TOO_LARGE':
    'The CSV file exceeds the 1 MB size limit.',
  'classes.roster.rowError.MISSING_FULL_NAME': 'Missing full name',
  'classes.roster.rowError.INVALID_FULL_NAME':
    'Full name must be 2–100 valid characters',
  'classes.roster.rowError.MISSING_STUDENT_CODE': 'Missing student code',
  'classes.roster.rowError.INVALID_STUDENT_CODE': 'Invalid student code',
  'classes.roster.rowError.DUPLICATE_STUDENT_CODE':
    'Duplicate student code in file',
  'classes.roster.rowError.MISSING_USERNAME': 'Missing username',
  'classes.roster.rowError.INVALID_USERNAME':
    'Username must be 3–30 chars (a-z, 0-9, _, ., -)',
  'classes.roster.rowError.DUPLICATE_USERNAME': 'Duplicate username in file',
  'classes.roster.rowError.INVALID_EMAIL': 'Invalid email format',
  'classes.roster.rowError.DUPLICATE_EMAIL': 'Duplicate email in file',
  'classes.roster.rowError.COLUMN_COUNT_MISMATCH':
    'Extra columns (check unquoted commas)',
  'classes.roster.apiError.UNAUTHORIZED':
    'Your session has expired. Please sign in again and retry.',
  'classes.roster.apiError.USER_ROLE_CONFLICT':
    'A CSV entry conflicts with an existing teacher or admin account; the transaction was rolled back.',
  'classes.roster.apiError.EMAIL_USERNAME_MISMATCH':
    'A CSV username and email match two different existing accounts.',
  'classes.roster.apiError.COURSE_ENROLLMENT_CONFLICT':
    'A student in the CSV is already actively enrolled in another class of this course; the transaction was rolled back.',
  'classes.roster.apiError.CSV_TOO_LARGE':
    'The CSV file exceeds the 1 MB size limit.',
  'classes.roster.apiError.CLASS_NOT_FOUND': 'Class not found.',
  'classes.roster.apiError.FORBIDDEN':
    'You do not have permission to import a roster for this class.',
  'classes.roster.apiError.CONFLICT':
    'Import conflicted with an existing record. Please verify your CSV data.',
  'classes.roster.apiError.DATABASE_UNAVAILABLE':
    'Database is temporarily unavailable. Please try again.',
  'classes.roster.apiError.generic':
    'Unable to import the class roster. Please check the CSV file and try again.',

  'results.title': 'My Learning Results',
  'results.subtitle':
    'Review all submitted work, criterion-level Rubric scores, inline error highlights, and model rewrites in one place.',
  'results.statCompletedLabel': 'Released results',
  'results.statCompletedSub': 'graded with Rubric',
  'results.statAverageLabel': 'Average score',
  'results.statAverageEmpty': 'No scores yet',
  'results.statAverageSub': 'across released results',
  'results.statRecentLabel': 'Newly released',
  'results.statRecentSub': 'within the last 7 days',
  'results.statRecentLatestPrefix': 'Latest:',
  'results.statRecentNone': 'No newly released results',
  'results.searchLabel': 'Search by assignment title',
  'results.searchPlaceholder':
    'Search by assignment title, class, or course...',
  'results.filtersBarLabel': 'Filter and search learning results',
  'results.filterClassLabel': 'Filter by class',
  'results.filterClassAll': 'All classes',
  'results.filterModuleLabel': 'Filter by assignment type',
  'results.filterModuleAll': 'All types',
  'results.filterStatusLabel': 'Filter by grading status',
  'results.filterStatusAll': 'All statuses',
  'results.statusReleased': 'Released',
  'results.statusPending': 'Pending grading',
  'results.clearFilters': 'Clear filters',
  'results.resultsCountPrefix': 'Showing',
  'results.resultsCountUnit': 'submissions',
  'results.module.sentence': 'Sentence Upgrade',
  'results.module.paragraph': 'Academic Paragraph',
  'results.module.paragraph_analytic_5':
    'Paragraph · 5-Criterion Rubric (0–25)',
  'results.module.vstep_task1': 'VSTEP Writing Task 1',
  'results.module.essay': 'Academic Essay',
  'results.module.life_pre_hp': 'Life Pre-Int Paragraph (HP1–HP4)',
  'results.attemptPrefix': 'Attempt',
  'results.wordsUnit': 'words',
  'results.annotationsCountSuffix': 'inline notes',
  'results.submittedAtLabel': 'Submitted',
  'results.releasedAtLabel': 'Released',
  'results.viewDetail': 'View report',
  'results.viewSubmission': 'View submission',
  'results.pendingScoreLabel': 'Pending',
  'results.emptyTitle': 'No graded results released yet',
  'results.emptyDesc':
    'Join a class with a Join Code in your Personal Profile or explore the Course Hub to get started. Released Rubric grades will appear here automatically.',
  'results.emptyCtaProfile': 'Open Profile & Join Class',
  'results.emptyCtaCourses': 'Explore Course Hub',
  'results.emptyFilterTitle': 'No submissions match your filters',
  'results.emptyFilterDesc':
    'Try changing the class, assignment type, status, or clearing filters to view all submissions.',
  'results.dbErrorTitle': 'Unable to load your results',
  'results.dbErrorDesc':
    'The database connection is temporarily unavailable. Please reload the page in a moment.',
  'results.detailBack': 'Back to My Results',
  'results.detailPrintButton': 'Print / Save PDF',
  'results.detailPrintHeaderSubtitle':
    'Rubric Assessment Report · EnglishMaterials',
  'results.detailStudentLabel': 'Student',
  'results.detailStudentCodeLabel': 'Student code',
  'results.detailClassLabel': 'Class',
  'results.detailCourseLabel': 'Course',
  'results.detailRubricLabel': 'Rubric',
  'results.detailTotalScoreLabel': 'Total score',
  'results.detailGraderTeacher': 'Teacher graded',
  'results.detailGraderAi': 'AI graded',
  'results.detailPendingTitle': 'Submission awaiting grading & release',
  'results.detailPendingDesc':
    'Your submission has been recorded. Detailed Rubric scores, inline error annotations, and model rewrites will appear once your teacher releases the grade.',
  'results.detailSubmittedEssayTitle': 'Submitted writing',
  'results.detailEmptyEssay':
    'No text content is available for this submission.',
  'results.detailPromptTitle': 'Assignment prompt',
  'results.detailRubricSectionTitle': 'Criterion-by-Criterion Rubric Breakdown',
  'results.detailRubricEmpty':
    'No criterion breakdown is available for this grade.',
  'results.detailFeedbackTitle': 'Overall Teacher Feedback',
  'results.detailFeedbackEmpty': 'No overall feedback was provided.',
  'results.detailModelRewriteTitle': 'Model Rewrite',
  'results.detailModelRewriteDesc':
    'Compare your original writing with an academic model version demonstrating improved grammar, vocabulary, and cohesion.',
  'results.detailModelRewriteEmpty':
    'No model rewrite is available for this submission.',
  'results.detailDbErrorTitle': 'Unable to load submission report',
  'results.detailDbErrorDesc':
    'We could not retrieve this submission from the database right now. Please try again shortly.',
  'results.attemptSwitcherLabel': 'Switch between attempts',
  'results.attemptHistoryTitle': 'Attempt history',
  'results.attemptTabPrefix': 'Attempt',
  'results.progressionVsPrefix': 'vs',
  'results.progressionLabel': 'Score progression',
  'results.progressionPreviousScore': 'Previous',
  'results.revisionOpenButton': 'Submit revision',
  'results.revisionWorkspaceTitle': 'Revision Workspace',
  'results.revisionWorkspaceDesc':
    'Review your previous attempt and inline feedback on the left while drafting your improved version on the right.',
  'results.revisionReferenceHeading': 'Previous Attempt & Feedback to Address',
  'results.revisionChecklistTitle': 'Checklist of errors to fix',
  'results.revisionNoErrorsToFix':
    'No inline errors were marked on the previous attempt. Use the overall feedback to elevate your writing.',
  'results.revisionEditorHeading': 'Draft your revised essay',
  'results.revisionCopyOriginal': 'Copy previous essay',
  'results.revisionTitleLabel': 'Essay title (optional)',
  'results.revisionTitlePlaceholder':
    'Enter an English essay title (optional)...',
  'results.revisionTextLabel': 'Revised essay text',
  'results.revisionTextPlaceholder':
    'Write or revise your English essay here...',
  'results.revisionTargetWordsPrefix': 'Target:',
  'results.revisionSubmitButton': 'Submit revision',
  'results.revisionSubmittingButton': 'Submitting revision...',
  'results.revisionCancelButton': 'Close',
  'results.revisionSubmitSuccess':
    'Revision submitted successfully! Redirecting to your new attempt...',
  'results.revisionDismissToast': 'Dismiss notification',
  'results.revisionErrorTextRequired':
    'Please enter your revised writing before submitting.',
  'results.revisionErrorTextTooLong':
    'Your writing exceeds the maximum limit of 50,000 characters.',
  'results.revisionErrorTitleTooLong':
    'The essay title must not exceed 200 characters.',
  'results.revisionErrorValidation':
    'Invalid revision payload. Please check your input.',
  'results.revisionErrorUnauthorized':
    'Your session has expired. Please sign in again.',
  'results.revisionErrorForbidden':
    'You do not have permission to submit a revision for this essay.',
  'results.revisionErrorNotFound':
    'The original submission could not be found.',
  'results.revisionErrorNotAllowed':
    'Revisions are not enabled for this assignment.',
  'results.revisionErrorAssignmentUnavailable':
    'This assignment is currently in draft and not accepting revisions.',
  'results.revisionErrorMaxAttempts':
    'You have reached the maximum number of attempts for this assignment.',
  'results.revisionErrorNotReleased':
    'You can only submit a revision after your previous attempt is graded and released.',
  'results.revisionErrorPendingExists':
    'You already have a pending revision awaiting grading for this assignment.',
  'results.revisionErrorConflict':
    'A revision was submitted concurrently. Please reload the page to check your latest attempt.',
  'results.revisionErrorDatabase':
    'The database is temporarily unavailable. Please try again shortly.',
  'results.revisionErrorGeneric':
    'Unable to submit your revision right now. Please try again.',

  'annotator.sectionTitle': 'Annotated Essay & Inline Feedback',
  'annotator.instruction':
    'Click any highlighted phrase (or use Tab + Enter/Space) to inspect the Error Code, explanation, and suggested fix. Press Escape to close.',
  'annotator.legendTitle': 'Error code legend',
  'annotator.noAnnotations': 'No inline errors were marked on this writing.',
  'annotator.errorCodeLabel': 'Error code',
  'annotator.quoteLabel': 'Original phrase',
  'annotator.commentLabel': 'Explanation',
  'annotator.noComment': 'No additional explanation provided.',
  'annotator.suggestionLabel': 'Suggested fix',
  'annotator.noSuggestion':
    'Review the explanation above to revise this phrasing.',
  'annotator.closePanel': 'Close error details',
  'annotator.panelTitle': 'Selected annotation details',
  'annotator.overlapNotice':
    'Multiple overlapping annotations apply to this span:',
  'annotator.unplacedTitle': 'Additional feedback notes outside text bounds',
  'annotator.printListTitle': 'Complete Inline Annotation Notes',
  'annotator.openAnnotationPrefix': 'Inspect error',
  'annotator.countBadge': 'inline notes',

  'grading.badge': 'Grading Center',
  'grading.subtitle':
    'Manage class assignments and process the centralized submission queue with status and integrity filters.',
  'grading.statPending': 'Pending review',
  'grading.statReviewed': 'Reviewed (draft)',
  'grading.statReleased': 'Released',
  'grading.statFlagged': 'Flagged',
  'grading.gradeNext': 'Grade Next Submission',
  'grading.gradeNextEmpty': 'All caught up',
  'grading.createAssignment': 'Create Assignment',

  'grading.assignmentsTitle': 'Class Assignments',
  'grading.assignmentsSubtitle':
    'Create assignments, configure rubrics, revision limits, strict mode, and open or close submissions.',
  'grading.assignmentStatusDraft': 'Draft',
  'grading.assignmentStatusOpen': 'Open',
  'grading.assignmentStatusClosed': 'Closed',
  'grading.openAssignment': 'Open',
  'grading.closeAssignment': 'Close',
  'grading.editAssignment': 'Edit',
  'grading.filterByAssignment': 'View submissions',
  'grading.noAssignmentsTitle': 'No assignments yet',
  'grading.noAssignmentsDesc':
    'Create your first class assignment to start collecting and grading student essays.',
  'grading.badgeRevision': 'Revisions enabled',
  'grading.badgeMaxAttempts': 'Max {count} attempts',
  'grading.badgeStrictMode': 'Strict Mode',
  'grading.badgeBlockPaste': 'Block Paste',
  'grading.badgeTimeLimit': '{minutes}m limit',
  'grading.badgeSubmissionsCount': 'submissions',
  'grading.badgePendingCount': 'pending',
  'grading.badgeFlaggedCount': 'flagged',

  'grading.formCreateTitle': 'Create New Assignment',
  'grading.formEditTitle': 'Edit Assignment',
  'grading.fieldClass': 'Class',
  'grading.fieldRubric': 'Grading Rubric',
  'grading.fieldTitle': 'Assignment Title',
  'grading.fieldTitlePlaceholder': 'e.g., Academic Paragraph - Week 5',
  'grading.fieldPrompt': 'Writing Prompt (English)',
  'grading.fieldPromptPlaceholder':
    'Enter the English writing prompt for students...',
  'grading.fieldInstructions': 'Additional Instructions (optional)',
  'grading.fieldInstructionsPlaceholder':
    'Formatting notes, target word count, or task reminders...',
  'grading.fieldTimeLimitMinutes':
    'Time limit (minutes, leave blank for untimed)',
  'grading.fieldStatus': 'Assignment Status',
  'grading.fieldAllowRevision': 'Allow student revisions (Attempt 2+)',
  'grading.fieldMaxAttempts': 'Maximum attempts (2–10)',
  'grading.fieldStrictMode':
    'Enable Strict Mode (track tab switches & paste events)',
  'grading.fieldBlockPaste': 'Block pasting (requires Strict Mode)',
  'grading.saveCreate': 'Create Assignment',
  'grading.saveEdit': 'Save Changes',
  'grading.saving': 'Saving...',
  'grading.cancel': 'Cancel',
  'grading.dismissToast': 'Dismiss notification',

  'grading.queueTitle': 'Grading Queue',
  'grading.queueSubtitle':
    'Prioritizes ungraded submissions first; open any row to enter the grading workspace.',
  'grading.filterClass': 'Filter by class',
  'grading.filterClassAll': 'All assigned classes',
  'grading.filterAssignment': 'Filter by assignment',
  'grading.filterAssignmentAll': 'All assignments',
  'grading.filterStatus': 'Status',
  'grading.filterStatusAll': 'All',
  'grading.filterFlaggedOnly': 'Flagged only',
  'grading.resetFilters': 'Reset filters',

  'grading.statusSubmitted': 'Submitted',
  'grading.statusAiGraded': 'AI Graded',
  'grading.statusTeacherReviewed': 'Reviewed (Draft)',
  'grading.statusReleased': 'Released',

  'grading.colStudent': 'Student',
  'grading.colAssignment': 'Class & Assignment',
  'grading.colAttempt': 'Attempt',
  'grading.colWords': 'Words',
  'grading.colSubmittedAt': 'Submitted',
  'grading.colStatus': 'Status',
  'grading.colFlags': 'Integrity',
  'grading.colAction': 'Action',
  'grading.actionGrade': 'Grade',
  'grading.actionReview': 'Review',
  'grading.flaggedBadge': 'Flagged',
  'grading.telemetryTabs': 'tab switches',
  'grading.telemetryPastes': 'pastes',
  'grading.noFlag': 'Normal',
  'grading.wordsUnit': 'words',
  'grading.noStudentCode': 'No code',

  'grading.emptyQueueTitle': 'No submissions match your filters',
  'grading.emptyQueueDesc':
    'Try clearing or adjusting the filters above, or check back after students submit their work.',
  'grading.emptyNoClassesTitle': 'No classes assigned',
  'grading.emptyNoClassesDesc':
    'Contact an administrator to be assigned to a class before managing assignments and grading.',
  'grading.goToClasses': 'Go to Classes',
  'grading.dbErrorTitle': 'Unable to load grading queue',
  'grading.dbErrorDesc':
    'Unable to reach the database right now. Please try again shortly.',

  'grading.toastCreated': 'Assignment created successfully.',
  'grading.toastUpdated': 'Assignment settings updated.',
  'grading.toastOpened': 'Assignment opened for students.',
  'grading.toastClosed': 'Assignment closed.',

  'grading.error.classNotFound': 'Selected class was not found.',
  'grading.error.rubricNotFound': 'Selected rubric is invalid.',
  'grading.error.assignmentNotFound': 'Assignment could not be found.',
  'grading.error.invalidTitle':
    'Assignment title must be between 2 and 160 characters.',
  'grading.error.invalidTimeLimit':
    'Time limit must be between 1 and 240 minutes.',
  'grading.error.invalidMaxAttempts':
    'Maximum attempts must be between 2 and 10 when revisions are enabled.',
  'grading.error.blockPasteRequiresStrict':
    'Block paste can only be enabled when Strict Mode is turned on.',
  'grading.error.invalidWordRange': 'Minimum/maximum word range is invalid.',
  'grading.error.forbidden': 'You do not have permission to manage this class.',
  'grading.error.unauthorized': 'Your session expired. Please sign in again.',
  'grading.error.validation': 'Please review the assignment form inputs.',
  'grading.error.database':
    'The database is temporarily unavailable. Please try again.',
  'grading.error.generic':
    'Unable to complete the action right now. Please try again.',

  'grading.batchReleaseButton': 'Batch Release',
  'grading.batchReleaseSelectScope':
    'Select a specific class or assignment to batch release.',
  'grading.batchReleaseConfirmPrompt':
    'Release {count} reviewed draft grade(s) to students?',
  'grading.batchReleaseConfirmAction': 'Confirm Release',
  'grading.batchReleaseSuccess':
    'Successfully released {count} graded submission(s).',
  'grading.batchReleaseEmpty':
    'No reviewed draft grades were eligible for release in this scope.',
  'grading.batchReleaseErrorScope':
    'Please select a valid class or assignment scope before batch releasing.',

  'grading.annotator.title': 'Inline Error Annotator',
  'grading.annotator.instruction':
    'Highlight any phrase in the essay to attach an error code, or click an existing highlight to edit or remove it.',
  'grading.annotator.captureSelection': 'Annotate selected text',
  'grading.annotator.createTitle': 'Add Inline Annotation',
  'grading.annotator.editTitle': 'Edit Inline Annotation',
  'grading.annotator.commentPlaceholder':
    'Briefly explain the error and how to improve...',
  'grading.annotator.suggestionPlaceholder':
    'Suggested English correction (optional)...',
  'grading.annotator.commentRequired':
    'Please enter an explanation for this annotation.',
  'grading.annotator.addButton': 'Save Annotation',
  'grading.annotator.updateButton': 'Update Annotation',
  'grading.annotator.deleteButton': 'Delete',
  'grading.annotator.listTitle': 'Attached Annotations',
  'grading.annotator.emptyList':
    'No inline annotations yet. Highlight text above to start annotating.',

  'grading.workspace.backToQueue': 'Back to Grading Queue',
  'grading.workspace.notFoundTitle': 'Submission not found',
  'grading.workspace.notFoundDesc':
    'This submission does not exist or is still a student draft.',
  'grading.workspace.telemetryTitle': 'Integrity Telemetry Alert (Strict Mode)',
  'grading.workspace.telemetryDesc':
    'Unusual activity was recorded during this writing session:',
  'grading.workspace.telemetryTabSwitches': 'Tab switches',
  'grading.workspace.telemetryPasteEvents': 'Paste events',
  'grading.workspace.telemetryBlockedPastes': 'Blocked pastes',
  'grading.workspace.rubricPanelTitle': 'Rubric Scoring & Feedback',
  'grading.workspace.aiSeedNotice':
    'Pre-filled from AI pre-grading — review and save to record your teacher evaluation.',
  'grading.workspace.resetToAi': 'Reset to AI suggestions',
  'grading.workspace.criterionCommentLabel': 'criterion comment',
  'grading.workspace.criterionCommentPlaceholder':
    'Optional note for this criterion...',
  'grading.workspace.modelRewritePlaceholder':
    'Provide an academic model rewrite for the student...',
  'grading.workspace.overallFeedbackPlaceholder':
    'Write overall feedback and next steps for the student...',
  'grading.workspace.saveDraft': 'Save Draft',
  'grading.workspace.releaseGrade': 'Release Grade',
  'grading.workspace.updateReleased': 'Update Released Grade',
  'grading.workspace.confirmUnreleasePrompt':
    'This submission is currently released to the student. Saving as draft will hide it from the student portal — continue?',
  'grading.workspace.confirmUnreleaseAction': 'Confirm Move to Draft',
  'grading.workspace.toastDraftSaved':
    'Grading draft saved (hidden from student until released).',
  'grading.workspace.toastReleased':
    'Grade released to the student results portal.',
  'grading.workspace.errorNotFound':
    'The requested submission could not be found.',
  'grading.workspace.errorValidation':
    'Invalid criterion scores or inline annotations. Please check your inputs.',
  'grading.workspace.aiPregrade': 'AI Pre-grade',
  'grading.workspace.aiPregrading': 'Running AI pre-grade...',
  'grading.workspace.aiActiveModelLabel': 'Active AI model',
  'grading.workspace.aiPickerProviderLabel': 'AI Provider',
  'grading.workspace.aiPickerModelLabel': 'Test model (Admin)',
  'grading.workspace.aiRunMetaLabel': 'Graded with',
  'grading.workspace.scaledTenLabel': '10-point equivalent',
  'grading.workspace.toastAiPregraded':
    'AI pre-grading completed — review rubric scores, inline annotations, and feedback.',
  'grading.workspace.aiPregradeError':
    'Unable to run AI pre-grading right now. Check AI provider configuration or try again.',

  'reports.badge': 'Class Analytics & Reports',
  'reports.subtitle':
    'Monitor submission completion rates, rubric score distributions, first-attempt rankings, top recurring mistakes, and export UTF-8 CSV grade sheets.',
  'reports.filterClass': 'Select Class',
  'reports.filterAssignment': 'Select Assignment',
  'reports.exportCsv': 'Export CSV',
  'reports.exportingCsv': 'Exporting CSV...',
  'reports.openGradingQueue': 'Open Grading Queue',
  'reports.loadingReport': 'Refreshing report...',
  'reports.dbErrorTitle': 'Unable to load report data',
  'reports.dbErrorDesc':
    'The database is currently unavailable. Please try again shortly.',
  'reports.loadError':
    'Unable to refresh class report right now. Please try again.',
  'reports.exportSuccess': 'CSV grade sheet downloaded successfully.',
  'reports.exportError': 'Unable to export CSV file. Please try again.',
  'reports.emptyClassesTitle': 'No classes available',
  'reports.emptyClassesDesc':
    'No classes are assigned to your account yet for analytics reporting.',
  'reports.emptyAssignmentsTitle': 'No assignments in this class yet',
  'reports.emptyAssignmentsDesc':
    'Create an assignment in Grading to start collecting submissions and analytics.',
  'reports.emptyAssignmentsAction': 'Go to Grading',
  'reports.kpi.completionRate': 'Submission Rate',
  'reports.kpi.completionDetail':
    '{submitted}/{enrolled} enrolled students submitted',
  'reports.kpi.nonEnrolledNote': '+ {count} non-enrolled submitter(s)',
  'reports.kpi.averageScore': 'Class Average Score',
  'reports.kpi.averageDetail':
    'Across {graded} graded students (min {min} – max {max})',
  'reports.kpi.noGradedYet': 'No graded submissions yet',
  'reports.kpi.releasedCount': 'Released Grades',
  'reports.kpi.releasedDetail':
    '{released}/{submitted} submitted students released',
  'reports.kpi.totalAnnotations': 'Total Inline Annotations',
  'reports.kpi.annotationsDetail': '{count} distinct error categories recorded',
  'reports.distribution.title': 'Rubric Score Distribution',
  'reports.distribution.subtitle':
    'Based on each student’s latest graded score ({count} graded students).',
  'reports.distribution.studentsUnit': 'students',
  'reports.distribution.empty':
    'No graded submissions yet to build a score distribution chart.',
  'reports.criteria.title': 'Average Score by Rubric Criterion',
  'reports.criteria.subtitle':
    'Spot class strengths and gaps across each rubric dimension.',
  'reports.criteria.empty':
    'No criterion score data available for this assignment yet.',
  'reports.leaderboard.title': 'First-Attempt Leaderboard (Attempt 1)',
  'reports.leaderboard.subtitle':
    'Ranked strictly on Attempt 1 scores; subsequent revision attempts do not alter initial ranking.',
  'reports.leaderboard.pendingNote':
    '{count} Attempt 1 submission(s) pending grading',
  'reports.leaderboard.colRank': 'Rank',
  'reports.leaderboard.colStudent': 'Student',
  'reports.leaderboard.colScore': 'Attempt 1 Score',
  'reports.leaderboard.colAttempts': 'Attempts',
  'reports.leaderboard.colStatus': 'Status',
  'reports.leaderboard.colAction': 'Action',
  'reports.leaderboard.latestScoreNote': 'Latest: {score}',
  'reports.leaderboard.statusReleased': 'Released',
  'reports.leaderboard.statusDraft': 'Not Released',
  'reports.leaderboard.openSubmission': 'Open Grade',
  'reports.leaderboard.empty':
    'No graded first-attempt submissions yet for this assignment.',
  'reports.mistakes.title': 'Top Common Mistakes',
  'reports.mistakes.subtitle':
    'Ranked by inline annotation frequency with real class excerpts for targeted classroom review.',
  'reports.mistakes.occurrences': '{count} hits',
  'reports.mistakes.affectedStudents': '{count} student(s) affected',
  'reports.mistakes.share': '{percent}% of all errors',
  'reports.mistakes.examplesLabel': 'Class examples',
  'reports.mistakes.suggestionPrefix': 'Suggestion:',
  'reports.mistakes.empty':
    'No inline error annotations have been recorded for this assignment yet.',

  'writing.guides.badge': 'Writing Studio · Guides Center',
  'writing.guides.title': 'Academic & VSTEP Writing Guides Center',
  'writing.guides.subtitle':
    'Study sentence upgrades, the 8-slot paragraph frame, 9 paragraph types, 6 essay types, and VSTEP email templates in one unified reader with toggleable clause highlighting.',
  'writing.guides.statsTotalLabel': 'Guides',
  'writing.guides.statsPublicLabel': 'Open Access',
  'writing.guides.statsClassLabel': 'Class-Gated',
  'writing.guides.openPracticeCta': 'Open Writing Practice',
  'writing.guides.guestBannerTitle':
    'Core writing handbooks are open to everyone',
  'writing.guides.guestBannerDesc':
    'All 5 foundational writing guides are freely readable without signing in. Sign in with a class account to unlock cohort-specific exam clinics.',
  'writing.guides.guestBannerCta': 'Sign In to Unlock',
  'writing.guides.searchLabel': 'Search writing guides',
  'writing.guides.searchPlaceholder':
    'Search by title, structure (8-slot, VSTEP, Essay)...',
  'writing.guides.publicOnlyLabel': 'Public guides only',
  'writing.guides.categoryFilterLabel': 'Filter by guide category',
  'writing.guides.category.all': 'All',
  'writing.guides.category.vstep': 'VSTEP',
  'writing.guides.category.academic': 'Academic',
  'writing.guides.category.paragraph': 'Paragraphs',
  'writing.guides.category.essay': 'Essays',
  'writing.guides.resultsSummaryPrefix': 'Showing',
  'writing.guides.guideCountUnit': 'guide(s)',
  'writing.guides.clearFilters': 'Clear filters',
  'writing.guides.emptyTitle': 'No matching writing guides found',
  'writing.guides.emptyDesc':
    'Try adjusting your search keywords or clearing category filters.',
  'writing.guides.badgePublic': 'Public',
  'writing.guides.badgeClassAccess': 'Class Unlocked',
  'writing.guides.badgeClassRequired': 'Class Required',
  'writing.guides.stepsUnit': 'steps',
  'writing.guides.modelsUnit': 'models',
  'writing.guides.minutesUnit': 'min read',
  'writing.guides.openGuide': 'Open Guide',
  'writing.guides.signInToUnlock': 'Sign In to Unlock',
  'writing.guides.joinClassToUnlock': 'Join Class to Unlock',
  'writing.guides.teacherClassRequiredCta': 'View Assigned Classes',
  'writing.guides.backToHub': 'Back to Writing Guides',
  'writing.guides.tocTitle': 'Step-by-Step Contents',
  'writing.guides.stepLabel': 'Step',
  'writing.guides.keyPointsTitle': 'Key Takeaways',
  'writing.guides.formulaLabel': 'Formula / Pattern',
  'writing.guides.exampleLabel': 'Model Sentence',
  'writing.guides.promptLabel': 'Sample Prompt',
  'writing.guides.wordCountUnit': 'words',
  'writing.guides.globalHighlightOn': 'Clause Highlighting On',
  'writing.guides.globalHighlightOff': 'Clause Highlighting Off',
  'writing.guides.prevGuide': 'Previous Guide',
  'writing.guides.nextGuide': 'Next Guide',
  'writing.guides.lockedTitle':
    'This guide is reserved for enrolled class members',
  'writing.guides.lockedDesc':
    'Join one of the required classes from your profile to unlock this cohort writing clinic.',
  'writing.guides.lockedTeacherDesc':
    'Your teacher account is not yet assigned to a class for this guide. Contact an administrator to update your class assignments.',
  'writing.guides.lockedCoursesLabel': 'Required programs',
  'writing.guides.lockedClassesLabel': 'Required classes',
  'writing.guides.lockedJoinAction': 'Enter Join Code in Profile',

  'writing.clause.toggleOn': 'Highlight On',
  'writing.clause.toggleOff': 'Highlight Off',
  'writing.clause.legendTitle': 'Clause & rhetorical function color legend',
  'writing.clause.allRoles': 'Show All',
  'writing.clause.instruction':
    'Click any highlighted segment to inspect its rhetorical note, or filter by a legend chip.',
  'writing.clause.detailTitle': 'Selected Segment Breakdown',
  'writing.clause.closeDetail': 'Close breakdown',
  'writing.clause.role.topic_sentence': 'Topic Sentence',
  'writing.clause.role.supporting_idea': 'Supporting Idea',
  'writing.clause.role.example': 'Example',
  'writing.clause.role.complex_clause': 'Complex Clause',
  'writing.clause.role.linking_device': 'Linking Device',

  'writing.practice.badge': 'Writing Studio · Timed Practice',
  'writing.practice.hubTitle': '5-Mode Timed Writing Studio',
  'writing.practice.hubSubtitle':
    'Complete class writing assignments or practice across 5 structured modes with step countdowns, automatic draft saving, and auto-submit on timeout.',
  'writing.practice.openGuidesCta': 'Open Writing Guides',
  'writing.practice.openResultsCta': 'My Results',
  'writing.practice.classSectionTitle': 'Your Class Assignments',
  'writing.practice.classSectionSubtitle':
    'Open timed writing assignments for classes you are enrolled in or teaching.',
  'writing.practice.classEmptyTitle': 'No open class writing assignments yet',
  'writing.practice.classEmptyDesc':
    'Enter a class Join Code in your Profile to unlock cohort assignments, or start one of the 5 timed self-practice modes below.',
  'writing.practice.classEmptyProfileCta': 'Open Profile & Join Class',
  'writing.practice.classEmptyStaffDesc':
    'There are no open writing assignments in your classes yet. Create or open an assignment in Teacher Grading, or test the 5 timed self-practice modes below.',
  'writing.practice.classEmptyStaffCta': 'Open Assignments & Grading',
  'writing.practice.modesSectionTitle': '5 Timed Self-Practice Modes',
  'writing.practice.modesSectionSubtitle':
    'Choose a mode to launch the unified Rubric-aligned writing workspace.',
  'writing.practice.stepsCountUnit': 'steps',
  'writing.practice.minutesUnit': 'min',
  'writing.practice.wordsTargetLabel': 'Target',
  'writing.practice.statusDraftInProgress': 'Draft in progress',
  'writing.practice.statusSubmitted': 'Submitted',
  'writing.practice.statusReleased': 'Grade released',
  'writing.practice.statusNew': 'Not started',
  'writing.practice.strictModeBadge': 'Strict mode monitoring',
  'writing.practice.blockPasteBadge': 'Paste blocked',
  'writing.practice.actionStart': 'Start Practice',
  'writing.practice.actionResume': 'Resume Draft',
  'writing.practice.actionNewAttempt': 'Start Attempt {attempt}',
  'writing.practice.actionViewResult': 'View Grade Report',
  'writing.practice.actionViewSubmission': 'View Submission Status',
  'writing.practice.actionPreview': 'Preview Assignment',
  'writing.practice.backToHub': 'Back to Writing Studio',
  'writing.practice.attemptBadge': 'Attempt {attempt}/{max}',
  'writing.practice.selfPracticeBadge': 'Self-practice',
  'writing.practice.timerTotalLabel': 'Total time remaining',
  'writing.practice.timerStepLabel': 'Current step timer',
  'writing.practice.wordCountLabel': 'Words',
  'writing.practice.wordCountOutOfRange': 'Target: {min}–{max} words',
  'writing.practice.wordCountInRange': 'On target ({min}–{max} words)',
  'writing.practice.stepNotesCountHint': 'Step notes: {words} words',
  'writing.practice.autosaveSavedAt': 'Saved at {time}',
  'writing.practice.autosaveSaving': 'Saving draft...',
  'writing.practice.autosaveIdle': 'Ready to autosave',
  'writing.practice.autosaveUnsaved': 'Unsaved changes',
  'writing.practice.autosaveError': 'Autosave failed — will retry',
  'writing.practice.saveDraftNow': 'Save Draft',
  'writing.practice.teacherPreviewTitle':
    'Teacher / Admin Read-Only Preview Mode',
  'writing.practice.teacherPreviewDesc':
    'You are viewing this class assignment in read-only preview mode. Timers, autosave, and submissions are disabled so previewing never pollutes the grading queue.',
  'writing.practice.strictBannerTitle': 'Exam monitoring active (strict_mode)',
  'writing.practice.strictBannerDesc':
    'Tab switches and paste events are recorded and included in your submission telemetry for teacher review.',
  'writing.practice.strictBannerBlockPaste':
    'External paste (Ctrl/Cmd+V) is disabled for this assignment.',
  'writing.practice.strictTabSwitchesLabel': 'Tab switches',
  'writing.practice.strictPasteEventsLabel': 'Pastes',
  'writing.practice.pasteBlockedNotice':
    'External paste is blocked under strict exam mode.',
  'writing.practice.stepperHeading': 'Timed Workflow Steps',
  'writing.practice.stepLabel': 'Step',
  'writing.practice.stepCompleted': 'Step target reached',
  'writing.practice.stepPrev': 'Previous Step',
  'writing.practice.stepNext': 'Next Step',
  'writing.practice.stepGoalLabel': 'Step goal',
  'writing.practice.stepTipsLabel': 'Execution tips',
  'writing.practice.stepStarterFrameLabel': 'Starter frame',
  'writing.practice.stepNotesLabel': 'Step {step} outline / notes (optional)',
  'writing.practice.stepNotesPlaceholder':
    'Jot down keywords, arguments, or structure notes for this step...',
  'writing.practice.promptCardTitle': 'Prompt & Instructions',
  'writing.practice.instructionsLabel': 'Instructions',
  'writing.practice.titleFieldLabel': 'Essay Title / Email Subject (optional)',
  'writing.practice.titleFieldPlaceholder':
    'Enter an essay title or email subject line...',
  'writing.practice.editorLabel': 'Your Writing Response',
  'writing.practice.editorPlaceholder':
    'Write your English response here. Drafts autosave automatically...',
  'writing.practice.submitButton': 'Submit Essay',
  'writing.practice.submitConfirmPrompt':
    'Submit now? You cannot edit this attempt after submitting.',
  'writing.practice.submitConfirmAction': 'Confirm Submit',
  'writing.practice.submitCancelAction': 'Keep Writing',
  'writing.practice.submitting': 'Submitting...',
  'writing.practice.timeoutSubmitting':
    'Time is up — auto-submitting your work...',
  'writing.practice.retryAutoSubmit': 'Retry Submit Now',
  'writing.practice.submittedSuccessTitle': 'Submission Recorded!',
  'writing.practice.submittedAutoTitle':
    'Time Expired — Automatically Submitted!',
  'writing.practice.submittedSuccessDesc':
    'Your response has been saved and routed to the teacher grading queue.',
  'writing.practice.submittedWordCount': 'Submitted words',
  'writing.practice.submittedDuration': 'Elapsed time',
  'writing.practice.submittedAttempt': 'Attempt',
  'writing.practice.submittedFlaggedNotice':
    'Strict-mode telemetry flags were recorded on this attempt for teacher review.',
  'writing.practice.viewSubmissionResults': 'Open My Results',
  'writing.practice.closedTitle': 'Assignment Closed',
  'writing.practice.closedDesc':
    'This assignment has been closed by the teacher and no longer accepts new drafts or submissions.',
  'writing.practice.lockedTitle': 'Maximum Attempts Reached',
  'writing.practice.lockedDesc':
    'You have used all allowed attempts for this assignment. Open My Results to view your submission status and feedback.',
  'writing.practice.pendingReviewTitle': 'Previous Attempt Pending Review',
  'writing.practice.pendingReviewDesc':
    'Wait for your previous submission to be graded and released before starting a revision attempt.',
  'writing.practice.notFoundTitle': 'Practice Assignment Not Found',
  'writing.practice.notFoundDesc':
    'The requested practice task does not exist or is unavailable.',
  'writing.practice.loadErrorTitle': 'Unable to Load Writing Studio',
  'writing.practice.loadErrorDesc':
    'The database connection is temporarily unavailable. Please try again.',
  'writing.practice.error.textRequired':
    'Please write some text before submitting.',
  'writing.practice.error.textTooLong':
    'Your text exceeds the maximum allowed length.',
  'writing.practice.error.assignmentNotOpen':
    'This assignment is no longer open for submissions.',
  'writing.practice.error.alreadySubmitted':
    'This attempt has already been submitted.',
  'writing.practice.error.maxAttempts':
    'You have reached the maximum number of attempts for this assignment.',
  'writing.practice.error.pendingRevision':
    'Your previous attempt must be graded before submitting another revision.',
  'writing.practice.error.forbidden':
    'You do not have permission to access this class assignment.',
  'writing.practice.error.unauthorized':
    'Your session has expired. Please sign in again.',
  'writing.practice.error.database':
    'Database unavailable. Could not save your writing right now.',
  'writing.practice.error.generic':
    'Something went wrong while processing your writing. Please try again.',

  'teacher.overview.openAction': 'Open workspace',
  'admin.overview.openAction': 'Open workspace',
  'admin.preview.badge': 'Preview Mode',
  'admin.preview.title': 'Admin Role Preview Mode',
  'admin.preview.desc':
    'Preview portal navigation, landing views, and resource gating as a Guest, Student, or Teacher without signing out.',
  'admin.preview.activeNotice': 'Previewing as',
  'admin.preview.switchRole': 'Switch preview role',
  'admin.preview.exit': 'Exit Preview',
  'admin.preview.backToAdmin': 'Admin Panel',
  'admin.preview.error': 'Unable to update preview mode. Please try again.',
  'admin.preview.roleGuest': 'Guest',
  'admin.preview.roleStudent': 'Student',
  'admin.preview.roleTeacher': 'Teacher',
  'admin.accounts.cardTitle': 'Account Management',
  'admin.accounts.cardDesc':
    'Create accounts, change roles, deactivate/reactivate access, and issue one-time temporary passwords.',
  'admin.accounts.title': 'Account Management',
  'admin.accounts.subtitle':
    'Manage user lifecycle, active access status, role assignments, and one-time password resets.',
  'admin.accounts.createButton': 'Create Account',
  'admin.accounts.createTitle': 'Create New Account',
  'admin.accounts.kpiTotal': 'Total Accounts',
  'admin.accounts.kpiActive': 'Active',
  'admin.accounts.kpiInactive': 'Deactivated',
  'admin.accounts.kpiRoles': 'Role Distribution',
  'admin.accounts.searchPlaceholder':
    'Search by name, email, username, or student code...',
  'admin.accounts.searchAction': 'Search',
  'admin.accounts.filterRoleLabel': 'Filter by role',
  'admin.accounts.filterRoleAll': 'All roles',
  'admin.accounts.filterStatusLabel': 'Filter by status',
  'admin.accounts.filterStatusAll': 'All statuses',
  'admin.accounts.roleAdmin': 'Admin',
  'admin.accounts.roleTeacher': 'Teacher',
  'admin.accounts.roleStudent': 'Student',
  'admin.accounts.statusActive': 'Active',
  'admin.accounts.statusInactive': 'Deactivated',
  'admin.accounts.mustChangeBadge': 'Must change password',
  'admin.accounts.colUser': 'User',
  'admin.accounts.colRole': 'Role',
  'admin.accounts.colStatus': 'Status',
  'admin.accounts.colClasses': 'Classes',
  'admin.accounts.colActions': 'Actions',
  'admin.accounts.youBadge': 'You',
  'admin.accounts.teachingCount': '{count} teaching',
  'admin.accounts.enrolledCount': '{count} enrolled',
  'admin.accounts.actionView': 'Details',
  'admin.accounts.actionRole': 'Role',
  'admin.accounts.actionLock': 'Lock',
  'admin.accounts.actionUnlock': 'Unlock',
  'admin.accounts.actionReset': 'Reset PW',
  'admin.accounts.prevPage': 'Previous',
  'admin.accounts.nextPage': 'Next',
  'admin.accounts.emptyTitle': 'No matching accounts found',
  'admin.accounts.emptyDesc': 'Try adjusting filters or create a new account.',
  'admin.accounts.loadError': 'Unable to load account directory.',
  'admin.accounts.usernameLabel': 'Username',
  'admin.accounts.usernameOptional': 'Username (optional)',
  'admin.accounts.studentCodeOptional': 'Student code (optional)',
  'admin.accounts.createdAtLabel': 'Created',
  'admin.accounts.cancelAction': 'Cancel',
  'admin.accounts.confirmAction': 'Confirm',
  'admin.accounts.savingAction': 'Saving...',
  'admin.accounts.closeAction': 'Close',
  'admin.accounts.copyAction': 'Copy',
  'admin.accounts.copiedPassword': 'Temporary password copied.',
  'admin.accounts.roleDialogTitle': 'Change Account Role',
  'admin.accounts.lockDialogTitle': 'Deactivate Account',
  'admin.accounts.unlockDialogTitle': 'Reactivate Account',
  'admin.accounts.lockDialogDesc':
    'All active sessions will be revoked immediately until reactivated:',
  'admin.accounts.unlockDialogDesc': 'Restore sign-in access for:',
  'admin.accounts.resetDialogTitle': 'Reset Temporary Password',
  'admin.accounts.resetDialogDesc':
    'Generate a one-time password, require change on next login, and revoke active sessions for:',
  'admin.accounts.secretCreateTitle': 'Account Created',
  'admin.accounts.secretCreateDesc':
    'This temporary password is shown only once. Copy and share it securely with the user.',
  'admin.accounts.secretResetTitle': 'Temporary Password Issued',
  'admin.accounts.secretResetDesc':
    'Copy this one-time temporary password and share it with the user.',
  'admin.accounts.createSuccess': 'Account created.',
  'admin.accounts.roleUpdateSuccess': 'Account role updated.',
  'admin.accounts.lockSuccess': 'Account deactivated and sessions revoked.',
  'admin.accounts.unlockSuccess': 'Account reactivated.',
  'admin.accounts.resetSuccess': 'Temporary password issued.',
  'admin.accounts.errorSelfDeactivate':
    'You cannot deactivate your own account.',
  'admin.accounts.errorSelfRoleChange':
    'You cannot demote your own admin role.',
  'admin.accounts.errorLastAdmin':
    'Cannot deactivate or demote the last active administrator.',
  'admin.accounts.errorNotFound': 'Account not found.',

  'admin.lessons.cardTitle': 'Lesson & URL Management',
  'admin.lessons.cardDesc':
    'Manage lessons in PostgreSQL, configure class/student permissions, and bulk import URLs.',
  'admin.lessons.title': 'Lesson Catalog, URLs & Access Control',
  'admin.lessons.subtitle':
    'Database-backed lesson catalog replacing hardcoded lists, with per-class/per-student permissions and bulk URL import.',
  'admin.lessons.statsTotal': 'Total lessons',
  'admin.lessons.statsPublic': 'Public access',
  'admin.lessons.statsCourse': 'Course-scoped',
  'admin.lessons.statsRestricted': 'Restricted (Class/Student)',
  'admin.lessons.statsPlaceholder': 'Placeholder links',
  'admin.lessons.placeholderAlertTitle': 'Placeholder links remaining',
  'admin.lessons.placeholderAlertDesc':
    'Some lessons still point to the placeholder domain resources.example.com. Update them individually or use Bulk Import URLs.',
  'admin.lessons.filterPlaceholderOnly': 'Placeholder links only',
  'admin.lessons.openCoursesHub': 'View Course Hub',
  'admin.lessons.createButton': 'Add lesson',
  'admin.lessons.bulkImportButton': 'Bulk Import URLs',
  'admin.lessons.searchPlaceholder': 'Search by title, slug, unit, or URL...',
  'admin.lessons.allCourses': 'All courses',
  'admin.lessons.allTypes': 'All types',
  'admin.lessons.allScopes': 'All scopes',
  'admin.lessons.allStatuses': 'All statuses',
  'admin.lessons.statusActive': 'Active',
  'admin.lessons.statusInactive': 'Hidden',
  'admin.lessons.statusPlaceholder': 'Placeholder URL',
  'admin.lessons.scope.public': 'Public',
  'admin.lessons.scope.course': 'Course',
  'admin.lessons.scope.restricted': 'Restricted',
  'admin.lessons.urlKind.internal': 'Internal route',
  'admin.lessons.urlKind.external': 'External URL',
  'admin.lessons.urlKind.placeholder': 'Placeholder',
  'admin.lessons.countClasses': 'classes',
  'admin.lessons.countStudents': 'students',
  'admin.lessons.emptyTitle': 'No matching lessons',
  'admin.lessons.emptyDesc': 'Adjust your filters or create a new lesson.',
  'admin.lessons.clearFilters': 'Clear filters',
  'admin.lessons.formCreateTitle': 'Add New Lesson',
  'admin.lessons.formEditTitle': 'Edit Lesson & Permissions',
  'admin.lessons.fieldCourse': 'Course',
  'admin.lessons.fieldType': 'Resource type',
  'admin.lessons.fieldTitle': 'Lesson title',
  'admin.lessons.fieldSlug': 'Slug (unique identifier)',
  'admin.lessons.fieldUnit': 'Unit / Section',
  'admin.lessons.fieldUrl': 'Lesson URL (https://... or /...)',
  'admin.lessons.fieldSortOrder': 'Sort order',
  'admin.lessons.fieldDescription': 'Short description',
  'admin.lessons.fieldActive': 'Visible in Course Hub',
  'admin.lessons.fieldAccessScope': 'Access scope',
  'admin.lessons.scopeHint.public':
    'Open to everyone including unauthenticated guests.',
  'admin.lessons.scopeHint.course':
    'Unlocks for members of the course plus any explicitly granted classes or students below.',
  'admin.lessons.scopeHint.restricted':
    'Unlocks ONLY for explicitly selected classes and students below (admins always have access).',
  'admin.lessons.fieldAllowedCourses': 'Additional linked courses',
  'admin.lessons.fieldAllowedClasses': 'Granted classes',
  'admin.lessons.fieldAllowedStudents': 'Directly granted students',
  'admin.lessons.filterClassesPlaceholder': 'Filter classes by code or name...',
  'admin.lessons.filterStudentsPlaceholder':
    'Filter students by name, username, or code...',
  'admin.lessons.noClassesOption': 'No classes available.',
  'admin.lessons.noStudentsOption': 'No student accounts available.',
  'admin.lessons.saveCreate': 'Create lesson',
  'admin.lessons.saveUpdate': 'Update lesson',
  'admin.lessons.saving': 'Saving...',
  'admin.lessons.cancel': 'Cancel',
  'admin.lessons.editAction': 'Edit & Access',
  'admin.lessons.hideAction': 'Hide',
  'admin.lessons.showAction': 'Show',
  'admin.lessons.deleteAction': 'Delete',
  'admin.lessons.deleteConfirmPrompt':
    'Delete this lesson permanently from the database?',
  'admin.lessons.deleteConfirmButton': 'Confirm delete',
  'admin.lessons.createSuccess': 'Lesson created.',
  'admin.lessons.updateSuccess': 'Lesson and permissions updated.',
  'admin.lessons.deleteSuccess': 'Lesson deleted.',
  'admin.lessons.toggleSuccess': 'Lesson visibility updated.',
  'admin.lessons.bulk.dialogTitle': 'Bulk Import Lesson URLs',
  'admin.lessons.bulk.dialogDesc':
    'Paste one entry per line (bare URL, "Title | URL | Unit", or CSV) or load from a .txt/.csv file.',
  'admin.lessons.bulk.defaultCourse': 'Default course',
  'admin.lessons.bulk.defaultType': 'Default type',
  'admin.lessons.bulk.defaultScope': 'Default access scope',
  'admin.lessons.bulk.defaultUnit': 'Default unit (optional)',
  'admin.lessons.bulk.modeLabel': 'Duplicate slug behavior',
  'admin.lessons.bulk.modeUpsert': 'Update URL & title if slug exists (Upsert)',
  'admin.lessons.bulk.modeCreateOnly': 'Create new only, skip existing',
  'admin.lessons.bulk.loadFile': 'Load .txt / .csv file',
  'admin.lessons.bulk.insertSample': 'Insert sample lines',
  'admin.lessons.bulk.inputLabel': 'URL / CSV lines (max 200 rows)',
  'admin.lessons.bulk.inputPlaceholder':
    'https://docs.example.com/unit-1\nUnit 2 Lesson | https://docs.example.com/unit-2 | Unit 2\n/writing/guides/vstep-writing',
  'admin.lessons.bulk.previewTitle': 'Parsed preview',
  'admin.lessons.bulk.statsTotal': 'Total',
  'admin.lessons.bulk.statsValid': 'Valid',
  'admin.lessons.bulk.statsInvalid': 'Invalid',
  'admin.lessons.bulk.colRow': 'Row',
  'admin.lessons.bulk.colTitle': 'Title',
  'admin.lessons.bulk.colSlug': 'Slug',
  'admin.lessons.bulk.colUrl': 'URL',
  'admin.lessons.bulk.colScope': 'Scope',
  'admin.lessons.bulk.colStatus': 'Status',
  'admin.lessons.bulk.rowValid': 'Valid',
  'admin.lessons.bulk.confirmButton': 'Import to Database',
  'admin.lessons.bulk.importing': 'Importing...',
  'admin.lessons.bulk.closeButton': 'Close',
  'admin.lessons.bulk.resultTitle': 'Bulk URL import completed',
  'admin.lessons.bulk.createdCount': 'Created',
  'admin.lessons.bulk.updatedCount': 'Updated',
  'admin.lessons.bulk.skippedCount': 'Skipped',
  'admin.lessons.bulk.importMore': 'Import another batch',
  'admin.lessons.bulk.headerError.EMPTY_INPUT':
    'Please enter at least one valid URL line.',
  'admin.lessons.bulk.headerError.TOO_MANY_ROWS':
    'Exceeds the 200-row limit per import.',
  'admin.lessons.bulk.rowError.INVALID_URL':
    'Invalid URL (only http(s):// or internal /path allowed).',
  'admin.lessons.bulk.rowError.INVALID_TITLE':
    'Title must be between 2 and 200 characters.',
  'admin.lessons.bulk.rowError.INVALID_SLUG':
    'Could not derive a valid slug from this URL.',
  'admin.lessons.bulk.rowError.INVALID_COURSE': 'Invalid course slug.',
  'admin.lessons.bulk.rowError.INVALID_TYPE': 'Invalid resource type.',
  'admin.lessons.bulk.rowError.INVALID_ACCESS_SCOPE':
    'Invalid access scope (public/course/restricted).',
  'admin.lessons.bulk.rowError.DUPLICATE_IN_BATCH':
    'Duplicate slug within this batch.',
  'admin.lessons.error.unauthorized': 'Authentication required.',
  'admin.lessons.error.forbidden':
    'Administrator role is required to manage lessons.',
  'admin.lessons.error.slugExists': 'A lesson with this slug already exists.',
  'admin.lessons.error.courseNotFound': 'Selected course was not found.',
  'admin.lessons.error.lessonNotFound': 'Lesson not found.',
  'admin.lessons.error.invalidUrl':
    'Invalid URL (only https://, http://, or internal /path is allowed).',
  'admin.lessons.error.invalidTitle':
    'Lesson title must be between 2 and 200 characters.',
  'admin.lessons.error.invalidSlug':
    'Invalid slug (lowercase letters, digits, hyphens, underscores only).',
  'admin.lessons.error.invalidBulkRows':
    'Bulk input is empty or contains invalid rows.',
  'admin.lessons.error.invalidAccessTarget':
    'One or more selected classes or students do not exist. Please refresh and try again.',
  'admin.lessons.error.invalidType': 'Invalid resource type.',
  'admin.lessons.error.invalidDescription':
    'Description must not exceed 1000 characters.',
  'admin.lessons.error.invalidUnit':
    'Unit label must not exceed 120 characters.',
  'admin.lessons.error.invalidAccessScope':
    'Invalid access scope (public / course / restricted).',
  'admin.lessons.error.invalidSortOrder':
    'Sort order must be an integer between 0 and 10000.',
  'admin.lessons.error.emptyUpdate': 'No changes to save.',
  'admin.lessons.error.databaseUnavailable':
    'Database is currently unavailable.',
  'admin.lessons.error.generic': 'Unable to process request. Please try again.',

  'admin.settings.badge': 'Runtime Config',
  'admin.settings.title': 'System Settings',
  'admin.settings.subtitle':
    'Update site metadata, maintenance notices, and operational policies directly in the database without redeploying.',
  'admin.settings.cardTitle': 'System Settings',
  'admin.settings.cardDesc':
    'Configure display name, support email, maintenance notice, and default quotas live.',
  'admin.settings.tabs.all': 'All',
  'admin.settings.tabs.site': 'Site Info',
  'admin.settings.tabs.maintenance': 'Maintenance',
  'admin.settings.tabs.policy': 'Policies',
  'admin.settings.tabs.ai': 'AI & Grading',
  'admin.settings.status.default': 'Default',
  'admin.settings.status.custom': 'Customized',
  'admin.settings.defaultLabel': 'Default value',
  'admin.settings.updatedAt': 'Updated at',
  'admin.settings.updatedBy': 'by',
  'admin.settings.booleanOn': 'Enabled',
  'admin.settings.booleanOff': 'Disabled',
  'admin.settings.saveButton': 'Save setting',
  'admin.settings.savingButton': 'Saving...',
  'admin.settings.resetButton': 'Reset to default',
  'admin.settings.savedSuccess': 'System setting saved.',
  'admin.settings.resetSuccess': 'Setting reset to default.',
  'admin.settings.key.siteDisplayName.label': 'Display Name',
  'admin.settings.key.siteDisplayName.desc':
    'Brand name shown in the portal topbar header.',
  'admin.settings.key.siteSupportEmail.label': 'Support Email',
  'admin.settings.key.siteSupportEmail.desc':
    'Contact email shown in maintenance and support banners.',
  'admin.settings.key.siteAnnouncement.label': 'System Announcement',
  'admin.settings.key.siteAnnouncement.desc':
    'Short portal-wide banner shown when maintenance mode is off (leave empty to hide).',
  'admin.settings.key.maintenanceEnabled.label': 'Maintenance Mode',
  'admin.settings.key.maintenanceEnabled.desc':
    'Display the maintenance banner to students and teachers while admins retain full access.',
  'admin.settings.key.maintenanceMessage.label': 'Maintenance Message',
  'admin.settings.key.maintenanceMessage.desc':
    'Notice displayed when maintenance mode is enabled.',
  'admin.settings.key.defaultAiDailyQuota.label': 'Default AI Daily Quota',
  'admin.settings.key.defaultAiDailyQuota.desc':
    'Default daily AI pre-grading limit per student when provisioning new classes (0–100).',
  'admin.settings.key.defaultReviewSlaHours.label':
    'Default Review SLA (hours)',
  'admin.settings.key.defaultReviewSlaHours.desc':
    'Target turnaround window in hours for essay review (1–720).',
  'admin.settings.key.aiActiveProvider.label': 'Default AI Grading Provider',
  'admin.settings.key.aiActiveProvider.desc':
    'Select the primary AI provider (Gemini, ChatGPT, or Claude) used for AI pre-grading.',
  'admin.settings.key.aiGeminiModel.label': 'Google Gemini Model',
  'admin.settings.key.aiGeminiModel.desc':
    'Gemini model identifier used for writing evaluation (e.g., gemini-2.5-flash, gemini-2.5-pro).',
  'admin.settings.key.aiOpenaiModel.label': 'OpenAI ChatGPT Model',
  'admin.settings.key.aiOpenaiModel.desc':
    'OpenAI model identifier used for writing evaluation (e.g., gpt-4o, gpt-4o-mini, gpt-4.1).',
  'admin.settings.key.aiAnthropicModel.label': 'Anthropic Claude Model',
  'admin.settings.key.aiAnthropicModel.desc':
    'Claude model identifier used for writing evaluation (e.g., claude-sonnet-4-6, claude-opus-4-6).',
  'admin.settings.key.aiGeminiApiKey.label': 'Google Gemini API Key',
  'admin.settings.key.aiGeminiApiKey.desc':
    'Gemini API key (stored encrypted with AES-256-GCM; never sent back to browsers).',
  'admin.settings.key.aiOpenaiApiKey.label': 'OpenAI (ChatGPT) API Key',
  'admin.settings.key.aiOpenaiApiKey.desc':
    'OpenAI API key (stored encrypted with AES-256-GCM; never sent back to browsers).',
  'admin.settings.key.aiAnthropicApiKey.label': 'Anthropic (Claude) API Key',
  'admin.settings.key.aiAnthropicApiKey.desc':
    'Anthropic Claude API key (stored encrypted with AES-256-GCM; never sent back to browsers).',
  'admin.settings.ai.sectionTitle': 'AI Providers & Grading Models',
  'admin.settings.ai.sectionDesc':
    'Configure server-encrypted API keys, active grading provider, and models for Claude, ChatGPT, and Gemini.',
  'admin.settings.ai.provider.gemini': 'Google Gemini',
  'admin.settings.ai.provider.openai': 'OpenAI ChatGPT',
  'admin.settings.ai.provider.anthropic': 'Anthropic Claude',
  'admin.settings.ai.sourceDb': 'Saved in DB',
  'admin.settings.ai.sourceEnv': 'Using .env',
  'admin.settings.ai.sourceNone': 'Not configured',
  'admin.settings.ai.keyCorrupted': 'Corrupted DB key — re-enter or clear',
  'admin.settings.ai.modelLabel': 'Grading model',
  'admin.settings.ai.recommendedGroup': 'Recommended models',
  'admin.settings.ai.customModelOption': 'Custom model...',
  'admin.settings.ai.customModelPlaceholder':
    'Enter model ID (e.g., gpt-4o-mini)',
  'admin.settings.ai.apiKeyLabel': 'API Key',
  'admin.settings.ai.apiKeyPlaceholder': 'Enter new API key (min 8 chars)',
  'admin.settings.ai.saveApiKey': 'Save API key',
  'admin.settings.ai.clearDbKey': 'Clear DB key',
  'admin.settings.ai.showKey': 'Show key input',
  'admin.settings.ai.hideKey': 'Hide key input',
  'admin.settings.ai.testConnection': 'Test connection',
  'admin.settings.ai.testingConnection': 'Testing...',
  'admin.settings.ai.testSuccess': 'Connection succeeded',
  'admin.settings.ai.testFailed': 'Connection test failed.',
  'admin.settings.ai.activeBadge': 'Active default',
  'admin.settings.error.unauthorized':
    'Authentication required to modify settings.',
  'admin.settings.error.forbidden':
    'Only administrators can modify system settings.',
  'admin.settings.error.unknownKey': 'Unknown setting key.',
  'admin.settings.error.invalidEmail': 'Invalid support email address.',
  'admin.settings.error.invalidModel':
    'Invalid AI model name (allowed: letters, digits, ., _, :, /, -).',
  'admin.settings.error.secretEncryptionUnconfigured':
    'Server encryption secret is missing (SETTINGS_ENCRYPTION_KEY or BETTER_AUTH_SECRET).',
  'admin.settings.error.tooShort': 'Value cannot be empty or is too short.',
  'admin.settings.error.tooLong': 'Value exceeds the maximum allowed length.',
  'admin.settings.error.outOfRange':
    'Numeric value is outside the allowed range.',
  'admin.settings.error.invalidValue': 'Invalid setting value.',
  'admin.settings.error.databaseUnavailable':
    'Database is currently unavailable.',
  'admin.settings.error.generic': 'Unable to update setting. Please try again.',

  'notFound.code': '404 Not Found',
  'notFound.title': 'Page not found',
  'notFound.desc':
    'The page you are looking for may have been moved, removed, or does not exist on EnglishMaterials.',
  'notFound.backHome': 'Back to Home',
  'notFound.goCourses': 'Open Course Hub',

  'errorBoundary.code': 'Runtime Error',
  'errorBoundary.title': 'Something went wrong',
  'errorBoundary.desc':
    'An unexpected error occurred while loading this page. You can retry or return to the home page.',
  'errorBoundary.retry': 'Try again',
  'errorBoundary.backHome': 'Back to Home',
};

export const messages: Record<Locale, Record<MessageKey, string>> = {
  vi,
  en,
};

export function normalizeLocale(value: unknown): Locale {
  return value === 'en' ? 'en' : DEFAULT_LOCALE;
}

export function getMessage(locale: Locale, key: MessageKey): string {
  return messages[normalizeLocale(locale)][key];
}

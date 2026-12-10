# Kịch bản kiểm thử black-box Kế hoạch giáo dục trên Web

Bản nghiệp vụ đối chiếu ngày 29/11/2026. Phạm vi gồm cấu hình, kế hoạch năm học, kế hoạch tổ, dự kiến chủ đề – chủ đề nhánh, kế hoạch giáo dục chủ đề, kế hoạch tuần, giáo án ngày, duyệt, hạn, phiên bản, học liệu, xuất file và dữ liệu chuyển sang Đánh giá hằng ngày. Loại toàn bộ thao tác AI, RAG, gợi ý AI và đánh giá chất lượng kết quả AI. Các thao tác soạn tay vẫn nằm trong phạm vi.

## Chuẩn bị lượt kiểm

- Dùng môi trường kiểm thử đã nối backend và dữ liệu giả. Dùng các hồ sơ riêng cho ca xóa, trả lại, quá hạn và thử quyền để giữ được dữ liệu cho luồng chính. Với ca cần nhiều người, mở từng tài khoản ở hồ sơ trình duyệt riêng.
- Ghi lại URL môi trường, phiên bản FE/BE, thời gian theo giờ Việt Nam, năm học đang chọn và tài khoản. Đặt đồng hồ hoặc chuẩn bị bộ dữ liệu theo mốc ngày bằng công cụ quản trị của môi trường kiểm thử nếu có. Đánh dấu **Chặn** nếu thiếu dữ liệu, tài khoản, lịch gửi thư hoặc quyền chuẩn bị cần thiết.
- Thực hiện bằng giao diện, đường dẫn được sao chép từ giao diện, tệp xuất và hộp thư kiểm thử. Với mỗi ca từ chối, thử thêm bằng cách mở đường dẫn đúng của hồ sơ qua tài khoản khác nếu có thể. Tải lại và mở lại hồ sơ để kiểm tra trạng thái cuối.
- Ghi **Đạt / Không đạt / Chặn / Chưa chạy**. Mỗi ca có nhiều biến thể thì ghi kết quả từng biến thể. Ví dụ `TO-07b | Không đạt | TT-A | nguồn V2 | 3 dòng chủ đề đã kết thúc vẫn đỏ | ảnh hoặc URL`.

### Tài khoản và dữ liệu mẫu

| Mã | Chuẩn bị |
| --- | --- |
| HT, PHT-CM, PHT-DD | Hiệu trưởng và hai Phó hiệu trưởng có phân công hiệu lực. PHT-CM phụ trách chuyên môn, PHT-DD phụ trách dinh dưỡng. Chuẩn bị thêm một tài khoản đã hết hiệu lực phân công để thử phủ định. |
| TT-A, TT-B | Hai tổ trưởng thuộc hai nhóm tuổi khác nhau. Nhóm A có lớp A1 ở điểm trường 1 và A2 ở điểm trường 2. Nhóm B có lớp B1. |
| GV1, GV2, GV-B | GV1 chủ nhiệm lớp A1, GV2 dạy cùng lớp nhưng không chủ nhiệm, GV-B thuộc lớp B1. Một giáo viên lớp A2 dùng để đối chiếu dữ liệu giữa hai lớp cùng nhóm tuổi. |
| Năm A, B, C | A đang mở cho soạn, có hai học kỳ hợp lệ. B chưa tới ngày mở chuẩn bị. C đã kết thúc, có bản đã ban hành và học liệu cũ. Tạo ít nhất một hồ sơ có cùng tên hoặc nhóm tuổi ở hai năm để bắt lỗi lẫn dữ liệu. |
| Nguồn kế hoạch | Ít nhất 9 chủ đề hợp lệ, có chủ đề ở cả hai học kỳ. Chủ đề T1 có tối thiểu hai tuần học và một nhánh nhiều tuần. Có một tuần nghỉ lẻ và một tuần nghỉ cả tuần. Chuẩn bị thêm bản đã ban hành trước đó để lấy nguồn và đối chiếu phiên bản. |
| Mục tiêu và nội dung | MT1 có ba dòng ND1, ND2, ND3. Trong tổ, gắn ND1 chỉ với chủ đề đã kết thúc, ND2 với chủ đề còn hiệu lực và để ND3 chưa tick. Thêm MT2 để thử gắn nhiều mục tiêu, đổi liên kết và thiếu mục tiêu riêng. |
| Hồ sơ mốc hạn | Cho mỗi loại năm học, tổ, học kỳ và hồ sơ chủ đề, có bản Nháp/Trả lại, Chờ duyệt và Đã ban hành. Chuẩn bị các mốc hôm nay còn 8 ngày, 7 ngày, 1 ngày, đúng hạn và qua hạn. |
| Tệp và học liệu | Word `.docx`, `.doc` HTML và `.doc` nhị phân, Excel `.xlsx`, CSV theo mẫu, mỗi loại có một tệp hợp lệ. Có tệp thiếu phần, sai nhóm tuổi, lịch không hợp lệ, định dạng không hỗ trợ, vượt 2 MB và vượt 2.000 dòng khi thử nhập kế hoạch năm. Thêm tệp ảnh/PDF giả và liên kết YouTube, Drive, Docs dành cho kiểm thử. |

### Thứ tự chạy luồng chính

1. HT xác nhận năm học, lịch, vai trò soạn và duyệt. PHT-CM soạn, gửi kế hoạch năm học, HT ban hành.
2. TT-A mở kế hoạch tổ tự sinh, phân bổ nội dung vào chủ đề, gửi và người đúng lượt ban hành. GV1 xác nhận lớp dùng bản tổ đã ban hành.
3. GV1 soạn lịch nhánh, kế hoạch chủ đề và từng kế hoạch tuần, rồi gửi duyệt học kỳ. Người đúng lượt ban hành học kỳ.
4. GV1 soạn giáo án từng ngày, gửi hồ sơ chủ đề và người đúng lượt ban hành. Kiểm tra xuất file, học liệu, trình chiếu và mục tiêu trong Đánh giá hằng ngày.
5. Chạy ca âm tính, phiên bản, đổi nguồn và quá hạn trên hồ sơ thử riêng hoặc khôi phục bộ dữ liệu trước khi lặp. Với ca quyền và trạng thái áp dụng cho cả bốn loại hồ sơ, lặp từng loại để lấy kết quả riêng.

## 1. Năm học, phạm vi và cấu hình

| Mã | Thao tác | Kết quả cần thấy |
| --- | --- | --- |
| CF-01 | HT chuyển năm A → B → C. Mở lần lượt tổng quan, danh sách năm/tổ, dự kiến nhánh, chủ đề, ngày, chờ duyệt, quá hạn và kho học liệu bằng tài khoản tương ứng. | Mỗi màn dùng năm đã chọn. Hồ sơ trùng tên không bị lấy nhầm. Cấu hình và Nguồn chương trình Bộ là dữ liệu dùng chung. |
| CF-02 | Ở năm B trước ngày mở chuẩn bị, thử xem và tạo/sửa bằng HT/PHT. Lặp đúng ngày mở chuẩn bị, rồi thử ở năm C đã kết thúc. | Trước mốc chỉ xem. Từ ngày mở chuẩn bị làm được theo quyền. Năm kết thúc khóa các thao tác ghi, gửi, duyệt, trả lại, gia hạn và tạo phiên bản. |
| CF-03 | Lọc nhóm tuổi A tại Dự kiến, Kế hoạch giáo dục chủ đề và Kế hoạch giáo dục ngày. Đổi sang B khi đang chọn A1, rồi chọn nhóm không có lớp được xem. | Ô Lớp chỉ liệt kê lớp của nhóm trong phạm vi. Chọn A1 cũ bị bỏ khi không còn phù hợp. Trang giữ khung và bộ lọc khi rỗng. Chi tiết hồ sơ không lặp hàng lọc của danh sách. |
| CF-04 | So sánh năm và tổ nhóm A ở hai điểm trường. Đăng nhập TT-B/GV-B, thử mở bản của nhóm A bằng đường dẫn đã biết. | Mỗi loại chỉ có một chuỗi theo năm và nhóm tuổi. Tổ A dùng chung cho lớp A1/A2. Người ngoài phạm vi không xem được hồ sơ hoặc dữ liệu riêng của nhóm A. |
| CF-05 | HT/PHT-CM theo quyền mở **Cấu hình kế hoạch**, sửa tên một lĩnh vực/dòng hoạt động và thêm một dòng thử, lưu rồi tải lại. Thử xóa lĩnh vực chuẩn và trường cấu hình bắt buộc. | Thay đổi hợp lệ được giữ. Lĩnh vực chuẩn không bị xóa. Lỗi hiển thị ngay chỗ cần sửa. Hồ sơ đã ban hành giữ bản chụp của mình. |
| CF-06 | HT cấu hình thời lượng chủ đề lớn/nhánh với số nguyên hợp lệ. Thử `0`, số thập phân, tối thiểu lớn hơn tối đa. Đổi cấu hình rồi so hồ sơ hiện có và hồ sơ tạo sau. | Chỉ lưu giá trị hợp lệ. Hồ sơ cũ giữ giới hạn của nó, hồ sơ mới dùng cấu hình mới. Kiểm thêm ca phiên bản điều chỉnh nhận giới hạn mới theo EDU-68 nếu môi trường đã có nhánh này. |
| CF-07 | Mở **Nguồn chương trình** từ hai năm. Chọn nhóm tuổi theo khoảng tháng, lần lượt lọc lĩnh vực, lĩnh vực con, kết quả mong đợi và mục tiêu. | Dữ liệu nguồn không đổi theo bộ chọn năm. Nhóm tuổi khớp cả hai đầu khoảng tháng. Đổi cha bỏ lựa chọn con không còn phù hợp. |
| CF-08 | Tại Phân quyền, HT mở **Mặc định theo vai trò**, kiểm bốn loại hồ sơ. Thử chọn hai vai trò soạn, vai trò soạn kiêm duyệt, vai trò ngang/thấp hơn duyệt và Giáo viên duyệt. | Mỗi loại có đúng một vai trò soạn. Cấp ngang/thấp hơn không duyệt, Giáo viên không có ô Duyệt. Nếu người soạn không phải HT, cần ít nhất một vai trò duyệt hợp lệ. |
| CF-09 | HT đặt chuỗi lớp GV → TT → PHT → HT, rồi thử chuỗi lớp chỉ PHT duyệt. Mở tab **Ngoại lệ** và kiểm các quyền soạn/duyệt bốn loại hồ sơ. | Thứ tự theo cấp từ thấp lên cao. Có thể bỏ bước TT. Quyền soạn/duyệt từng loại hồ sơ nằm ở mặc định vai trò, không cấp riêng từng người ở tab Ngoại lệ. |
| CF-10 | Đổi tư cách PHT-CM → PHT-DD, đăng nhập lại. So sánh cùng một bản Nháp, Chờ duyệt và Đã ban hành. Lặp với PHT hết phân công. | PHT-DD chỉ xem bản đã ban hành trong phạm vi và không có thao tác chuyên môn/cấu hình. Phân công hết hiệu lực không cấp quyền soạn/duyệt. |
| CF-11 | Với từng vai trò cấu hình soạn hồ sơ lớp, thử GV1, GV2, TT-A, PHT-CM, HT. Thử thêm lớp A2 khác điểm trường và B1 khác nhóm. | GV chỉ GV chủ nhiệm được soạn khi cấu hình là GV. TT soạn đúng nhóm nếu được cấu hình. PHT-CM và HT soạn theo cấu hình và phạm vi tương ứng. Khi đổi người soạn khỏi GV, GV chỉ xem bản ban hành của lớp được dạy. |
| CF-12 | Dùng HT cấu hình một loại hồ sơ do HT soạn, chuỗi duyệt trống. Tạo bản đủ nội dung và Ban hành trực tiếp. Lặp trên một hồ sơ đang Chờ duyệt khi đổi cấu hình sang HT soạn. | HT có thể ban hành trực tiếp trong hai ca đã chốt. Vẫn kiểm nội dung, hạn và ghi lịch sử. Vai trò thấp hơn vẫn theo chuỗi duyệt hợp lệ. |

## 2. Quyền xem, gửi, duyệt và lưu dùng chung

Lặp các ca QT-01 đến QT-10 cho **kế hoạch năm học, kế hoạch tổ, học kỳ và hồ sơ chủ đề** nếu có dữ liệu phù hợp.

| Mã | Thao tác | Kết quả cần thấy |
| --- | --- | --- |
| QT-01 | So sánh danh sách, chi tiết và đường dẫn trực tiếp của cùng hồ sơ ở Nháp, Trả lại, Chờ duyệt, Đã ban hành. Dùng người soạn, người duyệt và người chỉ xem. | Người soạn thấy hồ sơ trong phạm vi soạn. Người duyệt có quyền có thể mở bản Chờ duyệt qua hàng chờ/đường dẫn và chỉ xử lý khi đúng lượt. Người chỉ xem thấy bản đã ban hành trong phạm vi. |
| QT-02 | Mở danh sách không có bản đã ban hành bằng người chỉ xem. Thử kế hoạch năm học và tổ riêng. | Hiện thông báo rỗng đúng loại, không lộ hồ sơ Nháp, Chờ duyệt, người soạn hay lịch sử nội bộ. |
| QT-03 | Nhập nội dung nhưng chờ, chuyển tab trong trang rồi tải lại hoặc mở phiên trình duyệt khác. Sau đó bấm **Lưu**, thử thêm bằng Ctrl+S. | Nội dung chưa lưu không xuất hiện ở phiên khác. Sau khi lưu và mở lại, bản lưu mới đúng dữ liệu. Chuyển tab nội bộ giữ phần đang nhập. |
| QT-04 | Có chỉnh sửa chưa lưu, bấm chuyển hồ sơ/quay lại. Thử **Ở lại**, **Không lưu**, **Lưu** trên ba lần độc lập. | Ở lại giữ bản soạn. Không lưu giữ bản hệ thống trước đó. Lưu chỉ rời khi thành công. |
| QT-05 | Có bản đang sửa chưa lưu, thử tải lại/đóng tab và mở lại cùng tài khoản. Chọn Khôi phục/Bỏ ở hai lần riêng. Lặp với tài khoản khác hoặc sau khi phiên bản hệ thống đổi. | Có cảnh báo khi rời nếu trình duyệt hỗ trợ. Bản khôi phục đúng người và đúng hồ sơ, không tự ghi lên hệ thống. Bản cục bộ cũ không ghi đè bản hệ thống đã đổi. |
| QT-06 | Mở cùng Nháp trong hai cửa sổ có quyền. A lưu sửa, B lưu từ bản đã mở trước đó. | Hệ thống phát hiện xung đột hoặc yêu cầu tải lại. Dữ liệu A vẫn còn. B có cách giữ/đối chiếu phần đang sửa mà không ghi đè bản mới. |
| QT-07 | Gửi một hồ sơ đủ điều kiện. Bấm **Gửi duyệt** nhiều lần hoặc tải lại sau khi gửi. Thử sửa bản Chờ duyệt ở tab đã mở từ trước. | Một lần gửi được ghi nhận, không dồn trùng lịch sử. Hồ sơ sang Chờ duyệt và nội dung bị khóa. Tab cũ không ghi đè được. |
| QT-08 | Với chuỗi TT → PHT → HT, dùng lần lượt người đúng lượt, người ở bước sau, người đã soạn và người ngoài phạm vi. Duyệt bước đầu, kiểm hàng chờ của bước sau. | Đúng lượt mới có thao tác và xử lý được. Người đã soạn không tự duyệt. Duyệt trung gian chưa ban hành, lượt được chuyển sang người tiếp theo. |
| QT-09 | Người đúng lượt thử **Trả lại** với lý do trống, sau đó nhập lý do hợp lệ. Người soạn sửa và gửi lại. | Lý do bắt buộc. Trả lại mở lại quyền sửa cho người soạn. Gửi lại khởi động chuỗi duyệt từ đầu. Lý do hiển thị rõ cho người có quyền. |
| QT-10 | Đổi chuỗi duyệt khi có hồ sơ Chờ duyệt và lặp với bước giữa không có người phù hợp. Kiểm người cũ/người mới. | Áp cấu hình mới vào hồ sơ đang chờ. Bước thiếu ứng viên được xử lý theo cấu hình, không cấp quyền cho sai người. Hàng chờ và thao tác nhất quán. |
| QT-11 | Giữ hàng chờ trong tab người duyệt, dùng tài khoản khác gửi rồi duyệt bước trung gian. Đợi cơ chế làm mới của trang. | Hồ sơ xuất hiện và biến mất đúng lượt trong hàng chờ. Dòng hồ sơ hoặc thông báo mở đúng đối tượng, năm và lớp. |
| QT-12 | Đối chiếu lịch sử ở người soạn/người duyệt và người chỉ xem. Tạo các sự kiện gửi, duyệt, trả lại, ban hành, gia hạn. | Vai trò được xem lịch sử thấy đúng thứ tự, người thực hiện, thời gian và lý do. Người chỉ xem không thấy ghi chú nội bộ. Lịch sử không coi thao tác duyệt là ký điện tử. |
| QT-13 | Thử gửi bản thiếu mục ở các luồng và sửa mục báo lỗi. Tải lại sau lần gửi thất bại. | Lỗi nêu đúng chỗ cần sửa, dữ liệu đã lưu và trạng thái không mất. Lỗi/rà soát đỏ, thông tin hoặc kết quả thành công dùng màu theo EDU-99. |

## 3. Kế hoạch năm học và nguồn chương trình

| Mã | Thao tác | Kết quả cần thấy |
| --- | --- | --- |
| NH-01 | PHT-CM lập bản năm cho nhóm A, nhập tên riêng và lưu phần chưa hoàn chỉnh. Thử lập thêm bản cùng năm/nhóm và bản khác nhóm hoặc khác năm. | Nháp được lưu, tên hồ sơ độc lập tên năm học. Không tạo thêm chuỗi trùng năm/nhóm. Bản nhóm/năm khác tách riêng. |
| NH-02 | Mở chi tiết rồi sửa. Kiểm phần **Dự kiến chủ đề / sự kiện năm học** và bảng mục tiêu. Đối chiếu với kế hoạch tổ. | Kế hoạch năm hiển thị đúng khu vực và các cột mục tiêu, nội dung, nhóm kết quả, STT ở phần mục tiêu. Ô phân bổ dấu tích theo chủ đề nằm ở kế hoạch tổ. |
| NH-03 | Tạo cây lĩnh vực → lĩnh vực con → kết quả mong đợi → MT → nội dung, thêm và kéo đổi thứ tự. Thử kéo bằng tay nắm hoặc bàn phím nếu có. | Cây không bị dồn sai cha. Số thứ tự tự sinh theo thứ tự, thay đổi bền sau tải lại. Thao tác thu gọn không xóa dữ liệu. |
| NH-04 | Nhập nhãn STT tùy chọn, kéo điền tiếp, lưu/tải lại/tạo phiên bản. Xóa nhãn tùy chọn. Thử chạm và vượt giới hạn 100 ký tự. | Nhãn và số MT nội bộ không bị đồng nhất. Nhãn hợp lệ theo bản và phiên bản mới, xóa về nhãn mặc định. Giá trị quá giới hạn được xử lý theo ràng buộc. |
| NH-05 | Thử trùng lĩnh vực con, nhóm kết quả, MT trong cùng cha và ở cha khác. Dùng khác hoa/thường, khoảng trắng thừa, có/không dấu tiếng Việt. | Phát hiện trùng theo đúng phạm vi và cách chuẩn hóa. Không đánh đồng hai chữ khác dấu. Dòng lỗi chỉ đúng mục bị ảnh hưởng. |
| NH-06 | Xóa lĩnh vực con có tên với **Chỉ bỏ lĩnh vực con, giữ mục tiêu**, lặp với **Xóa cả nhánh** và **Hủy**. Thử với lĩnh vực con chưa có tên. | Nhánh giữ/chuyển cha hoặc bị xóa theo lựa chọn, các nhánh khác không xê dịch sai. Hủy không đổi. Chưa lưu thì tải lại vẫn dùng bản cũ. |
| NH-07 | Dùng **Lấy mục tiêu của Bộ**. Đổi cha trong bộ lọc, chọn từng MT, chọn tất cả, lấy kèm lĩnh vực con và thử bỏ chọn lĩnh vực con. Lấy trùng lần hai. | Chỉ lấy mục đã chọn, bỏ trùng, đặt đúng tầng. Thay bộ lọc không làm mất các mục đã áp dụng. Nguồn Bộ giữ nguyên. Hồ sơ đích cập nhật khi bấm Lưu. |
| NH-08 | Dùng **Lấy mục tiêu từ kế hoạch có sẵn** với nguồn cùng tuổi, khác tuổi, khác năm bằng PHT và TT. Chọn từng mục, tất cả, rồi hủy một lần. | PHT và TT xem nguồn đúng quyền. Chỉ chép mục tiêu/nội dung, giữ lịch, chủ đề, đợt nghỉ và dấu tích của đích. Hủy không áp dụng. |
| NH-09 | Dùng **Lấy chủ đề/đợt nghỉ từ kế hoạch có sẵn**. Chọn một phần và toàn bộ, lấy nguồn khác năm, có tên/viết tắt trùng. | Thêm phần hợp lệ, bỏ trùng, dời ngày đúng số năm, giữ dữ liệu đích. Chủ đề ngoài lịch hợp lệ được báo để sửa. |
| NH-10 | Thêm hai chủ đề có viết tắt giống nhau sau khi chuẩn hóa. Lưu, sửa thành khác rồi lưu lại. | Chặn lưu khi trùng; chỉ đúng ô lỗi. Sau khi sửa, lưu thành công và tải lại đúng dữ liệu. |
| NH-11 | Thử ba biến thể ngày: kết thúc trước bắt đầu, vượt năm học, sai Thứ Hai/Thứ Sáu. Thử chủ đề chồng nhau và nghỉ trọn tuần, nghỉ lẻ. | Bước gửi/ban hành chặn lịch sai. Tuần nghỉ trọn không đánh số hoặc sinh nhánh. Tuần nghỉ lẻ vẫn là tuần học và ngày nghỉ hiện đúng. |
| NH-12 | Thử 8 rồi 9 chủ đề hợp lệ, chủ đề thiếu ngày, MT không có nội dung, thiếu chuỗi kết quả–STT–MT–nội dung và lĩnh vực có dòng ngoài cây. | Ca thiếu không gửi được và chỉ rõ phần cần sửa. Đủ điều kiện mới vào Chờ duyệt. Nháp vẫn có thể lưu dở theo quy tắc của từng lỗi. |
| NH-13 | Tạo mẫu nhánh chỉ có tên, rồi mẫu có ngày hợp lệ. Thử nhánh sai Thứ Hai/Thứ Sáu, vượt chủ đề cha, chồng lấn, hoặc vượt giới hạn tuần. | Mẫu chỉ tên xử lý theo quy tắc mẫu. Mẫu có lịch sai bị chặn tại bước kiểm. Nhánh nhiều tuần hợp lệ giữ đúng các tuần học. |
| NH-14 | Nhập từng định dạng hợp lệ đã chuẩn bị. Xem trước số dòng, cây, chủ đề, sự kiện, đợt nghỉ và nhóm tuổi. Đóng mà không áp dụng. | Xem trước đọc đúng cấu trúc và dữ liệu nhận diện. Đóng không sửa bản đang soạn hoặc bản đã lưu. |
| NH-15 | Nhập tệp chỉ có một phần, lần lượt chọn **Thay toàn bộ** và **Chỉ thay phần có trong file** trên hai bản thử tương đương. Đổi chế độ trước xác nhận. | Xem trước cập nhật phần thay/giữ/xóa. Áp dụng đúng chế độ. Tên/nhóm bị khóa, trạng thái, lịch sử, hồ sơ và năm đích không bị đổi sai. Tải lại trước Lưu vẫn là bản cũ. |
| NH-16 | Nhập tệp sai tuổi, tệp quá giới hạn, định dạng sai, lịch sai hoặc nguồn khác năm. Thử nhóm tuổi không nhận diện được với nguồn hợp lệ còn lại. | Tệp sai được chặn hoặc báo đúng chỗ cần xử lý. Nguồn khác năm dời lịch theo năm đích. Hủy/lỗi không xóa phần đang có. |
| NH-17 | PHT thử xóa bản Nháp đầu tiên, hủy hộp xác nhận rồi xác nhận trên bản thử. Thử lại với PHT-DD, bản Chờ duyệt và bản ban hành. | Chỉ đúng người có quyền xóa Nháp. Hủy giữ bản. Xóa hợp lệ bỏ hồ sơ khỏi danh sách. Các trạng thái/quyền còn lại không xóa được. |

## 4. Kế hoạch tổ và rà soát nguồn năm học

| Mã | Thao tác | Kết quả cần thấy |
| --- | --- | --- |
| TO-01 | Kiểm danh sách tổ nhóm A trước và sau khi HT ban hành bản năm đầu. Thử gửi lại Ban hành hoặc tải lại nhiều lần. | Trước đó không có nút lập tổ thủ công. Sau ban hành có đúng một bản tổ Nháp cùng năm/tuổi, giao đúng tổ trưởng và trỏ đúng bản nguồn. Không tạo trùng. |
| TO-02 | TT mở nút nguồn, đối chiếu tên riêng, loại hồ sơ, nhóm tuổi, chủ đề, mẫu nhánh và cây MT. Mở lớp A1/A2 trước khi tổ ban hành. | Bản tổ trỏ đúng bản năm đã ban hành. Tên/giao diện phân biệt năm và tổ. Lớp chưa lấy bản tổ Nháp hoặc lấy trực tiếp bản năm. |
| TO-03 | Tích chủ đề cho một dòng trong MT có nhiều nội dung. Tích thêm một chủ đề cho cùng dòng rồi bỏ một dấu. Thử tích dòng chỉ khoảng trắng. | Chỉ đúng dòng và chủ đề được tích/bỏ, các nội dung anh em giữ nguyên. Dòng rỗng không nhận dấu mới; dấu cũ có thể bỏ nếu có dữ liệu cũ. |
| TO-04 | Lưu Nháp với một MT chưa có nội dung được tích. Gửi thử, rồi thêm đúng một dấu hợp lệ cho MT đó và gửi lại. | Lưu Nháp được. Gửi thiếu bị chặn và chỉ ra MT. Mỗi MT cần ít nhất một dòng đã tích hợp lệ, các dòng khác có thể để trống dấu. |
| TO-05 | Kiểm khả năng thêm/sửa nội dung riêng và kế thừa cây trong bản tổ. Thử sửa mục tiêu, tiêu đề chủ đề lớn hay nhập tệp thay cây. | Không ghi ngược bản năm nguồn hoặc tổ khác. Mục tiêu/cây nguồn không sửa theo cách dành cho kế hoạch năm. Quyền nội dung riêng dùng ca xác nhận EDU-65/67 ở cuối file. |
| TO-06 | Tạo bản năm thay thế nhưng chưa ban hành, rồi mới ban hành. Lặp trên tổ đang Nháp, Chờ duyệt và Đã ban hành. | Chưa ban hành năm thì tổ chưa đổi. Khi ban hành, Nháp nhận nguồn mới, Chờ duyệt trở về Nháp. Tổ đã ban hành giữ bản cũ cho lớp và có bản cập nhật Nháp. Phần hợp lệ mà tổ đã nhập còn nguyên. |
| TO-07 | Đổi câu MT1 ở nguồn năm. Kiểm ND1 chỉ gắn chủ đề đã kết thúc, ND2 còn chủ đề hiệu lực, ND3 chưa có dấu. Lặp đổi riêng chữ của một nội dung. | ND1 không đỏ theo ngoại lệ chủ đề đã kết thúc. ND2 và ND3 cần rà soát khi đổi câu MT. Đổi riêng một nội dung đánh dấu đúng dòng chịu ảnh hưởng. Nền vùng rà soát đỏ nhạt và ô đã tích vẫn xanh. |
| TO-08 | Nguồn mới thêm một nội dung, xóa một nội dung đang dùng, chuyển một nội dung sang MT khác, đổi hoặc xóa chủ đề còn hiệu lực. | Nội dung mới có chỉ dấu để phân bổ, không tự bắt rà soát đỏ hàng loạt. Mục đổi/xóa hoặc liên kết bị ảnh hưởng được nêu đúng dòng/cột và có nhãn chữ. |
| TO-09 | Đổi nguồn nhưng chỉ sửa STT của mục tiêu. Kiểm ngày kết thúc chủ đề là hôm qua, hôm nay và ngày mai trên các dòng khác nhau. | Đổi số thứ tự đơn thuần không tạo rà soát nội dung. Chủ đề kết thúc trước hôm nay được miễn; ngày kết thúc là hôm nay vẫn nằm trong phạm vi rà soát. |
| TO-10 | Trong tổ có dòng đỏ, bấm **✓ Giữ dấu tích hiện tại**. Trước đó sửa riêng tên hoặc tick một dòng không đỏ nhưng chưa lưu. Tải lại từ cửa sổ khác. | Chỉ ghi ngay thao tác rà soát, dấu cũ giữ nguyên. Các chỉnh sửa khác chờ Lưu. Dòng đỏ biến mất sau khi hệ thống xác nhận liên kết hợp lệ. |
| TO-11 | Tick/bỏ tick trên dòng đỏ hoặc trong cột chủ đề được đánh dấu. Lặp ở dòng và cột đều không đỏ. Thử một liên kết còn sai. | Chỉ ô ở vùng rà soát lưu ngay, mục hợp lệ hết đỏ. Ô ngoài vùng chờ Lưu. Liên kết sai hoặc mục chưa rà soát vẫn hiện cảnh báo và còn chặn gửi. |
| TO-12 | Mở bản tổ cần rà soát ở chế độ xem rồi Chỉnh sửa. Kiểm thông báo nguồn mới; rà soát hết và mở lại. | Khi cần xử lý có thông báo cố định nêu bản năm mới và dòng tô đỏ. Chế độ xem không cho thao tác ✓. Khi hết mục cần rà soát, cảnh báo đỏ không còn. |
| TO-13 | Ban hành nguồn năm mới khi tổ có bản điều chỉnh tự tạo đang mở. Trước và sau đổi nguồn thử Xóa. Lặp với bản điều chỉnh do hệ thống mở. | Tự tạo còn Nháp/Trả lại và chưa nhận nguồn thay thế thì người tạo có thể xóa. Chính bản tự tạo đang mở nhận đúng nguồn mới rồi khóa xóa. Bản hệ thống mở không ai xóa. |
| TO-14 | Nguồn năm thay thế ban hành khi tổ đã quá hạn. Dùng TT và HT xem bản mới, rồi HT mở hạn và TT xử lý. | Bản cập nhật tổ vẫn được tạo và báo Quá hạn. Chỉ mở hạn đúng quyền mới cho làm tiếp theo trạng thái. Lớp vẫn dùng bản tổ cũ tới khi bản mới ban hành. |
| TO-15 | Sau khi bản tổ mới ban hành, mở danh sách lớp, bản trước và bản hiện hành. Kiểm thao tác lấy dấu tích kế hoạch tổ năm trước. | Nguồn hiện hành chuyển sang đúng bản mới, hồ sơ trước xem theo quyền và phiên bản. Không còn thao tác lấy tick năm trước. |
| TO-16 | TT-A và HT mở bản Nháp đầu tiên của tổ. Lặp lại sau khi bản Chờ duyệt và sau ban hành. | Không có quyền xóa bản đầu ở các trạng thái này. Mở đường dẫn trực tiếp vẫn tuân quyền xem, bản không biến mất khỏi chuỗi kế hoạch. |

## 5. Dự kiến chủ đề – chủ đề nhánh

| Mã | Thao tác | Kết quả cần thấy |
| --- | --- | --- |
| CN-01 | GV1 mở **Dự kiến chủ đề – chủ đề nhánh** trước và sau khi tổ ban hành. So lớp A1 và A2. | Sau ban hành thấy lịch chủ đề của tổ đúng năm/tuổi. Nhánh riêng của một lớp không sửa hoặc hiện nhầm sang lớp kia. |
| CN-02 | GV1 lấy mẫu nhánh, sửa tên/lịch bản lớp, thêm nhánh một tuần và nhiều tuần, ghi chú. Kiểm kế hoạch năm, tổ và lớp A2. | Chỉ dữ liệu nhánh của lớp A1 đổi. Chủ đề lớn và mẫu nguồn không bị sửa. Lịch hiển thị tuần đúng thứ tự và ngày. |
| CN-03 | Thử nhánh ngoài khoảng chủ đề, trùng lịch, vượt thời lượng, ngày bắt đầu/kết thúc sai và để sót tuần học. | Ca sai hiện lỗi, dữ liệu đang nhập vẫn còn để sửa. Tuần nghỉ toàn bộ không bắt đặt tên nhánh, tuần nghỉ lẻ vẫn tính. |
| CN-04 | Tải tệp mẫu, nhập từng kiểu file được hỗ trợ với tên chủ đề khớp, không khớp, nhiều hơn hoặc ít hơn số tuần. Thử xác nhận thay tên cũ và Hủy. | Xem trước chỉ rõ mục khớp, thừa, thiếu. Lấy tên vào lịch hệ thống, bỏ lịch/số tuần/đợt nghỉ trong tệp. Tuần không ghép giữ dữ liệu trước. Áp dụng chỉ thành bản lưu sau Lưu. |
| CN-05 | GV2, TT-A, PHT-DD, HT và GV-B mở lịch A1 trước ngày ban hành, khi Chờ duyệt và sau khi thay đổi. | Người có phạm vi lớp xem được lịch hiện tại ở mọi trạng thái theo EDU-111. Thao tác sửa đúng quyền. Người ngoài phạm vi lớp không xem được. |
| CN-06 | Đưa gói học kỳ vào Chờ duyệt, thử thêm/sửa/xóa nhánh bất kỳ chủ đề nào trong kỳ. Sau khi gói ban hành, thử trên chủ đề có hồ sơ ngày Nháp và Chờ duyệt/Đã ban hành. | Khi gói Chờ duyệt khóa mọi nhánh của kỳ. Khi gói đã ban hành, chủ đề Nháp/Trả lại/chưa có hồ sơ ngày có thể sửa nhánh theo quyền. Chủ đề có hồ sơ ngày Chờ duyệt hoặc đã ban hành khóa các thao tác nhánh. |
| CN-07 | Trong chủ đề có thể sửa, xóa nhánh chứa một tuần có giáo án ngày Nháp. So bản gói đã ban hành và bản in. Thêm lại nhánh đó. | Tuần xóa khỏi luồng giáo án ngày và nháp ngày của tuần đó bị gỡ theo. Bản gói/tuần đã ban hành và bản in giữ nguyên. Thêm lại thì dùng bản tuần đã ban hành nếu có, nếu chưa thì thấy bảng tuần trống. |
| CN-08 | Sửa ghi chú tuần ở Dự kiến. Mở đúng tuần và tuần không ghi chú ở trang ngày, rồi xuất file tuần/ngày. | Ghi chú đúng tuần chỉ đọc ở trang ngày. Tuần không có ghi chú không hiện nhãn. Nội dung ghi chú không đi vào bản in tuần/ngày. |
| CN-09 | Lưu lịch nhánh hợp lệ và tìm thao tác gửi duyệt trên trang Dự kiến. Mở trang Kế hoạch giáo dục chủ đề để gửi. | Dự kiến là nơi lưu lịch. Gửi duyệt lịch nằm trong gói học kỳ, theo đúng hồ sơ và không tạo yêu cầu duyệt rời cho mỗi nhánh. |
| CN-10 | Đặt tên nhánh trước khi chọn đủ ngày, lưu rồi mở lại. Lặp khi ghép hai tuần vào một nhánh. | Tên áp đúng tuần/nhánh được thao tác. Khi hệ thống điền mốc mặc định, mốc thuộc lịch hợp lệ. Nhánh ghép hiển thị đúng từng tuần học. |

## 6. Kế hoạch giáo dục chủ đề và giáo án tuần

| Mã | Thao tác | Kết quả cần thấy |
| --- | --- | --- |
| CT-01 | Từ danh sách chọn dòng lớp/học kỳ. Mở hồ sơ có sẵn, hồ sơ chưa soạn và bản cũ. Thử khi đang ở vai trò chỉ xem. | Vào đúng chủ đề đầu của học kỳ và mặc định ở chế độ xem. Hiện **Soạn** hoặc **Chỉnh sửa** theo quyền và dữ liệu. Bản cũ giữ đúng phiên bản. |
| CT-02 | Mở một học kỳ nhiều chủ đề. Chọn chủ đề khác trên hàng **Chuyển chủ đề**, rồi đổi kỳ từ danh sách. Thu hẹp cửa sổ để thử ô **Chọn chủ đề**. | Chủ đề hiện tại nổi bật, tên/trạng thái trên một dòng, đúng phạm vi học kỳ. Chọn mở đúng chủ đề, không nhầm với tab nhánh/tuần. Màn hẹp có ô chọn điều khiển được bằng bàn phím. |
| CT-03 | Từ chủ đề mở mỗi tab nhánh, nhánh nhiều tuần và tab **Bảng phủ MT**. Chuyển khi đang sửa chưa lưu, rồi dùng nút Quay lại của trình duyệt. | Mở đúng nhánh/tuần và giữ ngữ cảnh chủ đề. Hộp xác nhận xuất hiện khi cần. Trở lại đúng trang, nhánh, tuần hoặc phiên bản theo lịch sử. |
| CT-04 | So MT1 và các dòng nội dung ở bản tổ với kế hoạch T1. Dùng **Tùy chọn mục tiêu** thêm/bỏ một mục rồi khôi phục mặc định. | Mặc định chỉ lấy các dòng đã tick cho T1. Mục tiêu nguồn chỉ đọc. Tùy chọn chỉ áp cho chủ đề/lớp đang soạn, không đổi bản tổ và có thể hoàn tác về mặc định. |
| CT-05 | Sửa tay nội dung của một dòng trong kế hoạch chủ đề, lưu rồi so với kế hoạch tổ và lớp A2. Mở bản đã ban hành cũ. | Sửa ở hồ sơ chủ đề đang soạn và giữ đúng sau tải lại. Nguồn tổ, lớp khác và bản ban hành cũ giữ nguyên. |
| CT-06 | Tạo thẻ thủ công gồm loại giờ, tên, một MT, rồi thử thẻ nhiều MT và gắn một số dòng nội dung. Sửa tên, gỡ MT và xóa thẻ có xác nhận. | Một thẻ xuất hiện ở mọi MT được gắn. Sửa/xóa phản ánh ở mọi chỗ dùng của chính thẻ đó. Thử tên trống/quá giới hạn, thiếu loại giờ hoặc MT không hợp lệ thì có lỗi phù hợp. |
| CT-07 | Mở dữ liệu cũ có dòng `Loại giờ: tên` và dòng chưa nhận diện loại giờ. Lưu lại trên hồ sơ thử. | Nội dung cũ còn đọc được, gắn đúng MT gốc. Dòng chưa nhận diện có cảnh báo, không bị mất hoặc tự gắn sai loại. |
| CT-08 | Mở tuần khi chưa đặt tên nhánh, khi chưa có kế hoạch chủ đề đã lưu, rồi sau khi bổ sung cả hai. | Nếu thiếu điều kiện soạn tuần, màn hình chỉ rõ bước còn thiếu. Khi đủ điều kiện mở đúng tuần và bố cục liên quan. |
| CT-09 | Trong bảng tuần, chọn thẻ đúng loại giờ và thẻ ở nhóm Khác. Xếp lại cùng một thẻ vào hai ngày, nhập tay một hoạt động và thử **Gán mục tiêu**. | Thẻ phù hợp dễ chọn, một thẻ có thể xếp nhiều lần. Hoạt động gõ tay chưa có MT được cảnh báo nhưng lưu được. Gán MT làm lượt đó xuất hiện đúng ở bảng phủ. |
| CT-10 | Thử ô gộp cả tuần, dòng Hoạt động góc lấy từ bảng góc và ngày nghỉ. Thêm nhiều góc, đổi thứ tự, xóa một góc thử. | Lượt dạy của ô gộp và góc được tính đúng các ngày học. Ngày nghỉ không được tính. Dòng góc trong bảng tuần phản ánh bảng chi tiết và giữ dữ liệu đúng sau lưu. |
| CT-11 | Mở **Bảng phủ MT**. Kiểm một MT chưa có hoạt động, một MT chưa dạy và một MT đã dạy nhiều lần. Lọc mục chưa dạy và bấm ô có tuần. | Có phân biệt các trạng thái và số lượt. Bấm ô mở đúng tuần/vị trí. Hoạt động gõ tay chưa gắn MT không tính đã dạy. |
| CT-12 | Mở hồ sơ mới và hồ sơ đang soạn thiếu nhiều mục. Kiểm thanh thao tác trước khi gửi, sau đó bấm **Gửi duyệt học kỳ** và thử bổ sung dần. | Bảng Tiến độ ẩn ban đầu. Nút gửi ở đầu trang theo quyền. Bấm gửi thiếu thì bảng hiện và chỉ chủ đề/tuần/nhánh cần bổ sung. Số thiếu thay đổi sau khi bổ sung hợp lệ, bảng ẩn khi đã đủ. |
| CT-13 | Trên cùng kỳ, lần lượt bỏ tên nhánh một tuần, bỏ cả kế hoạch một chủ đề hoặc bỏ kế hoạch một tuần học. Bấm gửi từng ca riêng. | Mỗi ca thiếu hiện đúng mục và có lối đến tuần/chủ đề liên quan. Tuần nghỉ trọn không bị tính thiếu. Trạng thái sau gửi lỗi vẫn là bản đang soạn. |
| CT-14 | Gửi HK1 đầy đủ tài liệu nhưng có MT chưa dạy. Lặp HK cuối với MT của năm chưa được dạy. | HK1 cảnh báo MT chưa dạy theo EDU-80. HK cuối bị chặn nếu còn MT năm chưa dạy, báo đúng MT. Gán thẻ thực sự vào ngày học để kiểm lại. |
| CT-15 | Ban hành gói học kỳ rồi mở từng kế hoạch chủ đề, kế hoạch tuần và lịch nhánh. Dùng GV2 và PHT-DD để xem. | Tất cả phần thuộc kỳ phát hành theo gói. Người có quyền xem thấy bản hiệu lực và lịch đã ban hành. Trang tuần theo kỳ ở chế độ chỉ đọc sau ban hành. |
| CT-16 | Từ kế hoạch tuần thuộc trang chủ đề và tab **Kế hoạch tuần** ở trang ngày, cuộn qua hàng `Tên hoạt động · Thứ 2–Thứ 6`. Lặp với chế độ xem/sửa ở màn đủ rộng. | Hàng tiêu đề bảng tuần bám sát mép dưới thanh thao tác của trang, không bị đè và rời đi khi hết bảng. |
| CT-17 | Cuộn qua bảng bốn cột của kế hoạch chủ đề. Thử trình duyệt rộng 1440 px, 1024 px và màn hẹp. | Trên độ rộng áp dụng, tiêu đề bám bên dưới thanh thao tác và rời khi hết bảng. Màn hẹp vẫn điều hướng và cuộn bảng được, không làm cuộn ngang toàn trang. |

## 7. Kế hoạch giáo dục ngày và giáo án ngày

| Mã | Thao tác | Kết quả cần thấy |
| --- | --- | --- |
| NG-01 | Từ danh sách bấm chủ đề nhiều tuần. Đổi sang tuần thứ 2, xem tuần ngày nghỉ lẻ và thử ô chọn trên màn hẹp. | Vào tuần đầu của chủ đề. Hàng **Chuyển tuần** đánh dấu đúng tuần, chỉ hiện số tuần và trạng thái trên một dòng. Màn hẹp dùng **Chọn tuần**. Không chuyển sang chủ đề khác qua hàng này. |
| NG-02 | Đổi từ tab Kế hoạch tuần sang các ngày, dùng bàn phím chuyển tab và mở lại cùng URL. Thử đổi tuần khi còn nội dung chưa lưu. | Ngày/tuần hiển thị đúng dữ liệu và ngày nghỉ. Nội dung đang nhập giữ khi đổi tab trong cùng hồ sơ. Đổi sang tuần khác hỏi nếu còn nội dung chưa lưu. |
| NG-03 | Khi gói học kỳ chưa ban hành, GV1 soạn và lưu giáo án ngày, rồi thử gửi hồ sơ chủ đề. Ban hành gói học kỳ và thử lại. | Có thể soạn/lưu nháp ngày theo điều kiện hiện hành. Khi gói chưa ban hành chưa gửi được hồ sơ chủ đề. Sau ban hành gói, hồ sơ gửi được nếu đủ các điều kiện còn lại. |
| NG-04 | Mở giáo án ngày có kế hoạch tuần chứa hoạt động. Kiểm bốn mục Học, Ngoài trời, Góc, Chiều và mục tiêu của từng hoạt động. | Hiện đúng bốn mục và dữ liệu từ tuần. Mục đích, yêu cầu điền từ MT khi ô cần điền còn trống. Mã MT chỉ đọc. Mục góc lấy đúng dữ liệu bảng góc. |
| NG-05 | Sửa tay câu đã điền, sau đó đổi thẻ/MT ở tuần và mở lại ngày. | Mã MT cập nhật theo lịch và thẻ hiệu lực; câu đã biên soạn không bị tự ghi đè. Khi tuần đổi, cảnh báo nêu đúng phần bị ảnh hưởng theo trạng thái. |
| NG-06 | Thêm, sửa, xóa bước tiến hành, kéo đổi thứ tự. Tắt một phần a/b/c rồi thêm lại. Lặp sau tải lại. | Dữ liệu từng mục hoạt động tách riêng. Thứ tự và phần đã thêm/xóa giữ đúng sau Lưu. Mở lại không tự dựng lại một phần đã xóa trái với lựa chọn trước. |
| NG-07 | Dùng **Lấy từ kế hoạch tuần** và **Dùng lại bài đã soạn** trên hai ngày thử đã có một phần chữ. Hủy, rồi thực hiện lấy và Lưu. | Hủy không đổi. Lấy đúng nguồn/giờ/mục, giữ phần đã nhập theo luồng của công cụ. Kết quả chỉ thành dữ liệu của ngày đích sau Lưu. |
| NG-08 | Trên trang ngày, thử sửa tab kế hoạch tuần theo hồ sơ chủ đề sau khi học kỳ ban hành nhưng trước ngày bắt đầu chủ đề. So bản tuần của học kỳ và người xem. | Phần tuần đang sửa thuộc hồ sơ chủ đề. Bản tuần học kỳ đã ban hành giữ nguyên. Bản dùng cho người xem và đánh giá đổi khi hồ sơ ngày được ban hành. |
| NG-09 | Để trống hoàn toàn một tuần, sau đó lưu tuần đó nhưng để trống một mục của một ngày học. Bấm **Gửi duyệt** sau mỗi thay đổi. | Ban đầu bảng Tiến độ ẩn. Gửi thiếu tuần thì hiện đúng tuần chưa có giáo án. Thiếu mục ngày hiện đúng tuần/ngày/mục, có đường mở để sửa. Ngày nghỉ không bị tính thiếu. |
| NG-10 | Sau khi gửi thiếu ở nhiều tuần, bấm liên kết để chuyển tuần, bổ sung mục thiếu rồi Lưu. Xóa một phần khác trên nháp và thử gửi lần nữa. | Bảng và danh sách mục thiếu của cùng hồ sơ vẫn giúp tìm đúng nơi cần sửa khi đổi tuần. Mục đã bổ sung không còn báo thiếu. Đủ phần thì bảng ẩn, nội dung thiếu mới được lúc gửi lại phát hiện. |
| NG-11 | Trong một mục để toàn tên dòng mẫu hoặc chuỗi chỉ khoảng trắng. Thử bù nội dung thật ở một ô hợp lệ. Lặp cho mỗi mục bắt buộc. | Tên mẫu và khoảng trắng không tính đã soạn. Nội dung thật được tính cho đúng mục. Lỗi có dấu hiệu đỏ ngay mục/phần cần sửa. |
| NG-12 | Soạn đủ ngày nhưng để một MT chủ đề chỉ xuất hiện ở hoạt động gõ tay chưa gắn MT, rồi gán MT và xếp vào ngày học. Lặp ở chủ đề cuối năm. | Lần đầu bị chặn vì chưa phủ đúng MT. Cảnh báo nêu mã MT thiếu. Cuối năm kiểm thêm các MT chưa dạy của năm. |
| NG-13 | Bấm **Kiểm tra** bằng người soạn và người chỉ xem được hồ sơ, đối chiếu từng tiêu chí dữ liệu với lỗi gửi thực tế. | Hiện tiêu chí kiểm được như gói đã ban hành, tên nhánh, đủ tuần, đủ mục, MT, hạn. Các thông báo khớp dữ liệu hiện hành và phạm vi người xem. |
| NG-14 | Gửi đủ các tuần trong một chủ đề, duyệt đủ lượt. Mở một chủ đề khác cùng kỳ và nhật ký của chủ đề vừa duyệt. | Gửi/ban hành theo hồ sơ chủ đề, không tạo lần duyệt riêng từng tuần hoặc ngày. Chủ đề khác không đổi trạng thái. Bản tuần sửa theo hồ sơ chỉ chuyển hiệu lực theo quy định. |
| NG-15 | Cuộn từ **Hoạt động học** đến **Ngoài trời**, **Góc**, **Chiều** ở độ rộng đủ để ghim. Thử cả xem và sửa, đọc tiếp tới Học liệu. | Mỗi tiêu đề bám dưới thanh thao tác của trang trong phạm vi mục. Đến mục kế tiếp, tiêu đề tiếp theo thay vị trí. Sau mục cuối không còn tiêu đề hoạt động che phần Học liệu. |
| NG-16 | Mở giáo án ngày đã ban hành, thử chỉnh phần nội dung/bước, thử tìm ô điều chỉnh hoặc khu chấm trẻ trực tiếp. | Nội dung đã ban hành chỉ đọc theo quyền và hạn. Mẫu ngày hiện hành dùng bốn mục hoạt động. Đánh giá từng trẻ thực hiện ở màn Đánh giá hằng ngày. |

## 8. Phiên bản, thời hạn và thông báo

| Mã | Thao tác | Kết quả cần thấy |
| --- | --- | --- |
| PH-01 | Trước hạn, ở bản hiện hành đã ban hành của từng loại, bấm **Tạo phiên bản điều chỉnh**. Thử tạo lần hai khi đã có bản dở, rồi thử từ bản cũ đã thay thế. | Mỗi chuỗi chỉ có một bản điều chỉnh đang mở. Nội dung chép từ bản ban hành hiện hành. Không tạo trùng hoặc điều chỉnh từ phiên bản đã thay thế. |
| PH-02 | Trong bản điều chỉnh đổi một mục và Lưu. Dùng người chỉ xem mở bản hiệu lực trước và sau khi bản điều chỉnh ban hành. | Trước khi ban hành mới, người dùng đúng phạm vi vẫn xem bản ban hành cũ. Sau ban hành mới, bản mới có hiệu lực, bản cũ vẫn xem lại được theo quyền, nội dung bản cũ bất biến. |
| PH-03 | Đổi ô **Phiên bản** (Tất cả / Hiện hành / Bản cũ) ở danh sách hồ sơ lớp. Mở từng liên kết **Lần n** và tải bản xuất. | Mặc định Hiện hành. Chọn Bản cũ hoặc Tất cả thì thấy bản cũ đúng lớp/nguồn. Mỗi liên kết mở đúng lần ban hành tương ứng. |
| PH-04 | Người tự tạo thử **Xóa phiên bản điều chỉnh** ở Nháp và Trả lại. Thử bằng người không tạo, người cấp cao hơn, Chờ duyệt và Đã ban hành. Lặp bốn loại hồ sơ. | Chỉ người tạo xóa được ở trạng thái cho phép. Xóa bỏ thay đổi của bản điều chỉnh, giữ bản đã ban hành trước đó. Bản tổ nhận nguồn thay thế hoặc tự mở tuân ca TO-13. |
| PH-05 | Trong phiên bản điều chỉnh của học kỳ/hồ sơ ngày, sửa bản hiện có và thêm bản con mới. Hủy xóa rồi xác nhận xóa phiên bản. | Hủy giữ mọi thứ. Xác nhận khôi phục nội dung/trạng thái bản ban hành gần nhất, bỏ tài liệu con lập thêm trong đợt. Trạng thái riêng của lịch nhánh và học liệu theo quy định, không tự làm mất. |
| PH-06 | Tạo phiên bản mới của học kỳ, sửa đúng một tuần có giáo án ngày đã ban hành rồi ban hành. Lặp chỉ đổi trường không liên quan đến lịch tuần. | Chỉ giáo án ngày của tuần có thay đổi liên quan và hồ sơ chứa tuần đó về Nháp để gửi lại. Tuần khác giữ hiệu lực. Có lịch sử và báo người soạn. |
| PH-07 | Với từng loại hồ sơ, kiểm hạn gốc lấy từ ngày bắt đầu năm học, học kỳ hoặc chủ đề. Đặt đồng hồ trước một ngày, đúng ngày hạn và sau hạn. | Hạn hiển thị đúng mốc của loại hồ sơ. Từ ngày hạn, bản chưa ban hành hiện Quá hạn và khóa thao tác tương ứng. |
| PH-08 | Tới hạn với Nháp/Trả lại rồi Chờ duyệt. Thử Gửi duyệt, Duyệt, Ban hành và Trả lại với người đúng lượt và HT. | Đúng hạn trở đi khóa gửi và khóa xử lý duyệt kể cả HT. Không tự cộng ngày duyệt hoặc ngày gửi lại. Người có quyền vẫn xem được. |
| PH-09 | HT mở **Kế hoạch quá hạn**, lọc loại, nhóm tuổi/lớp và học kỳ nếu có. Dùng nút **Xem** của một dòng. Thử người ngoài vai trò HT. | Danh sách/phạm vi đúng, chi tiết mở ở chế độ chỉ đọc. HT có **Mở hạn** nếu hồ sơ cho phép. Người khác không mở hạn được. |
| PH-10 | Thử mở hạn lý do rỗng, ngày quá khứ, hôm nay, ngày tương lai. Lặp mở nhiều hồ sơ cùng lúc và mở từ chi tiết. | Chỉ lý do hợp lệ và ngày sau hôm nay được chấp nhận. Cách tính hạn và kiểm quyền giống nhau ở danh sách/chi tiết. Mở hàng loạt chỉ áp dụng đúng dòng đủ điều kiện. |
| PH-11 | Sau gia hạn, người soạn gửi hoặc người đúng lượt xử lý. Thử người sai lượt. Tới hạn mới, thử mở hạn lại lần hai. | Một hạn hiệu lực chung cho gửi và duyệt. Mở hạn không cấp quyền duyệt. Hết hạn mới khóa lại, có thể mở tiếp và lưu lịch sử từng lần. |
| PH-12 | Sau mốc bắt đầu, thử tạo phiên bản hoặc sửa bản đã ban hành. Lặp với bản chưa ban hành quá hạn. | Bản đã ban hành khóa cứng. Điều kiện mở hạn dành cho bản chưa ban hành đủ quyền. Ban hành sau khi đã mở hạn vẫn hiển thị **Đã ban hành**. |
| PH-13 | Chọn năm thiếu cấu hình học kỳ và lớp mở giữa năm. Mở hồ sơ gốc, đối chiếu ngày bắt đầu và tính quá hạn. | Năm thiếu mốc học kỳ được báo theo cấu hình, không bịa ngày. Lớp mở giữa năm vẫn tính theo hạn hiệu lực hiện hành. |
| PH-14 | Tạo lần lượt gửi, duyệt trung gian, ban hành, trả lại, mở hạn và đổi nguồn có thông báo. Kiểm chuông và hộp thư của người nhận đúng và sai. | Tin đến đúng người liên quan và mở đúng hồ sơ. Lý do, loại sự kiện và phạm vi đúng. Người ngoài phạm vi không nhận thông tin hồ sơ. Kiểm email khi môi trường có gửi thư. |
| PH-15 | Với mốc trước hạn 8 ngày, 7 ngày, 1 ngày và đúng hạn, chạy/đợi lịch gửi nhắc. Thử hồ sơ chưa gửi rồi Chờ duyệt. | Từ 7 ngày tới trước hạn, đúng người soạn hoặc người đang tới lượt nhận nhắc theo lịch. Năm/tổ chưa gửi nhắc người tạo theo EDU-109. Quá hạn có thông báo tổng hợp cho HT. Kiểm không gửi trùng trong cùng kỳ chạy. |

## 9. Học liệu cá nhân, xuất file và trình chiếu

| Mã | Thao tác | Kết quả cần thấy |
| --- | --- | --- |
| HL-01 | Dùng GV1, GV2, TT-A, PHT và HT mở Kho học liệu. Thử tìm nút thêm thẳng từ Kho và kho lớp/trường. | Mỗi giáo viên/tổ trưởng chỉ thấy kho cá nhân được cấp. Kho không có luồng kho lớp/trường, chia sẻ, duyệt hoặc thêm thẳng từ trang Kho. |
| HL-02 | Trong giáo án ngày có quyền sửa, thêm tệp ảnh/PDF vào một mục, đặt tên, rồi mở Kho. Lặp thao tác trên kế hoạch chủ đề và tuần. | Học liệu vào kho người thêm và xuất hiện đúng mục của giáo án ngày. Luồng gắn học liệu chỉ nằm ở giáo án ngày. |
| HL-03 | Thử YouTube `watch`, `youtu.be`, `shorts`, `embed`, `live`, Drive/Docs HTTPS. Dán URL sai kiểu, HTTP hoặc tên miền khác, rồi dán lại cùng video ở dạng khác. | Link hợp lệ mở được theo dạng hỗ trợ. Link sai có lỗi rõ. Cách viết khác của cùng video dùng lại học liệu cũ khi trùng nguồn. |
| HL-04 | Gắn một học liệu vào hai mục hoặc hai ngày. Thử gắn trùng trong cùng mục, thêm mục thứ 20 rồi 21 và kéo đổi thứ tự. | Có thể dùng lại qua nhiều mục. Một mục không gắn trùng, tối đa 20. Thứ tự lưu đúng khi mở lại và khi trình chiếu. |
| HL-05 | Thử tìm, lọc nhóm tuổi, chủ đề đã dạy và loại; xem lựa chọn Gợi ý/Tất cả và trạng thái Đã gắn. | Kết quả phù hợp bộ lọc, nhãn giúp nhận biết cùng MT/chủ đề. Học liệu đã gắn không được thêm trùng. Kho trống vẫn có lối thêm trong giáo án. |
| HL-06 | Thêm/gắn vào mục có MT. Tại Kho kiểm nhãn tự động chủ đề+năm và MT, thêm một nhãn tay rồi gỡ khỏi mục. | Nhãn tự gắn đi theo dòng gắn, nhãn tay tồn tại cho tới khi tự xóa. Gỡ khỏi mục không xóa tệp trong kho hoặc ảnh hưởng mục khác. |
| HL-07 | Đổi tên/sửa nhãn học liệu và mở **Nơi đang dùng**. Gắn ở hai nơi. Thử đổi tên và xóa khi giáo án Chờ duyệt hoặc đã ban hành có ngày dạy hôm nay/tương lai. | Nơi dùng hiện đúng lớp–ngày–mục. Khi bị khóa hiện lý do/mốc có thể thao tác theo dữ liệu. Học liệu và mọi dòng gắn vẫn còn. |
| HL-08 | Với học liệu chỉ gắn nháp hoặc ở ngày đã qua, bấm xóa vĩnh viễn, thử Hủy rồi xác nhận. | Có cảnh báo kèm nơi đang dùng. Xác nhận gỡ đúng học liệu ở mọi nơi được phép, giữ trạng thái giáo án. Hủy không đổi. |
| HL-09 | GV2 mở giáo án đã ban hành của GV1. Mở học liệu từ giáo án rồi thử tìm chính học liệu đó trong Kho của GV2. Dùng GV-B thử đường dẫn giáo án. | Người xem được giáo án mở được học liệu đã gắn đúng vào giáo án. Học liệu của GV1 không hiện trong Kho GV2. Người ngoài phạm vi không xem được giáo án. |
| HL-10 | Dùng người soạn mở **Dạy học ngày này** trước và sau ban hành. Đổi mục/slide, mở YouTube, Drive hoặc tệp. Dùng người chỉ xem kiểm nút. | Người soạn chỉ có thao tác trình chiếu khi ngày đã ban hành theo quyền. Thứ tự học liệu đúng mục. YouTube không tự phát nếu luồng xem hiện hành cấm tự phát. |
| XF-01 | Mở **Xuất file** của kế hoạch năm, tổ, chủ đề và ngày. Thử giáo án tuần theo vị trí xuất được hỗ trợ và mở các bản ban hành từ lịch sử. | Mở bản xem trước đúng hồ sơ/phiên bản. Ở chi tiết chủ đề/ngày, nút xuất nằm bên phải theo EDU-90. Bản cũ xuất đúng dữ liệu cũ. |
| XF-02 | Lặp quyền xuất với hồ sơ do GV, TT, PHT và HT tạo. Dùng người tạo, cấp trên, người xem cấp thấp hơn và người ngoài phạm vi. | Người tạo hoặc vai trò đủ quyền, đã xem được hồ sơ mới có thao tác xuất. Mở quyền xem không tự cấp quyền xuất của hồ sơ do cấp cao hơn tạo. |
| XF-03 | Từ xem trước, đổi tên tệp, chức danh/người ký, thử **Xuất Word**, **In / Lưu PDF** và Hủy. Kiểm trang sau khi tải lại. | Bản Word/PDF đúng bố cục và dữ liệu hiển thị. Đổi phần ký/tên chỉ áp bản xuất. Hủy không ghi dữ liệu. Không tạo chữ ký điện tử. |
| XF-04 | Xuất giáo án có học liệu, ghi chú tuần, ngày nghỉ và bảng hoạt động góc. So mốc ngày, nhánh và phạm vi tuần với màn hình. | Bản in theo mẫu và đúng nguồn. Học liệu đính kèm, ghi chú lịch nhánh và ô điều chỉnh đã bỏ không xuất hiện trong mẫu ngày/tuần ở những nơi không áp dụng. |

## 10. Liên kết đánh giá theo mục tiêu và kiểm tra hiển thị

| Mã | Thao tác | Kết quả cần thấy |
| --- | --- | --- |
| DG-01 | Từ ngày dạy có giáo án đã ban hành, mở Đánh giá hằng ngày của lớp A1. Lặp cùng ngày ở lớp B1 và năm khác. | Đúng lớp/ngày/năm. Mục tiêu kỹ năng đến từ hoạt động giáo án hiệu lực, không lẫn lớp khác hoặc bản chưa ban hành. |
| DG-02 | So hai ngày có cùng MT từ các thẻ khác nhau, một giờ gõ tay chưa gắn MT và một ngày nghỉ hoặc chưa ban hành. | Mục tiêu được gộp/hiện theo hoạt động ngày dạy. Hoạt động chưa gắn MT không tạo tiêu chí MT. Ngày không có giáo án hiệu lực không mở chấm kỹ năng theo bản nháp. |
| DG-03 | Sau khi bản tuần điều chỉnh trong hồ sơ ngày ban hành, mở Đánh giá hằng ngày trước/sau mốc hiệu lực. Kiểm kết quả chấm đã ghi trước đó. | Màn sử dụng đúng bộ MT hiệu lực của hồ sơ. Kết quả đánh giá đã ghi không bị tự ghi đè khi mở xem bản khác. |
| DG-04 | Với dữ liệu trẻ giả, thử lớp chưa điểm danh, trẻ vắng, trẻ có mặt. Chấm một mục hợp lệ và tải lại. | Điều kiện chấm theo dữ liệu điểm danh và quyền. Kết quả hợp lệ được lưu đúng trẻ, ngày, mục tiêu. |
| UI-01 | Kiểm ở 1440 px, 1024 px và 390 px. Thu phóng trình duyệt, mở sidebar, đặt tên hồ sơ/chủ đề dài. | Thanh thao tác ưu tiên một hàng hoặc gom vào menu khi thiếu chỗ. Các nút vẫn truy cập được theo quyền. Bảng rộng cuộn trong khung trên màn hẹp, trang không bị tràn ngang. |
| UI-02 | Dùng Tab, Shift+Tab, Enter và Escape trên thanh thao tác, hộp xác nhận, hàng chuyển chủ đề/tuần và lỗi có liên kết. | Có focus rõ. Hộp thoại đóng được theo hành vi hỗ trợ, focus trở lại hợp lý. Khi tab tới ô, đầu trang ghim không che ô cần sửa. |
| UI-03 | Cuộn trang năm/tổ, Dự kiến, chủ đề, tuần và ngày ở màn rộng. Thử cả khi thanh thao tác chuyển kiểu do hẹp. | Tiêu đề bảng/mục ghim theo phạm vi từng màn, sát mép dưới thanh thao tác của trang. Hàng lọc, thẻ tên và tab cuộn theo trang. |
| UI-04 | Giả lập lỗi mạng khi tải hoặc Lưu, sau đó thử lại. So trạng thái rỗng, hết quyền, đang tải và lỗi. | Mỗi trạng thái có phản hồi phù hợp và cho thử lại khi có thể. Lưu lỗi giữ phần đang sửa. Nội dung của lần tải trước không lẫn sang hồ sơ/năm mới. |
| UI-05 | Mở các liên kết kế hoạch chủ đề, tuần/ngày cũ còn lưu ở thông báo hoặc lịch sử. Thử bản hiện hành và bản cũ của một lớp. | Liên kết còn hỗ trợ chuyển tới đúng trang, lớp, năm, tuần và phiên bản. Đường dẫn không cấp thêm quyền ngoài phạm vi người dùng. |

## 11. Ca cần dữ liệu hoặc xác nhận riêng

Các ca dưới đây nên chạy khi môi trường có đúng dữ liệu và phiên bản chức năng. Nếu chưa có, ghi **Chặn** cùng điều kiện còn thiếu.

| Mã | Thao tác | Kết quả đối chiếu |
| --- | --- | --- |
| DK-01 | Theo EDU-65/67, nếu môi trường cho tổ thêm/sửa nội dung riêng, sửa dòng đã kế thừa ở tổ. Ban hành nguồn năm đổi cùng dòng đó. | Giữ nội dung riêng của tổ, không ghi ngược lên năm. Bản tổ báo rà soát khi có xung đột nguồn. Ghi rõ nhánh/môi trường vì hai rule được ghi ở mức PROPOSED. |
| DK-02 | Theo EDU-68/71, dùng một bản thật sự thuộc diện cũ không giới hạn và một bản mất cấu hình không xác định được. Thử lập điều chỉnh và gửi. | Bản cũ có bằng chứng dùng ngoại lệ đã chốt. Bản mất cấu hình phải báo kiểm tra, không âm thầm áp ngoại lệ hoặc đổi cấu hình lịch sử. |
| DK-03 | Dùng hồ sơ lớp đã chuyển đổi từ dữ liệu cũ, có lịch nhánh hoặc lần ban hành trước khi tách gói. Đọc và xuất lại các lần ban hành. | Hồ sơ cũ xem được theo quyền, lịch và nội dung bản chụp giữ nguyên phần đã có. Thiếu dữ liệu lịch sử được ghi lại cụ thể. |
| DK-04 | Nếu môi trường đã triển khai hiển thị cho phụ huynh theo EDU-37, mở lịch hoạt động ngày bằng phụ huynh của hai lớp. | Chỉ thấy hoạt động cho ngày và lớp con được phép xem. Nếu tính năng chưa có trên bản kiểm, ghi Chặn và tách khỏi kết quả luồng Web nội bộ. |

## Đối chiếu nghiệp vụ

| Nhóm ca | Quy tắc đối chiếu chính |
| --- | --- |
| CF, QT | EDU-01–07, EDU-10/11/22, EDU-54/70/73, EDU-89, EDU-93, EDU-98/99, EDU-107–110 |
| NH | EDU-09/23–25/28, EDU-39–43/46/48/51–53, EDU-55/56/58/59/61/63/66/68/69/71 |
| TO | EDU-50/55/57/62/65/67/69/72, EDU-91, EDU-102/104/116 |
| CN | EDU-12–14/39–41/47, EDU-55/56/59, EDU-74/75, EDU-100/102/111 |
| CT, NG | EDU-15–18/74–80/92/96/99/101/112; phần sửa tay của EDU-115 |
| PH, HL, XF | EDU-21/25/26/33/34/36, EDU-73–77/81–90/102/109/112/116 và luồng thông báo PAR-11 |
| DG, UI | EDU-19/78/79, OBS-07, EDU-92/98/99 và **Khung đầu trang chung** |

Khi tài liệu lịch sử mô tả khác, dùng quyết định mới nhất trong bản chuẩn. Nghiệp vụ chuẩn: ke_hoach_giao_duc.md trong thư mục nghiep_vu_chuan cạnh các repo (ngoài Git, chỉ có trên máy được chia sẻ) · [Luồng nghiệp vụ](../../../../CareNest_BE/docs/business/flows/education-plan.md) · [Thẻ module](../../../../CareNest_BE/docs/modules/education-plan.md) · [Kiểm tra khi gửi](../../features/education-plan-submit-validation.md) · [Phiên bản và điều hướng](../../features/education-plan-version-lists.md) · [Mẫu giáo án ngày](../../features/education-day-plan-template.md) · [Kho học liệu](../../features/learning-resource-library.md) · [Đánh giá hằng ngày](../../features/daily-assessment.md)

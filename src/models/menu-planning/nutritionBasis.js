// Văn bản quy định chế độ ăn mầm non đang có hiệu lực (rà Công báo 12/12/2026). Đổi khi Bộ ban hành chương trình mới.
export const NUTRITION_LEGAL_DOCS = [
  {
    code: '01/VBHN-BGDĐT',
    date: '13/04/2021',
    title: 'Chương trình giáo dục mầm non hợp nhất (Thông tư 17/2009, 28/2016, 51/2020)',
    scope: 'Mục C.I.1 "Tổ chức ăn": Phần hai (nhà trẻ), Phần ba (mẫu giáo)',
    url: 'https://luatvietnam.vn/giao-duc/van-ban-hop-nhat-01-vbhn-bgddt-bo-giao-duc-va-dao-tao-150202-d5.html',
  },
  {
    code: 'Thông tư 28/2016/TT-BGDĐT',
    date: '30/12/2016',
    title: 'Sửa đổi Chương trình giáo dục mầm non: năng lượng, tỷ lệ đạm – béo – bột đường, số bữa',
    scope: 'Hiệu lực từ 15/02/2017',
    url: 'https://congbao.chinhphu.vn/van-ban/thong-tu-so-28-2016-tt-bgddt-22213.htm',
  },
  {
    code: 'Quyết định 777/QĐ-BGDĐT',
    date: '14/03/2017',
    title: 'Đính chính Thông tư 28/2016: số liệu khối mẫu giáo',
    scope: '1230–1320 kcal; tại trường 615–726 kcal; đạm 13–20%, bột đường 52–60%; bữa trưa 30–35%, bữa phụ 15–25%',
    url: 'https://congbao.chinhphu.vn/van-ban/quyet-dinh-so-777-qd-bgddt-22491.htm',
  },
];

/** Số liệu trích mục "Tổ chức ăn" để người lập định mức đối chiếu; hệ thống chấm theo khoảng đã lưu của từng bản. */
export const NUTRITION_BASIS_FIGURES = [
  { key: 'school', label: 'Năng lượng tại trường', nursery: '60–70% nhu cầu cả ngày', preschool: '50–55% nhu cầu cả ngày (615–726 kcal)' },
  { key: 'plg', label: 'Đạm / béo / bột đường', nursery: '13–20 / 30–40 / 47–50%', preschool: '13–20 / 25–35 / 52–60%' },
  { key: 'meals', label: 'Năng lượng từng bữa', nursery: 'Trưa 30–35%, chiều 25–30%, phụ 5–10%', preschool: 'Trưa 30–35%, phụ 15–25%' },
];

export const NUTRITION_PILOT_NOTE =
  'Trường thí điểm chương trình mới (Quyết định 388/QĐ-BGDĐT ngày 12/02/2026) vẫn dùng số liệu trên: chương trình thí điểm không đặt định mức dinh dưỡng mới.';

/** Dòng căn cứ dưới tiêu đề từng phần của màn Định mức dinh dưỡng; `null` = trường tự quyết định. */
export const SECTION_BASIS = {
  price: null,
  norms: '01/VBHN-BGDĐT – mục C.I.1 Tổ chức ăn',
  meals: '01/VBHN-BGDĐT – mục C.I.1 Tổ chức ăn',
  structure: '01/VBHN-BGDĐT – khoảng đạm, béo, bột đường',
};

import { IMPORT_COLUMNS } from '@/models/children/childrenConstants';

/**
 * File mẫu tải về: .xlsx dựng từ IMPORT_COLUMNS và các dòng mẫu dưới đây, mọi ô dạng chữ để Excel không đảo
 * ngày/tháng hay bỏ số 0 đầu SĐT/CCCD; có danh sách chọn, ghi chú từng cột và trang Hướng dẫn. Đổi cột ⇒ dựng lại file.
 */
export const CHILD_IMPORT_TEMPLATE_URL = '/templates/tiep-nhan-tre-mau.xlsx';

const commonFields = {
  premature: 'Không',
  gestationWeeks: '39',
  ethnicity: 'Kinh',
  beneficiary: 'Trẻ em dưới 6 tuổi',
  province: 'Hải Phòng',
  ward: 'Phường Thượng Hồng',
  selfHistory: 'Không',
  familyHistory: 'Không',
  tbContact: 'Không',
};

const sampleChildren = [
  {
    fullName: 'Bé Mẫu Minh An',
    dateOfBirth: '15/04/2023',
    gender: 'Nam',
    street: 'Số 1 đường mẫu',
    guardianName: 'Trần Minh Sơn',
    relation: 'Bố',
    phone: '0900000731',
    guardianIdNumber: '099900000731',
    mealRegistered: 'Có',
    allergies: 'Không',
  },
  {
    fullName: 'Bé Mẫu Bảo Ngọc',
    dateOfBirth: '21/09/2022',
    gender: 'Nữ',
    street: 'Số 2 đường mẫu',
    guardianName: 'Nguyễn Thu Hà',
    relation: 'Mẹ',
    phone: '0900000732',
    guardianIdNumber: '099900000732',
    mealRegistered: 'Không',
  },
  {
    fullName: 'Bé Mẫu Gia Huy',
    dateOfBirth: '08/01/2023',
    gender: 'Nam',
    street: 'Số 3 đường mẫu',
    guardianName: 'Lê Minh Đức',
    relation: 'Bố',
    phone: '0900000733',
    guardianIdNumber: '099900000733',
    guardianName2: 'Phạm Ngọc Mai',
    relation2: 'Mẹ',
    phone2: '0900000734',
    guardianIdNumber2: '099900000734',
    accountRecipientIdNumber: '099900000734',
    mealRegistered: 'Có',
    allergies: 'Sữa bò',
  },
];

export const importTemplateRows = () => [
  IMPORT_COLUMNS.map((c) => c.label),
  ...sampleChildren.map((child) => IMPORT_COLUMNS.map(({ key }) => child[key] ?? commonFields[key] ?? '')),
];

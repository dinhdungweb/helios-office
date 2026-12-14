export const fixedHrOptions:Record<string,Record<string,string>>={
 hrGender:{female:"Nữ",male:"Nam",other:"Khác"},
 hrMaritalStatus:{single:"Độc thân",married:"Kết hôn",divorced:"Ly hôn"},
 hrMilitaryStatus:{completed:"Đã đi",pending:"Chưa đi",exempted:"Không phải đi"},
 hrGeneralEducation:Object.fromEntries(Array.from({length:12},(_,i)=>[`${i+1}/12`,`${i+1}/12`])),
 hrHighestEducation:{college:"Cao đẳng",intermediate:"Trung cấp",elementary:"Sơ cấp",other:"Khác",university:"Đại học",
  "vocational-intermediate":"Trung cấp nghề","vocational-college":"Cao đẳng nghề","high-school":"Trung học phổ thông",
  professional:"Trung cấp chuyên nghiệp","vocational-elementary":"Sơ cấp nghề","secondary":"Trung học cơ sở",
  certificate:"Chứng chỉ hành nghề",specialist1:"Chuyên Khoa 1",specialist2:"Chuyên khoa 2",master:"Thạc sĩ"}
};
export const TEMPLATE_HR_FILTER_FIELDS=[
 {value:"hrProfileCode",label:"Mã hồ sơ",kind:"text",hr:true},
 {value:"hrBirthDate",label:"Ngày sinh",kind:"date",hr:true},
 {value:"hrAgeYears",label:"Số tuổi",kind:"number",hr:true},
 {value:"hrAgeFractionYears",label:"Số tuổi (lẻ tháng)",kind:"number",hr:true},
 {value:"hrCurrentBirthday",label:"Ngày sinh nhật hiện tại",kind:"date",hr:true},
 {value:"hrJoiningAnniversary",label:"Ngày vào công ty hàng năm",kind:"date",hr:true},
 {value:"hrCurrentExperienceYears",label:"Số năm kinh nghiệm hiện tại",kind:"number",hr:true},
 {value:"hrGender",label:"Giới tính",kind:"catalog",hr:true},
 {value:"hrBirthPlace",label:"Nơi sinh",kind:"catalog",hr:true},
 {value:"hrHometown",label:"Nguyên quán",kind:"catalog",hr:true},
 {value:"hrMaritalStatus",label:"Tình trạng hôn nhân",kind:"catalog",hr:true},
 {value:"hrMilitaryStatus",label:"Nghĩa vụ quân sự",kind:"catalog",hr:true},
 {value:"hrNationality",label:"Quốc tịch",kind:"catalog",hr:true},
 {value:"hrEthnicity",label:"Dân tộc",kind:"catalog",hr:true},
 {value:"hrReligion",label:"Tôn giáo",kind:"catalog",hr:true},
 {value:"hrPermanentAddress",label:"[Thường trú] Số nhà, đường",kind:"text",hr:true},
 {value:"hrPermanentWard",label:"[Thường trú] Xã phường, Quận huyện, Tỉnh Thành",kind:"catalog",hr:true},
 {value:"hrCurrentAddress",label:"[Chỗ ở hiện nay] Số nhà, đường",kind:"text",hr:true},
 {value:"hrCurrentWard",label:"[Chỗ ở hiện nay] Xã phường, Quận huyện, Tỉnh Thành",kind:"catalog",hr:true},
 {value:"hrDueDate",label:"Ngày dự sinh",kind:"date",hr:true},
 {value:"hrGeneralEducation",label:"Trình độ phổ thông",kind:"catalog",hr:true},
 {value:"hrHighestEducation",label:"Trình độ học vấn cao nhất",kind:"catalog",hr:true},
 {value:"hrMajor",label:"Chuyên ngành",kind:"text",hr:true},
 {value:"hrPhone",label:"Điện thoại",kind:"text",hr:true},
 {value:"hrEmail",label:"Email",kind:"text",hr:true},
 {value:"hrNote",label:"Ghi chú",kind:"text",hr:true},
 {value:"hrSyncCode",label:"Mã đồng bộ",kind:"text",hr:true},
 {value:"hrSkillCoefficient",label:"Hệ số tay nghề",kind:"number",hr:true},
 {value:"hrMinimumWageRegion",label:"Vùng áp dụng lương tối thiểu",kind:"catalog",hr:true},
 {value:"hrMinimumWageAmount",label:"Lương tối thiểu vùng",kind:"number",hr:true},
 {value:"hrDigitalContract",label:"Ký số",kind:"catalog",hr:true},
 {value:"hrGpsLocation",label:"Địa điểm chấm công GPS",kind:"catalog",hr:true},
 {value:"hrBloodPressure",label:"Huyết áp",kind:"text",hr:true},
 {value:"hrHeartRate",label:"Nhịp tim",kind:"text",hr:true},
 {value:"hrBloodType",label:"Nhóm máu",kind:"text",hr:true},
 {value:"hrHeight",label:"Chiều cao",kind:"text",hr:true},
 {value:"hrWeight",label:"Cân nặng",kind:"text",hr:true},
] as const;

// Observed ordering only; entries do not create selectable fields.
export const TRIAL_TEMPLATE_FILTER_ORDER=[
 "ID Hồ sơ nhân sự","Mã NS","Mã chấm công","Mã hồ sơ","Họ và tên","Phòng ban","Khối nghiệp vụ","Phòng ban kiêm nhiệm","Vị trí kiêm nhiệm","Phòng ban quản lý","Vị trí","Chức vụ","Ngày vào","Số năm kinh nghiệm hiện tại","Ngày vào công ty hàng năm","Thâm niên","Số tuổi","Ngày ký HĐLĐ chính thức","Ngày tạo TK 1Office","Trạng thái","Ngày nghỉ việc","Lý do nghỉ","Ngày sinh","Ngày sinh nhật hiện tại","Giới tính","Nơi sinh","Nguyên quán","Tình trạng hôn nhân","Nghĩa vụ quân sự","Quốc tịch","Dân tộc","Tôn giáo",
 "Số CMT/CC/CCCD","Ngày cấp CCCD","Nơi cấp CCCD","Ngày cấp hộ chiếu","Ngày hết hạn","Nơi cấp hộ chiếu","Loại hộ chiếu","Số hộ chiếu","[Thường trú] Xã phường, Quận huyện, Tỉnh Thành","[Thường trú] Số nhà, đường","[Chỗ ở hiện nay] Số nhà, đường","[Chỗ ở hiện nay] Xã phường, Quận huyện, Tỉnh Thành","Nghỉ việc từ ngày","Nghỉ việc đến ngày","Ngày dự sinh","Mã số thuế cá nhân","Trình độ học vấn cao nhất","Trình độ phổ thông","Chuyên ngành","Điện thoại","Email","Ghi chú","Ảnh CCCD/CMND mặt trước","Ảnh CCCD/CMND mặt sau","Số tài khoản","Tên tài khoản","Ngân hàng","Tên hợp đồng đang áp dụng","Lương vị trí","Ngày sửa hồ sơ","Ngày điều chỉnh lương","Cấp bậc","Hình thức làm việc","Mã đồng bộ","Hệ số tay nghề","Nơi đào tạo","Tài khoản 1Office","ID người dùng","Ngày hết hạn thử việc","Ngày tạo","Địa điểm chấm công GPS","Loại lao động","Ký số","Người quản lý trực tiếp","Loại phòng ban","Trạng thái chữ ký số","Ngày cấp chữ ký số","Chữ ký số","Vùng áp dụng lương tối thiểu","Lương tối thiểu vùng","Người tạo","Người sửa.","Loại hợp đồng đang áp dụng","Nơi làm việc","Pháp nhân","Huyết áp","Nhịp tim","Nhóm máu","Chiều cao","Cân nặng","[Chứng chỉ] Loại chứng chỉ","Ngày dự kiến nghỉ việc","Số tuổi (lẻ tháng)","Ngày quay trở lại làm việc","Ngày bắt đầu làm việc","Số lượng file đính kèm","Ngày hiện tại"
];
export function trialTemplateFilterRank(label:string){
 if(label==="Ngày hiện tại")return Number.MAX_SAFE_INTEGER;
 const index=TRIAL_TEMPLATE_FILTER_ORDER.indexOf(label);return index<0?TRIAL_TEMPLATE_FILTER_ORDER.length:index;
}

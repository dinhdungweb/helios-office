"use client";
import { useState, useEffect, useRef } from "react";
import { X } from "@/lib/icons";
import css from "./mail.module.css";

const labels: Record<string, string> = {
  ID: "ID",
  code: "Mã",
  title: "Tiêu đề",
  name: "Họ và tên",
  full_name: "Họ và tên",
  department: "Phòng ban",
  department_id: "Phòng ban",
  department_num_id: "ID Phòng ban",
  department_code: "Mã phòng ban",
  company_name: "Công ty",
  company_code: "Mã công ty",
  company_address: "Địa chỉ công ty",
  company_tax: "Mã số thuế công ty",
  branch_name: "Chi nhánh công ty",
  branch_code: "Mã chi nhánh",
  branch_address: "Địa chỉ chi nhánh",
  designation: "Danh xưng",
  position: "Vị trí",
  position_id: "Vị trí",
  job_title: "Chức danh",
  job_title_name: "Tên chức danh",
  job_title_desc: "Mô tả chức danh",
  attendace_code: "Mã chấm công",
  code_storage: "Mã hồ sơ",
  job_date_join: "Ngày vào làm",
  birthday: "Ngày sinh",
  gender: "Giới tính",
  nationality: "Quốc tịch",
  mobile: "Điện thoại",
  email: "Email",
  phones: "Điện thoại",
  emails: "Email",
  address: "Địa chỉ",
  formal_name: "Tên giao dịch",
  month: "Tháng",
  year: "Năm",
  manager_ids: "Phụ trách",
  calendar_id: "Lịch họp",
  invitors: "Tham gia",
  desc: "Mô tả",
  created_by_id: "Người tạo",
  updated_by_id: "Người sửa",
  date_created: "Ngày tạo",
  date_updated: "Ngày sửa",
  last_comments: "Thảo luận",
  num_file: "Số lượng tệp",
  type: "Loại",
  campaign_code: "Mã chiến dịch",
  campaign_id: "Chiến dịch",
  date_interview: "Ngày phỏng vấn",
  date_start: "Ngày bắt đầu",
  time_start: "Giờ bắt đầu",
  time_end: "Giờ kết thúc",
  time: "Thời gian",
  user_ids: "Người dùng",
  date_receipt: "Ngày chứng từ",
  date_account: "Ngày hạch toán",
  date_approved: "Ngày duyệt",
  customer_id: "Khách hàng",
  customer_name: "Tên khách hàng",
  customer_code: "Mã khách hàng",
  customer_email: "Email khách hàng",
  customer_phone: "Điện thoại khách hàng",
  contract_id: "Hợp đồng",
  note: "Ghi chú",
  money: "Số tiền",
  currency_unit: "Đơn vị tiền tệ",
  date_sign: "Ngày ký",
  date_to: "Ngày hết hạn",
  represent_name: "Người đại diện",
  represent_phone: "Điện thoại đại diện",
  represent_email: "Email đại diện",
  contact_id: "Liên hệ",
  contact_phone: "Số điện thoại liên hệ",
  contact_email: "Email liên hệ",
  contact_address: "Địa chỉ liên hệ",
  amount: "Giá trị",
  percent: "Tỷ lệ",
  job_probationary_join: "Ngày thử việc",
  job_official_join: "Ngày chính thức",
  probationary_days: "Số ngày thử việc",
  number_campaign: "Số chiến dịch",
  number_candidate: "Số ứng viên",
  charge_fee: "Chi phí",
  candidate_number: "Số ứng viên",
  work_place: "Nơi làm việc",
  code_contract: "Mã hợp đồng",
  date_start_contract: "Ngày bắt đầu hợp đồng",
  date_finish_contract: "Ngày kết thúc hợp đồng",
  home_address: "Địa chỉ thường trú",
  current_address: "Địa chỉ hiện tại",
  personnel_code: "Mã nhân sự",
  personnel_name: "Họ tên nhân sự",
  personnel_birthday: "Ngày sinh nhân sự",
  personnel_gender: "Giới tính nhân sự",
  date_finish: "Ngày kết thúc",
};
const customer =
  "code formal_name name gender birthday birthday_now private_code private_date private_place phones emails address place_of_address address_show";
const fields: Record<string, string> = {
  "Ghi chú cuộc họp": "title calendar_id invitors manager_ids desc created_by_id updated_by_id last_comments num_file",
  "Hồ sơ ứng viên":
    "job_probationary_join job_official_join probationary_days salary_details official_salary probationary_salary salary_percent candidate_official_salary candidate_probationary_salary candidate_salary_percent user_ids follower_ids position_id job_title department_id place thumbFiles campaign_code campaign_current_id campaign_place channel_link code name",
  "Lịch phỏng vấn":
    "title date_interview campaign_id date_start department_id time_start time_end time candidate_number user_ids date_created created_by_id",
  "Kênh tuyển dụng":
    "created_by_id title type settings number_campaign number_candidate charge_fee date_created last_comments",
  "Hồ sơ nhân sự":
    "ID code attendace_code code_storage name designation department_id department_num_id department_code company_name company_code company_address company_tax branch_name branch_code branch_address state_name state_code candidate_id department_business concurrent_depart_ids concurrent_position_ids department_full department_full_all department_main department_parent department_management_unit position_id position_title api_position_id position_parent_id job_title job_title_name job_title_desc job_date_join year_work_experience year_work_experience_now date_join_now year_join birthday_current job_reldate_join date_finish_contract date_start_contract date_trigger_user salaries job_status document_status job_date_out job_out_reason birthday birthday_now gender place_of_birthday origin_state marital_status military_service nationality people religious private_code private_code_date private_code_place passport_date_from passport_date_expire passport_code_place passport_type passport_code passport_image_front place_home place_home_code place_home_title place_home_district_title place_home_province_title home_address current_address place_current_title place_current_district_title place_current_province_title place_current date_leave_from date_leave_to due_date birth_times job_tax level_academic level_school specialization mobile email desc photo private_code_front private_code_back image_private_front image_private_back job_bank_account job_bank_account_name job_bank_id job_bank_desc bank_info job_contract salary_premium_base salary_total salary_real allow_salary allow_salary_details day_job level_education_type family_all family_relative_id family_name family_birthday family_gender family_desc family_phone family_dependent number_dependent family_dependent_from_date family_dependent_to_date family_dependent_tax date_updated date_change_salary level_num_id level_id work_type cost_center coefficient degree_place degree_specialization user_id raw_user_id job_date_end_review date_created gps_location_ids labor_group json_bankInfo json_family json_degrees json_experience json_add_concurrent json_insurance json_solves json_communist json_workPermit json_visa jobs degrees is_econtract live_manager_id live_manager_code department_api position_api job_title_api department_type_id certificate_status date_created_certificate certificate salary_area_id salary_min_area date_of_resignation created_by_id updated_by_id code_contract type_contract work_place work_place_address premium_number premium_personnel premium_code premium_place premium_place_code blood_pressure heart_beat blood_group height weight contract.code contract.personnel_id contract.id_personnel contract.id_department contract.level_id contract.hour contract.salaries contract.user_id contract.person_manager_id contract.manager_person contract.salaryAllowances contract.personnel_code contract.personnel_name contract.personnel_year_join contract.type contract.work_type contract.department_id contract.department_code contract.branch_name contract.branch_code contract.company_name contract.represen_name ivan_insurance.personnel_name ivan_insurance.personnel_private_code ivan_insurance.personnel_private_code_date ivan_insurance.personnel_private_code_place ivan_insurance.personnel_type_birthday ivan_insurance.personnel_birthday ivan_insurance.personnel_gender ivan_insurance.personnel_place_of_birthday",
  "Phiếu thu":
    "code title external_code date_receipt date_account date_created date_approved accounting_tax crm_id accounting_inner accounting_inner_id contract_id type_id type_action customer_id customer_ids customer_data_type contract_ids finance_id customer_code customer_name customer_phone type_payment",
  "Phiếu chi":
    "ID code title date_receipt date_account date_created date_approved accounting_tax crm_id crm_code accounting_inner accounting_inner_id contract_id type_id person_money_type person_bank_number person_name person_money_name json_bills note money money_currency currency_unit",
  "Báo giá":
    "code title date_sign date_to promotion_id promotion_ids represent_formal_title represent_name represent_position represent_phone represent_email customer_id customer_email customer_represents customer_code customer_name user_ids vat_id vat currency_unit sale sale_currency percent_sale",
  "Khách hàng":
    "datetime_created type " +
    customer +
    " group_id search_contact_info state_id address_reg supplier_id address_reg_show job_tax",
  "Liên hệ":
    "partner_id department_id type group_type_id branch_id " +
    customer +
    " websites search_contact_info scale_id fountain_head_id",
  "Cơ hội":
    "department_ids contact_code title code amount percent contact_id contact_phone contact_email contact_address contact_branch assign_id",
  "Đối tác":
    "type " +
    customer +
    " group_id search_contact_info partner_source_id state_id address_reg address_reg_show job_tax job_date",
};
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replaceAll("đ", "d");
export function MailKeywords({
  object,
  insert,
  close,
}: {
  object?: string;
  insert: (token: string) => void;
  close: () => void;
}) {
  const [search, filter] = useState(""),
    panel = useRef<HTMLDivElement>(null);
  const source = fields[object || ""] || "name full_name department position month year";
  const rows = source
    .split(" ")
    .map((key) => {
      const field = key.split(".").pop()!;
      const prefix = key.startsWith("contract.") ? "Hợp đồng · " : key.startsWith("ivan_insurance.") ? "Bảo hiểm · " : "";
      const name =
        prefix +
        (!prefix && object === "Hồ sơ nhân sự" && key === "code" ? "Mã NS" : labels[field] || field.replaceAll("_", " "));
      return { token: "{" + key + "}", name };
    })
    .filter((r) => fold(r.token + " " + r.name).includes(fold(search.trim())));
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (!panel.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [close]);
  return (
    <div
      ref={panel}
      className={css.keywords}
      role="dialog"
      aria-label="Từ khóa động"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
      }}
    >
      <header>
        <input
          autoFocus
          aria-label="Tìm kiếm từ khóa"
          placeholder="Tìm kiếm"
          value={search}
          onChange={(e) => filter(e.currentTarget.value)}
        />
        <button type="button" aria-label="Đóng từ khóa" onClick={close}>
          <X size={17} />
        </button>
      </header>
      {rows.map(({ token, name }) => (
        <button
          type="button"
          key={token}
          onClick={() => {
            insert(token);
            close();
          }}
        >
          {token}
          <small>{name}</small>
        </button>
      ))}
      {!rows.length && <p>Không tìm thấy kết quả nào</p>}
    </div>
  );
}

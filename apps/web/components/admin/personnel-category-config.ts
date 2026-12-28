import type {CategoryItem,CategoryKind} from "@/lib/personnel-category-types";

// HR-24/HR-40: wording copied from Trial Cài đặt hồ sơ (settings/personnel-profile-settings-category).
type Config={tab:string;href:string;importLabel:string;historyLabel:string;required:number[];exportFile:string;
 exportColumns:{header:string;width:number;value:(item:CategoryItem)=>string|number|null;numFmt?:string}[]};
const status=(item:CategoryItem)=>item.active?"Hoạt động":"Không hoạt động";
export const CATEGORY_ORDER:CategoryKind[]=["receives","degree","certificate","salary_areas"];
export const CATEGORIES:Record<CategoryKind,Config>={
 degree:{tab:"Trình độ học vấn",href:"/admin/settings/education-levels",importLabel:"Import trình độ học vấn",historyLabel:"Xem lịch sử import trình độ học vấn",required:[0,2],exportFile:"Danh sách trình độ học vấn.xlsx",
  exportColumns:[{header:"Tên trình độ học vấn",width:32,value:item=>item.name},{header:"Trạng thái",width:18,value:status},{header:"Thứ tự",width:10,value:item=>item.sortOrder??null},{header:"Nguồn",width:14,value:item=>item.system?"Hệ thống":null},{header:"Người tạo",width:24,value:item=>item.creatorName??null},{header:"Người sửa",width:24,value:item=>item.updaterName??null}]},
 receives:{tab:"Thủ tục tiếp nhận",href:"/admin/settings/employee-receipts",importLabel:"Import thủ tục tiếp nhận",historyLabel:"Xem lịch sử import thủ tục tiếp nhận",required:[0],exportFile:"Danh sách thủ tục tiếp nhận.xlsx",
  exportColumns:[{header:"Người tạo",width:24,value:item=>item.creatorName??null},{header:"Thủ tục tiếp nhận",width:36,value:item=>item.name},{header:"Trạng thái",width:18,value:status},{header:"Đính kèm",width:24,value:item=>item.attachment?"Có đính kèm":"Không đính kèm"}]},
 certificate:{tab:"Loại chứng chỉ",href:"/admin/settings/certificate-types",importLabel:"Import loại chứng chỉ",historyLabel:"Xem lịch sử import loại chứng chỉ",required:[0],exportFile:"Danh sách loại chứng chỉ.xlsx",
  exportColumns:[{header:"Người tạo",width:24,value:item=>item.creatorName??null},{header:"Tên loại chứng chỉ",width:36,value:item=>item.name},{header:"Trạng thái",width:18,value:status}]},
 salary_areas:{tab:"Lương tối thiểu vùng",href:"/admin/settings/minimum-wage-regions",importLabel:"Import lương tối thiểu vùng",historyLabel:"Xem lịch sử import lương tối thiểu vùng",required:[0,1],exportFile:"Danh sách lương tối thiểu vùng.xlsx",
  exportColumns:[{header:"Người tạo",width:24,value:item=>item.creatorName??null},{header:"Tiêu đề",width:32,value:item=>item.name},{header:"Số tiền",width:18,value:item=>item.amount===undefined?null:Number(item.amount),numFmt:"#,##0.##"},{header:"Trạng thái",width:18,value:status}]}
};
export const importPath=(kind:CategoryKind)=>CATEGORIES[kind].href+"/import";

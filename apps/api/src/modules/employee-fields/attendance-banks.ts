// AT-26 bank selector and AT-27 formula directory, observed in Trial.
// These are reference IDs for attendance, never routing or payment codes.
// Keep Helios's existing bankName identifiers for saved roster conditions.
const entries:[id:string,short:string,label:string,stored?:string,international?:string][]=[
  ["13","VDBank","Ngân hàng Phát triển Việt Nam","VDB","Vietnam Development Bank"],
  ["14","CBBank","Ngân hàng Xây dựng"],
  ["15","Oceanbank","Ngân hàng Đại Dương"],
  ["16","GPBank","Ngân hàng Dầu Khí Toàn Cầu"],
  ["17","Agribank","Ngân hàng Nông nghiệp và Phát triển Nông thôn VN"],
  ["18","ACB","Ngân hàng Á Châu","ACB","Asia Commercial Joint Stock Bank"],
  ["19","TPBank","Ngân hàng Tiên Phong"],
  ["20","DAF","Ngân hàng Đông Á"],
  ["21","SeABank","Ngân hàng Đông Nam Á"],
  ["22","ABBANK","Ngân hàng An Bình"],
  ["23","BacABank","Ngân hàng Bắc Á","Bac A Bank"],
  ["24","VietCapitalBank","Ngân hàng Bản Việt","Viet Capital Bank"],
  ["25","MSB","Ngân hàng TMCP Hàng Hải Việt Nam"],
  ["26","Techcombank","Kỹ Thương Việt Nam","Techcombank","Vietnam Technological and Commercial Joint Stock Bank"],
  ["27","KienLongBank","Ngân hàng TMCP Kiên Long"],
  ["28","Nam A Bank","Ngân hàng Thương mại cổ phần Nam Á"],
  ["29","National Citizen Bank","Ngân hàng Thương mại Cổ phần Quốc Dân","NCB"],
  ["30","VPBank","Ngân hàng Việt Nam Thịnh Vượng"],
  ["31","HDBank","Ngân hàng thương mại cổ phần và phát triển thành phố Hồ Chí Minh"],
  ["32","Orient Commercial Bank","Ngân hàng TMCP Phương Đông","OCB"],
  ["33","MBBank","Ngân hàng quân đội","MB"],
  ["34","PVcom Bank","Ngân hàng TMCP Đại chúng Việt Nam","PVcomBank"],
  ["35","VIBBank","Ngân hàng Quốc tế","VIB"],
  ["36","Sài Gòn","Ngân hàng Sài Gòn"],
  ["37","Saigonbank","Ngân hàng Sài Gòn Công Thương"],
  ["38","SHBank","Ngân hàng Sài Gòn-Hà Nội","SHB"],
  ["39","Sacombank","Ngân hàng Thương mại cổ phần Sài Gòn Tài Lộc"],
  ["40","VietABank","Ngân hàng Việt Á"],
  ["41","BaoVietBank","Ngân hàng Bảo Việt","BaoViet Bank"],
  ["42","VietBank","Ngân hàng Việt Nam Thương Tín"],
  ["43","PG Bank","Ngân hàng Xăng dầu Petrolimex","PGBank"],
  ["44","Eximbank","Ngân hàng TMCP Xuất Nhập Khẩu Việt Nam"],
  ["45","LienVietPostBank","Ngân hàng Bưu điện Liên Việt"],
  ["46","Vietcombank","Ngân hàng Ngoại thương Việt Nam","Vietcombank","Joint Stock Commercial Bank for Foreign Trade of Vietnam"],
  ["47","Vietinbank","Ngân hàng TMCP Công Thương Việt Nam","VietinBank","Vietnam Joint Stock Commercial Bank of Industry and Trade"],
  ["48","BIDV","Ngân hàng Đầu tư và Phát triển Việt Nam","BIDV","Joint Stock Commercial Bank for Investment and Development of Vietnam"],
  ["49","ANZ","Ngân hàng TNHH một thành viên ANZ (Việt Nam)"],
  ["50","Deutsche","Ngân hàng Deutsche Bank Việt Nam"],
  ["51","Citibank","Ngân hàng Citibank Việt Nam"],
  ["52","HSBC","Ngân hàng TNHH một thành viên HSBC (Việt Nam)"],
  ["53","Standard Chartered","Ngân hàng Standard Chartered"],
  ["54","SHBVN","Ngân hàng TNHH MTV Shinhan Việt Nam","Shinhan Bank"],
  ["55","Hong Leong Bank Vietnam Limited - HLBVN","Ngân hàng Hong Leong Việt Nam"],
  ["56","BIDC","Ngân hàng Đầu tư và Phát triển Campuchia"],
  ["57","PBBVN","Ngân hàng Public Bank Việt Nam","Public Bank"],
  ["58","UOB","Ngân hàng United Overseas Bank tại Việt Nam"],
  ["59","IVB","Ngân hàng TNHH Indovina"],
  ["60","VRB","Ngân hàng Việt - Nga"],
  ["61","VSB","Ngân hàng Việt - Thái"],
  ["62","Payoneer","Ví điện tử Payoneer"],
  ["63","DBS","DBS BANK Ltd"],
  ["64","OCBC","Oversea Chinese Banking Corporation Limited"],
  ["65","みずほ銀行","Ngân hàng Mizuho"],
  ["66","三井住友銀行","Ngân hàng Sumitomo Mitsui"],
  ["67","三菱UFJ銀行","三菱UFJ銀行"],
  ["68","りそな","りそな"],
  ["69","新生銀行","新生銀行"],
  ["70","ゆうちょ銀行","ゆうちょ銀行"],
  ["71","SCB","Ngân hàng Thương mại Cổ phần Sài Gòn"],
  ["72","ViettelPay","Ngân hàng số người Việt ViettelPay"],
  ["73","WooriBank","Ngân hàng Woori Việt Nam","Woori Bank"],
  ["74","Coin98Wallet","Ví điện tử Coin98"],
  ["75","KasikornBank","Ngân hàng KASIKORNBANK"],
  ["77","Kookmin","Ngân hàng Kookmin"],
  ["78","KASIKORN","Ngân hàng Đại chúng TNHH Kasikornbank"],
  ["76","Habubank","Ngân hàng TMCP Nhà Hà Nội"],
  ["81","LocPhatBank","Ngân hàng Thương mại Cổ phần Lộc Phát Việt Nam","LPBank"],
  ["82","Liobank","Ngân hàng số Liobank by MSB"],
  ["83","Cake","Ngân hàng số Cake by VPBank","Cake by VPBank"],
  ["84","Timo","Ngân hàng số Timo"],
  ["85","JPMorgan","JPMorgan Chase Bank N.A"],
  ["86","Bank of China","Ngân hàng Trung Quốc"],
  ["87","Bangkok Bank","Ngân hàng Bangkok"],
  ["88","Kasikorn Bank","Ngân hàng Kasikorn"],
  ["89","Krungthai Bank","Ngân hàng Krungthai"],
  ["90","Siam Commercial Bank","Ngân hàng Thương mại Siam"],
  ["91","Bank of Ayudhya","Ngân hàng Ayudhya (Krungsri)"],
  ["92","VikkiBank","Ngân hàng Số Vikki"],
  ["93","KhoBacNhaNuoc","Kho bạc Nhà nước"],
  ["94","MUFG Bank Ltd CN HCM","NGÂN HÀNG MUFG – CHI NHÁNH TP. HỒ CHÍ MINH"],
  ["95","Co-opBank","Ngân hàng Hợp tác xã Việt Nam (Co-opBank)"],
];
const normalized=(text:string)=>text.trim().normalize("NFC").toLocaleLowerCase("vi");
const banks=entries.map(([id,short,label,stored=short,international=""])=>({
  id,label,short,stored,international
}));
const byName=new Map(banks.flatMap(bank=>[bank.short,bank.label,bank.stored].map(name=>[normalized(name),bank] as const)));
const byId=new Map(banks.map(bank=>[bank.id,bank]));
export function attendanceBankById(id:string){
  return byId.get(id);
}
export function attendanceBank(name?:string|null){
  return name?byName.get(normalized(name)):undefined;
}
export function attendanceBankOptions(names:string[],encode:(name:string)=>string){
  const options=banks.map(bank=>({label:bank.label,value:encode(bank.stored)}));
  for(const name of names)if(!attendanceBank(name))options.push({label:name,value:encode(name)});
  return options;
}

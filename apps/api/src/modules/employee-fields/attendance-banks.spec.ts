import {attendanceBank,attendanceBankOptions} from "./attendance-banks";
import {employeeBuiltinOptionValue} from "./employee-builtin-filters";

describe("AT-26/27 Trial 574 bank directory",()=>{
  const encode=(name:string)=>employeeBuiltinOptionValue("bankName",name);
  it("lists the Trial choices before additional local banks without duplicating saved names",()=>{
    const choices=attendanceBankOptions(["ACB","Ngân hàng Á Châu","VietinBank","QA Bank"],encode);
    expect(choices).toHaveLength(82);
    expect(new Set(choices.map(choice=>choice.value)).size).toBe(82);
    expect(choices[5]).toEqual({label:"Ngân hàng Á Châu",value:encode("ACB")});
    expect(choices[81]).toEqual({label:"QA Bank",value:encode("QA Bank")});
    expect(choices[34].value).toBe(encode("VietinBank"));
  });
  it("distinguishes separate catalog entries and supports the short names saved in personnel profiles",()=>{
    expect(attendanceBank(" acb ")).toMatchObject({label:"Ngân hàng Á Châu",id:"18",international:"Asia Commercial Joint Stock Bank"});
    expect(attendanceBank("Ngân hàng Á Châu")).toEqual(attendanceBank("ACB"));
    expect(attendanceBank("MB")).toEqual(attendanceBank("MBBank"));
    expect(attendanceBank("KasikornBank")?.id).toBe("75");
    expect(attendanceBank("Kasikorn Bank")?.id).toBe("88");
    expect(attendanceBank("QA Bank")).toBeUndefined();
  });
  it.each([
    ["VDB", "13", "Vietnam Development Bank"],
    ["Techcombank", "26", "Vietnam Technological and Commercial Joint Stock Bank"],
    ["Vietcombank", "46", "Joint Stock Commercial Bank for Foreign Trade of Vietnam"],
    ["VietinBank", "47", "Vietnam Joint Stock Commercial Bank of Industry and Trade"],
    ["BIDV", "48", "Joint Stock Commercial Bank for Investment and Development of Vietnam"],
  ])("maps %s and its display name to the Trial 576 result",(name,id,international)=>{
    const bank=attendanceBank(name);
    expect(bank).toMatchObject({id,international});
    expect(attendanceBank(bank?.label)).toBe(bank);
  });
});

describe("AT-26/27 Trial 577",()=>{
  it("keeps the selector label even when the two formula names are blank",()=>{
    expect(attendanceBank("Habubank")).toMatchObject({
      id:"76",label:"Ngân hàng TMCP Nhà Hà Nội",formulaName:"",international:""
    });
  });
  it("keeps all reference IDs distinct even when Trial reports the same international name",()=>{
    const rows=attendanceBankOptions([],name=>name).map(o=>attendanceBank(o.value)!);
    expect(rows.map(row=>+row.id)).toEqual([
      ...Array.from({length:63},(_,i)=>i+13),77,78,76,...Array.from({length:15},(_,i)=>i+81)
    ]);
    expect(rows.filter(r=>!r.international || !r.formulaName).map(r=>r.id)).toEqual(["76"]);
    expect(rows.filter(r=>r.international==="Orient Commercial Joint Stock Bank").map(r=>r.id))
      .toEqual(["32","34","35","36","37","44"]);
    expect(rows.filter(r=>r.international==="Kasikornbank Public Company Limited").map(r=>r.id))
      .toEqual(["75","88"]);
  });
});

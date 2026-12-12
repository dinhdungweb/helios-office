import {validateSync} from "class-validator";
import {CreateEmployeeDto,UpdateEmployeeDto} from "./employees.dto";

it("accepts only actual booleans for the optional profile flag, including explicit false",()=>{
 for(const Dto of [CreateEmployeeDto,UpdateEmployeeDto]){
  for(const value of [undefined,false,true])expect(validateSync(Object.assign(new Dto(),{isDigitalContract:value})).filter(error=>error.property==="isDigitalContract")).toEqual([]);
  for(const value of [null,0,1,"false","true",[],{}])expect(validateSync(Object.assign(new Dto(),{isDigitalContract:value})).some(error=>error.property==="isDigitalContract")).toBe(true);
 }
});

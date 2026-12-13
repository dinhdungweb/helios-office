import type { Prisma } from "@prisma/client";
import type { PiiCipherService } from "../../common/pii/pii-cipher.service";

export const decisionKeys=["BONUS_MONEY","PENALTY_MONEY","WELFARE_MONEY","PENALTY_DESC","PENALTY_MONEY_DEPART"] as const;
type DecisionKey=typeof decisionKeys[number];
type Source=Pick<Prisma.TransactionClient,"employeeReward"|"employeeDiscipline"|"employeeWelfareGrant">;

// Trial 560 distinguishes a missing decision from one already settled. Read
// existence across all three sources, selecting ciphertext only where needed.
export async function decisionFacts(client:Source,ids:string[],from:string,to:string,keys:ReadonlySet<string>){
  if(!ids.length||!decisionKeys.some(key=>keys.has(key)))return {bonus:[],penalty:[],welfare:[]};
  const where={employeeId:{in:ids},effectiveDate:{gte:new Date(from),lte:new Date(to)}};
  const select={employeeId:true,effectiveDate:true} as const;
  const orderBy=[{effectiveDate:"asc"},{createdAt:"asc"},{id:"asc"}] as const;
  const [bonus,penalty,welfare]=await Promise.all([
    client.employeeReward.findMany({where,orderBy:[...orderBy],select:{...select,payment:true,amount:keys.has("BONUS_MONEY")}}),
    client.employeeDiscipline.findMany({where,orderBy:[...orderBy],select:{...select,execution:true,
      compensation:keys.has("PENALTY_MONEY")||keys.has("PENALTY_MONEY_DEPART")||keys.has("PENALTY_DESC"),penaltyName:keys.has("PENALTY_DESC")}}),
    client.employeeWelfareGrant.findMany({where,orderBy:[...orderBy],select:{...select,paymentMethod:true,amount:keys.has("WELFARE_MONEY")}})
  ]);
  return {bonus,penalty,welfare};
}

export function decisionValues(facts:Awaited<ReturnType<typeof decisionFacts>>,pii:PiiCipherService,requested:ReadonlySet<string>){
  const factsByEmployee=new Map<string,{date:string;key:DecisionKey;amount:number|null;label?:string}[]>();
  function record(row:{employeeId:string;effectiveDate:Date},key:DecisionKey,cipher:string|null|undefined,table:string,column:string,label?:string){
    const amount=cipher==null?null:pii.decryptAmount(cipher,{table,column});
    const entries=factsByEmployee.get(row.employeeId)??[];
    entries.push({date:row.effectiveDate.toISOString().slice(0,10),key,amount,label});
    factsByEmployee.set(row.employeeId,entries);
  }
  for(const row of facts.bonus)record(row,"BONUS_MONEY",row.payment==="payroll"?row.amount:null,"EmployeeReward","amount");
  for(const row of facts.penalty)record(row,"PENALTY_MONEY",row.execution==="payroll"?row.compensation:null,"EmployeeDiscipline","compensation",row.penaltyName);
  for(const row of facts.welfare)record(row,"WELFARE_MONEY",row.paymentMethod==="payroll"?row.amount:null,"EmployeeWelfareGrant","amount");
  return (id:string,from:string,to:string)=>{
    const entries=(factsByEmployee.get(id)??[]).filter(row=>row.date>=from&&row.date<=to);
    const result:Record<string,number|string|null>={};
    for(const key of decisionKeys){
      if(!requested.has(key))continue;
      if(key==="PENALTY_DESC"){
        // Only the catalog name is public. Do not include notes or free-form explanations.
        result[key]=entries.filter(entry=>entry.key==="PENALTY_MONEY"&&entry.amount!==null).map((entry,index)=>
          (index+1)+". Ngày "+entry.date.split("-").reverse().join("/")+", phạt "+entry.amount!.toLocaleString("en-US")+", lý do "+entry.label
        ).join("\n");
      }else{
        // Trial 560: two peers in one department get 23,789 and 0.
        // The segment dates apply to this person's penalties only.
        const byUnit=key==="PENALTY_MONEY_DEPART";
        const source=byUnit?"PENALTY_MONEY":key;
        result[key]=entries.length||byUnit?entries.reduce((sum,row)=>sum+(row.key===source?(row.amount??0):0),0):null;
      }
    }
    return result;
  };
}

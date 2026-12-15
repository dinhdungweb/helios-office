import { BadRequestException } from "@nestjs/common";
import type { Posting } from "./attendance-postings";

// A link belongs to one employee's encrypted HR-35 table. Neither a date
// nor an amount alone identifies the advance paid back by a receipt.
const linked = "doc:linked:";
const pair = /^doc:linked:([\w.-]+):([\w.-]+)$/;

export function settlementId(advanceId:string, receiptId:string) {
  const id=linked+advanceId+":"+receiptId;
  if(!pair.test(id)||id.length>100) throw new BadRequestException("Mã liên kết phiếu chi và phiếu thu không hợp lệ.");
  return id;
}

export function settledAdvances(entries:Posting[], through?:string) {
  const totals=new Map<string,number>();
  const linkedAdvances=new Set<string>();
  const linkedReceipts=new Set<string>();
  const receipts=new Set<string>();
  const advances=new Map(entries.filter(p=>p.metric==="FINANCE_ADVANCE_MONEY" && p.status==="posted")
    .map(p=>[p.sourceId,p]));
  for(const p of entries){
    if(p.status!=="posted"||p.metric!=="ADVANCE_CLEAR_MONEY")continue;
    const match=pair.exec(p.sourceId);
    if(!match&&p.sourceId.startsWith(linked))throw new BadRequestException("Sai liên kết hoàn ứng.");
    const receipt=match?"doc:clearance:"+match[2]:p.sourceId;
    if(receipts.has(receipt))throw new BadRequestException("Trùng phiếu thu hoàn ứng.");
    receipts.add(receipt);
    if(!match)continue;
    const source="doc:advance:"+match[1];
    const advance=advances.get(source);
    if(!advance || p.date<advance.date || p.amount<=0)
      throw new BadRequestException("Cần phiếu chi đã ghi nhận, ngày hoàn từ ngày chi và số tiền hoàn dương.");
    const previous=totals.get(source)??0;
    if(previous===advance.amount)throw new BadRequestException("Phiếu chi đã được hoàn đủ.");
    const total=previous+p.amount;
    if(total>advance.amount)throw new BadRequestException("Tổng hoàn ứng vượt số tiền đã chi.");
    totals.set(source,total);
    // Validate the complete ledger, but later receipts must not rewrite an earlier report.
    if(!through||p.date<=through){
      linkedAdvances.add(source);
      linkedReceipts.add(p.sourceId);
    }
  }
  return {linkedAdvances,linkedReceipts};
}

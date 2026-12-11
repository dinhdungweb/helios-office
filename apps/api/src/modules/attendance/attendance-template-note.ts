import sanitizeHtml = require("sanitize-html");

export function cleanTemplateNote(value:string|null|undefined){
 return sanitizeHtml(value??"",{
  allowedTags:["p","br","div","span","strong","b","em","i","u","s","ul","ol","li","h2","h3","blockquote","pre","code","a"],
  allowedAttributes:{a:["href","target","rel"],p:["style"],div:["style"],h2:["style"],h3:["style"]},
  allowedStyles:{"*":{"text-align":[/^(left|center|right|justify)$/]}},
  allowedSchemes:["https","http","mailto"],allowProtocolRelative:false,
  transformTags:{a:sanitizeHtml.simpleTransform("a",{target:"_blank",rel:"noopener noreferrer"})}
 });
}

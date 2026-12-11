import {cleanTemplateNote} from "./attendance-template-note";
it("retains note formatting, lists, alignment and safe links across save/reopen",()=>{
 const html='<p style="text-align:center;color:red"><strong>Đậm</strong> <em>Nghiêng</em></p><ol><li>Ghi chú</li></ol><a href="https://helios.vn">Trang</a>';
 const clean=cleanTemplateNote(html);
 expect(clean).toContain('<p style="text-align:center"><strong>Đậm</strong>');expect(clean).toContain('<ol><li>Ghi chú</li></ol>');expect(clean).toContain('rel="noopener noreferrer"');expect(cleanTemplateNote(clean)).toBe(clean);
});
it.each(['<img src=x onerror=alert(1)>','<script>alert(1)</script>','<svg onload=alert(1)>x</svg>','<a href="java&#x09;script:alert(1)" onclick="x">link</a>','<a href="&#999999999999999999999;">link</a>','<p style="background:url(https://evil.test)">text</p>'])("does not pass executable note content: %s",html=>{
 const clean=cleanTemplateNote(html);expect(clean).not.toMatch(/<script|<img|<svg|\son\w+=|href="javascript:|background:/i);
});

"use client";
import {useEffect} from "react";
import {createTheme,MantineProvider} from "@mantine/core";
import {Link,RichTextEditor} from "@mantine/tiptap";
import Placeholder from "@tiptap/extension-placeholder";
import TextAlign from "@tiptap/extension-text-align";
import {useEditor} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import "@mantine/core/styles.layer.css";
import "@mantine/tiptap/styles.layer.css";
import css from "./rich-note-editor.module.css";
const theme=createTheme({fontFamily:"var(--font-family-primary, 'Inter Tight', Roboto, Arial, sans-serif)",primaryColor:"dark"});
const labels={boldControlLabel:"In đậm",italicControlLabel:"In nghiêng",underlineControlLabel:"Gạch chân",strikeControlLabel:"Gạch ngang",h2ControlLabel:"Tiêu đề 2",h3ControlLabel:"Tiêu đề 3",bulletListControlLabel:"Danh sách không thứ tự",orderedListControlLabel:"Danh sách có thứ tự",linkControlLabel:"Chèn liên kết",unlinkControlLabel:"Bỏ liên kết",linkEditorInputLabel:"Đường dẫn liên kết",linkEditorInputPlaceholder:"https://",linkEditorSave:"Lưu",alignLeftControlLabel:"Căn trái",alignCenterControlLabel:"Căn giữa",alignRightControlLabel:"Căn phải",alignJustifyControlLabel:"Căn đều",undoControlLabel:"Hoàn tác",redoControlLabel:"Làm lại",clearFormattingControlLabel:"Xóa định dạng"};
export function RichNoteEditor({value,onChange,disabled=false,label="Ghi chú",maxLength=4000}:{value:string;onChange:(value:string)=>void;disabled?:boolean;label?:string;maxLength?:number}){
 const editor=useEditor({immediatelyRender:false,shouldRerenderOnTransaction:true,editable:!disabled,content:value,
  extensions:[StarterKit.configure({heading:{levels:[2,3]},link:false}),Link.configure({autolink:true,defaultProtocol:"https",openOnClick:false}),TextAlign.configure({types:["heading","paragraph"]}),Placeholder.configure({placeholder:label})],
  editorProps:{attributes:{role:"textbox","aria-label":label,"aria-multiline":"true"}},onUpdate:({editor})=>onChange(editor.isEmpty?"":editor.getHTML())});
 useEffect(()=>{if(editor&&editor.getHTML()!==value&&!editor.isFocused)editor.commands.setContent(value,{emitUpdate:false});},[editor,value]);
 useEffect(()=>{editor?.setEditable(!disabled);},[editor,disabled]);
 return <MantineProvider theme={theme}><div className={css.editor} aria-disabled={disabled||undefined}><RichTextEditor editor={editor} labels={labels} classNames={{linkEditorDropdown:"helios-rich-note-link-editor"}} withTypographyStyles={false} variant="subtle">
  <RichTextEditor.Toolbar aria-label={`Định dạng ${label.toLocaleLowerCase("vi")}`}>
   <RichTextEditor.ControlsGroup><RichTextEditor.H2/><RichTextEditor.H3/></RichTextEditor.ControlsGroup>
   <RichTextEditor.ControlsGroup><RichTextEditor.Bold/><RichTextEditor.Italic/><RichTextEditor.Strikethrough/><RichTextEditor.Underline/></RichTextEditor.ControlsGroup>
   <RichTextEditor.ControlsGroup><RichTextEditor.BulletList/><RichTextEditor.OrderedList/></RichTextEditor.ControlsGroup>
   <RichTextEditor.ControlsGroup><RichTextEditor.Link/><RichTextEditor.Unlink/></RichTextEditor.ControlsGroup>
   <RichTextEditor.ControlsGroup><RichTextEditor.ClearFormatting/><RichTextEditor.AlignLeft/><RichTextEditor.AlignCenter/><RichTextEditor.AlignRight/><RichTextEditor.AlignJustify/></RichTextEditor.ControlsGroup>
   <RichTextEditor.ControlsGroup><RichTextEditor.Undo/><RichTextEditor.Redo/></RichTextEditor.ControlsGroup>
  </RichTextEditor.Toolbar><RichTextEditor.Content/>
 </RichTextEditor></div>{value.length>maxLength&&<p className={css.error} role="alert">{label} tối đa {maxLength} ký tự, bao gồm định dạng.</p>}</MantineProvider>;
}

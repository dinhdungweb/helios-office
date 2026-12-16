"use client";

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ModalDialog } from "@/components/ui/primitives";
import styles from "./leave-policy.module.css";

export function LeaveGrantExample() {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={styles.exampleLink} aria-haspopup="dialog"
        onClick={() => setOpen(true)}>Xem ví dụ</button>
      {open && createPortal(
        <ModalDialog ref={(node) => {
          ref.current = node;
          if (node && !node.open) node.showModal();
        }} title="Cách tính phép bù khi cộng phép lần đầu"
          className={styles.exampleDialog}
          onCloseRequest={() => ref.current?.close()} onClose={() => setOpen(false)}>
          <div className={styles.exampleBody}>
            <b>Thuật ngữ</b>
            <ul>
              <li><b>Ngày bắt đầu tính phép</b> lấy theo cài đặt ngày vào làm hoặc ngày bắt đầu loại hợp đồng đã chọn.</li>
              <li><b>Ngày ký HĐ được tính phép</b> là ngày bắt đầu hợp đồng đầu tiên thuộc loại được tính phép.</li>
            </ul>
            <p><b>Tháng bắt đầu có phép</b> là tháng ký nếu ký trước ngày chốt. Nếu ký từ ngày chốt trở đi, nhân sự có phép từ tháng sau.</p>
            <p><b>Phép bù</b> tính cho những tháng trước tháng bắt đầu có phép. Khi chọn không tính tháng ký HĐ, chỉ bỏ tháng bắt đầu tính phép nếu ngày bắt đầu từ ngày chốt trở đi.</p>
            <p><b>Ví dụ</b> với ngày chốt 15, thử việc từ 21/05, chính thức từ 21/07. Nhân sự bắt đầu có phép từ tháng 8.</p>
            <table>
              <thead><tr><th>Cách tính</th><th>Kết quả</th></tr></thead>
              <tbody>
                <tr><td>Cộng dồn vào tháng sau</td><td>Bù tháng 5, 6, 7</td></tr>
                <tr><td>Cộng dồn vào tháng sau (không tính tháng ký HĐ)</td><td>Bù tháng 6, 7 vì 21/05 sau ngày chốt</td></tr>
                <tr><td>Không được tính</td><td>Không bù</td></tr>
              </tbody>
            </table>
            <p>Nếu thử việc từ 10/05, cả hai cách cộng dồn đều bù tháng 5, 6 và 7.</p>
            <p><b>Cộng phép ngay khi bắt đầu hợp đồng được tính phép</b> giúp nhân sự có phép ngay tháng ký, kể cả khi ký từ ngày chốt trở đi. Phép tháng này và phép bù chỉ dùng được từ ngày ký. Các tháng sau cộng theo ngày thêm phép đã cài đặt.</p>
            <p><b>Ví dụ</b> với ngày chốt 15, ngày cộng phép 7, mỗi tháng một ngày phép và chọn cộng dồn không tính tháng ký HĐ.</p>
            <table>
              <thead><tr><th>Nhân sự</th><th>Tắt</th><th>Bật</th></tr></thead>
              <tbody>
                <tr><td>Thử việc 10/08, chính thức 11/10</td><td>07/10 cộng 3 phép trước ngày ký</td><td>11/10 cộng 3 phép cho tháng 8, 9, 10</td></tr>
                <tr><td>Thử việc 17/08, chính thức 18/10</td><td>Tháng 10 chưa có phép<br />07/11 cộng 3 phép</td><td>18/10 cộng 2 phép cho tháng 9, 10<br />07/11 cộng 1 phép</td></tr>
              </tbody>
            </table>
          </div>
        </ModalDialog>, document.body)}
    </>
  );
}

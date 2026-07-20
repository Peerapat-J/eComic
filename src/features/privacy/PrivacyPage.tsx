import { Link } from 'react-router-dom';

export function PrivacyPage() {
  return (
    <main className="privacy-page app-shell">
      <header className="app-page-header privacy-page__header">
        <div>
          <p className="app-eyebrow">Privacy Notice</p>
          <h1>ข้อมูลการใช้งาน eComic</h1>
          <p>ฉบับสำหรับระบบอ่านการ์ตูนสาธารณะและรายงานผลโครงการ</p>
        </div>
        <Link className="app-button secondary-button" to="/">
          กลับหน้าหลัก
        </Link>
      </header>

      <article className="privacy-content app-panel">
        <section>
          <h2>เราเก็บอะไร</h2>
          <p>
            ระบบเก็บรหัส browser แบบไม่ระบุตัวบุคคล, session, route ที่เปิด,
            เวลา active, ความคืบหน้าการอ่าน, คะแนน, ประเภทอุปกรณ์,
            ระบบปฏิบัติการ, browser, ขนาดหน้าจอโดยประมาณ, แหล่งที่มา และประเทศ
            เพื่อวัดว่าการ์ตูนถูกใช้งานและอ่านจบมากน้อยเพียงใด
          </p>
        </section>
        <section>
          <h2>สิ่งที่คำว่า “ผู้เข้าชม” หมายถึง</h2>
          <p>
            ผู้เข้าชมใน Dashboard หมายถึง browser โดยประมาณ ไม่ใช่จำนวนคน
            นักเรียน หรือผู้ใช้งานที่ยืนยันตัวตน
            หนึ่งคนอาจถูกนับมากกว่าหนึ่งครั้งได้
          </p>
        </section>
        <section>
          <h2>IP และประเทศ</h2>
          <p>
            IP ใช้เพื่อรักษาความปลอดภัย ป้องกันการส่งข้อมูลผิดปกติ
            และระบุประเทศโดยประมาณ IP เต็มถูกเก็บไม่เกิน 30 วันแล้วลบถาวร
            ผู้ดูรายงานเห็นเฉพาะ IP ที่ปิดบางส่วน เฉพาะ Super Admin
            ที่มีสิทธิ์เท่านั้นจึงเปิดดู IP เต็มได้ และทุกครั้งจะถูกบันทึกใน
            Audit Log
          </p>
        </section>
        <section>
          <h2>ระยะเวลาเก็บข้อมูล</h2>
          <p>
            รายละเอียด session และ event เก็บไม่เกิน 5 ปี
            ส่วนข้อมูลสรุปรายวันและปีงบประมาณอาจเก็บต่อเพื่อดูแนวโน้มโครงการระยะยาว
          </p>
        </section>
        <section>
          <h2>ความเป็นส่วนตัวขณะอ่าน</h2>
          <p>
            Public Reader ไม่ขอชื่อ อีเมล หรือบัญชีผู้ใช้เพื่ออ่านการ์ตูน
            ระบบจำกัดข้อมูล referrer และ properties ที่รับเข้า และไม่ส่ง URL
            query หรือ hash ที่อาจมีข้อมูลละเอียดเข้า analytics
          </p>
        </section>
      </article>
    </main>
  );
}

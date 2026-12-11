# UzCloud — Zero-Knowledge Shifrlangan Bulutli Xotira Platformasi

**UzCloud** — Amazon S3 arxitekturasi asosida yaratilgan, to'liq **End-to-End (Zero-Knowledge) AES-256-GCM** shifrlangan bulutli xotira tizimi. Barcha fayllar, ularning nomlari, tavsiflari hamda bucket nomlari foydalanuvchi brauzerida shifrlanadi — server va tizim administratori ularni ko'ra olmaydi.

---

## 1. Tizim talablari

- **Node.js `v22.13+` yoki `v24 LTS` (tavsiya etiladi)** — yuklab olish: https://nodejs.org
- Loyiha Node.js ning o'rnatilgan modullaridan (`node:sqlite`, `node:crypto`, `node:http`) foydalanadi.
- **Hech qanday `npm install` yoki tashqi kutubxonalar talab qilinmaydi.**

Node.js versiyasini tekshirish:

```bash
node -v
```

---

## 2. Ishga tushirish yo'riqnomasi

### macOS va Linux da ishga tushirish

1. Terminalni oching va loyiha papkasiga kiring:
   ```bash
   cd /Users/mac/UzCloud
   ```
2. Serverni ishga tushiring:
   ```bash
   npm start
   ```
   *(yoki `node server.js`)*

### Windows (PowerShell yoki CMD) da ishga tushirish

1. `UzCloud` papkasini Windows kompyuteringizga ko'chiring (masalan, `C:\UzCloud`).
2. Papkani ochib, yuqori manzil satriga `cmd` (yoki `powershell`) deb yozib **Enter** bosing — yoki terminalda papkaga kiring:
   ```powershell
   cd C:\UzCloud
   ```
3. Serverni ishga tushiring:
   ```powershell
   npm start
   ```
   *(yoki `node server.js`)*

Server muvaffaqiyatli yonganda terminalda quyidagi xabar chiqadi:

```text
UzCloud Object Storage server ishga tushdi!
   Foydalanuvchi sahifasi : http://127.0.0.1:3000
   Shaxsiy kabinet        : http://127.0.0.1:3000/dashboard
   Alohida Admin Panel    : http://127.0.0.1:3000/admin (login: admin)
```

### Boshqa portda ishga tushirish (ixtiyoriy)

Agar `3000`-port band bo'lsa, boshqa port belgilashingiz mumkin:

- **macOS / Linux:**
  ```bash
  PORT=4000 node server.js
  ```
- **Windows PowerShell:**
  ```powershell
  $env:PORT=4000; node server.js
  ```
- **Windows CMD:**
  ```cmd
  set PORT=4000 && node server.js
  ```

### Serverni to'xtatish

Terminal oynasida **`Ctrl + C`** tugmalarini bosing.

---

## 3. Tizim sahifalari va kirish ma'lumotlari

Brauzerda (Chrome, Edge, Safari, Firefox) quyidagi manzillarni oching:

| Bo'lim | Manzil (URL) | Izoh |
| :--- | :--- | :--- |
| **Bosh sahifa (Landing)** | `http://127.0.0.1:3000` (yoki `http://localhost:3000`) | Tizim haqida ma'lumot, tariflar, kirish va ro'yxatdan o'tish |
| **Foydalanuvchi kabineti** | `http://127.0.0.1:3000/dashboard` | Xotira diagrammasi, S3 bucketlar, shifrlangan fayllar va to'lovlar |
| **Alohida Admin Panel** | `http://127.0.0.1:3000/admin` | Foydalanuvchi sahifalaridan to'liq ajratilgan boshqaruv konsoli |

### Administrator kirish ma'lumotlari

- **Manzil:** `http://127.0.0.1:3000/admin`
- **Login:** `admin`
- **Parol:** `Admin@UzCloud!2026`

> Admin login va parolini muhit o'zgaruvchilari orqali o'zgartirish mumkin:
> ```bash
> ADMIN_USERNAME=superadmin ADMIN_PASSWORD="Yangi@Parol2026" node server.js
> ```

---

## 4. Foydalanuvchi qo'llanmasi

### 4.1. Ro'yxatdan o'tish va 500 MB bepul bonus
1. Bosh sahifaning yuqori o'ng burchagidagi **"Ro'yxatdan o'tish"** tugmasini bosing.
2. Yaroqli **Email** kiriting va bazada mavjud bo'lmagan **Login** tanlang (tizim login bo'shligini real vaqtda tekshiradi).
3. Talabga mos kuchli **Parol** yarating:
   - Kamida **8 ta belgi**
   - Kamida bitta **katta harf** (`A-Z`)
   - Kamida bitta **kichik harf** (`a-z`)
   - Kamida bitta **raqam** (`0-9`)
   - Kamida bitta **maxsus belgi** (`!@#$%^&*...`)
4. **"Maxfiylik siyosati va Foydalanish shartlari"** havolasini ochib o'qib chiqing va rozilik katakchasini (`✓`) belgilang.
5. Hisob yaratilgan zahoti sizga avtomatik **1 oy (30 kun) muddatga 500 MB bepul bonus** beriladi va kabinetda ko'rinadi.

### 4.2. S3 Bucketlar yaratish va fayllarni boshqarish
1. Kabinetdagi **"Yangi bucket"** tugmasi orqali alohida saqlash bo'limlari yarating (masalan: *Mening rasmlarim*, *Mening fayllarim*, *Muhim hujjatlar*), rang va ikonka tanlang.
2. **"Fayl yuklash"** tugmasini bosing (yoki faylni sichqoncha bilan yuklash maydoniga tashlang), bucketni tanlang va fayl uchun **Tavsif (izoh)** yozing.
3. Fayl yuklanishidan oldin brauzeringizda **AES-256-GCM** algoritmi bilan shifrlanadi.
4. Fayllar jadvalida har bir obyekt bo'yicha quyidagi amallar mavjud:
   - **Qidirish:** Fayl nomi va tavsifi bo'yicha tezkor qidiruv.
   - **Ko'rish (Preview):** Rasm, matn, PDF, audio va videolarni brauzerda shifrdan chiqarib ko'rish.
   - **Tahrirlash:** Fayl nomi, tavsifi yoki bucketini o'zgartirish.
   - **Yuklab olish:** Brauzerda shifrdan chiqarib asl holida saqlash.
   - **O'chirish:** Faylni bulutdan o'chirish va band bo'lgan joyni darhol bo'shatish.

### 4.3. Xotira diagrammasi
**"Xotira va Diagramma"** bo'limida siz quyidagilarni jonli grafiklarda ko'rasiz:
- **Band joy** va **Bo'sh joy** foiz va hajm ko'rinishidagi doiraviy (donut) diagramma;
- **Bonus (500 MB)**, **Oylik** va **Doimiy** xotiralar tarkibi;
- Har bir bucket qancha joy egallaganini ko'rsatuvchi taqsimot grafigi.

### 4.4. Xotira sotib olish (Tariflar — O'zbek so'mida)
**"Tariflar va To'lov"** bo'limidan oylik (arzonroq, 30 kunlik) yoki doimiy (umrbod, bir martalik) tariflarni tanlab **Uzcard, Humo, Payme, Click, Visa, Mastercard** orqali faollashtirishingiz mumkin:

| Hajm | Oylik tarif (30 kun) | Doimiy xotira (Umrbod) |
| :--- | :--- | :--- |
| **1 GB** | 10 000 so'm / oy | 45 000 so'm |
| **5 GB** | 40 000 so'm / oy | 160 000 so'm |
| **10 GB** | 70 000 so'm / oy | 275 000 so'm |
| **25 GB** | 150 000 so'm / oy | 490 000 so'm |
| **50 GB** | 250 000 so'm / oy | 790 000 so'm |

---

## 5. Admin Panel va Zero-Knowledge xavfsizlik

- Admin Panel (`http://127.0.0.1:3000/admin`) foydalanuvchi interfeysidan mutlaqo alohida ishlaydi va alohida sessiya bilan himoyalangan.
- Administrator quyidagilarni ko'ra oladi:
  - Barcha ro'yxatdan o'tgan foydalanuvchilar ro'yxati (login, email, ro'yxatdan o'tgan sana);
  - Har bir foydalanuvchining 500 MB bonus holati, oylik, doimiy, jami, band va bo'sh xotirasi;
  - Bucketlar va shifrlangan obyektlar soni hamda o'zbek so'midagi xaridlar statistikasi.
- **Administrator foydalanuvchi fayllarini ko'ra olmaydi:** Barcha fayllar `data/objects/*.enc` ko'rinishida shifrlangan holda saqlanadi; ularning nomi, tavsifi va mazmuni faqat foydalanuvchining paroli orqali brauzerda ochiladi.

---

## 6. Loyiha tuzilmasi

```text
UzCloud/
├── server.js               # Asosiy HTTP server va marshrutlash
├── package.json            # Loyiha sozlamalari (npm start)
├── README.md               # To'liq foydalanish qo'llanmasi
├── src/
│   ├── db.js               # SQLite baza sxemasi va admin yaratish
│   ├── crypto.js           # Parol xeshlash (scrypt) va validatsiya
│   ├── auth.js             # Foydalanuvchi va admin sessiya boshqaruvi
│   ├── pricing.js          # O'zbek so'midagi tariflar va kvota hisoblagich
│   └── routes/
│       ├── userAuth.js     # Ro'yxatdan o'tish, kirish, login tekshirish
│       ├── storage.js      # S3 bucketlar va shifrlangan obyektlar API
│       ├── billing.js      # Tariflar va xarid tarixi API
│       └── admin.js        # Alohida Admin Panel API
├── public/
│   ├── index.html          # Bosh sahifa + kirish/ro'yxatdan o'tish
│   ├── dashboard.html      # Foydalanuvchi S3 kabineti
│   ├── admin.html          # Alohida Admin Konsol
│   ├── css/                # main.css, landing.css, dashboard.css, admin.css
│   └── js/                 # crypto-client.js, api.js, landing.js, dashboard.js, admin.js
└── data/                   # Avtomatik yaratiladi (baza va shifrlangan fayllar)
    ├── uzcloud.db          # SQLite ma'lumotlar bazasi
    └── objects/            # Shifrlangan obyekt fayllari (*.enc)
```

---

## 7. Muhim eslatmalar va muammolarni hal qilish

- **Web Crypto API talabi:** Brauzerda shifrlash (`crypto.subtle`) ishlashi uchun sahifani albatta `http://127.0.0.1:3000` yoki `http://localhost:3000` (yoki HTTPS) orqali oching.
- **Yangi tabda kalitni ochish:** Xavfsizlik uchun shifrlash kaliti faqat joriy tab sessiyasida (`sessionStorage`) saqlanadi. Brauzerni yopib qayta ochsangiz, kabinet parolingizni qayta kiritib shifrlangan xotirani ochishni so'raydi.
- **`node:sqlite` xatoligi chiqsa:** `node -v` orqali Node.js versiyasini tekshiring va `v22.13+` yoki `v24 LTS` versiyasiga yangilang.
- **Bazani tozalab noldan boshlash:** Serverni to'xtatib `data/` papkasini o'chiring va `npm start` ni qayta ishga tushiring — yangi baza va standart admin hisobi avtomatik yaratiladi.

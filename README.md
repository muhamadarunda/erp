# MFG FLOW — Manufacturing Operations Management System

**MFG FLOW** merupakan aplikasi manajemen operasional manufaktur berbasis web yang mengintegrasikan pengelolaan persediaan bahan baku, perencanaan produksi berbasis *Bill of Materials* (BOM), pengadaan material (*Purchase Request*), pencatatan aktivitas produksi, dan pengendalian kualitas produk (*Quality Control*).

Aplikasi ini dibangun sebagai simulasi sistem informasi industri untuk perusahaan manufaktur skala kecil hingga menengah menggunakan studi kasus perusahaan fiktif **PT Sinar Komponen Nusantara** (produsen komponen logam dan *Steel Mounting Bracket*).

> **Disclaimer:** Seluruh data perusahaan, pengguna, pemasok, transaksi, dan angka operasional di dalam aplikasi ini adalah data simulasi untuk keperluan portofolio pengembangan sistem informasi industri.

---

## 1. Permasalahan Industri yang Diselesaikan

### Permasalahan Utama
Keterlambatan proses produksi akibat ketidaksesuaian antara kebutuhan material produksi (*Bill of Materials*) dan ketersediaan stok bahan baku aktual di gudang.

### Permasalahan Pendukung
- Stok bahan baku sulit dipantau secara terpusat beserta ambang batas *minimum stock*.
- Perencanaan kebutuhan material oleh PPIC belum terhubung otomatis dengan saldo persediaan gudang.
- Permintaan pembelian bahan baku (*Purchase Request*) atas kekurangan produksi tidak terdokumentasi dengan baik.
- Pengeluaran material untuk produksi sulit ditelusuri jejak auditnya.
- Hasil produksi harian dan produk cacat (*defect*) belum tercatat secara sistematis.
- Hasil inspeksi *Quality Control* (QC) belum terhubung langsung dengan penambahan stok barang jadi (*Finished Goods*).

---

## 2. Solusi dan Alur Bisnis Terintegrasi

1. **PPIC** membuat **Production Order** untuk produk jadi (misal: *Steel Mounting Bracket*).
2. Sistem otomatis membaca **Bill of Materials (BOM)** dan menyimpan *snapshot* kebutuhan material pada order tersebut.
3. Sistem membandingkan kebutuhan material dengan stok tersedia dan menghitung **Shortage** (`MAX(Required - Available, 0)`).
4. **PPIC** menekan tombol **Generate Purchase Request** untuk membuat permintaan pembelian khusus atas material yang mengalami kekurangan.
5. **Purchasing** memeriksa dan menyetujui (*Approve*) **Purchase Request**.
6. **Warehouse** mencatat penerimaan material (**Receive Materials**) yang otomatis menambah stok bahan baku, mencatat **Inventory Movement (`RECEIPT`)**, dan memperbarui status kesiapan order menjadi **`READY`**.
7. **Warehouse** mengeluarkan bahan baku ke lantai produksi (**Issue Materials**) dalam satu transaksi database atomik yang mengurangi stok bahan baku, mencatat **Inventory Movement (`ISSUE`)**, dan mengubah status order menjadi **`IN_PROGRESS`**.
8. **Operator** mencatat realisasi hasil produksi dan jumlah *defect* (**Production Log**). Saat total produksi mencapai *Planned Quantity*, status order otomatis berubah menjadi **`WAITING_QC`**.
9. **QC Inspector** melakukan inspeksi akhir pada halaman **QC Inspection** (`Passed Quantity + Rejected Quantity = Inspected Quantity`).
10. Hanya **Passed Quantity** yang otomatis ditambahkan ke stok **Finished Goods** melalui **Inventory Movement (`FINISHED_GOODS_RECEIPT`)**, sedangkan produk *rejected* tidak masuk ke persediaan barang jadi. Status Production Order berubah menjadi **`COMPLETED`**.

---

## 3. Teknologi yang Digunakan

- **Framework:** Next.js 15 (App Router, Node.js Runtime, Server Components & Server Actions)
- **Language:** TypeScript
- **Styling:** Tailwind CSS
- **Database:** SQLite (berjalan lokal tanpa instalasi server database tambahan)
- **ORM:** Prisma ORM (`@prisma/client` v6)
- **Validation:** Zod
- **Authentication & Session:** Credentials Login dengan `bcryptjs` password hashing & signed HTTP-only cookie (`jose`)
- **Icons:** Lucide React

---

## 4. Struktur Modul & Folder

```text
src/
├── app/
│   ├── (auth)/login/                 # Halaman login & daftar akun demo interaktif
│   └── (dashboard)/                  # Layout utama dengan proteksi sesi & role
│       ├── dashboard/                # KPI operasional, grafik produksi, alert stok
│       ├── master-data/
│       │   ├── items/                # Item Master (Raw Material & Finished Good)
│       │   ├── bom/                  # Bill of Materials & kalkulator simulasi
│       │   └── suppliers/            # Supplier Master
│       ├── inventory/
│       │   ├── stock/                # Stock Overview & Stock Adjustment resmi
│       │   └── movements/            # Histori pergerakan stok (Inventory Ledger)
│       ├── procurement/
│       │   └── requests/             # Purchase Request, Approval, & Goods Receipt
│       ├── production/
│       │   └── orders/               # Daftar & Detail Production Order, Issue, Log
│       ├── quality/
│       │   └── inspections/          # Antrean WAITING_QC, Form Inspeksi, Pass Rate
│       ├── reports/                  # 5 Laporan Operasional + Filter Tanggal + CSV
│       └── users/                    # Manajemen pengguna demo (Khusus ADMIN)
├── components/
│   ├── layout/AppShell.tsx           # Sidebar navigasi berbasis role & header
│   ├── shared/                       # StatusBadge & CsvExportButton
│   └── modules/                      # Client components interaktif per modul
└── lib/
    ├── actions/                      # Server Actions dengan Prisma Transaction
    ├── auth/session.ts               # Verifikasi JWT cookie & RBAC server-side
    ├── db/prisma.ts                  # Prisma Client singleton
    └── validations/schemas.ts        # Skema validasi server-side Zod
prisma/
├── schema.prisma                     # Skema database relasional SQLite
└── seed.ts                           # Script seed data awal PT Sinar Komponen Nusantara
scripts/
└── test-flow.ts                      # Script verifikasi otomatis 7 skenario bisnis
```

---

## 5. Struktur Database (Prisma Models)

- **`User`**: Data pengguna, hash password, dan role (`ADMIN`, `PPIC`, `PURCHASING`, `WAREHOUSE`, `OPERATOR`, `QC`, `MANAGEMENT`).
- **`Supplier`**: Data pemasok bahan baku.
- **`Item`**: Master barang (`RAW_MATERIAL` dan `FINISHED_GOOD`), `minimumStock`, dan `currentStock`.
- **`BOMItem`**: Komposisi bahan baku per 1 unit produk jadi.
- **`PurchaseRequest`** & **`PurchaseRequestItem`**: Dokumen permintaan pembelian beserta rincian item yang diminta dan diterima.
- **`GoodsReceipt`** & **`GoodsReceiptItem`**: Dokumen penerimaan barang gudang atas Purchase Request yang disetujui.
- **`ProductionOrder`** & **`ProductionOrderMaterial`**: Dokumen perintah produksi beserta *snapshot* kebutuhan material BOM saat order dibuat.
- **`ProductionLog`**: Catatan hasil produksi harian dan kuantitas *defect* oleh operator.
- **`QualityInspection`**: Catatan hasil pemeriksaan QC (*inspected*, *passed*, *rejected*).
- **`InventoryTransaction`**: Buku besar mutasi stok (`OPENING`, `RECEIPT`, `ISSUE`, `FINISHED_GOODS_RECEIPT`, `ADJUSTMENT`) lengkap dengan `balanceAfter`.

---

## 6. Akun Demo Berdasarkan Role

Seluruh akun demo menggunakan password: **`demo123`**

| Role | Email | Tanggung Jawab Utama |
| :--- | :--- | :--- |
| **ADMIN** | `admin@mfgflow.local` | Mengelola keseluruhan aplikasi, akses lintas modul, dan manajemen user |
| **PPIC** | `ppic@mfgflow.local` | Mengelola BOM, membuat Production Order, & Generate Purchase Request |
| **PURCHASING** | `purchasing@mfgflow.local` | Memeriksa, menyetujui (*Approve*), atau menolak Purchase Request |
| **WAREHOUSE** | `warehouse@mfgflow.local` | Menerima material PR (*Receive*) & mengeluarkan material ke produksi (*Issue*) |
| **OPERATOR** | `operator@mfgflow.local` | Mencatat hasil aktivitas produksi harian dan produk *defect* |
| **QC** | `qc@mfgflow.local` | Melakukan pemeriksaan kualitas akhir & transfer ke stok Finished Goods |
| **MANAGEMENT** | `manager@mfgflow.local` | Memantau KPI eksekutif di Dashboard dan mengunduh laporan CSV |

---

## 7. Cara Instalasi dan Menjalankan Aplikasi di Localhost

### Prasyarat
- Node.js (v18+ atau v20/v22) dan npm.

### Langkah-langkah
1. **Salin file environment** (jika `.env` belum tersedia):
   ```bash
   cp .env.example .env
   ```
2. **Instal dependensi proyek**:
   ```bash
   npm install
   ```
3. **Jalankan migrasi database SQLite**:
   ```bash
   npx prisma migrate dev
   ```
4. **Jalankan seed data demo awal**:
   ```bash
   npm run db:seed
   ```
5. **Jalankan development server**:
   ```bash
   npm run dev
   ```
6. Buka browser dan akses: **`http://localhost:3000`**

### Script NPM yang Tersedia
- `npm run dev` — Menjalankan server development Next.js di `http://localhost:3000`.
- `npm run build` — Menjalankan `prisma generate` dan membangun aplikasi untuk produksi (`next build`).
- `npm run start` — Menjalankan server hasil build produksi.
- `npm run db:seed` — Mengisi ulang database dengan kondisi awal simulasi (**PO-2026-0001** berstatus `WAITING_MATERIAL`).
- `npm run db:reset` — Mereset skema database SQLite dari awal dan menjalankan ulang `db:seed`.
- `npm run test:flow` — Menjalankan pengujian otomatis 7 skenario bisnis dari awal hingga selesai beserta pengujian negatif.

---

## 8. Panduan Alur Demonstrasi Aplikasi (7 Skenario Utama)

Setelah menjalankan `npm run db:seed`, database berada pada kondisi awal siap demo:
- **Stok Awal**: Steel Plate 2mm (`70 KG`), Hex Bolt M10 (`120 PCS`), Powder Coating (`8 KG`), Steel Mounting Bracket (`5 PCS`).
- **Order Demo**: `PO-2026-0001` untuk memproduksi **40 PCS Steel Mounting Bracket** (Status: `WAITING_MATERIAL`).

1. **Skenario 1 (Periksa Kebutuhan Material)**: Login sebagai `ppic@mfgflow.local` (`demo123`), buka detail `PO-2026-0001`. Tabel menampilkan kebutuhan Steel Plate `80 KG` (Kurang `10 KG`), Hex Bolt `160 PCS` (Kurang `40 PCS`), dan Powder Coating `6 KG` (`Available`).
2. **Skenario 2 (Generate Purchase Request)**: Klik tombol **Generate Purchase Request**. Sistem membuat `PR-2026-0001` yang hanya berisi Steel Plate `10 KG` dan Hex Bolt `40 PCS`.
3. **Skenario 3 (Persetujuan Pembelian)**: Login sebagai `purchasing@mfgflow.local`, buka menu **Purchase Requests**, lalu klik **Approve** pada `PR-2026-0001`. Status berubah menjadi `APPROVED`.
4. **Skenario 4 (Penerimaan Barang Gudang)**: Login sebagai `warehouse@mfgflow.local`, buka menu **Purchase Requests**, klik **Receive Materials** pada `PR-2026-0001`, dan konfirmasi penerimaan penuh. Stok Steel Plate menjadi `80 KG`, Hex Bolt menjadi `160 PCS`, status PR menjadi `RECEIVED`, dan status `PO-2026-0001` otomatis menjadi `READY`.
5. **Skenario 5 (Pengeluaran Bahan Baku)**: Masih sebagai Warehouse, buka detail `PO-2026-0001` lalu klik **Issue Materials**. Stok Steel Plate berkurang `80 KG` (sisa `0`), Hex Bolt berkurang `160 PCS` (sisa `0`), Powder Coating berkurang `6 KG` (sisa `2 KG`), dan status order berubah menjadi `IN_PROGRESS`.
6. **Skenario 6 (Pencatatan Produksi)**: Login sebagai `operator@mfgflow.local`, buka detail `PO-2026-0001`, input **Quantity Produced: `40`** dan **Defect Quantity: `2`**, lalu simpan. Status order berubah menjadi `WAITING_QC`.
7. **Skenario 7 (Inspeksi QC & Penambahan Barang Jadi)**: Login sebagai `qc@mfgflow.local`, buka menu **QC Inspection**, pilih `PO-2026-0001`, input **Inspected: `40`**, **Passed: `38`**, **Rejected: `2`**, lalu simpan. Stok *Steel Mounting Bracket* bertambah `+38 PCS` (dari `5 PCS` menjadi `43 PCS`), sedangkan `2 PCS` produk *rejected* tidak masuk stok barang jadi. Status order berubah menjadi `COMPLETED`.

---

## 9. Batasan Fitur Versi MVP

- Dirancang sebagai *Modular Monolith* untuk simulasi operasional manufaktur internal (tidak mencakup modul akuntansi keuangan, *payroll*, HR, CRM, perpajakan, atau integrasi PLC/IoT mesin).
- Menggunakan validasi stok aktual di dalam transaksi database ketika pengeluaran material dilakukan (*atomic stock check*), tanpa *multi-order soft reservation engine* yang kompleks.
- Inspeksi QC dilakukan sebagai *final inspection* ketika order produksi telah menyelesaikan kuantitas rencana (*Planned Quantity*).

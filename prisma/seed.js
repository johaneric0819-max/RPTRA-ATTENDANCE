const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");

const prisma = new PrismaClient();

function sha256(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

function encryptText(plainText) {
  const secret =
    process.env.AUTH_SECRET ||
    "fallback-development-secret-change-in-production-32chars";
  const key = crypto.createHash("sha256").update(secret).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(String(plainText), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

function getWibDateStr(daysAgo = 0) {
  const d = new Date(Date.now() - daysAgo * 86400000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

async function main() {
  console.log("Memulai seeding database Absensi Digital PJLP RPTRA...");

  // 1. Seed Roles
  const roleDefs = [
    { code: "SUPER_ADMIN", name: "Super Admin", description: "Akses penuh seluruh sistem, RPTRA, QR, Telegram, dan Audit Log" },
    { code: "ADMIN_RPTRA", name: "Admin RPTRA", description: "Mengelola dan memantau absensi pegawai pada RPTRA binaan" },
    { code: "KOORDINATOR_PJLP", name: "Koordinator PJLP", description: "Memantau kehadiran dan rekapitulasi pegawai PJLP" },
    { code: "PEGAWAI_PJLP", name: "Pegawai PJLP", description: "Melakukan absensi QR + GPS dan melihat riwayat pribadi" },
  ];

  const roles = {};
  for (const r of roleDefs) {
    roles[r.code] = await prisma.role.upsert({
      where: { code: r.code },
      create: r,
      update: { name: r.name, description: r.description },
    });
  }

  // 2. Seed RPTRA & Locations
  const rptraDefs = [
    {
      code: "RPTRA-KLT",
      name: "RPTRA Kalijodo",
      address: "Jl. Kepanduan II, Pejagalan, Penjaringan, Jakarta Utara",
      kelurahan: "Pejagalan",
      kecamatan: "Penjaringan",
      kota: "Jakarta Utara",
      latitude: -6.14045,
      longitude: 106.79031,
      radiusMeters: 75,
    },
    {
      code: "RPTRA-BKT",
      name: "RPTRA Taman Banteng",
      address: "Jl. Taman Banteng Selatan, Pasar Baru, Sawah Besar, Jakarta Pusat",
      kelurahan: "Pasar Baru",
      kecamatan: "Sawah Besar",
      kota: "Jakarta Pusat",
      latitude: -6.17018,
      longitude: 106.83512,
      radiusMeters: 60,
    },
    {
      code: "RPTRA-TBG",
      name: "RPTRA Tebet Eco",
      address: "Jl. Tebet Barat Raya, Tebet Barat, Tebet, Jakarta Selatan",
      kelurahan: "Tebet Barat",
      kecamatan: "Tebet",
      kota: "Jakarta Selatan",
      latitude: -6.23772,
      longitude: 106.85318,
      radiusMeters: 65,
    },
  ];

  const rptras = [];
  for (const item of rptraDefs) {
    const r = await prisma.rPTRA.upsert({
      where: { code: item.code },
      create: {
        code: item.code,
        name: item.name,
        address: item.address,
        kelurahan: item.kelurahan,
        kecamatan: item.kecamatan,
        kota: item.kota,
        isActive: true,
      },
      update: { name: item.name, address: item.address },
    });

    const existingLoc = await prisma.rPTRALocation.findFirst({
      where: { rptraId: r.id, isPrimary: true },
    });
    const loc = existingLoc
      ? existingLoc
      : await prisma.rPTRALocation.create({
          data: {
            rptraId: r.id,
            label: `Titik Utama ${item.name}`,
            address: item.address,
            latitude: item.latitude,
            longitude: item.longitude,
            radiusMeters: item.radiusMeters,
            isPrimary: true,
            isActive: true,
          },
        });
    rptras.push({ rptra: r, location: loc });
  }

  // 3. Seed Users & Employees (development demo accounts)
  const passwordHash = await bcrypt.hash("Pjlp2026!", 12);

  // Super Admin
  const superAdmin = await prisma.user.upsert({
    where: { username: "superadmin" },
    create: {
      username: "superadmin",
      email: "superadmin@rptra.jakarta.go.id",
      passwordHash,
      roleId: roles.SUPER_ADMIN.id,
      isActive: true,
    },
    update: {},
  });

  // Admin RPTRA Kalijodo
  await prisma.user.upsert({
    where: { username: "admin.kalijodo" },
    create: {
      username: "admin.kalijodo",
      email: "admin.kalijodo@rptra.jakarta.go.id",
      passwordHash,
      roleId: roles.ADMIN_RPTRA.id,
      rptraId: rptras[0].rptra.id,
      isActive: true,
    },
    update: {},
  });

  // Koordinator PJLP Kalijodo
  await prisma.user.upsert({
    where: { username: "koordinator.kalijodo" },
    create: {
      username: "koordinator.kalijodo",
      email: "koordinator.kalijodo@rptra.jakarta.go.id",
      passwordHash,
      roleId: roles.KOORDINATOR_PJLP.id,
      rptraId: rptras[0].rptra.id,
      isActive: true,
    },
    update: {},
  });

  // Sample PJLP Employees
  const empDefs = [
    { username: "ahmad.fauzi", fullName: "Ahmad Fauzi", nik: "3172011205940001", gender: "LAKI_LAKI", position: "Pengelola RPTRA", rptraIdx: 0, phone: "081288110001" },
    { username: "siti.rahma", fullName: "Siti Rahmawati", nik: "3172015408960002", gender: "PEREMPUAN", position: "Petugas Kebersihan & Taman", rptraIdx: 0, phone: "081288110002" },
    { username: "budi.santoso", fullName: "Budi Santoso", nik: "3172010903920003", gender: "LAKI_LAKI", position: "Petugas Keamanan RPTRA", rptraIdx: 0, phone: "081288110003" },
    { username: "dewi.lestari", fullName: "Dewi Lestari", nik: "3171024411950004", gender: "PEREMPUAN", position: "Pengelola RPTRA", rptraIdx: 1, phone: "081288110004" },
    { username: "rizky.pratama", fullName: "Rizky Pratama", nik: "3174031807930005", gender: "LAKI_LAKI", position: "Petugas Pemeliharaan", rptraIdx: 2, phone: "081288110005" },
  ];

  const createdEmployees = [];
  for (const e of empDefs) {
    const rptraTarget = rptras[e.rptraIdx].rptra;
    const u = await prisma.user.upsert({
      where: { username: e.username },
      create: {
        username: e.username,
        email: `${e.username}@rptra.jakarta.go.id`,
        passwordHash,
        roleId: roles.PEGAWAI_PJLP.id,
        rptraId: rptraTarget.id,
        isActive: true,
      },
      update: {},
    });
    const emp = await prisma.employee.upsert({
      where: { nik: e.nik },
      create: {
        userId: u.id,
        rptraId: rptraTarget.id,
        fullName: e.fullName,
        nik: e.nik,
        phone: e.phone,
        email: `${e.username}@rptra.jakarta.go.id`,
        address: `Jakarta — Area ${rptraTarget.name}`,
        gender: e.gender,
        position: e.position,
        status: "AKTIF",
      },
      update: {},
    });
    createdEmployees.push(emp);
  }

  // 4. Default Work Schedule
  const existingSchedule = await prisma.workSchedule.findFirst({ where: { isDefault: true } });
  if (!existingSchedule) {
    await prisma.workSchedule.create({
      data: {
        name: "Jadwal Reguler PJLP RPTRA",
        workDays: [1, 2, 3, 4, 5, 6, 7],
        checkInStart: "06:30",
        checkInDeadline: "06:30",
        lateToleranceMin: 5,
        checkOutTime: "18:00",
        isDefault: true,
        isActive: true,
      },
    });
  }

  // 5. Initial Active QR Codes for each RPTRA
  for (const { rptra, location } of rptras) {
    const activeQr = await prisma.qRCodeToken.findFirst({
      where: { rptraId: rptra.id, isActive: true, expiresAt: { gt: new Date() } },
    });
    if (!activeQr) {
      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = sha256(rawToken);
      const qr = await prisma.qRCodeToken.create({
        data: {
          rptraId: rptra.id,
          locationId: location.id,
          tokenHash,
          encryptedToken: "",
          label: `QR Harian ${rptra.name}`,
          scope: "BOTH",
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          isActive: true,
          createdById: superAdmin.id,
        },
      });
      await prisma.qRCodeToken.update({
        where: { id: qr.id },
        data: {
          encryptedToken: encryptText(
            JSON.stringify({ tokenId: qr.id, rptraId: rptra.id, rawToken })
          ),
        },
      });
    }
  }

  // 6. Default System Settings & Telegram Settings
  const defaultSettings = [
    { key: "institution_name", value: "Dinas PPAPP Provinsi DKI Jakarta — Pengelola RPTRA", description: "Nama instansi resmi pada laporan" },
    { key: "max_gps_accuracy_meters", value: "150", description: "Batas toleransi akurasi GPS maksimal (meter)" },
    { key: "default_radius_meters", value: "50", description: "Radius default lokasi RPTRA (meter)" },
    { key: "default_qr_validity_hours", value: "24", description: "Masa berlaku default QR Code (jam)" },
    { key: "suspicious_speed_kmh", value: "120", description: "Ambang batas kecepatan perpindahan GPS mencurigakan (km/jam)" },
    { key: "session_expiry_hours", value: "12", description: "Masa berlaku sesi login (jam)" },
  ];
  for (const s of defaultSettings) {
    await prisma.systemSetting.upsert({
      where: { key: s.key },
      create: s,
      update: {},
    });
  }

  const tgExisting = await prisma.telegramSetting.findFirst();
  if (!tgExisting) {
    await prisma.telegramSetting.create({
      data: {
        botName: "Absensi PJLP RPTRA Bot",
        defaultChatId: process.env.TELEGRAM_CHAT_ID || "",
        isEnabled: true,
        notifyCheckIn: true,
        notifyCheckOut: true,
        notifySuspicious: true,
      },
    });
  }

  // 7. Development historical attendance (last 5 days for dev preview)
  if (process.env.NODE_ENV !== "production") {
    for (let d = 1; d <= 5; d++) {
      const dateStr = getWibDateStr(d);
      for (let i = 0; i < createdEmployees.length; i++) {
        const emp = createdEmployees[i];
        const exists = await prisma.attendance.findUnique({
          where: { employeeId_attendanceDate: { employeeId: emp.id, attendanceDate: dateStr } },
        });
        if (!exists) {
          const isLate = (i + d) % 4 === 0;
          const checkInHour = isLate ? "08:18" : "07:35";
          const checkInAt = new Date(`${dateStr}T${checkInHour}:00+07:00`);
          const checkOutAt = new Date(`${dateStr}T16:08:00+07:00`);
          await prisma.attendance.create({
            data: {
              employeeId: emp.id,
              rptraId: emp.rptraId,
              attendanceDate: dateStr,
              status: isLate ? "TERLAMBAT" : "HADIR",
              lateMinutes: isLate ? 18 : 0,
              checkInAt,
              checkInLat: -6.14045,
              checkInLng: 106.79031,
              checkInAccuracy: 12,
              checkInDistance: 14.5,
              checkInLocationStatus: "VALID",
              checkOutAt,
              checkOutLat: -6.14046,
              checkOutLng: 106.79032,
              checkOutAccuracy: 14,
              checkOutDistance: 16.2,
              checkOutLocationStatus: "VALID",
            },
          });
        }
      }
    }
  }

  console.log("Seeding selesai! Akun dev default (password: Pjlp2026!):");
  console.log("- Super Admin : superadmin");
  console.log("- Admin RPTRA : admin.kalijodo");
  console.log("- Koordinator : koordinator.kalijodo");
  console.log("- Pegawai PJLP: ahmad.fauzi, siti.rahma, budi.santoso, dewi.lestari, rizky.pratama");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

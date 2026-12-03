import "./globals.css";

export const metadata = {
  title: "Absensi Digital PJLP RPTRA",
  description:
    "PRESISI · TERINTEGRASI · TRANSPARAN — Sistem Absensi Digital Pegawai PJLP RPTRA",
};

export default function RootLayout({ children }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body className="font-sans bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}

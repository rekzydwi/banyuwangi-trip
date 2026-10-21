import Link from "next/link";

export function Footer() {
  return (
    <footer className="bg-slate-900 text-slate-300 pt-16 pb-12 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 pb-12 border-b border-slate-800">
          {/* Brand Info */}
          <div className="md:col-span-1 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white font-bold shadow-md">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-5 h-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="m8 3 4 8 5-5 5 15H2L8 3z" />
                </svg>
              </div>
              <span className="text-xl font-bold text-white">
                Banyuwangi<span className="text-emerald-400">Trip</span>
              </span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Platform reservasi paket open trip & private tour terpercaya di Banyuwangi. Jelajahi Kawah Ijen, Baluran, hingga Pulau Menjangan dengan pemandu lokal berlisensi.
            </p>
            <div className="pt-2 text-xs text-emerald-400 font-semibold flex items-center gap-2">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Sistem Kuota & Konfirmasi Otomatis
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-sm font-bold uppercase tracking-wider text-white mb-4">
              Destinasi Populer
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="#paket-wisata" className="hover:text-emerald-400 transition-colors">
                  Midnight Tour Kawah Ijen Blue Fire
                </Link>
              </li>
              <li>
                <Link href="#paket-wisata" className="hover:text-emerald-400 transition-colors">
                  Safari Savana Bekol Baluran
                </Link>
              </li>
              <li>
                <Link href="#paket-wisata" className="hover:text-emerald-400 transition-colors">
                  Snorkeling Pulau Menjangan & Tabuhan
                </Link>
              </li>
              <li>
                <Link href="#paket-wisata" className="hover:text-emerald-400 transition-colors">
                  Sunset & Surfing Pulau Merah
                </Link>
              </li>
            </ul>
          </div>

          {/* Kebijakan & Transaksi */}
          <div>
            <h4 className="text-sm font-bold uppercase tracking-wider text-white mb-4">
              Kebijakan & Layanan
            </h4>
            <ul className="space-y-2 text-xs">
              <li>
                <span className="text-emerald-400 font-medium">
                  Kebijakan Refund H-10:
                </span>
                <p className="text-slate-400 text-[11px] mt-0.5">
                  Pembatalan sebelum H-10 pengembalian dana 100%, pada/setelah H-10 sebesar 50%. Uang muka (DP) non-refundable.
                </p>
              </li>
              <li className="pt-2">
                <span className="text-emerald-400 font-medium">
                  Aturan Last-Minute:
                </span>
                <p className="text-slate-400 text-[11px] mt-0.5">
                  Pemesanan mendekati jadwal ditinjau oleh admin untuk memastikan ketersediaan kursi & logistik.
                </p>
              </li>
            </ul>
          </div>

          {/* Kontak & Alamat */}
          <div>
            <h4 className="text-sm font-bold uppercase tracking-wider text-white mb-4">
              Pusat Informasi
            </h4>
            <ul className="space-y-2.5 text-xs text-slate-400">
              <li className="flex items-start gap-2">
                <svg className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                </svg>
                <span>Jl. Stasiun Karangasem, Glagah, Kabupaten Banyuwangi, Jawa Timur 68432</span>
              </li>
              <li className="flex items-center gap-2">
                <svg className="w-4 h-4 text-emerald-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
                <span>support@banyuwangitrip.com</span>
              </li>
              <li className="flex items-center gap-2">
                <svg className="w-4 h-4 text-emerald-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
                </svg>
                <span>WhatsApp: +62 812-3456-7890</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom copyright & payment gateway badges */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} Banyuwangi Trip. Seluruh hak cipta dilindungi.</p>
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-semibold text-slate-400">Pembayaran Terverifikasi:</span>
            <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400">
              <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700">QRIS</span>
              <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700">BCA</span>
              <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700">Mandiri</span>
              <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700">GoPay</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

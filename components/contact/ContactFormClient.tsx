"use client";

import { useState } from "react";

function WhatsAppIcon({ className = "w-4 h-4 shrink-0" }: { className?: string }) {
  return (
    <svg className={className} fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
    </svg>
  );
}

export function ContactFormClient() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [hp, setHp] = useState(""); // Honeypot anti-spam

  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !phone.trim() || !message.trim()) {
      setErrorMsg("Mohon lengkapi seluruh kolom formulir yang wajib diisi.");
      return;
    }

    try {
      setLoading(true);
      setErrorMsg(null);
      setSuccessMsg(null);

      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          subject: subject.trim() || undefined,
          message: message.trim(),
          hp,
        }),
      });

      const json = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(json?.message || "Gagal mengirim pesan kontak.");
      }

      setSuccessMsg(
        json?.message ||
          "Terima kasih! Pesan Anda berhasil dikirim ke tim admin Banyuwangi Trip. Kami akan segera menghubungi Anda."
      );
      setName("");
      setEmail("");
      setPhone("");
      setSubject("");
      setMessage("");
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Terjadi kesalahan saat mengirim pesan."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleOpenWhatsApp = () => {
    const formattedText = `Halo Admin Banyuwangi Trip,
Nama: ${name.trim() || "(Belum diisi)"}
Email: ${email.trim() || "-"}
Topik: ${subject.trim() || "Konsultasi Perjalanan"}
Pesan: ${message.trim() || "Saya ingin bertanya mengenai paket wisata Banyuwangi."}`;

    const waNum = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "6281234567890";
    const waUrl = `https://wa.me/${waNum}?text=${encodeURIComponent(formattedText)}`;
    if (typeof window !== "undefined") {
      window.open(waUrl, "_blank", "noopener,noreferrer");
    }
  };

  return (
    <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#E2EAF0] shadow-2xs space-y-5">
      <div>
        <h2 className="text-xl sm:text-2xl font-extrabold text-[#1B3A4B] tracking-tight">
          Kirim Pesan & Konsultasi
        </h2>
        <p className="text-xs text-[#8299A5] mt-1">
          Sampaikan pertanyaan atau rencana liburan Anda, tim kami akan merespons melalui WhatsApp atau email resmi.
        </p>
      </div>

      {successMsg && (
        <div className="p-4 rounded-2xl bg-[#3B9ECF]/10 border border-[#3B9ECF]/30 text-xs text-[#1B3A4B] space-y-2">
          <p className="font-bold flex items-center gap-1.5 text-[#1B3A4B]">
            <span className="text-[#3B9ECF]">✓</span>
            <span>Pesan Terkirim</span>
          </p>
          <p>{successMsg}</p>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Honeypot field (hidden from humans, catches bots) */}
        <input
          type="text"
          name="hp"
          value={hp}
          onChange={(e) => setHp(e.target.value)}
          className="hidden"
          tabIndex={-1}
          autoComplete="off"
        />

        <div>
          <label className="block text-xs font-semibold text-[#1B3A4B] mb-1.5">
            Nama Lengkap <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: Sarah Wijaya"
            className="w-full bg-[#F3F8FA] border border-[#E2EAF0] rounded-xl px-4 py-2.5 text-xs sm:text-sm text-[#1B3A4B] placeholder-[#8299A5] focus:outline-none focus:border-[#3B9ECF] focus:bg-white transition"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#1B3A4B] mb-1.5">
              Alamat Email <span className="text-rose-500">*</span>
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
              className="w-full bg-[#F3F8FA] border border-[#E2EAF0] rounded-xl px-4 py-2.5 text-xs sm:text-sm text-[#1B3A4B] placeholder-[#8299A5] focus:outline-none focus:border-[#3B9ECF] focus:bg-white transition"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#1B3A4B] mb-1.5">
              Nomor WhatsApp / HP <span className="text-rose-500">*</span>
            </label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="08123456789"
              className="w-full bg-[#F3F8FA] border border-[#E2EAF0] rounded-xl px-4 py-2.5 text-xs sm:text-sm text-[#1B3A4B] placeholder-[#8299A5] focus:outline-none focus:border-[#3B9ECF] focus:bg-white transition"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#1B3A4B] mb-1.5">
            Topik / Subjek Pertanyaan
          </label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Contoh: Rencana Private Trip Keluarga 4 Orang"
            className="w-full bg-[#F3F8FA] border border-[#E2EAF0] rounded-xl px-4 py-2.5 text-xs sm:text-sm text-[#1B3A4B] placeholder-[#8299A5] focus:outline-none focus:border-[#3B9ECF] focus:bg-white transition"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#1B3A4B] mb-1.5">
            Detail Pesan <span className="text-rose-500">*</span>
          </label>
          <textarea
            required
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Ceritakan rencana perjalanan Anda, tanggal yang diinginkan, atau pertanyaan spesifik..."
            className="w-full bg-[#F3F8FA] border border-[#E2EAF0] rounded-xl px-4 py-2.5 text-xs sm:text-sm text-[#1B3A4B] placeholder-[#8299A5] focus:outline-none focus:border-[#3B9ECF] focus:bg-white transition resize-none"
          />
        </div>

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <button
            type="submit"
            disabled={loading}
            className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-6 rounded-xl bg-[#3B9ECF] hover:bg-[#2b84b2] text-white font-bold text-xs sm:text-sm transition-all shadow-md active:scale-98 cursor-pointer disabled:opacity-50"
          >
            {loading ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Mengirim Pesan...</span>
              </>
            ) : (
              <span>Kirim Pesan Formulir</span>
            )}
          </button>

          <button
            type="button"
            onClick={handleOpenWhatsApp}
            className="inline-flex items-center justify-center gap-2 py-3 px-5 rounded-xl border border-[#3B9ECF] text-[#3B9ECF] hover:bg-[#F3F8FA] font-bold text-xs sm:text-sm transition cursor-pointer"
          >
            <WhatsAppIcon className="w-4 h-4 text-[#3B9ECF]" />
            <span>Chat WhatsApp</span>
          </button>
        </div>
      </form>
    </div>
  );
}

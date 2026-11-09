import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

const ContactMessageSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(100),
  email: z.string().trim().email("Format email tidak valid.").max(254),
  phone: z.string().trim().min(8, "Nomor telepon minimal 8 digit.").max(25),
  subject: z.string().trim().max(200).optional(),
  message: z.string().trim().min(10, "Pesan minimal 10 karakter.").max(2000),
  // Honeypot field for anti-spam: bots tend to fill it out
  hp: z.string().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);

    // Basic anti-spam honeypot
    if (body?.hp) {
      // Silently pretend success to deceive bot
      return NextResponse.json({
        message: "Pesan Anda berhasil terkirim.",
      });
    }

    const parsed = ContactMessageSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          message: "Data formulir tidak valid.",
          errors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    // In production, this can send email via SMTP or record to CRM.
    // Log contact submission for administration.
    console.log("[Contact Submission received]:", {
      name: parsed.data.name,
      email: parsed.data.email,
      phone: parsed.data.phone,
      subject: parsed.data.subject,
      length: parsed.data.message.length,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({
      message: "Pesan Anda berhasil dikirim. Tim Trip Banyuwangi akan segera menghubungi Anda.",
    });
  } catch (error) {
    console.error("[POST /api/contact error]:", error);
    return NextResponse.json(
      { message: "Terjadi kesalahan server saat mengirim pesan." },
      { status: 500 }
    );
  }
}


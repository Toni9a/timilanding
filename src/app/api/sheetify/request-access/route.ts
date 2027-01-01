import { NextResponse } from 'next/server';
import nodemailer from 'nodemailer';

// The email is the record of the request. Nothing is saved to disk: Vercel's is read-only.
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const email = typeof body?.email === 'string' ? body.email.trim() : '';
  if (email.length > 254 || !/^[^\s@<>&"',;:]+@[^\s@<>&"',;:]+\.[^\s@<>&"',;:]+$/.test(email)) {
    return NextResponse.json({ error: 'Valid email required' }, { status: 400 });
  }

  try {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_PASS,
      },
    });

    await transporter.sendMail({
      from: process.env.GMAIL_USER,
      to: 'oluwatoniesan@gmail.com',
      replyTo: email,
      subject: `Sheetify Access Request: ${email}`,
      text: `New Sheetify access request:\n\nSpotify Email: ${email}\nTime: ${new Date().toISOString()}\n\nAdd them to the Spotify Developer Dashboard to grant access: https://developer.spotify.com/dashboard`,
      html: `
        <h2>New Sheetify Access Request</h2>
        <p><strong>Spotify Email:</strong> ${email}</p>
        <p><strong>Time:</strong> ${new Date().toISOString()}</p>
        <p>Add them to the <a href="https://developer.spotify.com/dashboard">Spotify Developer Dashboard</a> to grant access.</p>
      `,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Request access error:', error);
    return NextResponse.json({ error: 'Failed to process request' }, { status: 500 });
  }
}

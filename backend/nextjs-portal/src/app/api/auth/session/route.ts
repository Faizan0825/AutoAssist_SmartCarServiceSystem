import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const { token, refreshToken } = await req.json();
    if (!token) {
      return NextResponse.json({ success: false, message: 'Token required' }, { status: 400 });
    }

    const res = NextResponse.json({ success: true });
    res.cookies.set('autoassist_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });
    if (refreshToken) {
      res.cookies.set('autoassist_refresh', refreshToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 60 * 60 * 24 * 30,
      });
    }
    return res;
  } catch {
    return NextResponse.json({ success: false }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ success: true });
  res.cookies.delete('autoassist_token');
  res.cookies.delete('autoassist_refresh');
  return res;
}

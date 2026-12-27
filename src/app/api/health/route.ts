import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: 'last-light-ai-bunker',
    multiplayer: 'peerjs-webrtc',
    timestamp: new Date().toISOString(),
  });
}

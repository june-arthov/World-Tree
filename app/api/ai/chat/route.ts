import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { messages } = await request.json();
    
    // Using the default Docker bridge IP to reach the VPS host
    const OLLAMA_URL = 'http://172.17.0.1:11434/api/chat';

    const response = await fetch(OLLAMA_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'llama3:8b',
        messages: messages,
        stream: false,
      }),
    });

    if (!response.ok) {
        const errText = await response.text();
        throw new Error(`OLLAMA_BACKEND_ERROR: ${errText}`);
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error: any) {
    console.error("AI Bridge Error:", error);
    return NextResponse.json({ error: 'AI_ENGINE_OFFLINE: Please ensure Ollama is running on the host.' }, { status: 500 });
  }
}

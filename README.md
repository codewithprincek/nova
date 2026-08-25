# NOVA

Iron Man ke JARVIS jaisa personal agent. Naam: **NOVA**.

Cursor ke andar bhi NOVA ka personality user rule se lag chuka hai. Yeh folder uski **HUD app** hai — boot sequence, rotating core, chat, aur mic.

## Run

Do terminals:

```bash
cd ~/development/nova
npm run core    # local llama3.2 — pehli baar model load hone me 20–40s
npm run dev     # HUD  http://127.0.0.1:5173
```

Settings me **Local llama3.2** default hai. Key nahi chahiye. Cloud chahiye ho to Groq/OpenAI key paste karo.

Key sirf is machine ke browser `localStorage` me rehti hai. Git me mat daalna.

## Voice

Chrome / Edge me mic kaam karta hai. Bol ke command do; replies (optional) speech se suno.

Hinglish ke liye voice language **English (India)** rakho. Pure Hindi ke liye **Hindi**.

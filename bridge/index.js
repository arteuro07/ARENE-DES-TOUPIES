import { TikTokLiveConnection, WebcastEvent } from "tiktok-live-connector";

const username = (process.env.TIKTOK_USERNAME || "antiviral33").replace(/^@/, "");
const apiUrl = (process.env.ARENA_API_URL || "https://arene-des-toupies-api.papaeuro.workers.dev").replace(/\/$/, "");
const secret = process.env.TIKTOK_WEBHOOK_SECRET;

if (!secret) {
  console.error("ERREUR: TIKTOK_WEBHOOK_SECRET absent. Copie .env.example vers .env et renseigne le secret.");
  process.exit(1);
}

const connection = new TikTokLiveConnection(username, {
  processInitialData: false,
  enableExtendedGiftInfo: true,
});

async function send(type, data) {
  const payload = { type, ...data };
  const response = await fetch(`${apiUrl}/events?room=main`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${secret}`,
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`API ${response.status}: ${body}`);
  }
  console.log(`[ARENE] ${type} transmis pour @${data.uniqueId || "inconnu"}`);
}

function identity(data) {
  const user = data.user || {};
  return {
    uniqueId: String(user.uniqueId || data.uniqueId || ""),
    userId: String(user.userId || data.userId || user.id || ""),
    nickname: String(user.nickname || data.nickname || user.uniqueId || data.uniqueId || "Joueur").slice(0, 32),
  };
}

connection.on(WebcastEvent.CHAT, async (data) => {
  const who = identity(data);
  if (!who.uniqueId) return;
  try {
    await send("comment", { ...who, comment: String(data.comment || "").slice(0, 300) });
  } catch (error) {
    console.error("[COMMENT]", error.message);
  }
});

connection.on(WebcastEvent.LIKE, async (data) => {
  const who = identity(data);
  if (!who.uniqueId) return;
  try {
    await send("like", { ...who, likeCount: Math.max(1, Number(data.likeCount || 1)) });
  } catch (error) {
    console.error("[LIKE]", error.message);
  }
});

connection.on(WebcastEvent.SHARE, async (data) => {
  const who = identity(data);
  if (!who.uniqueId) return;
  try {
    await send("share", who);
  } catch (error) {
    console.error("[SHARE]", error.message);
  }
});

connection.on(WebcastEvent.GIFT, async (data) => {
  // Les cadeaux en série sont traités une seule fois, à la fin de la série.
  if (Number(data.giftType) === 1 && !data.repeatEnd) return;
  const who = identity(data);
  const gift = data.extendedGiftInfo || {};
  const unitCoins = Number(gift.diamondCount || data.diamondCount || data.coins || 0);
  const repeatCount = Math.max(1, Number(data.repeatCount || 1));
  const coins = unitCoins * repeatCount;
  if (!who.uniqueId || coins <= 0) {
    console.warn("[GIFT] Cadeau ignoré : valeur en pièces indisponible.");
    return;
  }
  try {
    await send("gift", {
      ...who,
      coins,
      giftName: String(data.giftName || gift.name || "Cadeau"),
      repeatCount,
    });
  } catch (error) {
    console.error("[GIFT]", error.message);
  }
});

connection.on("connected", (state) => {
  console.log(`Connecté au LIVE de @${username} (room ${state.roomId})`);
});
connection.on("disconnected", () => console.warn("Connexion TikTok interrompue."));
connection.on("error", (error) => console.error("[TIKTOK]", error));

console.log(`Connexion au LIVE de @${username}...`);
connection.connect().catch((error) => {
  console.error("Connexion impossible. Vérifie que @"+username+" est en LIVE et réessaie.", error);
  process.exitCode = 1;
});

async function shutdown() {
  console.log("\nArrêt du connecteur...");
  try { await connection.disconnect(); } catch {}
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);


const TelegramBot = require("node-telegram-bot-api");
const express = require("express");
const crypto = require("crypto");

const token = process.env.BOT_TOKEN;
const ADMIN_ID = process.env.ADMIN_CHAT_ID;
const API_KEY = process.env.TEST_API_KEY;
const TEST_MODE = process.env.TEST_API_MODE === "true";

if (!token || !ADMIN_ID || !API_KEY) {
  throw new Error("Missing environment variables");
}

if (!TEST_MODE) {
  throw new Error("TEST MODE must be true");
}

const bot = new TelegramBot(token, { polling: true });
const app = express();

app.use(express.json());

const sessions = {};

const packages = {
  uc_60: "60 UC",
  uc_325: "325 UC",
  uc_660: "660 UC"
};

// Test API authentication
function validKey(key) {
  if (typeof key !== "string") return false;

  const a = Buffer.from(key);
  const b = Buffer.from(API_KEY);

  return a.length === b.length &&
    crypto.timingSafeEqual(a, b);
}

// Test API endpoint
app.post("/api/test-order", (req, res) => {
  const key = req.headers["x-api-key"];

  if (!validKey(key)) {
    return res.status(401).json({
      success: false,
      message: "Invalid API Key"
    });
  }

  const { playerId, packageId } = req.body;

  if (!/^\d{5,15}$/.test(String(playerId || ""))) {
    return res.status(400).json({
      success: false,
      message: "Invalid Player ID"
    });
  }

  if (!packages[packageId]) {
    return res.status(400).json({
      success: false,
      message: "Invalid UC package"
    });
  }

  return res.json({
    success: true,
    mode: "TEST",
    orderId: "TEST-" + Date.now(),
    playerId,
    package: packages[packageId],
    delivery: "SIMULATED",
    message: "Test order successful. No UC delivered."
  });
});

app.get("/", (req, res) => {
  res.send("🔥 AL AJA PUBG UC TEST API ONLINE");
});

bot.on("polling_error", (err) => {
  console.log("Telegram error:", err.message);
});

bot.onText(/\/start/, (msg) => {
  sessions[msg.chat.id] = {};

  bot.sendMessage(
    msg.chat.id,
    "🔥 WELCOME TO AL AJA PUBG UC SELLER\n\n🧪 TEST MODE\n\nSelect BUY UC:",
    {
      reply_markup: {
        inline_keyboard: [
          [{ text: "💎 BUY UC", callback_data: "buy_uc" }]
        ]
      }
    }
  );
});

bot.on("callback_query", async (query) => {
  const chatId = query.message.chat.id;
  const data = query.data;

  try {
    if (data === "buy_uc") {
      await bot.sendMessage(chatId, "💎 SELECT UC PACKAGE:", {
        reply_markup: {
          inline_keyboard: [
            [{ text: "60 UC", callback_data: "uc_60" }],
            [{ text: "325 UC", callback_data: "uc_325" }],
            [{ text: "660 UC", callback_data: "uc_660" }]
          ]
        }
      });
    }

    else if (packages[data]) {
      sessions[chatId] = {
        packageId: data,
        stage: "player_id"
      };

      await bot.sendMessage(
        chatId,
        "🎮 Send your PUBG Player ID:"
      );
    }

    await bot.answerCallbackQuery(query.id);

  } catch (err) {
    console.log(err.message);
  }
});

bot.on("message", async (msg) => {
  if (!msg.text || msg.text.startsWith("/")) return;

  const chatId = msg.chat.id;
  const session = sessions[chatId];

  if (!session || session.stage !== "player_id") return;

  const playerId = msg.text.trim();

  if (!/^\d{5,15}$/.test(playerId)) {
    return bot.sendMessage(
      chatId,
      "❌ Invalid Player ID. Send numbers only."
    );
  }

  try {
    // Simulate the Test API response
    const result = {
      success: true,
      mode: "TEST",
      orderId: "TEST-" + Date.now(),
      playerId,
      package: packages[session.packageId],
      delivery: "SIMULATED"
    };

    await bot.sendMessage(
      chatId,
      "🧪 AL AJA TEST API\n\n" +
      "✅ TEST SUCCESSFUL\n\n" +
      "🆔 Order: " + result.orderId +
      "\n🎮 Player ID: " + result.playerId +
      "\n💎 Package: " + result.package +
      "\n📡 Mode: " + result.mode +
      "\n\n⚠️ This is a simulation. No UC was delivered."
    );

    await bot.sendMessage(
      ADMIN_ID,
      "🧪 NEW TEST ORDER\n\n" +
      "Order: " + result.orderId +
      "\nPlayer ID: " + result.playerId +
      "\nPackage: " + result.package +
      "\nStatus: TEST SUCCESS"
    );

    delete sessions[chatId];

  } catch (err) {
    console.log("Test error:", err.message);

    await bot.sendMessage(
      chatId,
      "❌ Test failed. Please try again."
    );
  }
});

app.listen(process.env.PORT || 3000, () => {
  console.log("🔥 AL AJA TEST API RUNNING");
});

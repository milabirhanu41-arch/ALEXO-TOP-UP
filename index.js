
const TelegramBot = require("node-telegram-bot-api");
const express = require("express");

const token = process.env.BOT_TOKEN;
const ADMIN_ID = process.env.ADMIN_CHAT_ID;
const RANTEY_API_KEY = process.env.RANTEY_API_KEY;
const PAYMENT_INFO = process.env.PAYMENT_INSTRUCTIONS ||
  "Please contact the administrator for payment instructions.";

if (!token || !ADMIN_ID || !RANTEY_API_KEY) {
  throw new Error("Missing environment variables");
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

// PUBG Mobile username lookup
async function checkPubgId(playerId) {
  try {
    const response = await fetch(
      `https://api.rantey.com/v1/pubgm/${encodeURIComponent(playerId)}`,
      {
        headers: {
          "X-Api-Key": RANTEY_API_KEY
        }
      }
    );

    const result = await response.json();

    if (!response.ok || !result.success ||
        !result.data || !result.data.username) {
      return null;
    }

    return result.data;
  } catch (error) {
    console.error("Rantey error:", error.message);
    return null;
  }
}

// Home page
app.get("/", (req, res) => {
  res.send("🔥 AL AJA PUBG UC BOT ONLINE");
});

bot.on("polling_error", (err) => {
  console.log("Telegram error:", err.message);
});

// Start
bot.onText(/\/start/, async (msg) => {
  const chatId = msg.chat.id;
  sessions[chatId] = {};

  await bot.sendMessage(
    chatId,
    "🔥 WELCOME TO AL AJA PUBG MOBILE UC SELLER\n\n" +
    "🎮 Select an option below:",
    {
      reply_markup: {
        inline_keyboard: [
          [{ text: "💎 BUY UC", callback_data: "buy_uc" }]
        ]
      }
    }
  );
});

// Button actions
bot.on("callback_query", async (query) => {
  const chatId = query.message.chat.id;
  const data = query.data;
  const session = sessions[chatId] || {};

  try {
    if (data === "buy_uc") {
      sessions[chatId] = {};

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
        "🎮 Please enter your PUBG Mobile Player ID:"
      );
    }

    else if (data === "confirm_username" &&
             session.stage === "confirm_username") {

      session.stage = "payment_photo";

      await bot.sendMessage(
        chatId,
        "✅ PUBG ACCOUNT CONFIRMED\n\n" +
        "💎 Package: " + packages[session.packageId] +
        "\n\n💳 PAYMENT INSTRUCTIONS:\n" +
        PAYMENT_INFO +
        "\n\n📸 After payment, send your payment screenshot here."
      );
    }

    else if (data === "retry_id") {
      session.stage = "player_id";

      await bot.sendMessage(
        chatId,
        "🎮 Please enter your PUBG Player ID again:"
      );
    }

    else if (data === "cancel_order") {
      delete sessions[chatId];

      await bot.sendMessage(
        chatId,
        "❌ Order cancelled. Send /start to begin again."
      );
    }

    await bot.answerCallbackQuery(query.id);

  } catch (error) {
    console.error("Button error:", error.message);
    await bot.answerCallbackQuery(query.id, {
      text: "Something went wrong."
    });
  }
});

// Customer messages
bot.on("message", async (msg) => {
  const chatId = msg.chat.id;
  const session = sessions[chatId];

  if (!session) return;
  if (msg.text && msg.text.startsWith("/")) return;

  // Player ID input
  if (session.stage === "player_id" && msg.text) {
    const playerId = msg.text.trim();

    if (!/^\d{5,15}$/.test(playerId)) {
      return bot.sendMessage(
        chatId,
        "❌ Invalid Player ID. Please send numbers only."
      );
    }

    await bot.sendMessage(chatId, "🔍 Checking PUBG account...");

    const player = await checkPubgId(playerId);

    if (!player) {
      return bot.sendMessage(
        chatId,
        "❌ Could not find this PUBG account.\n" +
        "Please check your Player ID and try again.",
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: "🔄 Try Again", callback_data: "retry_id" }],
              [{ text: "❌ Cancel", callback_data: "cancel_order" }]
            ]
          }
        }
      );
    }

    session.playerId = player.id || playerId;
    session.username = player.username;
    session.level = player.level;
    session.region = player.region;
    session.stage = "confirm_username";

    await bot.sendMessage(
      chatId,
      "✅ PUBG ACCOUNT FOUND\n\n" +
      "🎮 Username: " + player.username +
      "\n🆔 Player ID: " + playerId +
      "\n⭐ Level: " + (player.level ?? "Unknown") +
      "\n🌍 Region: " + (player.region || "Unknown") +
      "\n💎 Package: " + packages[session.packageId] +
      "\n\nIs this your correct account?",
      {
        reply_markup: {
          inline_keyboard: [
            [{ text: "✅ CONFIRM", callback_data: "confirm_username" }],
            [{ text: "🔄 TRY ANOTHER ID", callback_data: "retry_id" }],
            [{ text: "❌ CANCEL", callback_data: "cancel_order" }]
          ]
        }
      }
    );

    return;
  }

  // Payment screenshot
  if (session.stage === "payment_photo" && msg.photo) {
    const photo = msg.photo[msg.photo.length - 1].file_id;

    const orderId = "ALAJA-" + Date.now();

    const caption =
      "📥 NEW ORDER SUBMISSION\n\n" +
      "Order: " + orderId +
      "\nCustomer: " + (msg.from.username || "No username") +
      "\nCustomer ID: " + chatId +
      "\nPUBG ID: " + session.playerId +
      "\nPUBG Username: " + session.username +
      "\nPackage: " + packages[session.packageId] +
      "\nStatus: WAITING FOR ADMIN REVIEW";

    await bot.sendPhoto(ADMIN_ID, photo, {
      caption: caption
    });

    await bot.sendMessage(
      chatId,
      "📨 Your screenshot was submitted.\n\n" +
      "Order: " + orderId +
      "\nStatus: Pending admin review.\n\n" +
      "⚠️ This does not mean payment or UC delivery is confirmed."
    );

    delete sessions[chatId];
    return;
  }

  if (session.stage === "payment_photo") {
    await bot.sendMessage(
      chatId,
      "📸 Please send your payment screenshot as a photo."
    );
  }
});

// Start server
app.listen(process.env.PORT || 3000, () => {
  console.log("🔥 AL AJA PUBG BOT RUNNING");
});

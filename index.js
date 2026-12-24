
const TelegramBot = require("node-telegram-bot-api");
const express = require("express");

const token = process.env.BOT_TOKEN;
const ADMIN_ID = process.env.ADMIN_CHAT_ID;

if (!token) {
  throw new Error("BOT_TOKEN is missing");
}

const bot = new TelegramBot(token, { polling: true });
const app = express();

const pendingOrders = {};

const packages = {
  uc_60: "60 UC - 200 ETB",
  uc_325: "325 UC - 900 ETB",
  uc_660: "660 UC - 1750 ETB"
};

app.get("/", (req, res) => {
  res.send("AL AJA PUBG UC SELLER BOT ONLINE");
});

bot.onText(/\/start/, (msg) => {
  bot.sendMessage(
    msg.chat.id,
    "🔥 WELCOME TO AL AJA PUBG UC SELLER\n\n💎 Select your UC package:",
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

  try {
    if (query.data === "buy_uc") {
      await bot.sendMessage(chatId, "💎 SELECT YOUR UC PACKAGE:", {
        reply_markup: {
          inline_keyboard: [
            [{ text: "60 UC - 200 ETB", callback_data: "uc_60" }],
            [{ text: "325 UC - 900 ETB", callback_data: "uc_325" }],
            [{ text: "660 UC - 1750 ETB", callback_data: "uc_660" }]
          ]
        }
      });
    }

    else if (packages[query.data]) {
      pendingOrders[chatId] = packages[query.data];

      await bot.sendMessage(
        chatId,
        "✅ Selected: " + packages[query.data] +
        "\n\n🎮 Please send your PUBG Player ID:"
      );
    }

    await bot.answerCallbackQuery(query.id);

  } catch (error) {
    console.error(error);
  }
});

bot.on("message", async (msg) => {
  if (!msg.text || msg.text.startsWith("/")) return;

  const chatId = msg.chat.id;

  if (!pendingOrders[chatId]) return;

  const playerId = msg.text.trim();

  if (!/^\d{5,15}$/.test(playerId)) {
    return bot.sendMessage(
      chatId,
      "❌ Invalid Player ID. Please send your PUBG numeric ID."
    );
  }

  const order = pendingOrders[chatId];

  await bot.sendMessage(
    chatId,
    "✅ ORDER RECEIVED!\n\n" +
    "💎 Package: " + order +
    "\n🎮 Player ID: " + playerId +
    "\n\n⏳ Your order is waiting for admin confirmation."
  );

  if (ADMIN_ID) {
    await bot.sendMessage(
      ADMIN_ID,
      "🔥 NEW PUBG UC ORDER\n\n" +
      "💎 Package: " + order +
      "\n🎮 Player ID: " + playerId +
      "\n👤 Customer: " + (msg.from.username || msg.from.first_name) +
      "\n🆔 Chat ID: " + chatId
    );
  }

  delete pendingOrders[chatId];
});

app.listen(process.env.PORT || 3000, () => {
  console.log("AL AJA BOT RUNNING");
});

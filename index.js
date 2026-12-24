
const TelegramBot = require("node-telegram-bot-api");
const express = require("express");

const token = process.env.BOT_TOKEN;
const ADMIN_ID = process.env.ADMIN_CHAT_ID;
const RANTEY_API_KEY = process.env.RANTEY_API_KEY;

if (!token || !ADMIN_ID || !RANTEY_API_KEY) {
  throw new Error("Missing environment variables");
}

const bot = new TelegramBot(token, { polling: true });
const app = express();

const sessions = {};
const pendingOrders = {};

const packages = {
  uc_60: "60 UC",
  uc_325: "325 UC",
  uc_660: "660 UC"
};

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

    if (!response.ok || !result.data?.username) {
      console.log("Rantey error:", result);
      return null;
    }

    return result.data;
  } catch (error) {
    console.error("Rantey error:", error.message);
    return null;
  }
}

app.get("/", (req, res) => {
  res.send("🔥 AL AJA PUBG UC BOT ONLINE");
});

bot.on("polling_error", error => {
  console.log("Telegram error:", error.message);
});

// START
bot.onText(/\/start/, async msg => {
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

// BUTTONS
bot.on("callback_query", async query => {
  const chatId = query.message.chat.id;
  const data = query.data;
  const session = sessions[chatId] || {};

  try {

    // ADMIN SUCCESS / FAILED
    if (
      data.startsWith("order_success:") ||
      data.startsWith("order_failed:")
    ) {
      if (String(query.from.id) !== String(ADMIN_ID)) {
        await bot.answerCallbackQuery(query.id, {
          text: "Admin only!"
        });
        return;
      }

      const [action, orderId] = data.split(":");
      const order = pendingOrders[orderId];

      if (!order || order.status !== "PENDING") {
        await bot.answerCallbackQuery(query.id, {
          text: "Order already processed."
        });
        return;
      }

      const success = action === "order_success";

      order.status = success ? "SUCCESS" : "FAILED";

      await bot.sendMessage(
        order.customerId,
        success
          ? "✅ ORDER APPROVED\n\nYour order has been approved by admin."
          : "❌ ORDER FAILED\n\nPlease contact support."
      );

      await bot.editMessageCaption(
        query.message.caption + "\n\nSTATUS: " + order.status,
        {
          chat_id: chatId,
          message_id: query.message.message_id
        }
      );

      await bot.editMessageReplyMarkup(
        { inline_keyboard: [] },
        {
          chat_id: chatId,
          message_id: query.message.message_id
        }
      );

      await bot.answerCallbackQuery(query.id, {
        text: "Order " + order.status
      });

      return;
    }

    // BUY UC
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

    // PACKAGE
    else if (packages[data]) {
      sessions[chatId] = {
        packageId: data,
        stage: "player_id"
      };

      await bot.sendMessage(
        chatId,
        "🎮 Enter your PUBG Mobile Player ID:"
      );
    }

    // CONFIRM PUBG USERNAME
    else if (
      data === "confirm_username" &&
      session.stage === "confirm_username"
    ) {
      session.stage = "payment_method";

      await bot.sendMessage(
        chatId,
        "✅ ACCOUNT CONFIRMED\n\n" +
        "🎮 Username: " + session.username +
        "\n💎 Package: " + packages[session.packageId] +
        "\n\n💳 SELECT PAYMENT METHOD:",
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: "🏦 CBE", callback_data: "pay_cbe" }],
              [{ text: "🔵 TELEBIRR", callback_data: "pay_telebirr" }],
              [{ text: "❌ CANCEL", callback_data: "cancel_order" }]
            ]
          }
        }
      );
    }

    // PAYMENT METHOD
    else if (
      (data === "pay_cbe" || data === "pay_telebirr") &&
      session.stage === "payment_method"
    ) {
      session.paymentMethod =
        data === "pay_cbe" ? "CBE" : "TELEBIRR";

      session.stage = "payment_photo";

      await bot.sendMessage(
        chatId,
        "💳 PAYMENT METHOD: " + session.paymentMethod +
        "\n\nPlease follow the payment instructions from the authorized seller." +
        "\n\n📸 Send your order proof photo when ready."
      );
    }

    // RETRY ID
    else if (data === "retry_id") {
      session.stage = "player_id";

      await bot.sendMessage(
        chatId,
        "🎮 Enter your PUBG Player ID again:"
      );
    }

    // CANCEL
    else if (data === "cancel_order") {
      delete sessions[chatId];

      await bot.sendMessage(
        chatId,
        "❌ Order cancelled. Send /start to begin again."
      );
    }

    await bot.answerCallbackQuery(query.id);

  } catch (error) {
    console.error("Callback error:", error.message);

    await bot.answerCallbackQuery(query.id, {
      text: "Something went wrong."
    });
  }
});

// CUSTOMER MESSAGES
bot.on("message", async msg => {
  const chatId = msg.chat.id;
  const session = sessions[chatId];

  if (!session || msg.text?.startsWith("/")) return;

  // PUBG ID CHECK
  if (session.stage === "player_id" && msg.text) {
    const playerId = msg.text.trim();

    if (!/^\d{5,15}$/.test(playerId)) {
      return bot.sendMessage(
        chatId,
        "❌ Invalid Player ID. Numbers only."
      );
    }

    await bot.sendMessage(chatId, "🔍 Checking PUBG account...");

    const player = await checkPubgId(playerId);

    if (!player) {
      return bot.sendMessage(
        chatId,
        "❌ Account lookup failed. Try again.",
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: "🔄 TRY AGAIN", callback_data: "retry_id" }],
              [{ text: "❌ CANCEL", callback_data: "cancel_order" }]
            ]
          }
        }
      );
    }

    session.playerId = playerId;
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

  // PAYMENT PROOF
  if (session.stage === "payment_photo" && msg.photo) {
    const photo = msg.photo[msg.photo.length - 1].file_id;
    const orderId = "ALAJA-" + Date.now();

    pendingOrders[orderId] = {
      customerId: chatId,
      status: "PENDING"
    };

    await bot.sendPhoto(ADMIN_ID, photo, {
      caption:
        "📥 NEW ORDER\n\n" +
        "Order: " + orderId +
        "\nCustomer: " + (msg.from.username || "No username") +
        "\nCustomer ID: " + chatId +
        "\nPUBG ID: " + session.playerId +
        "\nPUBG Username: " + session.username +
        "\nPackage: " + packages[session.packageId] +
        "\nPayment Method: " + session.paymentMethod +
        "\nStatus: PENDING REVIEW",
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: "✅ SUCCESS",
              callback_data: "order_success:" + orderId
            },
            {
              text: "❌ FAILED",
              callback_data: "order_failed:" + orderId
            }
          ]
        ]
      }
    });

    await bot.sendMessage(
      chatId,
      "📨 ORDER SUBMITTED\n\n" +
      "Order: " + orderId +
      "\nStatus: PENDING REVIEW"
    );

    delete sessions[chatId];
    return;
  }

  if (session.stage === "payment_photo") {
    await bot.sendMessage(
      chatId,
      "📸 Please send your order proof as a photo."
    );
  }
});

app.listen(process.env.PORT || 3000, () => {
  console.log("🔥 AL AJA PUBG BOT RUNNING");
});

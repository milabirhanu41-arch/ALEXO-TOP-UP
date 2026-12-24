
const TelegramBot = require("node-telegram-bot-api");
const express = require("express");

const token = process.env.BOT_TOKEN;
const ADMIN_ID = process.env.ADMIN_CHAT_ID;

if (!token || !ADMIN_ID) {
  throw new Error("BOT_TOKEN or ADMIN_CHAT_ID missing");
}

const bot = new TelegramBot(token, { polling: true });
const app = express();

const sessions = {};
const orders = {};

const packages = {
  uc_60: "60 UC - 200 ETB",
  uc_325: "325 UC - 900 ETB",
  uc_660: "660 UC - 1750 ETB"
};

app.get("/", (req, res) => {
  res.send("🔥 AL AJA PUBG UC SELLER ONLINE");
});

bot.on("polling_error", (err) => {
  console.log("Telegram polling error:", err.message);
});

bot.onText(/\/start/, (msg) => {
  sessions[msg.chat.id] = {};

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
  const data = query.data;

  try {
    if (data === "buy_uc") {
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

    else if (packages[data]) {
      sessions[chatId] = {
        package: packages[data],
        stage: "player_id"
      };

      await bot.sendMessage(
        chatId,
        "🎮 Please send your PUBG Player ID:"
      );
    }

    else if (data === "pay_cbe" || data === "pay_telebirr") {
      const session = sessions[chatId];

      if (!session || !session.playerId) {
        return;
      }

      session.payment = data;
      session.stage = "payment_proof";

      if (data === "pay_cbe") {
        await bot.sendMessage(
          chatId,
          "🏦 CBE PAYMENT\n\n" +
          "Account: 1000670104994\n" +
          "Name: MELAKU MESAY\n\n" +
          "💰 Amount: " + session.package +
          "\n\n📸 Send your payment screenshot here."
        );
      } else {
        await bot.sendMessage(
          chatId,
          "📱 TELEBIRR PAYMENT\n\n" +
          "Number: 0907981883\n" +
          "Name: MASAMO\n\n" +
          "💰 Amount: " + session.package +
          "\n\n📸 Send your payment screenshot here."
        );
      }
    }

    else if (data.startsWith("approve_") ||
             data.startsWith("reject_")) {

      if (String(query.from.id) !== String(ADMIN_ID)) {
        await bot.answerCallbackQuery(query.id, {
          text: "Admin only!",
          show_alert: true
        });
        return;
      }

      const parts = data.split("_");
      const action = parts[0];
      const orderId = parts.slice(1).join("_");
      const order = orders[orderId];

      if (!order || order.status !== "pending") {
        await bot.answerCallbackQuery(query.id, {
          text: "Order already processed."
        });
        return;
      }

      order.status = action === "approve" ? "approved" : "rejected";

      if (action === "approve") {
        await bot.sendMessage(
          order.chatId,
          "✅ PAYMENT APPROVED!\n\n" +
          "💎 Package: " + order.package +
          "\n🎮 Player ID: " + order.playerId +
          "\n\n⏳ Your UC delivery is being processed."
        );
      } else {
        await bot.sendMessage(
          order.chatId,
          "❌ PAYMENT NOT APPROVED.\n\nPlease contact our support."
        );
      }

      await bot.editMessageReplyMarkup(
        { inline_keyboard: [] },
        {
          chat_id: chatId,
          message_id: query.message.message_id
        }
      );

      await bot.answerCallbackQuery(query.id, {
        text: "Order updated."
      });
      return;
    }

    await bot.answerCallbackQuery(query.id);

  } catch (error) {
    console.log(error.message);
  }
});

bot.on("message", async (msg) => {
  if (msg.text && msg.text.startsWith("/")) return;

  const chatId = msg.chat.id;
  const session = sessions[chatId];

  if (!session || !session.stage) return;

  try {
    if (session.stage === "player_id") {
      const playerId = (msg.text || "").trim();

      if (!/^\d{5,15}$/.test(playerId)) {
        return bot.sendMessage(
          chatId,
          "❌ Please send a valid numeric Player ID."
        );
      }

      session.playerId = playerId;
      session.stage = "payment";

      await bot.sendMessage(
        chatId,
        "💳 SELECT PAYMENT METHOD:",
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: "🏦 CBE", callback_data: "pay_cbe" }],
              [{ text: "📱 TELEBIRR", callback_data: "pay_telebirr" }]
            ]
          }
        }
      );
    }

    else if (session.stage === "payment_proof") {
      if (!msg.photo || msg.photo.length === 0) {
        return bot.sendMessage(
          chatId,
          "📸 Please upload your payment screenshot as a photo."
        );
      }

      const orderId = "UC" + Date.now();

      const order = {
        chatId,
        package: session.package,
        playerId: session.playerId,
        payment: session.payment,
        photo: msg.photo[msg.photo.length - 1].file_id,
        status: "pending"
      };

      orders[orderId] = order;

      await bot.sendMessage(
        chatId,
        "✅ ORDER SUBMITTED!\n\n" +
        "🆔 Order: " + orderId +
        "\n💎 Package: " + order.package +
        "\n🎮 Player ID: " + order.playerId +
        "\n💳 Payment: " + order.payment.replace("pay_", "") +
        "\n\n⏳ Waiting for admin payment verification."
      );

      await bot.sendPhoto(
        ADMIN_ID,
        order.photo,
        {
          caption:
            "🔥 NEW PUBG UC ORDER\n\n" +
            "🆔 Order: " + orderId +
            "\n💎 Package: " + order.package +
            "\n🎮 Player ID: " + order.playerId +
            "\n💳 Payment: " + order.payment +
            "\n👤 Customer: " + (msg.from.username || msg.from.first_name) +
            "\n🆔 Chat: " + chatId,
          reply_markup: {
            inline_keyboard: [
              [
                { text: "✅ APPROVE", callback_data: "approve_" + orderId },
                { text: "❌ REJECT", callback_data: "reject_" + orderId }
              ]
            ]
          }
        }
      );

      delete sessions[chatId];
    }

  } catch (error) {
    console.log("Order error:", error.message);
    bot.sendMessage(
      chatId,
      "⚠️ Something went wrong. Please contact support."
    );
  }
});

app.listen(process.env.PORT || 3000, () => {
  console.log("🔥 AL AJA BOT RUNNING");
});


const TelegramBot = require("node-telegram-bot-api");
const express = require("express");

const TOKEN = process.env.BOT_TOKEN;
const ADMIN_ID = String(process.env.ADMIN_CHAT_ID || "");
const RANTEY_API_KEY = process.env.RANTEY_API_KEY;

if (!TOKEN || !ADMIN_ID || !RANTEY_API_KEY) {
  throw new Error("Missing BOT_TOKEN, ADMIN_CHAT_ID or RANTEY_API_KEY");
}

const bot = new TelegramBot(TOKEN, { polling: true });
const app = express();

app.get("/", (req, res) => {
  res.send("🔥 ALE TOP UP BOT IS RUNNING!");
});

app.listen(process.env.PORT || 3000, () => {
  console.log("ALE TOP UP server running");
});

// UC PACKAGES
const packages = {
  "60": { uc: "60 UC", price: 200 },
  "325": { uc: "325 UC", price: 900 },
  "660": { uc: "660 UC", price: 1800 },
  "1800": { uc: "1800 UC", price: 4350 },
  "3850": { uc: "3850 UC", price: 8550 },
  "8100": { uc: "8100 UC", price: 17050 }
};

// PAYMENT METHODS
const payments = {
  cbe: {
    name: "CBE",
    details: "Account: 1000670104994\nName: MELAKU MESAY"
  },
  telebirr: {
    name: "Telebirr",
    details: "Phone: 0907981883\nName: MASAMO"
  }
};

const users = new Map();
const orders = new Map();

let orderCounter = 1000;

// MENUS
function mainMenu() {
  return {
    reply_markup: {
      inline_keyboard: [
        [{ text: "💎 BUY UC", callback_data: "buy_uc" }]
      ]
    }
  };
}

function packageMenu() {
  return {
    reply_markup: {
      inline_keyboard: [
        [{ text: "60 UC - 200 ETB", callback_data: "pkg_60" }],
        [{ text: "325 UC - 900 ETB", callback_data: "pkg_325" }],
        [{ text: "660 UC - 1800 ETB", callback_data: "pkg_660" }],
        [{ text: "1800 UC - 4350 ETB", callback_data: "pkg_1800" }],
        [{ text: "3850 UC - 8550 ETB", callback_data: "pkg_3850" }],
        [{ text: "8100 UC - 17050 ETB", callback_data: "pkg_8100" }]
      ]
    }
  };
}

function paymentMenu() {
  return {
    reply_markup: {
      inline_keyboard: [
        [{ text: "🏦 CBE", callback_data: "pay_cbe" }],
        [{ text: "📱 Telebirr", callback_data: "pay_telebirr" }]
      ]
    }
  };
}

// RANTEY PUBG ID CHECK
async function checkPubgID(playerId) {
  try {
    const response = await fetch(
      `https://api.rantey.com/v1/pubgm/${encodeURIComponent(playerId)}`,
      {
        method: "GET",
        headers: {
          "X-Api-Key": RANTEY_API_KEY
        },
        signal: AbortSignal.timeout(15000)
      }
    );

    const result = await response.json();

    if (!response.ok || !result.data) {
      console.log("Rantey response:", response.status);
      return null;
    }

    if (!result.data.username) {
      return null;
    }

    return {
      username: result.data.username,
      level: result.data.level ?? "Unknown"
    };

  } catch (error) {
    console.error("Rantey error:", error.message);
    return null;
  }
}

// START
bot.onText(/\/start/, (msg) => {
  users.delete(msg.chat.id);

  bot.sendMessage(
    msg.chat.id,
    "🔥 WELCOME TO ALE TOP UP 🔥\n\n" +
    "🎮 PUBG MOBILE UC SELLER\n" +
    "💎 Fast & Reliable Service\n\n" +
    "Select your option below:",
    mainMenu()
  );
});

// CANCEL
bot.onText(/\/cancel/, (msg) => {
  users.delete(msg.chat.id);
  bot.sendMessage(msg.chat.id, "❌ Order cancelled.", mainMenu());
});

// CALLBACKS
bot.on("callback_query", async (query) => {
  const chatId = query.message.chat.id;
  const userId = String(query.from.id);
  const data = query.data;

  try {
    await bot.answerCallbackQuery(query.id);

    // BUY UC
    if (data === "buy_uc") {
      bot.sendMessage(
        chatId,
        "💎 SELECT YOUR UC PACKAGE:",
        packageMenu()
      );
      return;
    }

    // SELECT PACKAGE
    if (data.startsWith("pkg_")) {
      const key = data.substring(4);
      const selected = packages[key];

      if (!selected) return;

      users.set(chatId, {
        package: selected,
        step: "player_id"
      });

      bot.sendMessage(
        chatId,
        "🎮 ENTER YOUR PUBG MOBILE PLAYER ID:\n\n" +
        "We will automatically check your PUBG username."
      );
      return;
    }

    // PAYMENT SELECTION
    if (data.startsWith("pay_")) {
      const user = users.get(chatId);

      if (!user || user.step !== "payment") return;

      const method = data.substring(4);
      const payment = payments[method];

      if (!payment) return;

      user.payment = payment;
      user.step = "screenshot";
      users.set(chatId, user);

      bot.sendMessage(
        chatId,
        "💳 PAYMENT DETAILS\n\n" +
        "Method: " + payment.name + "\n\n" +
        payment.details + "\n\n" +
        "Amount: " + user.package.price + " ETB\n\n" +
        "📸 Send your payment screenshot here."
      );
      return;
    }

    // ADMIN APPROVE / REJECT / DELIVERED
    if (data.startsWith("admin_")) {
      if (userId !== ADMIN_ID) {
        bot.sendMessage(chatId, "⛔ Admin only.");
        return;
      }

      const parts = data.split("_");
      const action = parts[1];
      const orderId = parts[2];
      const order = orders.get(orderId);

      if (!order) {
        bot.sendMessage(chatId, "Order not found.");
        return;
      }

      if (action === "approve") {
        if (order.status !== "pending") return;

        order.status = "approved";

        await bot.sendMessage(
          order.userId,
          "✅ PAYMENT APPROVED!\n\n" +
          "Order: #" + orderId + "\n" +
          "Player: " + order.playerName + "\n" +
          "Package: " + order.package.uc + "\n\n" +
          "⏳ Your UC is being processed."
        );

        bot.sendMessage(
          chatId,
          "✅ Payment approved: #" + orderId,
          {
            reply_markup: {
              inline_keyboard: [[
                {
                  text: "📦 MARK AS DELIVERED",
                  callback_data: "admin_delivered_" + orderId
                }
              ]]
            }
          }
        );
        return;
      }

      if (action === "reject") {
        if (order.status !== "pending") return;

        order.status = "rejected";

        await bot.sendMessage(
          order.userId,
          "❌ PAYMENT REJECTED\n\n" +
          "Order: #" + orderId + "\n" +
          "Please contact our administrator."
        );

        bot.sendMessage(chatId, "❌ Order rejected: #" + orderId);
        return;
      }

      if (action === "delivered") {
        if (order.status !== "approved") return;

        order.status = "delivered";

        await bot.sendMessage(
          order.userId,
          "🎉 UC DELIVERY COMPLETED!\n\n" +
          "Order: #" + orderId + "\n" +
          "Package: " + order.package.uc + "\n\n" +
          "Thank you for choosing ALE TOP UP! ❤️"
        );

        bot.sendMessage(chatId, "✅ Order delivered: #" + orderId);
        return;
      }
    }

  } catch (error) {
    console.error("Callback error:", error.message);
  }
});

// MESSAGES
bot.on("message", async (msg) => {
  if (!msg.from || msg.from.is_bot) return;

  const chatId = msg.chat.id;

  if (msg.text && (
    msg.text.startsWith("/start") ||
    msg.text.startsWith("/cancel")
  )) return;

  const user = users.get(chatId);
  if (!user) return;

  // PLAYER ID CHECK
  if (user.step === "player_id") {
    if (!msg.text) {
      bot.sendMessage(chatId, "❌ Please enter your numeric Player ID.");
      return;
    }

    const playerId = msg.text.trim();

    if (!/^\d{5,20}$/.test(playerId)) {
      bot.sendMessage(chatId, "❌ Invalid Player ID. Try again.");
      return;
    }

    user.step = "checking";
    user.playerId = playerId;
    users.set(chatId, user);

    await bot.sendMessage(chatId, "🔍 Checking PUBG Player ID...");

    const player = await checkPubgID(playerId);

    // Check user state after API response
    const current = users.get(chatId);

    if (!current || current.step !== "checking") return;

    if (!player) {
      current.step = "player_id";
      users.set(chatId, current);

      bot.sendMessage(
        chatId,
        "❌ PUBG ID CHECK FAILED!\n\n" +
        "ID not found or API unavailable.\n" +
        "Please check your ID and try again."
      );
      return;
    }

    current.playerName = player.username;
    current.playerLevel = player.level;
    current.step = "payment";

    users.set(chatId, current);

    bot.sendMessage(
      chatId,
      "✅ PUBG ID VERIFIED!\n\n" +
      "🎮 Username: " + player.username + "\n" +
      "⭐ Level: " + player.level + "\n" +
      "🆔 Player ID: " + playerId + "\n\n" +
      "💎 Package: " + current.package.uc + "\n" +
      "💰 Price: " + current.package.price + " ETB\n\n" +
      "💳 SELECT PAYMENT METHOD:",
      paymentMenu()
    );

    return;
  }

  // PAYMENT SCREENSHOT
  if (user.step === "screenshot") {
    if (!msg.photo) {
      bot.sendMessage(
        chatId,
        "📸 Please send your payment screenshot as a photo."
      );
      return;
    }

    const orderId = String(++orderCounter);

    const order = {
      id: orderId,
      userId: chatId,
      playerId: user.playerId,
      playerName: user.playerName,
      playerLevel: user.playerLevel,
      package: user.package,
      payment: user.payment,
      status: "pending"
    };

    orders.set(orderId, order);

    const photo = msg.photo[msg.photo.length - 1].file_id;

    try {
      await bot.sendPhoto(
        ADMIN_ID,
        photo,
        {
          caption:
            "🔥 NEW UC ORDER\n\n" +
            "Order: #" + orderId + "\n" +
            "User ID: " + chatId + "\n" +
            "Player ID: " + order.playerId + "\n" +
            "Username: " + order.playerName + "\n" +
            "Level: " + order.playerLevel + "\n" +
            "Package: " + order.package.uc + "\n" +
            "Price: " + order.package.price + " ETB\n" +
            "Payment: " + order.payment.name + "\n" +
            "Status: PENDING",
          reply_markup: {
            inline_keyboard: [[
              {
                text: "✅ APPROVE",
                callback_data: "admin_approve_" + orderId
              },
              {
                text: "❌ REJECT",
                callback_data: "admin_reject_" + orderId
              }
            ]]
          }
        }
      );

      users.delete(chatId);

      bot.sendMessage(
        chatId,
        "✅ ORDER SUBMITTED!\n\n" +
        "Order: #" + orderId + "\n" +
        "Package: " + order.package.uc + "\n" +
        "Price: " + order.package.price + " ETB\n\n" +
        "⏳ Waiting for payment verification."
      );

    } catch (error) {
      orders.delete(orderId);
      console.error("Admin notification error:", error.message);

      bot.sendMessage(
        chatId,
        "❌ Order submission failed. Please try again."
      );
    }
  }
});

// ERROR HANDLING
bot.on("polling_error", (error) => {
  console.error("Telegram polling error:", error.message);
});

console.log("🔥 ALE TOP UP BOT STARTED!");
